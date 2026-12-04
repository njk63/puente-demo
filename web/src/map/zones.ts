// Zone outlines for the Map, projector, and role mini-map (REVISION §B/§V4). Each
// NGO zone is drawn as a thin dashed outline — a convex hull of its shelters,
// buffered ~6 km so a 2-shelter zone still reads as an area — with a small label
// "<zone> · <NGO>" at the centroid. Pure geometry; no MapLibre here.

type Pt = [number, number]; // [lon, lat]

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}
// Andrew's monotone chain convex hull.
function convexHull(points: Pt[]): Pt[] {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length <= 2) return pts;
  const lower: Pt[] = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  const upper: Pt[] = [];
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}

// Buffer a set of points by km, then take the convex hull — gives a rounded area
// that works for 1–4 shelters.
function bufferedHull(points: Pt[], km: number): Pt[] {
  const expanded: Pt[] = [];
  for (const [lon, lat] of points) {
    const dLat = km / 111;
    const dLon = km / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    for (let a = 0; a < 360; a += 45) {
      const r = (a * Math.PI) / 180;
      expanded.push([lon + dLon * Math.cos(r), lat + dLat * Math.sin(r)]);
    }
  }
  const hull = convexHull(expanded);
  return hull.length ? hull.concat([hull[0]]) : hull;
}

function centroid(points: Pt[]): Pt {
  const n = points.length || 1;
  return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
}

function zoneShort(name: string): string { return (name || "").replace(/\s*\(.*\)\s*$/, ""); }

// FeatureCollection of zone outline polygons + label points. `onlyZoneId` limits to
// one zone (the role mini-map); otherwise every zone is drawn.
export function zoneFeatures(snap: any, onlyZoneId?: string | null): { polys: any; labels: any } {
  const zones = (snap?.zones ?? []).filter((z: any) => !onlyZoneId || z.id === onlyZoneId);
  const siteById = new Map<string, any>((snap?.sites ?? []).map((s: any) => [s.id, s]));
  const roleName = (id: string) => (snap?.roles ?? []).find((r: any) => r.id === id)?.name?.replace(/\s*\(.*\)\s*$/, "") ?? id;
  const polyFeatures: any[] = [];
  const labelFeatures: any[] = [];
  for (const z of zones) {
    const pts: Pt[] = z.shelters.map((id: string) => siteById.get(id)).filter(Boolean).map((s: any) => [s.lon, s.lat] as Pt);
    if (!pts.length) continue;
    const ring = bufferedHull(pts, 6);
    if (ring.length < 4) continue;
    polyFeatures.push({ type: "Feature", properties: { zoneId: z.id }, geometry: { type: "Polygon", coordinates: [ring] } });
    const c = centroid(pts);
    labelFeatures.push({ type: "Feature", properties: { label: `${zoneShort(z.name)} · ${roleName(z.ngo)}` }, geometry: { type: "Point", coordinates: c } });
  }
  return {
    polys: { type: "FeatureCollection", features: polyFeatures },
    labels: { type: "FeatureCollection", features: labelFeatures },
  };
}
