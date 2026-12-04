// "Your view of the map" (Role Page Pattern item 8): a small live map with the role
// lens — this entity's own sites and shelters highlighted, everyone else dimmed. Same
// light positron style as Explore/the projector. Self-contained MapLibre; falls back
// to a bundled background offline.
import { useEffect, useRef } from "react";
import maplibregl, { Map as MLMap, GeoJSONSource, StyleSpecification } from "maplibre-gl";
import { restyleBasemap } from "../map/basemap";
import { ROLE_ACCENT } from "./RoleShell";
import { groupOf } from "@one-list/shared";
import { useGame } from "../game/gameStore";
import { zoneFeatures } from "../map/zones";

const OPENFREEMAP = "https://tiles.openfreemap.org/styles/positron";
const empty = { type: "FeatureCollection", features: [] } as any;
const fc = (features: any[]) => ({ type: "FeatureCollection", features });
function localStyle(): StyleSpecification {
  return { version: 8, glyphs: "/fonts/{fontstack}/{range}.pbf", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#F2F1EC" } }] };
}

export function RoleMiniMap({ seat }: { seat: string }) {
  const { snap } = useGame();
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const ready = useRef(false);
  const accent = ROLE_ACCENT[groupOf(seat) ?? "ngo"];

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    let m: MLMap;
    try { m = new maplibregl.Map({ container: ref.current, style: OPENFREEMAP, center: [-100.0, 17.2], zoom: 7.1, attributionControl: false, interactive: true }); }
    catch { m = new maplibregl.Map({ container: ref.current, style: localStyle(), center: [-100.0, 17.2], zoom: 7.1, attributionControl: false }); }
    mapRef.current = m;
    const fallback = setTimeout(() => { try { m.setStyle(localStyle()); } catch { /* */ } }, 6000);
    m.on("load", () => {
      clearTimeout(fallback);
      try { restyleBasemap(m); } catch { /* */ }
      for (const id of ["zone-fill", "others", "shelters-ring", "shelters", "mine", "zone-label"]) m.addSource(id, { type: "geojson", data: empty });
      // the player's zone (or all zones) outlined in thin dashed ink, labeled
      m.addLayer({ id: "zone-outline", type: "line", source: "zone-fill", paint: { "line-color": "#111827", "line-width": 1, "line-dasharray": [2, 2], "line-opacity": 0.55 } });
      m.addLayer({ id: "zone-label", type: "symbol", source: "zone-label", layout: { "text-field": ["get", "label"], "text-size": 10, "text-font": ["Noto Sans Regular"], "text-offset": [0, 0] }, paint: { "text-color": "#111827", "text-halo-color": "#fff", "text-halo-width": 1.2 } });
      m.addLayer({ id: "others", type: "circle", source: "others", paint: { "circle-radius": 3.5, "circle-color": "#9AA3AE", "circle-stroke-color": "rgba(17,24,39,.85)", "circle-stroke-width": 1.2 } });
      m.addLayer({ id: "shelters-ring", type: "circle", source: "shelters-ring", paint: { "circle-radius": 8, "circle-color": "rgba(255,255,255,0)", "circle-stroke-color": "#111827", "circle-stroke-width": 1.6 } });
      m.addLayer({ id: "shelters", type: "circle", source: "shelters", paint: {
        "circle-radius": ["interpolate", ["linear"], ["get", "coverage"], 0, 2.5, 1, 7],
        "circle-color": ["interpolate", ["linear"], ["get", "coverage"], 0, "#B91C1C", 0.5, "#B45309", 1, "#047857"] } });
      m.addLayer({ id: "mine", type: "circle", source: "mine", paint: { "circle-radius": 6, "circle-color": accent, "circle-stroke-color": "rgba(17,24,39,.85)", "circle-stroke-width": 1.2 } });
      (window as any).__roleMapReady = true;
      ready.current = true; paint();
    });
    return () => { clearTimeout(fallback); m.remove(); mapRef.current = null; ready.current = false; };
  }, []);

  function paint() {
    const m = mapRef.current; if (!m || !ready.current || !snap) return;
    const S = (id: string, d: any) => (m.getSource(id) as GeoJSONSource)?.setData(d);
    const sites = snap.sites ?? [];
    const pt = (s: any) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [s.lon, s.lat] } });
    // outline the player's zone (NGO) or all zones (others), labeled
    const myZone = (snap.zones ?? []).find((z: any) => z.ngo === seat);
    const zf = zoneFeatures(snap, myZone ? myZone.id : null);
    S("zone-fill", zf.polys);
    S("zone-label", zf.labels);
    S("mine", fc(sites.filter((s: any) => s.role === seat && s.lat).map(pt)));
    S("others", fc(sites.filter((s: any) => s.role !== seat && s.lat && s.kind !== "shelter").map(pt)));
    const shelters = (snap.frame?.shelters ?? []).filter((s: any) => s.lat);
    S("shelters-ring", fc(shelters.map(pt)));
    S("shelters", fc(shelters.map((s: any) => ({ type: "Feature", properties: { coverage: s.coverage }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } }))));
  }
  useEffect(() => { paint(); });

  return <div className="role-minimap" ref={ref} />;
}
