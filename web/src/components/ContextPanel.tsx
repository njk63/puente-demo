import { useEffect, useState } from "react";
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import { useStore } from "../store";
import { fetchCountry, sitesOnce, placesOnce, admin2Once } from "../api";
import { KIND_LABEL } from "../colors";
import type { CountryDetail } from "../types";

// Q3: rough centroid (mean of the outer ring) decides which admin-2 areas a
// buffer/polygon touches — fast; exact polygon intersection would be far heavier.
function centroid(geom: any): [number, number] | null {
  const poly = geom?.type === "Polygon" ? geom.coordinates[0] : geom?.type === "MultiPolygon" ? geom.coordinates[0]?.[0] : null;
  if (!poly?.length) return null;
  let x = 0, y = 0; for (const [a, b] of poly) { x += a; y += b; }
  return [x / poly.length, y / poly.length];
}

const fmt = (n: number | null | undefined) => (n == null ? "n/a" : n.toLocaleString());

// Seeded platform sites (source_tag starting "Delta-26 seed") read "Shared by
// <owner> before the season" instead of the raw seed tag (REVISION §C).
function seedTag(p: any): string | null {
  return String(p.sourceTag ?? "").startsWith("Delta-26 seed") ? `Shared by ${p.owner} before the season` : null;
}

export function ContextPanel() {
  const selection = useStore((s) => s.selection);
  const tier = useStore((s) => s.tier);
  const select = useStore((s) => s.select);
  if (!selection) return null;
  return (
    <div className="context-panel">
      <button className="close" onClick={() => { select(null); useStore.getState().clearSummary(); }}>×</button>
      {selection.type === "site" && <SiteDetail id={selection.id} />}
      {selection.type === "country" && <CountryPanel code={selection.code} member={tier !== "PUBLIC"} />}
      {selection.type === "summary" && <AreaSummary member={tier !== "PUBLIC"} />}
    </div>
  );
}

function SiteDetail({ id }: { id: string }) {
  const [p, setP] = useState<any>(null);
  useEffect(() => { sitesOnce().then((fc) => setP(fc.features.find((f) => (f.properties as any).id === id)?.properties ?? null)); }, [id]);
  if (!p) return <p>Loading site…</p>;
  return (
    <div>
      <div className="h2">{p.name}</div>
      <div className="sub">{KIND_LABEL[p.kind] ?? p.kind} · {p.actor}</div>
      <div className="row"><span className="k">Owner</span><span>{p.owner}</span></div>
      {p.capacityPeople != null && <div className="row"><span className="k">Capacity</span><span>{fmt(p.capacityPeople)} people</span></div>}
      {p.capacityPallets != null && <div className="row"><span className="k">Capacity</span><span>{fmt(p.capacityPallets)} pallets</span></div>}
      <div className="row"><span className="k">Municipality</span><span>{p.municipality || "—"}</span></div>
      <div className="row"><span className="k">Country</span><span>{p.country || "—"}</span></div>
      <div className="row"><span className="k">In impact zone</span><span>{p.inImpactZone ? "Yes" : "No"}</span></div>
      <div className="src-tag">{seedTag(p) ?? `Source: ${p.sourceTag} (${p.sourceId}) · as of ${String(p.asOf).slice(0, 10)}`}</div>
    </div>
  );
}

