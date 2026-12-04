// build-baseline.ts — merges the fetched raw data (via data/raw/manifest/*.json
// and raw sidecars) + the team seed tables + illustrative layers into the
// persistent baseline SQLite DB (data/onelist.db). Runs even if some/all fetches
// were skipped: every raw read is guarded and missing data is simply absent.
// Writes baseline version 1. Explore (M2) reads the latest version (§12.1).
import Database from "better-sqlite3";
import { readdirSync, existsSync, readFileSync, rmSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DB_PATH, RAW, GEO, MANIFEST, MAIN, LESSER_ANTILLES, log, nowIso } from "./lib/util.js";
import type { Manifest } from "./lib/util.js";
import type { Source } from "@one-list/shared";
import { COUNTRY_SEED } from "./seed/countries.js";
import { HUB_SEED, RED_CROSS_SOCIETIES } from "./seed/hubs.js";
import { GUERRERO_SITES } from "./seed/guerrero.js";
import { classifyStore } from "./lib/brands.js";

function readJsonSafe<T>(path: string, fallback: T): T {
  try { return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as T : fallback; }
  catch (e) { log(`  (could not read ${path}: ${(e as Error).message})`); return fallback; }
}

// ── point-in-country (ray casting) for scoping airports/ports (fix 4) ────────
function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > lat) !== (yj > lat)) && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 0) + xi) inside = !inside;
  }
  return inside;
}
function pointInGeom(lon: number, lat: number, geom: any): boolean {
  if (!geom) return false;
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
  for (const poly of polys) {
    if (!poly.length || !pointInRing(lon, lat, poly[0])) continue;      // outer ring
    let inHole = false;
    for (let h = 1; h < poly.length; h++) if (pointInRing(lon, lat, poly[h])) { inHole = true; break; }
    if (!inHole) return true;
  }
  return false;
}
// Build an ISO-3 lookup from admin-0 features (bbox pre-filter then exact test).
function makeCountryOf(admin0: { features?: any[] }) {
  const feats = (admin0.features ?? []).map((f) => {
    const iso = f.properties?.ADM0_A3 ?? f.properties?.adm0_a3;
    return { iso, geom: f.geometry };
  }).filter((f) => f.iso);
  return (lon: number, lat: number): string | null => {
    for (const f of feats) if (pointInGeom(lon, lat, f.geom)) return f.iso;
    return null;
  };
}

// Collect source rows from every fetch manifest.
function collectSources(): Source[] {
  if (!existsSync(MANIFEST)) return [];
  const out: Source[] = [];
  for (const f of readdirSync(MANIFEST).filter((f) => f.endsWith(".json"))) {
    const m = readJsonSafe<Manifest | null>(join(MANIFEST, f), null);
    if (m?.sources) out.push(...m.sources);
  }
  return out;
}

