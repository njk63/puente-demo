// Visual grammar (DESIGN.md tokens). Owner marks, tier colors, area color-by scale.
// Actor marks visible on the light map (R46): government slate, not near-white.
export const ACTOR_COLOR: Record<string, string> = {
  GOV: "#475569", NGO: "#0E9FB8", COMPANY: "#D6368E", CONTROL: "#8B5CF6",
};
export const TIER_COLOR: Record<string, string> = {
  Ready: "#1FA35B", "Add a business seat": "#E7B416", "Exception lane": "#EA6A12",
};

// Owner grouping for the layer panel (Hazard · Government · NGOs · Companies ·
// Coordination). The layer id is "layer-coordination"; store.ts maps the old
// "layer-pact" id from any saved URL for compatibility.
export const LAYER_GROUPS = [
  { id: "layer-hazard", group: "Hazard", color: "#C3CAD2", kinds: ["track"] },
  { id: "layer-government", group: "Government", color: ACTOR_COLOR.GOV, kinds: ["eoc", "hospital", "airport", "port", "shelter", "cell"] },
  { id: "layer-ngos", group: "NGOs", color: ACTOR_COLOR.NGO, kinds: ["hub", "office", "warehouse", "collection", "staging"] },
  { id: "layer-companies", group: "Companies", color: ACTOR_COLOR.COMPANY, kinds: ["store", "dc", "plant"] },
  { id: "layer-coordination", group: "Coordination", color: "#8B5CF6", kinds: [] },
] as const;

// Cool-blue, desaturated ramp for baseline choropleths (population, vulnerability,
// early-action). Never a stage color; violet is reserved for AI impact (DESIGN).
export function ramp(t: number): string {
  const x = Math.max(0, Math.min(1, t));
  const stops: [number, [number, number, number]][] = [
    [0.0, [74, 84, 96]],
    [0.4, [86, 118, 150]],
    [0.7, [116, 158, 196]],
    [1.0, [150, 195, 235]],
  ];
  let a = stops[0], b = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) if (x >= stops[i][0] && x <= stops[i + 1][0]) { a = stops[i]; b = stops[i + 1]; break; }
  const f = (x - a[0]) / Math.max(1e-6, b[0] - a[0]);
  const c = a[1].map((v, i) => Math.round(v + (b[1][i] - v) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export const KIND_LABEL: Record<string, string> = {
  eoc: "EOC", hospital: "Hospital", airport: "Airport", port: "Port", shelter: "Shelter",
  cell: "Cell sites", hub: "Regional hub", office: "Red Cross HQ", warehouse: "Warehouse",
  collection: "Collection center", staging: "Staging", store: "Store", dc: "Distribution center", plant: "Plant",
};
