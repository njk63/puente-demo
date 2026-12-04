import { useEffect, useRef } from "react";
import maplibregl, { Map as MLMap, GeoJSONSource, Popup, StyleSpecification } from "maplibre-gl";
import { useStore } from "../store";
import { sitesOnce, fetchScenario } from "../api";
import { ACTOR_COLOR, TIER_COLOR, LAYER_GROUPS, ramp } from "../colors";
import { restyleBasemap, css } from "./basemap";
import { loadImpactAdmin2, impactPolygons, IMPACT_FILL, IMPACT_EDGE } from "./impact";
import { coneFC } from "./cone";
import { zoneFeatures } from "./zones";
import type { CountryRow, AdminAreaRow } from "../types";

// Explore uses the demo's light map (OpenFreeMap "positron", restyled in basemap.ts).
const OPENFREEMAP = "https://tiles.openfreemap.org/styles/positron";
const LAND = css("--ground") || "#F2F1EC";       // --ground (light)
const LAND_SELECTED = "#E6E4DC";

// Offline style points glyphs at the bundled Noto Sans PBFs in web/public/fonts,
// so symbol layers (labels, cluster counts) render with no network (fix 1).
const GLYPH_FONT = ["Noto Sans Regular"];
function localStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: "/fonts/{fontstack}/{range}.pbf",
    sources: {},
    layers: [{ id: "bg", type: "background", paint: { "background-color": LAND } }],
  };
}

// Which site kinds are currently visible, from the owner-group toggles.
function enabledKinds(layerOn: Record<string, boolean>): string[] {
  const out: string[] = [];
  for (const g of LAYER_GROUPS) if (layerOn[g.id]) out.push(...g.kinds);
  return out;
}