function main() {
  log("build-baseline: assembling data/onelist.db");
  // Clean rebuild (the committed baseline is regenerated from scripts + seed).
  for (const ext of ["", "-journal", "-wal", "-shm"]) {
    const p = DB_PATH + ext;
    if (existsSync(p)) rmSync(p);
  }
  mkdirSync(dirname(DB_PATH), { recursive: true });
  mkdirSync(GEO, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");

  db.exec(`
    CREATE TABLE sources (
      id TEXT PRIMARY KEY, name TEXT, url TEXT, fetched_at TEXT,
      license TEXT, note TEXT, status TEXT
    );
    CREATE TABLE baseline_versions (
      id INTEGER PRIMARY KEY, created_at TEXT, author TEXT, note TEXT, parent_version INTEGER
    );
    CREATE TABLE countries (
      code TEXT PRIMARY KEY, name TEXT, eoc_agency TEXT, eoc_city TEXT,
      eoc_lat REAL, eoc_lon REAL, foreign_aid_desk TEXT, convener TEXT,
      lead_receiver TEXT, backup_receiver TEXT, business_seat_today TEXT,
      tier TEXT, regional_body TEXT, early_action_chf INTEGER, early_action_source TEXT,
      population INTEGER, risk_index REAL, source_id TEXT, as_of TEXT
    );
    CREATE TABLE admin_areas (
      id TEXT PRIMARY KEY, country_code TEXT, level INTEGER, name TEXT, parent_id TEXT,
      population INTEGER, pop_source TEXT, vulnerability REAL, geometry_ref TEXT, source_id TEXT
    );
    CREATE TABLE sites (
      id TEXT PRIMARY KEY, name TEXT, owner TEXT, actor TEXT, kind TEXT,
      lat REAL, lon REAL, municipality TEXT, country_code TEXT,
      capacity_pallets INTEGER, capacity_people INTEGER, in_impact_zone INTEGER,
      real INTEGER, source_tag TEXT, source_id TEXT, as_of TEXT
    );
    CREATE TABLE holdings (
      site_id TEXT, commodity TEXT, range_low INTEGER, range_high INTEGER,
      confirmed INTEGER, confirmed_at REAL, source_id TEXT
    );
    CREATE TABLE pledges_baseline (
      id TEXT PRIMARY KEY, company TEXT, commodity TEXT, qty INTEGER, from_site_id TEXT,
      release_color TEXT, receiver TEXT, to_site_id TEXT, status TEXT, source_id TEXT
    );
    CREATE TABLE roads (
      id TEXT PRIMARY KEY, name TEXT, nodes TEXT, hours REAL, status TEXT,
      geometry_ref TEXT, source_id TEXT
    );
    CREATE TABLE layers (
      id TEXT PRIMARY KEY, name TEXT, contents TEXT, owner_tier TEXT, source_id TEXT, as_of TEXT
    );
    CREATE INDEX idx_sites_country ON sites(country_code);
    CREATE INDEX idx_sites_kind ON sites(kind);
    CREATE INDEX idx_admin_country ON admin_areas(country_code, level);
  `);

  const asOf = nowIso();

  // ── sources: manifests + seed sources; ensureSource() backfills any referenced id ──
  const insSource = db.prepare(`INSERT OR REPLACE INTO sources VALUES (@id,@name,@url,@fetched_at,@license,@note,@status)`);
  const have = new Set<string>();
  const putSource = (s: Source) => { insSource.run({ id: s.id, name: s.name, url: s.url ?? null, fetched_at: s.fetchedAt, license: s.license ?? null, note: s.note ?? null, status: s.status }); have.add(s.id); };
  const ensureSource = (id: string, name: string, status = "fallback", note = "not fetched this build") => {
    if (!have.has(id)) putSource({ id, name, url: null, fetchedAt: asOf, license: null, note, status: status as Source["status"] });
  };

  db.transaction(() => {
    for (const s of collectSources()) putSource(s);
    putSource({ id: "seed-country-readiness", name: "Team Country Readiness table + NGO Stakeholder Map", url: null, fetchedAt: asOf, license: "Team research (real entities)", note: "REAL entities; EOC coordinates approx.", status: "real" });
    putSource({ id: "seed-regional-hubs", name: "Regional NGO hubs (team docs)", url: null, fetchedAt: asOf, license: "Team research (real entities)", note: "REAL entities; coordinates approx.", status: "real" });
    putSource({ id: "seed-redcross", name: "National Red Cross society HQs", url: null, fetchedAt: asOf, license: "Team research (real entities)", note: "REAL societies; HQ coordinates approx. (capital)", status: "real" });
    putSource({ id: "seed-guerrero", name: "Delta-26 Guerrero drill-down sites (§6.3)", url: null, fetchedAt: asOf, license: "Spec seed", note: "Home Depot Acapulco stores are real; shelters, DCs, and NGO sites are planning estimates", status: "real" });
    putSource({ id: "seed-layer-registry", name: "Puente layer registry (§6.0)", url: null, fetchedAt: asOf, license: "Spec", note: "Map layer definitions", status: "real" });
  })();

  // ── baseline version 1 ──
  db.prepare(`INSERT INTO baseline_versions VALUES (1, @at, @author, @note, NULL)`).run({ at: asOf, author: "build-baseline (M1)", note: "Initial regional baseline from fetch scripts + team seed" });

  // ── risk (per-country vulnerability) ──
  const risk = readJsonSafe<Array<{ countryCode: string; vulnerability: number; basis: string; illustrative: boolean }>>(join(RAW, "risk.json"), []);
  const riskByCountry = new Map(risk.map((r) => [r.countryCode, r]));

  // ── country population from Natural Earth admin0 POP_EST (REAL where fetched) ──
  const popByIso = new Map<string, number>();
  const admin0 = readJsonSafe<{ features?: any[] }>(join(GEO, "admin0.geojson"), {});
  for (const f of admin0.features ?? []) {
    const iso = f.properties?.ADM0_A3 ?? f.properties?.adm0_a3;
    const pop = f.properties?.POP_EST ?? f.properties?.pop_est;
    if (iso && Number.isFinite(pop)) popByIso.set(iso, Math.round(pop));
  }
  const countryOf = makeCountryOf(admin0);
  // Resolve a point to a pact country code, or null if outside the 14 (fix 4).
  const pactCodeOf = (lon: number, lat: number): string | null => {
    const iso = countryOf(lon, lat);
    if (!iso) return null;
    if (MAIN.includes(iso as any)) return iso;
    if (LESSER_ANTILLES.includes(iso as any)) return "LCA_GROUP";
    return null;
  };
  if (popByIso.size) ensureSource("ne-admin0", "Natural Earth 10m — Country boundaries", "ok");

  // ── countries ──
  const insCountry = db.prepare(`INSERT INTO countries VALUES
    (@code,@name,@eoc_agency,@eoc_city,@eoc_lat,@eoc_lon,@foreign_aid_desk,@convener,
     @lead_receiver,@backup_receiver,@business_seat_today,@tier,@regional_body,
     @early_action_chf,@early_action_source,@population,@risk_index,@source_id,@as_of)`);
  db.transaction(() => {
    for (const c of COUNTRY_SEED) {
      const r = riskByCountry.get(c.code);
      insCountry.run({
        code: c.code, name: c.name, eoc_agency: c.eocAgency, eoc_city: c.eocCity,
        eoc_lat: c.eocLat, eoc_lon: c.eocLon, foreign_aid_desk: null, convener: c.convener,
        lead_receiver: c.leadReceiver, backup_receiver: c.backupReceiver,
        business_seat_today: c.businessSeatToday, tier: c.tier, regional_body: c.regionalBody,
        early_action_chf: c.earlyActionChf, early_action_source: c.earlyActionSource,
        population: popByIso.get(c.code) ?? null, risk_index: r?.vulnerability ?? null,
        source_id: "seed-country-readiness", as_of: asOf,
      });
    }
  })();
  log(`  countries: ${COUNTRY_SEED.length}`);

  // ── admin areas (admin-1 + admin-2 sidecars) ──
  const insArea = db.prepare(`INSERT OR IGNORE INTO admin_areas VALUES
    (@id,@country_code,@level,@name,@parent_id,@population,@pop_source,@vulnerability,@geometry_ref,@source_id)`);
  const mxPops = readJsonSafe<Array<{ name: string; population: number }>>(join(RAW, "mx-populations.json"), []);
  const mxByName = new Map(mxPops.map((p) => [String(p.name).toUpperCase(), p.population]));
  const admin1 = readJsonSafe<Array<any>>(join(RAW, "admin1-areas.json"), []);
  const admin2 = readJsonSafe<Array<any>>(join(RAW, "admin2-areas.json"), []);
  if (admin1.length) ensureSource("ne-admin1", "Natural Earth 10m — Admin-1 boundaries", "ok");
  if (admin2.length) ensureSource("geoboundaries-adm2", "geoBoundaries gbOpen ADM2", "ok");
  let a1 = 0, a2 = 0;
  // R25: admin-area vulnerability is NULL. The only value available per admin area
  // was the country-level INFORM index copied down, which paints every municipality
  // the same and reads as real admin-2 data — misleading. The country-level value
  // stays on the countries table (risk_index) for the country choropleth, labeled
  // "country level, illustrative"; municipalities render n/a. (The scenario's §6.1
  // Guerrero vulnerability lives in scenario-delta26.json and is untouched.)
  db.transaction(() => {
    for (const a of admin1) {
      insArea.run({ id: a.id, country_code: a.countryCode, level: 1, name: a.name, parent_id: null,
        population: null, pop_source: null, vulnerability: null,
        geometry_ref: `admin1.geojson#${a.id}`, source_id: "ne-admin1" }); a1++;
    }
    for (const a of admin2) {
      const pop = a.countryCode === "MEX" ? mxByName.get(String(a.name).toUpperCase()) ?? null : null;
      insArea.run({ id: a.id, country_code: a.countryCode, level: 2, name: a.name, parent_id: null,
        population: pop, pop_source: pop ? "INEGI Census 2020 (DataMéxico)" : null,
        vulnerability: null, geometry_ref: `admin2.geojson#${a.id}`,
        source_id: "geoboundaries-adm2" }); a2++;
    }
  })();
  log(`  admin areas: ${a1} admin-1, ${a2} admin-2`);

  // ── sites ──
  const insSite = db.prepare(`INSERT OR IGNORE INTO sites VALUES
    (@id,@name,@owner,@actor,@kind,@lat,@lon,@municipality,@country_code,
     @capacity_pallets,@capacity_people,@in_impact_zone,@real,@source_tag,@source_id,@as_of)`);
  let nEoc = 0, nHub = 0, nHosp = 0, nStore = 0, nAir = 0, nPort = 0, nDropped = 0, nDc = 0, nGuer = 0, nRc = 0;
  db.transaction(() => {
    // EOC per country (approx. coords) from the seed table.
    for (const c of COUNTRY_SEED) {
      insSite.run({ id: `eoc-${c.code}`, name: `${c.eocAgency} EOC`, owner: c.eocAgency, actor: "GOV", kind: "eoc",
        lat: c.eocLat, lon: c.eocLon, municipality: c.eocCity, country_code: c.code,
        capacity_pallets: null, capacity_people: null, in_impact_zone: 0, real: 1,
        source_tag: "Team docs (approx. coords)", source_id: "seed-country-readiness", as_of: asOf }); nEoc++;
    }
    // Regional hubs. CDEMA hubs in Lesser Antilles states map to the grouped row (fix 4).
    for (const h of HUB_SEED) {
      const cc = LESSER_ANTILLES.includes(h.countryCode as any) ? "LCA_GROUP" : h.countryCode;
      insSite.run({ id: h.id, name: h.name, owner: h.owner, actor: "NGO", kind: h.kind,
        lat: h.lat, lon: h.lon, municipality: h.municipality, country_code: cc,
        capacity_pallets: null, capacity_people: null, in_impact_zone: 0, real: 1,
        source_tag: `Team docs — ${h.note} (approx. coords)`, source_id: "seed-regional-hubs", as_of: asOf }); nHub++;
    }
    // Hospitals (OSM).
    const hospitals = readJsonSafe<Array<any>>(join(RAW, "hospitals.json"), []);
    if (hospitals.length) ensureSource("osm-hospitals", "OpenStreetMap hospitals (Overpass)", "ok");
    hospitals.forEach((h, i) => {
      insSite.run({ id: `hosp-${h.country}-${i}`, name: h.name, owner: "—", actor: "GOV", kind: "hospital",
        lat: h.lat, lon: h.lon, municipality: "", country_code: h.country,
        capacity_pallets: null, capacity_people: null, in_impact_zone: 0, real: 1,
        source_tag: "OpenStreetMap, may be incomplete", source_id: "osm-hospitals", as_of: asOf }); nHosp++;
    });
    // Brand stores (OSM) — normalized: owner→canonical brand+banner, CEDIs→dc,
    // false positives (e.g. "Paiz" surname) dropped (gap 2).
    const stores = readJsonSafe<Array<any>>(join(RAW, "stores.json"), []);
    if (stores.length) ensureSource("osm-stores", "OpenStreetMap brand stores (Overpass)", "ok");
    stores.forEach((s, i) => {
      const c = classifyStore(s.name, s.brand);
      if (!c.keep) { nDropped++; return; }
      insSite.run({ id: `store-${s.country}-${i}`, name: s.name, owner: c.owner, actor: "COMPANY", kind: c.kind,
        lat: s.lat, lon: s.lon, municipality: "", country_code: s.country,
        capacity_pallets: null, capacity_people: null, in_impact_zone: 0, real: 1,
        source_tag: "OpenStreetMap, may be incomplete", source_id: "osm-stores", as_of: asOf });
      if (c.kind === "dc") nDc++; else nStore++;
    });
    // Airports + ports (Natural Earth): assign a pact country code; drop any
    // outside the 14 pact countries (e.g. US/UK territories) (fix 4).
    let airOut = 0, portOut = 0;
    const airports = readJsonSafe<{ features?: any[] }>(join(GEO, "airports.geojson"), {});
    (airports.features ?? []).forEach((f, i) => {
      const [lon, lat] = f.geometry.coordinates;
      const cc = pactCodeOf(lon, lat);
      if (!cc) { airOut++; return; }
      insSite.run({ id: `air-${i}`, name: f.properties.name ?? `Airport ${i}`, owner: "—", actor: "GOV", kind: "airport",
        lat, lon, municipality: "", country_code: cc, capacity_pallets: null, capacity_people: null,
        in_impact_zone: 0, real: 1, source_tag: "Natural Earth 10m", source_id: "ne-airports", as_of: asOf }); nAir++;
    });
    if (nAir) ensureSource("ne-airports", "Natural Earth 10m — Airports", "ok");
    const ports = readJsonSafe<{ features?: any[] }>(join(GEO, "ports.geojson"), {});
    (ports.features ?? []).forEach((f, i) => {
      const [lon, lat] = f.geometry.coordinates;
      const cc = pactCodeOf(lon, lat);
      if (!cc) { portOut++; return; }
      insSite.run({ id: `port-${i}`, name: f.properties.name ?? `Port ${i}`, owner: "—", actor: "GOV", kind: "port",
        lat, lon, municipality: "", country_code: cc, capacity_pallets: null, capacity_people: null,
        in_impact_zone: 0, real: 1, source_tag: "Natural Earth 10m", source_id: "ne-ports", as_of: asOf }); nPort++;
    });
    if (nPort) ensureSource("ne-ports", "Natural Earth 10m — Ports", "ok");
    log(`  dropped outside pact scope: ${airOut} airports, ${portOut} ports`);

    // National Red Cross society HQs (gap 5) — at each capital (EOC coords) with a
    // small offset so they don't sit exactly on the EOC pin; tagged "approx."
    for (const c of COUNTRY_SEED) {
      const society = RED_CROSS_SOCIETIES[c.code];
      if (!society) continue;
      insSite.run({ id: `rc-${c.code}`, name: `${society} — National HQ`, owner: society, actor: "NGO", kind: "office",
        lat: c.eocLat + 0.04, lon: c.eocLon + 0.04, municipality: c.eocCity, country_code: c.code,
        capacity_pallets: null, capacity_people: null, in_impact_zone: 0, real: 1,
        source_tag: "National Red Cross society HQ (approx. coords)", source_id: "seed-redcross", as_of: asOf }); nRc++;
    }

    // Guerrero drill-down sites (gap 3, §6.3). Holdings/pledges load in M3.
    for (const g of GUERRERO_SITES) {
      insSite.run({ id: g.id, name: g.name, owner: g.owner, actor: g.actor, kind: g.kind,
        lat: g.lat, lon: g.lon, municipality: g.municipality, country_code: "MEX",
        capacity_pallets: g.capacityPallets ?? null, capacity_people: g.capacityPeople ?? null,
        in_impact_zone: g.inImpactZone ? 1 : 0, real: g.real ? 1 : 0,
        source_tag: g.sourceTag, source_id: "seed-guerrero", as_of: asOf }); nGuer++;
    }
  })();
  log(`  sites: ${nEoc} EOC, ${nHub} hubs, ${nRc} Red Cross HQ, ${nHosp} hospitals, ${nStore} stores, ${nDc} DCs (${nDropped} store matches dropped), ${nAir} airports, ${nPort} ports, ${nGuer} Guerrero`);

  // ── layer registry (§6.0). ensureSource() guarantees each referenced id exists. ──
  const tracks = readJsonSafe<any[]>(join(RAW, "tracks.json"), []);
  const trackNames = tracks.map((t) => `${t.name} ${t.year}`).join(", ") || "none fetched";
  const layerRows = [
    { id: "layer-hazard", name: "Hazard", contents: `Scenario forecast (Action) + historical tracks: ${trackNames}`, owner_tier: "PUBLIC", source_id: "nhc-hurdat2" },
    { id: "layer-government", name: "Government", contents: "Boundaries (admin 0/1/2); EOC per country; hospitals; airports; ports; population; shelters", owner_tier: "PUBLIC", source_id: "ne-admin1" },
    { id: "layer-ngos", name: "NGOs", contents: "Large and local NGOs; national Red Cross; regional hubs (CLRAH, IFRC, CDEMA); early-action plans", owner_tier: "PUBLIC", source_id: "seed-regional-hubs" },
    { id: "layer-companies", name: "Companies", contents: "Stores by brand (Home Depot, Walmart banners); distribution centers; store status", owner_tier: "PUBLIC", source_id: "osm-stores" },
    { id: "layer-coordination", name: "Coordination", contents: "Readiness tier per country; NGO and business seats at the EOC; regional support body.", owner_tier: "MEMBER", source_id: "seed-country-readiness" },
  ];
  const insLayer = db.prepare(`INSERT OR REPLACE INTO layers VALUES (@id,@name,@contents,@owner_tier,@source_id,@as_of)`);
  db.transaction(() => {
    for (const l of layerRows) {
      ensureSource(l.source_id, l.name + " layer source");
      insLayer.run({ ...l, as_of: asOf });
    }
  })();
  log(`  layers: ${layerRows.length}`);

  // roads, holdings, pledges_baseline: schema present; populated from the scenario in M3/M4.
  db.close();

  // ── summary ──
  const rdb = new Database(DB_PATH, { readonly: true });
  const counts = ["sources", "countries", "admin_areas", "sites", "layers", "baseline_versions"]
    .map((t) => `${t}=${(rdb.prepare(`SELECT COUNT(*) c FROM ${t}`).get() as any).c}`).join("  ");
  const bad = rdb.prepare(`SELECT id,status FROM sources WHERE status IN ('failed','fallback','illustrative')`).all() as any[];
  rdb.close();
  log(`  DB counts: ${counts}`);
  if (bad.length) log(`  sources needing attention: ${bad.map((b) => `${b.id}(${b.status})`).join(", ")}`);
  log(`build-baseline done → ${DB_PATH}`);
}
main();
