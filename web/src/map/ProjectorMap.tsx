// §10.1 projector map (left 1,280 px). Driven by the LIVE game frame from the
// Control room (socket), not the client reference timeline: it shows the real
// team-run state — storm track + cone + wind circle, AI-layer impact shading,
// sites with coverage fill bars, trucks moving along the roads, and road status.
// Self-contained MapLibre (same OpenFreeMap-dark + offline fallback as MapView)
// so the projector route doesn't depend on the Explore baseline store.
import { useEffect, useRef, useState } from "react";
import maplibregl, { Map as MLMap, GeoJSONSource, StyleSpecification } from "maplibre-gl";
import { fetchScenario } from "../api";
import { restyleBasemap } from "./basemap";
import { loadImpactAdmin2, impactPolygons, IMPACT_FILL, IMPACT_EDGE } from "./impact";
import { coneFC } from "./cone";
import { zoneFeatures } from "./zones";

const OPENFREEMAP = "https://tiles.openfreemap.org/styles/positron"; // light map (R42)
const ACTOR_COLOR: Record<string, string> = { GOV: "#475569", NGO: "#0E9FB8", COMPANY: "#D6368E", CONTROL: "#8B5CF6" };
// SIAT stage colors for the coast alert strip (drawn in the current stage color).
const STAGE_HEX: Record<string, string> = { BLUE: "#2F6FEB", GREEN: "#1FA35B", YELLOW: "#E7B416", ORANGE: "#EA6A12", RED: "#D8322E", AFTER: "#8C96A3" };
// Guerrero coast line (static) for the coast alert strip.
const COAST: number[][] = [[-101.55, 17.64], [-101.2, 17.42], [-100.75, 17.2], [-100.4, 17.07], [-100.1, 16.95], [-99.9, 16.84], [-99.6, 16.73], [-99.4, 16.65], [-99.1, 16.6], [-98.82, 16.58]];
const LAND = "#F2F1EC"; // --ground (light); offline-fallback background matches Explore
function localStyle(): StyleSpecification {
  return { version: 8, glyphs: "/fonts/{fontstack}/{range}.pbf", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": LAND } }] };
}

// Fictional clock (H0 = landfall = Day 4, 10:00); Saffir–Simpson label from knots.
const dayTime = (h: number) => { const t = Math.round(h) + 76 + 6; return `Day ${Math.floor(t / 24) + 1}, ${String(((t % 24) + 24) % 24).padStart(2, "0")}:00`; };
const catLabel = (kt: number) => (kt < 34 ? "TD" : kt < 64 ? "TS" : kt < 83 ? "1" : kt < 96 ? "2" : kt < 113 ? "3" : kt < 137 ? "4" : "5");

// Scenario geometry the projector needs (static; fetched once).
interface ScnGeo {
  track: { h: number; lat: number; lon: number; rTS: number; cone: number; kt: number }[];
  nodes: Record<string, [number, number]>;
  roads: { id: string; nodes: string[] }[];
  sites: { id: string; name: string; actor: string; kind: string; lat: number; lon: number; inImpactZone: boolean }[];
  zones: any[];
  roles: any[];
}

const KM = 1 / 111; // deg per km (lat); lon scaled by cos(lat)
function trackAt(track: ScnGeo["track"], h: number): { lon: number; lat: number; rTS: number } {
  if (h <= track[0].h) return track[0];
  if (h >= track[track.length - 1].h) return track[track.length - 1];
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i], b = track[i + 1];
    if (h >= a.h && h <= b.h) { const f = (h - a.h) / (b.h - a.h); return { lon: a.lon + (b.lon - a.lon) * f, lat: a.lat + (b.lat - a.lat) * f, rTS: a.rTS + (b.rTS - a.rTS) * f }; }
  }
  return track[track.length - 1];
}
function circle(lon: number, lat: number, km: number): number[][] {
  const pts: number[][] = []; const latK = KM, lonK = KM / Math.max(0.2, Math.cos(lat * Math.PI / 180));
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * 2 * Math.PI; pts.push([lon + Math.cos(a) * km * lonK, lat + Math.sin(a) * km * latK]); }
  return pts;
}
// Forecast cone now comes from the shared ./cone helper (R36).