function CountryPanel({ code, member }: { code: string; member: boolean }) {
  const [d, setD] = useState<CountryDetail | null>(null);
  useEffect(() => { fetchCountry(code).then(setD).catch(() => setD(null)); }, [code]);
  if (!d) return <p>Loading country…</p>;
  const c = d.country;
  const byKind: Record<string, number> = {};
  for (const r of d.counts) byKind[r.kind] = (byKind[r.kind] ?? 0) + r.c;
  const tierCls = "tier-" + c.tier.replace(/\s/g, "");
  return (
    <div>
      <div className="h2">{c.name}</div>
      <div className="sub">EOC: {c.eoc_agency} · {c.eoc_city}</div>
      <div className="kv">
        <span className="k">Lead receiver</span><span>{c.lead_receiver}{c.backup_receiver ? ` (backup: ${c.backup_receiver})` : ""}</span>
        <span className="k">Convener</span><span>{c.convener ?? "—"}</span>
        <span className="k">Regional support</span><span>{c.regional_body ?? "none"}</span>
        <span className="k">Population</span><span>{fmt(c.population)}</span>
        <span className="k">Vulnerability</span><span>{c.risk_index != null ? `${c.risk_index.toFixed(2)} · country level` : "n/a"}</span>
        <span className="k">Admin-1 / Admin-2</span><span>{d.admin1Count} / {d.admin2Count}</span>
      </div>
      {member ? (
        <>
          <div className="group-title">Coordination (Member)</div>
          <div className="kv">
            <span className="k">Readiness tier</span><span className={tierCls}>{c.tier}</span>
            <span className="k">Business seat today</span><span>{c.business_seat_today}</span>
            <span className="k">Early-action locked in</span><span>{c.early_action_chf != null ? `CHF ${fmt(c.early_action_chf)}` : "none"}</span>
          </div>
        </>
      ) : <div className="notice" style={{ fontSize: 12 }}>Switch to Member tier to see readiness tier, business seat, and early-action money.</div>}
      <div className="group-title">Sites in country</div>
      <div className="kv">
        {Object.entries(byKind).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
          <span key={k}><span className="pill">{n}</span> {KIND_LABEL[k] ?? k}</span>
        ))}
      </div>
      <div className="src-tag">Source: {c.source_id} · EOC coords approx.</div>
    </div>
  );
}

interface SummaryResult {
  label: string; countryCodes: string[]; byKind: Record<string, number>; inScopeCount: number;
  warehousePallets: number | null; population: number | null; populationBasis: string;
  admin2Count: number | null; admin2Basis: string; leadReceivers: string[];
  earlyActionCount: number; countriesCount: number; exceptionLane: string[];
}