// Fill-color expression for the admin-0 choropleth given the color-by metric.
function fillExpr(colorBy: string): any {
  if (colorBy === "tier") {
    return ["match", ["get", "tier"],
      "Ready", TIER_COLOR.Ready, "Add a business seat", TIER_COLOR["Add a business seat"],
      "Exception lane", TIER_COLOR["Exception lane"], LAND];
  }
  const prop = colorBy === "population" ? "pop_n" : colorBy === "risk" ? "risk" : colorBy === "early_action" ? "ea_n" : null;
  if (!prop) return LAND;
  const stops = [0, 0.25, 0.5, 0.75, 1];
  const interp: any = ["interpolate", ["linear"], ["get", prop]];
  for (const s of stops) interp.push(s, ramp(s));
  // Missing data is stored as the sentinel -1 (MapLibre expressions don't take null).
  return ["case", ["<", ["get", prop], 0], LAND, interp];
}

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const readyRef = useRef(false);
  const drawRef = useRef<{ on: boolean; pts: [number, number][] }>({ on: false, pts: [] });

  // mount
  useEffect(() => {
    const st = useStore.getState();
    let fellBack = false;

    const make = (style: string | StyleSpecification) => new maplibregl.Map({
      container: containerRef.current!,
      style,
      center: [st.view.lng, st.view.lat],
      zoom: st.view.zoom,
      attributionControl: { compact: true },
    });

    let map = make(OPENFREEMAP);
    mapRef.current = map;
    popupRef.current = new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: "260px" });

    const fallbackTimer = setTimeout(() => {
      if (!fellBack && !map.isStyleLoaded()) {
        fellBack = true;
        useStore.getState().setBasemapOnline(false);
        map.remove();
        map = make(localStyle());
        mapRef.current = map;
        map.on("load", () => onLoad(map));
      }
    }, 6000);

    const onLoad = async (m: MLMap) => {
      clearTimeout(fallbackTimer);
      restyleBasemap(m);
      try { await addData(m); } catch (e) { console.error("addData failed", e); }
      readyRef.current = true;
      wireInteractions(m);
      applyAll(m);
      (window as any).__map = m;        // exposed for headless render checks
      (window as any).__mapReady = true;
    };
    map.on("load", () => { useStore.getState().setBasemapOnline(!fellBack); onLoad(map); });
    map.on("error", (e) => { /* tile errors are non-fatal; land + data still render */ void e; });

    return () => { clearTimeout(fallbackTimer); map.remove(); mapRef.current = null; readyRef.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── load + merge data, add sources/layers ──────────────────────────────────
  async function addData(m: MLMap) {
    const meta = useStore.getState().meta!;
    const countryByCode = new Map<string, CountryRow>(meta.countries.map((c) => [c.code, c]));
    const areaById = new Map<string, AdminAreaRow>(meta.adminAreas.map((a) => [a.id, a]));

    // admin2 is loaded at startup for the municipality LINE layer; its vulnerability
    // FILL stays lazy (hidden until toggled). (REVISION §D.4)
    const [admin0, admin1, admin2, sites, tracks] = await Promise.all([
      fetch("/geo/admin0.geojson").then((r) => r.json()),
      fetch("/geo/admin1.geojson").then((r) => r.json()).catch(() => null),
      fetch("/geo/admin2.geojson").then((r) => r.json()).catch(() => null),
      fetch("/api/sites.geojson").then((r) => r.json()),
      fetch("/geo/tracks.geojson").then((r) => r.json()).catch(() => null),
    ]);

    // merge country metrics into admin0, normalizing population + early-action to 0..1.
    const pops = meta.countries.map((c) => c.population ?? 0).filter((v) => v > 0);
    const maxLogPop = Math.log10(Math.max(10, ...pops));
    const eas = meta.countries.map((c) => c.early_action_chf ?? 0).filter((v) => v > 0);
    const maxEa = Math.max(1, ...eas);
    for (const f of admin0.features) {
      const iso = f.properties?.ADM0_A3 ?? f.properties?.adm0_a3;
      const c = countryByCode.get(iso);
      f.properties = f.properties || {};
      f.properties.iso = iso;
      if (c) {
        f.properties.name = c.name; f.properties.tier = c.tier; f.properties.risk = c.risk_index ?? -1;
        f.properties.body = c.regional_body ?? "";
        f.properties.pop_n = c.population ? Math.log10(c.population) / maxLogPop : -1;
        f.properties.ea_n = c.early_action_chf ? c.early_action_chf / maxEa : -1;
        f.properties.inPact = 1;
      } else { f.properties.inPact = 0; f.properties.pop_n = -1; f.properties.ea_n = -1; f.properties.risk = -1; f.properties.tier = ""; f.properties.body = ""; }
    }

    m.addSource("admin0", { type: "geojson", data: admin0 });
    m.addLayer({ id: "admin0-fill", type: "fill", source: "admin0",
      paint: { "fill-color": LAND, "fill-opacity": ["case", ["==", ["get", "inPact"], 1], 0.85, 0.5] } });
    m.addLayer({ id: "admin0-line", type: "line", source: "admin0",
      paint: { "line-color": "#5B626C", "line-width": 0.6 } });
    // Pact: regional-body outline (CDEMA / CEPREDENAC / both).
    m.addLayer({ id: "regional-body", type: "line", source: "admin0",
      filter: ["!=", ["get", "body"], ""],
      paint: { "line-width": 2.2, "line-color": ["match", ["get", "body"],
        "CDEMA", "#2CC9E0", "CEPREDENAC", "#F06AAE", "CDEMA+CEPREDENAC", "#8B5CF6", "#5B626C"] } });

    // admin-2: load the geometry at startup so the municipality LINE layer renders at
    // every zoom; merge vulnerability now so the (lazy, hidden) choropleth fill is ready.
    if (admin2) {
      for (const f of admin2.features) {
        const a = areaById.get(f.properties?._id);
        f.properties = f.properties || {}; // GeoJSON allows null properties (match admin0)
        f.properties.vuln = a?.vulnerability ?? -1;
        f.properties.pop = a?.population ?? -1;
      }
      m.addSource("admin2", { type: "geojson", data: admin2 });
      (m as any)._admin2Loaded = true;
    } else {
      m.addSource("admin2", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    }
    // admin-2 vulnerability choropleth (toggle; hidden by default).
    m.addLayer({ id: "admin2-fill", type: "fill", source: "admin2", layout: { visibility: "none" },
      paint: { "fill-color": ["case", ["<", ["get", "vuln"], 0], LAND,
        ["interpolate", ["linear"], ["get", "vuln"], 0, ramp(0.1), 0.5, ramp(0.5), 1, ramp(1)]], "fill-opacity": 0.6 } });
    // Municipality outlines (light gray), under the state lines and every data layer.
    m.addLayer({ id: "admin2-line", type: "line", source: "admin2",
      paint: { "line-color": "#9AA3AE", "line-width": 0.5 } });

    // State outlines (darker), on top of municipalities, at every zoom. Replaces the
    // near-invisible old admin1-line.
    if (admin1) { m.addSource("admin1", { type: "geojson", data: admin1 });
      m.addLayer({ id: "admin1-line", type: "line", source: "admin1",
        paint: { "line-color": "#5B626C", "line-width": 1 } }); }

    // hazard: historical tracks
    if (tracks) { m.addSource("tracks", { type: "geojson", data: tracks });
      m.addLayer({ id: "tracks-line", type: "line", source: "tracks",
        paint: { "line-color": "rgba(17,24,39,0.45)", "line-width": 1.4, "line-dasharray": [2, 2], "line-opacity": 0.9 } });
      m.addLayer({ id: "tracks-label", type: "symbol", source: "tracks",
        layout: { "symbol-placement": "line", "text-font": GLYPH_FONT, "text-field": ["concat", ["get", "name"], " ", ["get", "year"]], "text-size": 11 },
        paint: { "text-color": "#111827", "text-halo-color": "rgba(255,255,255,.9)", "text-halo-width": 1.3 } }); }

    // current area-summary shape (drawn polygon or historical-track buffer)
    m.addSource("summary-area", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    m.addLayer({ id: "summary-fill", type: "fill", source: "summary-area", paint: { "fill-color": "#ffffff", "fill-opacity": 0.1 } });
    m.addLayer({ id: "summary-line", type: "line", source: "summary-area", paint: { "line-color": "rgba(255,255,255,0.7)", "line-width": 1.5, "line-dasharray": [2, 1] } });

    // sites (clustered)
    // Loosen clustering so single entities appear from ~zoom 5 (REVISION §D.1).
    m.addSource("sites", { type: "geojson", data: sites, cluster: true, clusterRadius: 32, clusterMaxZoom: 4 });
    m.addLayer({ id: "clusters", type: "circle", source: "sites", filter: ["has", "point_count"],
      paint: { "circle-color": "rgba(28,31,36,.85)", "circle-stroke-color": "rgba(255,255,255,.35)", "circle-stroke-width": 1,
        "circle-radius": ["step", ["get", "point_count"], 14, 50, 18, 500, 24, 2000, 30] } });
    m.addLayer({ id: "cluster-count", type: "symbol", source: "sites", filter: ["has", "point_count"],
      layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": GLYPH_FONT, "text-size": 12 }, paint: { "text-color": "#EEF1F4" } });
    m.addLayer({ id: "sites-pt", type: "circle", source: "sites", filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 3, 10, 6],
        "circle-color": ["match", ["get", "actor"], "GOV", ACTOR_COLOR.GOV, "NGO", ACTOR_COLOR.NGO, "COMPANY", ACTOR_COLOR.COMPANY, css("--ai") || "#8B5CF6"],
        // Dark stroke for contrast on the light map; red ring for in-impact-zone sites.
        "circle-stroke-color": ["case", ["==", ["get", "inImpactZone"], true], "#D8322E", "rgba(17,24,39,.85)"],
        "circle-stroke-width": ["case", ["==", ["get", "inImpactZone"], true], 1.6, 1.2],
      } });

    // ── Action-mode overlays (hidden until Action/Review) ─────────────────────
    const empty = { type: "FeatureCollection", features: [] } as any;
    // Forecast cone: white 13% fill + white edge, widening toward the future (R36).
    m.addSource("act-cone", { type: "geojson", data: empty });
    m.addLayer({ id: "act-cone", type: "fill", source: "act-cone", layout: { visibility: "none" }, paint: { "fill-color": "#ffffff", "fill-opacity": 0.13 } });
    m.addLayer({ id: "act-cone-edge", type: "line", source: "act-cone", layout: { visibility: "none" }, paint: { "line-color": "rgba(255,255,255,0.7)", "line-width": 1.6 } });
    m.addSource("act-track-past", { type: "geojson", data: empty });
    m.addLayer({ id: "act-track-past", type: "line", source: "act-track-past", layout: { visibility: "none" },
      paint: { "line-color": "#ffffff", "line-opacity": 0.45, "line-width": 2, "line-dasharray": [1, 1.5] } });
    m.addSource("act-track", { type: "geojson", data: empty });
    m.addLayer({ id: "act-track-line", type: "line", source: "act-track", layout: { visibility: "none" },
      paint: { "line-color": "#ffffff", "line-width": 2.5 } });
    // AI impact: violet municipality polygons in four steps + a thin outline (R28).
    m.addSource("act-impact", { type: "geojson", data: empty });
    m.addLayer({ id: "act-impact", type: "fill", source: "act-impact", layout: { visibility: "none" }, paint: { "fill-color": IMPACT_FILL } });
    m.addLayer({ id: "act-impact-edge", type: "line", source: "act-impact", layout: { visibility: "none" }, paint: { "line-color": IMPACT_EDGE, "line-width": 0.8 } });
    m.addSource("act-shelters", { type: "geojson", data: empty });
    m.addLayer({ id: "act-shelters", type: "circle", source: "act-shelters", layout: { visibility: "none" },
      paint: {
        "circle-radius": 7,
        "circle-color": ["interpolate", ["linear"], ["get", "coverage"], 0, "#F0524D", 0.5, "#F2A93B", 1, "#34C77B"],
        "circle-stroke-color": "rgba(0,0,0,.5)", "circle-stroke-width": 1.5,
      } });
    m.addSource("act-ship", { type: "geojson", data: empty });
    m.addLayer({ id: "act-ship", type: "circle", source: "act-ship", layout: { visibility: "none" },
      paint: {
        "circle-radius": 5,
        "circle-color": ["match", ["get", "actor"], "GOV", ACTOR_COLOR.GOV, "NGO", ACTOR_COLOR.NGO, "COMPANY", ACTOR_COLOR.COMPANY, "#111827"],
        "circle-stroke-color": "#ffffff", "circle-stroke-width": 2,
      } });
    // NGO zone outlines (Scenario mode): thin dashed ink hull + label.
    m.addSource("act-zone", { type: "geojson", data: empty });
    m.addLayer({ id: "act-zone-line", type: "line", source: "act-zone", layout: { visibility: "none" }, paint: { "line-color": "#111827", "line-width": 1.1, "line-dasharray": [2, 2], "line-opacity": 0.5 } });
    m.addSource("act-zone-label", { type: "geojson", data: empty });
    m.addLayer({ id: "act-zone-label", type: "symbol", source: "act-zone-label", layout: { visibility: "none", "text-field": ["get", "label"], "text-font": GLYPH_FONT, "text-size": 11 }, paint: { "text-color": "#111827", "text-halo-color": "rgba(255,255,255,.9)", "text-halo-width": 1.3 } });
    // Current storm position on the light map: dark dot with a white ring.
    m.addSource("act-storm", { type: "geojson", data: empty });
    m.addLayer({ id: "act-storm-glow", type: "circle", source: "act-storm", layout: { visibility: "none" },
      paint: { "circle-radius": 16, "circle-color": "rgba(17,24,39,0.10)", "circle-blur": 1 } });
    m.addLayer({ id: "act-storm", type: "circle", source: "act-storm", layout: { visibility: "none" },
      paint: { "circle-radius": 7, "circle-color": "#111827", "circle-stroke-color": "#ffffff", "circle-stroke-width": 3 } });

    // store admin2 features for lazy toggle
    (m as any)._areaById = areaById;
    // Guerrero admin-2 polygons for the Scenario AI-impact shading (R28)
    loadImpactAdmin2().then((a2) => { (m as any)._impactA2 = a2; }).catch(() => {});
  }

  // explore-only layers toggled off during Action/Review
  const EXPLORE_LAYERS = ["clusters", "cluster-count", "sites-pt", "regional-body", "admin2-fill"];
  const ACTION_LAYERS = ["act-cone", "act-cone-edge", "act-track-past", "act-track-line", "act-impact", "act-impact-edge", "act-shelters", "act-ship", "act-storm-glow", "act-storm", "act-zone-line", "act-zone-label"];
  function stormAtH(track: { lon: number; lat: number; h: number }[], h: number): [number, number] {
    if (h <= track[0].h) return [track[0].lon, track[0].lat];
    if (h >= track[track.length - 1].h) return [track[track.length - 1].lon, track[track.length - 1].lat];
    for (let i = 0; i < track.length - 1; i++) {
      const a = track[i], b = track[i + 1];
      if (h >= a.h && h <= b.h) { const f = (h - a.h) / (b.h - a.h); return [a.lon + (b.lon - a.lon) * f, a.lat + (b.lat - a.lat) * f]; }
    }
    return [track[track.length - 1].lon, track[track.length - 1].lat];
  }

  // lazy-load admin-2 geometry the first time it's shown
  async function ensureAdmin2(m: MLMap) {
    const src = m.getSource("admin2") as GeoJSONSource;
    if ((m as any)._admin2Loaded) return;
    (m as any)._admin2Loaded = true;
    const fc = await fetch("/geo/admin2.geojson").then((r) => r.json());
    const areaById: Map<string, AdminAreaRow> = (m as any)._areaById;
    for (const f of fc.features) {
      const a = areaById.get(f.properties?._id);
      f.properties.vuln = a?.vulnerability ?? -1;
      f.properties.pop = a?.population ?? -1;
    }
    src.setData(fc);
  }

  // ── interactions ────────────────────────────────────────────────────────────
  function wireInteractions(m: MLMap) {
    const sel = () => useStore.getState().select;

    m.on("click", "clusters", (e) => {
      if (drawRef.current.on) return;
      const f = m.queryRenderedFeatures(e.point, { layers: ["clusters"] })[0];
      const id = f.properties!.cluster_id;
      (m.getSource("sites") as GeoJSONSource).getClusterExpansionZoom(id).then((z) => {
        m.easeTo({ center: (f.geometry as any).coordinates, zoom: z });
      });
    });

    m.on("mouseenter", "sites-pt", (e) => {
      m.getCanvas().style.cursor = "pointer";
      const f = e.features![0]; const p = f.properties as any;
      const num = p.capacityPeople ? `${(+p.capacityPeople).toLocaleString()} people` : p.capacityPallets ? `${p.capacityPallets} pallets` : p.owner;
      // §8.5b verification badge (one vocabulary): a confirmed real site vs a
      // pre-season self-reported estimate.
      const level = p.real ? "Confirmed" : "Estimated";
      const cls = p.real ? "status-ok" : "status-fallback";
      // Seeded platform sites read "Shared by <owner> before the season" (REVISION §C).
      const src = String(p.sourceTag ?? "").startsWith("Delta-26 seed") ? `Shared by ${p.owner} before the season` : p.sourceTag;
      popupRef.current!.setLngLat((f.geometry as any).coordinates)
        .setHTML(`<strong>${p.name}</strong><br>${p.owner !== "—" ? p.owner + " · " : ""}${num}<br><span class="${cls}">${level}</span>${src ? ` · <span style="color:var(--muted)">${src}</span>` : ""}`).addTo(m);
    });
    m.on("mouseleave", "sites-pt", () => { m.getCanvas().style.cursor = ""; popupRef.current!.remove(); });

    // §9.1 AI-layer impact bubble: show the affected estimate, or "n/a" (Q4).
    m.on("mouseenter", "act-impact", (e) => {
      m.getCanvas().style.cursor = "pointer";
      const p = e.features![0].properties as any;
      const people = p.popMissing ? "n/a (population not fetched)" : `${(+p.affected).toLocaleString()} people affected`;
      popupRef.current!.setLngLat(e.lngLat)
        .setHTML(`<strong>${p.name}</strong><br><span class="ai-tag">AI layer</span> ${p.band} · ${people}`).addTo(m);
    });
    m.on("mouseleave", "act-impact", () => { m.getCanvas().style.cursor = ""; popupRef.current!.remove(); });
    m.on("click", "sites-pt", (e) => { if (drawRef.current.on) return; sel()({ type: "site", id: e.features![0].properties!.id }); });

    m.on("click", "admin0-fill", (e) => {
      if (drawRef.current.on) return;
      const iso = e.features![0].properties!.iso as string;
      const inPact = e.features![0].properties!.inPact;
      if (!inPact) return;
      if (e.originalEvent.shiftKey) useStore.getState().toggleSummaryCountry(iso);
      else sel()({ type: "country", code: iso });
    });
    m.on("mouseenter", "admin0-fill", () => { if (!drawRef.current.on) m.getCanvas().style.cursor = "pointer"; });
    m.on("mouseleave", "admin0-fill", () => { m.getCanvas().style.cursor = ""; });

    // polygon draw for area summary
    m.on("click", (e) => {
      if (!drawRef.current.on) return;
      drawRef.current.pts.push([e.lngLat.lng, e.lngLat.lat]);
      updateDraw(m);
    });
    m.on("dblclick", (e) => {
      if (!drawRef.current.on) return;
      e.preventDefault();
      finishDraw(m);
    });

    m.on("moveend", () => {
      const c = m.getCenter();
      useStore.getState().setView({ lng: c.lng, lat: c.lat, zoom: m.getZoom() });
    });
  }

  function updateDraw(m: MLMap) {
    const pts = drawRef.current.pts;
    const data: GeoJSON.Feature = { type: "Feature", properties: {},
      geometry: pts.length >= 3 ? { type: "Polygon", coordinates: [[...pts, pts[0]]] } : { type: "LineString", coordinates: pts } as any };
    (m.getSource("draw") as GeoJSONSource).setData(data);
  }
  function finishDraw(m: MLMap) {
    const pts = drawRef.current.pts;
    if (pts.length >= 3) useStore.getState().setSummaryPolygon({ type: "Polygon", coordinates: [[...pts, pts[0]]] });
    drawRef.current = { on: false, pts: [] };
    (m.getSource("draw") as GeoJSONSource)?.setData({ type: "FeatureCollection", features: [] });
    m.getCanvas().style.cursor = "";
  }

  // ── reactive styling from the store ─────────────────────────────────────────
  function applyAll(m: MLMap) {
    const s = useStore.getState();
    const isMember = s.tier !== "PUBLIC";
    // site visibility by owner group
    const kinds = enabledKinds(s.layerOn);
    m.setFilter("sites-pt", ["all", ["!", ["has", "point_count"]], ["in", ["get", "kind"], ["literal", kinds]]]);
    // hazard
    const hz = s.layerOn["layer-hazard"] ? "visible" : "none";
    for (const id of ["tracks-line", "tracks-label"]) if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", hz);
    // Pact: regional-body outline is hidden when Pact is off OR tier < Member (fix 5).
    const pactOn = s.layerOn["layer-coordination"] && isMember;
    if (m.getLayer("regional-body")) m.setLayoutProperty("regional-body", "visibility", pactOn ? "visible" : "none");
    // choropleth — member-only metrics fall back to flat land at Public tier
    const cb = (s.colorBy === "tier" || s.colorBy === "early_action") && !isMember ? "none" : s.colorBy;
    m.setPaintProperty("admin0-fill", "fill-color", fillExpr(cb));
    // admin2
    if (m.getLayer("admin2-fill")) m.setLayoutProperty("admin2-fill", "visibility", s.showAdmin2 ? "visible" : "none");
  }

  const layerOn = useStore((s) => s.layerOn);
  const colorBy = useStore((s) => s.colorBy);
  const tier = useStore((s) => s.tier);
  const showAdmin2 = useStore((s) => s.showAdmin2);
  const selection = useStore((s) => s.selection);
  const summaryCountries = useStore((s) => s.summaryCountries);
  const summaryPolygon = useStore((s) => s.summaryPolygon);

  // render + fit the current summary shape
  useEffect(() => {
    const m = mapRef.current; if (!m || !readyRef.current || !m.getSource("summary-area")) return;
    const src = m.getSource("summary-area") as GeoJSONSource;
    if (!summaryPolygon) { src.setData({ type: "FeatureCollection", features: [] }); return; }
    src.setData({ type: "Feature", properties: {}, geometry: summaryPolygon as any });
    let minX = 180, minY = 90, maxX = -180, maxY = -90;
    const polys = summaryPolygon.type === "Polygon" ? [summaryPolygon.coordinates] : summaryPolygon.coordinates;
    for (const poly of polys) for (const ring of poly) for (const [x, y] of ring) {
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    m.fitBounds([[minX, minY], [maxX, maxY]], { padding: 60, maxZoom: 7 });
  }, [summaryPolygon]);

  useEffect(() => { const m = mapRef.current; if (m && readyRef.current) applyAll(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layerOn, colorBy, tier]);

  useEffect(() => {
    const m = mapRef.current; if (!m || !readyRef.current) return;
    if (showAdmin2) ensureAdmin2(m).then(() => applyAll(m)); else applyAll(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAdmin2]);

  // highlight selected country + fly
  useEffect(() => {
    const m = mapRef.current; if (!m || !readyRef.current) return;
    const code = selection?.type === "country" ? selection.code : null;
    m.setPaintProperty("admin0-fill", "fill-opacity",
      ["case", ["==", ["get", "iso"], code ?? "∅"], 1, ["case", ["==", ["get", "inPact"], 1], 0.85, 0.5]]);
    if (selection?.type === "country") {
      const meta = useStore.getState().meta!;
      const c = meta.countries.find((x) => x.code === selection.code);
      if (c) m.flyTo({ center: [c.eoc_lon, c.eoc_lat], zoom: Math.max(5.2, m.getZoom()) });
    }
    if (selection?.type === "site") {
      const id = selection.id;
      sitesOnce().then((fc) => {
        const feat = fc.features.find((f) => (f.properties as any).id === id);
        if (feat) m.flyTo({ center: (feat.geometry as any).coordinates, zoom: Math.max(9, m.getZoom()) });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection]);

  // ── Action/Review overlay: toggle layers + push the current frame ──────────
  const mode = useStore((s) => s.mode);
  const timeline = useStore((s) => s.timeline);
  const frameIdx = useStore((s) => s.frameIdx);
  const aiLayerOn = useStore((s) => s.aiLayerOn);
  useEffect(() => {
    const m = mapRef.current; if (!m || !readyRef.current) return;
    const vis = (id: string, v: boolean) => { if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", v ? "visible" : "none"); };
    const action = mode !== "explore";
    if (!action) {
      for (const id of ACTION_LAYERS) vis(id, false);
      for (const id of ["clusters", "cluster-count", "sites-pt"]) vis(id, true);
      applyAll(m);
      return;
    }
    for (const id of ["clusters", "cluster-count", "sites-pt", "regional-body", "admin2-fill", "tracks-line", "tracks-label"]) vis(id, false);
    for (const id of ACTION_LAYERS) vis(id, true);
    vis("act-impact", aiLayerOn); vis("act-impact-edge", aiLayerOn);
    if (!timeline) return;
    const f = timeline.frames[Math.min(frameIdx, timeline.frames.length - 1)];
    const S = (id: string, data: any) => (m.getSource(id) as GeoJSONSource)?.setData(data);
    // past track dotted (up to now), future track solid (now → ahead), cone forward (R36)
    const nowPos = stormAtH(timeline.track, f.hMinus);
    const past = timeline.track.filter((p) => p.h <= f.hMinus).map((p) => [p.lon, p.lat]).concat([nowPos]);
    const ahead = [nowPos, ...timeline.track.filter((p) => p.h > f.hMinus).map((p) => [p.lon, p.lat] as [number, number])];
    S("act-track-past", { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: past } });
    S("act-track", { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: ahead } });
    S("act-cone", coneFC(timeline.track as any, f.hMinus));
    S("act-storm", { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: nowPos } });
    S("act-impact", impactPolygons((m as any)._impactA2 ?? {}, f.impact));
    S("act-shelters", { type: "FeatureCollection", features: f.shelters.map((s) => ({ type: "Feature", properties: { coverage: s.coverage, name: s.name }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } })) });
    S("act-ship", { type: "FeatureCollection", features: f.shipments.map((s) => ({ type: "Feature", properties: { actor: s.actor }, geometry: { type: "Point", coordinates: s.pos } })) });
    // NGO zone outlines (loaded once from the scenario; static per run)
    if (!(m as any)._zonesLoaded) {
      (m as any)._zonesLoaded = true;
      fetchScenario("delta26").then((scn: any) => {
        const zf = zoneFeatures(scn);
        (m.getSource("act-zone") as GeoJSONSource)?.setData(zf.polys);
        (m.getSource("act-zone-label") as GeoJSONSource)?.setData(zf.labels);
      }).catch(() => {});
    }
    // on first entry, frame the Guerrero theater
    if ((m as any)._actFramed !== timeline.scenario) { (m as any)._actFramed = timeline.scenario; m.fitBounds([[-101.8, 16.5], [-98.9, 17.9]], { padding: 80, maxZoom: 8, duration: 600 }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, timeline, frameIdx, aiLayerOn]);

  // outline shift-click summary countries
  useEffect(() => {
    const m = mapRef.current; if (!m || !readyRef.current || !m.getLayer("admin0-line")) return;
    m.setPaintProperty("admin0-line", "line-color",
      summaryCountries.length ? ["case", ["in", ["get", "iso"], ["literal", summaryCountries]], "#EAB308", "#334155"] : "#334155");
    m.setPaintProperty("admin0-line", "line-width",
      summaryCountries.length ? ["case", ["in", ["get", "iso"], ["literal", summaryCountries]], 2.4, 0.6] : 0.6);
  }, [summaryCountries]);

  // expose a draw-start hook on window for the toolbar button
  useEffect(() => {
    (window as any).__startDraw = () => {
      const m = mapRef.current; if (!m) return;
      if (!m.getSource("draw")) {
        m.addSource("draw", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "draw-fill", type: "fill", source: "draw", paint: { "fill-color": "#EAB308", "fill-opacity": 0.15 } });
        m.addLayer({ id: "draw-line", type: "line", source: "draw", paint: { "line-color": "#EAB308", "line-width": 1.5 } });
      }
      drawRef.current = { on: true, pts: [] };
      m.getCanvas().style.cursor = "crosshair";
    };
  }, []);

  return <div id="map" ref={containerRef} />;
}