export function ProjectorMap({ frame, layers, issues }: { frame: any; layers: Record<string, boolean>; issues?: any[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const readyRef = useRef(false);
  const geoRef = useRef<ScnGeo | null>(null);
  const a2Ref = useRef<Record<string, any>>({});
  const adminRef = useRef<{ a1: any; a2: any }>({ a1: null, a2: null });
  const [, force] = useState(0);

  useEffect(() => {
    let fellBack = false;
    // Framing matches projector-mockup (1920×1080): cone, current position, and
    // coast strip sit in the open middle, clear of the rail and timeline (R29).
    const make = (style: string | StyleSpecification) => new maplibregl.Map({
      container: ref.current!, style, center: [-100.25, 15.95], zoom: 6.75, attributionControl: { compact: true }, interactive: true,
    });
    let map = make(OPENFREEMAP); mapRef.current = map;
    const onLoad = async (m: MLMap) => {
      restyleBasemap(m);
      try { geoRef.current = normalize(await fetchScenario("delta26")); } catch (e) { console.error("proj scenario", e); }
      try { a2Ref.current = await loadImpactAdmin2(); } catch { /* impact shading falls back to empty */ }
      try {
        const [a1, a2] = await Promise.all([
          fetch("/geo/admin1.geojson").then((r) => r.json()).catch(() => null),
          fetch("/geo/admin2.geojson").then((r) => r.json()).catch(() => null),
        ]);
        adminRef.current = { a1, a2 };
      } catch { /* outlines fall back to the basemap boundaries */ }
      addAdminLines(m); addLayers(m); addTrackMarkers(m); readyRef.current = true; update(m); force((n) => n + 1);
      (window as any).__projmap = m; (window as any).__projmapReady = true;
    };
    const timer = setTimeout(() => {
      if (!fellBack && !map.isStyleLoaded()) { fellBack = true; map.remove(); map = make(localStyle()); mapRef.current = map; map.on("load", () => onLoad(map)); }
    }, 6000);
    map.on("load", () => { clearTimeout(timer); onLoad(map); });
    map.on("error", () => {});
    return () => { clearTimeout(timer); map.remove(); mapRef.current = null; readyRef.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // push the live frame whenever it (or the layer toggles) change
  useEffect(() => { const m = mapRef.current; if (m && readyRef.current) update(m); });

  // State + municipality outlines (REVISION §D.4), added first so they sit under every
  // data layer: municipalities light gray (0.5 px), states darker (1 px), every zoom.
  function addAdminLines(m: MLMap) {
    const { a1, a2 } = adminRef.current;
    if (a2) {
      m.addSource("admin2-line", { type: "geojson", data: a2 });
      m.addLayer({ id: "admin2-line", type: "line", source: "admin2-line", paint: { "line-color": "#9AA3AE", "line-width": 0.5 } });
    }
    if (a1) {
      m.addSource("admin1-line", { type: "geojson", data: a1 });
      m.addLayer({ id: "admin1-line", type: "line", source: "admin1-line", paint: { "line-color": "#5B626C", "line-width": 1 } });
    }
  }

  function addLayers(m: MLMap) {
    const empty = { type: "FeatureCollection", features: [] } as any;
    for (const id of ["cone", "track", "tscircle", "roads", "impact", "shelters", "shipments", "sites", "storm", "issueflags", "coast", "zonebuf", "zonelabel"]) m.addSource(id, { type: "geojson", data: empty });
    // NGO zone outlines: thin dashed ink hull around each zone's shelters, labeled.
    m.addLayer({ id: "zone-outline", type: "line", source: "zonebuf", paint: { "line-color": "#111827", "line-width": 1.1, "line-dasharray": [2, 2], "line-opacity": 0.5 } });
    m.addLayer({ id: "zone-label", type: "symbol", source: "zonelabel", layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 12 }, paint: { "text-color": "#111827", "text-halo-color": "rgba(255,255,255,.9)", "text-halo-width": 1.4 } });
    // Coast alert strip in the current stage color, with a soft glow underneath.
    m.addLayer({ id: "coast-glow", type: "line", source: "coast", layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#EA6A12", "line-width": 22, "line-blur": 14, "line-opacity": 0.45 } });
    m.addLayer({ id: "coast", type: "line", source: "coast", layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#EA6A12", "line-width": 7 } });
    // Storm graphics are gray/dark on the light map (never compete with the stage
    // color): gray cone (no edge), dark dotted track, dark dashed TS-force ring. AI
    // impact is gray steps; shelters white with a dark ring; trucks dark markers (R42).
    m.addLayer({ id: "cone", type: "fill", source: "cone", paint: { "fill-color": "rgba(107,114,128,0.30)" } });
    m.addLayer({ id: "cone-edge", type: "line", source: "cone", paint: { "line-color": "rgba(107,114,128,0)", "line-width": 0 } });
    m.addLayer({ id: "roads", type: "line", source: "roads", paint: {
      "line-width": 3, "line-color": ["match", ["get", "status"], "blocked", "#B91C1C", "slow", "#B45309", "rgba(17,24,39,0.22)"],
      "line-dasharray": ["case", ["==", ["get", "status"], "slow"], ["literal", [2, 1.5]], ["literal", [1, 0]]] } });
    m.addLayer({ id: "tscircle", type: "line", source: "tscircle", paint: { "line-color": "rgba(17,24,39,0.5)", "line-width": 1.4, "line-dasharray": [2, 2] } });
    m.addLayer({ id: "track", type: "line", source: "track", layout: { "line-cap": "round" }, paint: { "line-color": "#111827", "line-width": 3.5, "line-dasharray": [0, 2.2] } });
    // AI impact: each affected municipality shaded as a real admin-2 polygon in one
    // of four gray steps with a thin gray outline (darker = higher). Inserted below the
    // storm graphics (before "cone") so the gray cone and dark track stay crisp.
    m.addLayer({ id: "impact", type: "fill", source: "impact", paint: { "fill-color": IMPACT_FILL } }, "cone");
    m.addLayer({ id: "impact-edge", type: "line", source: "impact", paint: { "line-color": IMPACT_EDGE, "line-width": 0.8 } }, "cone");
    m.addLayer({ id: "sites", type: "circle", source: "sites", paint: {
      "circle-radius": 5, "circle-color": ["match", ["get", "actor"], "GOV", ACTOR_COLOR.GOV, "NGO", ACTOR_COLOR.NGO, "COMPANY", ACTOR_COLOR.COMPANY, "#8B5CF6"],
      // Dark stroke for contrast on the light map; red ring for in-impact-zone sites.
      "circle-stroke-color": ["case", ["==", ["get", "inImpactZone"], true], "#D8322E", "rgba(17,24,39,.85)"],
      "circle-stroke-width": ["case", ["==", ["get", "inImpactZone"], true], 1.6, 1.2] } });
    // shelters: a coverage "fill bar" — outer dark ring = need, inner dot = coverage color
    m.addLayer({ id: "shelters-ring", type: "circle", source: "shelters", paint: { "circle-radius": 11, "circle-color": "rgba(255,255,255,0)", "circle-stroke-color": "#111827", "circle-stroke-width": 2 } });
    m.addLayer({ id: "shelters", type: "circle", source: "shelters", paint: {
      "circle-radius": ["interpolate", ["linear"], ["get", "coverage"], 0, 3, 1, 10],
      "circle-color": ["interpolate", ["linear"], ["get", "coverage"], 0, "#B91C1C", 0.5, "#B45309", 1, "#047857"] } });
    m.addLayer({ id: "shipments", type: "circle", source: "shipments", paint: {
      "circle-radius": 6, "circle-color": "#111827",
      "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
    m.addLayer({ id: "storm-glow", type: "circle", source: "storm", paint: { "circle-radius": 14, "circle-color": "rgba(17,24,39,0.10)", "circle-blur": 1 } });
    m.addLayer({ id: "storm", type: "circle", source: "storm", paint: { "circle-radius": 8, "circle-color": "#111827", "circle-stroke-color": "#ffffff", "circle-stroke-width": 3 } });
    // §8.5a issue flags (map pins for open issues at a site) — amber "!" flags
    m.addLayer({ id: "issueflags", type: "circle", source: "issueflags", paint: {
      "circle-radius": ["match", ["get", "sev"], "high", 9, "med", 7, 5], "circle-color": "#F2A93B",
      "circle-stroke-color": "rgba(0,0,0,.5)", "circle-stroke-width": 2, "circle-opacity": 0.95 } });
    m.addLayer({ id: "issueflags-x", type: "symbol", source: "issueflags",
      layout: { "text-field": "!", "text-font": ["Noto Sans Regular"], "text-size": 14 }, paint: { "text-color": "#1B1D20" } });
  }

  // Numbered forecast track points with "Day 3, 22:00" labels; landfall labeled
  // "Landfall, Day 4, 10:00" (R29). Static, created once with the scenario geo.
  function addTrackMarkers(m: MLMap) {
    const g = geoRef.current; if (!g) return;
    for (const p of g.track) {
      if (p.h < -48) continue;
      const el = document.createElement("div"); el.className = "tp";
      const ts = p.kt < 64;
      el.innerHTML = `<div class="dot${ts ? " ts" : ""}">${catLabel(p.kt)}</div><div class="lab">${p.h === 0 ? "Landfall, " + dayTime(0) : dayTime(p.h)}</div>`;
      new maplibregl.Marker({ element: el, anchor: "left", offset: [10, 0] }).setLngLat([p.lon, p.lat]).addTo(m);
    }
  }

  function update(m: MLMap) {
    const g = geoRef.current; if (!g || !frame) return;
    const S = (id: string, data: any) => (m.getSource(id) as GeoJSONSource)?.setData(data);
    const vis = (id: string, on: boolean) => m.getLayer(id) && m.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    const fc = (feats: any[]) => ({ type: "FeatureCollection", features: feats });
    // storm track + cone + current position + TS-force circle
    const storm = trackAt(g.track, frame.hMinus);
    // coast alert strip: static line, recolored to the current stage
    const stageHex = STAGE_HEX[frame.color] ?? "#EA6A12";
    S("coast", fc([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: COAST } }]));
    m.setPaintProperty("coast", "line-color", stageHex);
    m.setPaintProperty("coast-glow", "line-color", stageHex);
    S("track", fc([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: g.track.map((p) => [p.lon, p.lat]) } }]));
    S("cone", coneFC(g.track, frame.hMinus));
    S("storm", fc([{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [storm.lon, storm.lat] } }]));
    S("tscircle", fc([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: circle(storm.lon, storm.lat, storm.rTS) } }]));
    // roads (live status)
    S("roads", fc(g.roads.map((r) => ({ type: "Feature", properties: { status: frame.roadStatus?.[r.id] ?? "open" }, geometry: { type: "LineString", coordinates: r.nodes.map((n) => g.nodes[n]).filter(Boolean) } }))));
    // sites by actor
    S("sites", fc(g.sites.map((s) => ({ type: "Feature", properties: { actor: s.actor, inImpactZone: s.inImpactZone }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } }))));
    // NGO zone outlines (static per scenario)
    const zf = zoneFeatures({ sites: g.sites, zones: g.zones, roles: g.roles });
    S("zonebuf", zf.polys); S("zonelabel", zf.labels);
    // AI-layer impact: municipality polygons shaded by band (R28)
    S("impact", impactPolygons(a2Ref.current, frame.impact));
    S("shelters", fc((frame.shelters ?? []).map((s: any) => ({ type: "Feature", properties: { coverage: s.coverage }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } }))));
    S("shipments", fc((frame.shipments ?? []).map((s: any) => ({ type: "Feature", properties: { actor: s.actor }, geometry: { type: "Point", coordinates: s.pos } }))));
    // issue flags at their site (open issues only); offset so overlapping flags fan out
    const siteById = new Map(g.sites.map((s) => [s.id, s]));
    const seen = new Map<string, number>();
    S("issueflags", fc((issues ?? []).filter((i) => i.status === "open" && i.site && siteById.has(i.site)).map((i) => {
      const s = siteById.get(i.site)!; const n = seen.get(i.site) ?? 0; seen.set(i.site, n + 1);
      return { type: "Feature", properties: { sev: i.severity, type: i.type }, geometry: { type: "Point", coordinates: [s.lon + 0.03 + n * 0.02, s.lat + 0.03] } };
    })));
    // corner-legend toggles
    const gov = layers.gov !== false, ngo = layers.ngo !== false, co = layers.companies !== false;
    vis("sites", gov || ngo || co);
    m.setFilter("sites", ["in", ["get", "actor"], ["literal", [gov ? "GOV" : "_", ngo ? "NGO" : "_", co ? "COMPANY" : "_"]]]);
    for (const id of ["track", "cone", "cone-edge", "tscircle", "storm-glow", "storm"]) vis(id, layers.forecast !== false);
    vis("impact", layers.impact !== false); vis("impact-edge", layers.impact !== false);
  }

  return <div className="proj-map" ref={ref} />;
}

function normalize(raw: any): ScnGeo {
  const nodes: Record<string, [number, number]> = {};
  for (const [k, v] of Object.entries(raw.nodes ?? {})) nodes[k] = v as [number, number];
  return {
    track: raw.forecast.track.map((p: any) => ({ h: p.h, lat: p.lat, lon: p.lon, rTS: p.rTS, cone: p.cone, kt: p.kt ?? 0 })),
    nodes,
    roads: raw.roads.map((r: any) => ({ id: r.id, nodes: r.nodes })),
    sites: raw.sites.map((s: any) => ({ id: s.id, name: s.name, actor: s.actor, kind: s.kind, lat: s.lat, lon: s.lon, inImpactZone: !!s.inImpactZone })),
    zones: raw.zones ?? [],
    roles: raw.roles ?? [],
  };
}