function AreaSummary({ member }: { member: boolean }) {
  const summaryCountries = useStore((s) => s.summaryCountries);
  const summaryPolygon = useStore((s) => s.summaryPolygon);
  const summaryLabel = useStore((s) => s.summaryLabel);
  const meta = useStore((s) => s.meta)!;
  const [r, setR] = useState<SummaryResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sites = await sitesOnce();
      const kindCount = (scope: any[]) => { const b: Record<string, number> = {}; for (const p of scope) b[p.kind] = (b[p.kind] ?? 0) + 1; return b; };
      // Σ pallet capacity across warehouse/staging/collection sites — but "n/a"
      // (null), not 0, when no site in scope has a capacity value (R39).
      const pallets = (scope: any[]): number | null => {
        const withCap = scope.filter((p) => ["warehouse", "staging", "collection"].includes(p.kind) && p.capacityPallets != null);
        return withCap.length ? withCap.reduce((a, p) => a + p.capacityPallets, 0) : null;
      };

      if (summaryPolygon) {
        const [places, admin2] = await Promise.all([placesOnce(), admin2Once()]);
        const pact = new Set(meta.countries.map((c) => c.code)); // stay within the 14 pact countries
        const inScope = sites.features.filter((f) => booleanPointInPolygon((f.geometry as any).coordinates, summaryPolygon as any)).map((f) => f.properties as any);
        // populated places inside the shape, restricted to pact countries
        const placesIn = places.features
          .filter((f) => pact.has((f.properties as any).adm0) && booleanPointInPolygon((f.geometry as any).coordinates, summaryPolygon as any))
          .map((f) => f.properties as any);
        // admin-2 areas whose centroid falls in the shape (count + any known census pop)
        const popById = new Map(meta.adminAreas.filter((a) => a.level === 2).map((a) => [a.id, a.population]));
        let admin2Count = 0, admin2KnownPop = 0, admin2WithPop = 0;
        const a2countries = new Set<string>();
        for (const f of admin2.features) {
          const c = centroid(f.geometry); if (!c || !booleanPointInPolygon(c, summaryPolygon as any)) continue;
          admin2Count++; a2countries.add((f.properties as any).country);
          const pop = popById.get((f.properties as any)._id);
          if (pop != null) { admin2KnownPop += pop; admin2WithPop++; }
        }
        // Q2: partial-area population = Σ populated places inside (pact countries), not whole-country totals
        const placePop = placesIn.reduce((a, p) => a + (p.pop > 0 ? p.pop : 0), 0);
        const countryCodes = [...new Set([...inScope.map((p) => p.country), ...placesIn.map((p) => p.adm0), ...a2countries].filter((c) => c && pact.has(c)))];
        const countries = meta.countries.filter((c) => countryCodes.includes(c.code));
        // population from inside the shape (pact countries), never whole-country
        // totals; null ("n/a") when there is no population data inside (R39)
        const population = placePop > 0 ? placePop : admin2KnownPop > 0 ? admin2KnownPop : null;
        const populationBasis = placePop > 0
          ? `Σ ${placesIn.length} populated places inside the area, Puente countries${admin2WithPop ? ` · ${admin2WithPop} admin-2 w/ census pop` : ""}`
          : admin2KnownPop > 0 ? `Σ ${admin2WithPop} admin-2 areas with census population` : "no population data inside the shape";
        if (!cancelled) setR({
          label: summaryLabel ?? "Drawn polygon", countryCodes, byKind: kindCount(inScope), inScopeCount: inScope.length,
          warehousePallets: pallets(inScope), population, populationBasis,
          admin2Count, admin2Basis: "admin-2 areas whose center is inside the shape (approx.)",
          leadReceivers: [...new Set(countries.map((c) => c.lead_receiver))],
          earlyActionCount: countries.filter((c) => c.early_action_chf).length, countriesCount: countries.length,
          exceptionLane: countries.filter((c) => c.tier === "Exception lane").map((c) => c.name),
        });
      } else {
        const countryCodes = summaryCountries;
        const inScope = sites.features.filter((f) => countryCodes.includes((f.properties as any).country)).map((f) => f.properties as any);
        const countries = meta.countries.filter((c) => countryCodes.includes(c.code));
        if (!cancelled) setR({
          label: `${countryCodes.length} countries selected`, countryCodes, byKind: kindCount(inScope), inScopeCount: inScope.length,
          warehousePallets: pallets(inScope),
          population: countries.reduce((a, c) => a + (c.population ?? 0), 0) || null, populationBasis: "country totals (whole countries selected)",
          admin2Count: meta.adminAreas.filter((a) => a.level === 2 && countryCodes.includes(a.country_code)).length,
          admin2Basis: "all admin-2 in the selected countries",
          leadReceivers: [...new Set(countries.map((c) => c.lead_receiver))],
          earlyActionCount: countries.filter((c) => c.early_action_chf).length, countriesCount: countries.length,
          exceptionLane: countries.filter((c) => c.tier === "Exception lane").map((c) => c.name),
        });
      }
    })();
    return () => { cancelled = true; };
  }, [summaryPolygon, summaryCountries, summaryLabel, meta]);

  if (!summaryPolygon && !summaryCountries.length) return <div><div className="h2">Area summary</div><p className="sub">Shift-click countries, draw a polygon, or pick a historical track buffer.</p></div>;
  if (!r) return <p>Computing area summary…</p>;

  const csv = () => {
    const rows = [["kind", "count"], ...Object.entries(r.byKind)];
    const blob = new Blob([rows.map((x) => x.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "area-summary.csv"; a.click();
  };

  return (
    <div>
      <div className="h2">Cross-border summary</div>
      <div className="sub">{r.label}</div>
      <div className="kv">
        <span className="k">Countries</span><span>{r.countryCodes.join(", ") || "—"}</span>
        {r.admin2Count != null && <><span className="k">Admin-2 areas</span><span title={r.admin2Basis}>{fmt(r.admin2Count)}</span></>}
        <span className="k">Population</span><span title={r.populationBasis}>{fmt(r.population)}</span>
        <span className="k">Lead receivers</span><span>{r.leadReceivers.join(", ") || "—"}</span>
        <span className="k">Warehouse space</span><span title="Pallet capacity of warehouse/staging/collection sites in scope">{r.warehousePallets == null ? "n/a" : `${fmt(r.warehousePallets)} pallets`}</span>
        {member && <><span className="k">Early-action plans</span><span>{r.earlyActionCount} of {r.countriesCount}</span></>}
        {member && <><span className="k">Exception lane</span><span>{r.exceptionLane.length ? r.exceptionLane.join(", ") : "none"}</span></>}
      </div>
      <div className="src-tag">Population basis: {r.populationBasis}.</div>
      <div className="group-title">Sites in scope ({r.inScopeCount})</div>
      <div className="kv">
        {Object.entries(r.byKind).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
          <span key={k}><span className="pill">{n}</span> {KIND_LABEL[k] ?? k}</span>
        ))}
      </div>
      <div style={{ marginTop: 10 }}><button className="btn ghost" onClick={csv}>View as table (CSV)</button></div>
    </div>
  );
}
