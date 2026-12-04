import { create } from "zustand";
import type { Meta } from "./types";
import type { Timeline } from "@one-list/shared";

export type Tier = "PUBLIC" | "MEMBER" | "EOC";
export type Mode = "explore" | "action" | "review";
export type ColorBy = "none" | "population" | "risk" | "tier" | "early_action";
export type Selection =
  | { type: "site"; id: string }
  | { type: "country"; code: string }
  | { type: "summary" }
  | null;

interface View { lng: number; lat: number; zoom: number; }

interface State {
  meta: Meta | null;
  loaded: boolean;
  error: string | null;
  mode: Mode;
  tier: Tier;
  colorBy: ColorBy;
  layerOn: Record<string, boolean>;   // keyed by LAYER_GROUPS id
  showAdmin2: boolean;
  basemapOnline: boolean;
  selection: Selection;
  summaryCountries: string[];         // shift-clicked country codes
  summaryPolygon: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
  summaryLabel: string | null;        // e.g. "Julia 2022 track buffer (150 km)"
  view: View;
  // Action mode (scenario playback)
  timeline: Timeline | null;
  frameIdx: number;
  playing: boolean;
  speed: number;                      // frames advanced per tick
  aiLayerOn: boolean;                 // §9.1/§9.2 AI layer visibility
  setMeta: (m: Meta) => void;
  setError: (e: string) => void;
  setMode: (m: Mode) => void;
  setTier: (t: Tier) => void;
  setColorBy: (c: ColorBy) => void;
  toggleLayer: (id: string) => void;
  setShowAdmin2: (v: boolean) => void;
  setBasemapOnline: (v: boolean) => void;
  select: (s: Selection) => void;
  toggleSummaryCountry: (code: string) => void;
  setSummaryPolygon: (p: GeoJSON.Polygon | GeoJSON.MultiPolygon | null, label?: string | null) => void;
  clearSummary: () => void;
  setView: (v: View) => void;
  setTimeline: (t: Timeline | null) => void;
  setFrame: (i: number) => void;
  step: (d: number) => void;
  togglePlay: () => void;
  setSpeed: (s: number) => void;
  toggleAiLayer: () => void;
}

const DEFAULT_LAYERS = {
  "layer-hazard": true, "layer-government": true, "layer-ngos": true,
  "layer-companies": true, "layer-coordination": true,
};
// Old URL layer ids → current ids (keep saved links working). (REVISION §D.6)
const LAYER_ID_ALIAS: Record<string, string> = { "layer-pact": "layer-coordination" };
// Frame the pact region (Mexico → the Lesser Antilles, Panama at the bottom),
// not the US and South America (R31).
const DEFAULT_VIEW: View = { lng: -82, lat: 16.8, zoom: 4.2 };

// ── URL state (center, zoom, layers, selection, tier, colorBy) ───────────────
function parseUrl(): Partial<State> {
  const p = new URLSearchParams(location.hash.replace(/^#/, ""));
  const out: Partial<State> = {};
  const m = p.get("m"); if (m) out.view = { lng: +(p.get("lng") ?? DEFAULT_VIEW.lng), lat: +(p.get("lat") ?? DEFAULT_VIEW.lat), zoom: +(p.get("z") ?? DEFAULT_VIEW.zoom) };
  if (p.get("z")) out.view = { lng: +(p.get("lng") ?? DEFAULT_VIEW.lng), lat: +(p.get("lat") ?? DEFAULT_VIEW.lat), zoom: +(p.get("z")!) };
  const off = (p.get("off") ?? "").split(",").filter(Boolean);
  if (off.length) { out.layerOn = { ...DEFAULT_LAYERS }; for (const id of off) (out.layerOn as any)[LAYER_ID_ALIAS[id] ?? id] = false; }
  const tier = p.get("tier"); if (tier) out.tier = tier as Tier;
  const cb = p.get("cb"); if (cb) out.colorBy = cb as ColorBy;
  const sel = p.get("sel");
  if (sel?.startsWith("c:")) out.selection = { type: "country", code: sel.slice(2) };
  else if (sel?.startsWith("s:")) out.selection = { type: "site", id: sel.slice(2) };
  if (p.get("a2") === "1") out.showAdmin2 = true;
  return out;
}

function writeUrl(s: State) {
  const p = new URLSearchParams();
  p.set("lng", s.view.lng.toFixed(3)); p.set("lat", s.view.lat.toFixed(3)); p.set("z", s.view.zoom.toFixed(2));
  const off = Object.entries(s.layerOn).filter(([, v]) => !v).map(([k]) => k);
  if (off.length) p.set("off", off.join(","));
  if (s.tier !== "PUBLIC") p.set("tier", s.tier);
  if (s.colorBy !== "none") p.set("cb", s.colorBy);
  if (s.showAdmin2) p.set("a2", "1");
  if (s.selection?.type === "country") p.set("sel", "c:" + s.selection.code);
  else if (s.selection?.type === "site") p.set("sel", "s:" + s.selection.id);
  const next = "#" + p.toString();
  if (next !== location.hash) history.replaceState(null, "", next);
}

const init = parseUrl();

export const useStore = create<State>((set, get) => {
  const sync = () => writeUrl(get());
  return {
    meta: null, loaded: false, error: null,
    mode: "explore", tier: init.tier ?? "PUBLIC", colorBy: init.colorBy ?? "none",
    layerOn: init.layerOn ?? { ...DEFAULT_LAYERS },
    showAdmin2: init.showAdmin2 ?? false, basemapOnline: true,
    selection: init.selection ?? null, summaryCountries: [], summaryPolygon: null, summaryLabel: null,
    view: init.view ?? { ...DEFAULT_VIEW },
    timeline: null, frameIdx: 0, playing: false, speed: 1, aiLayerOn: true,
    setMeta: (m) => set({ meta: m, loaded: true }),
    setError: (e) => set({ error: e }),
    setMode: (m) => set({ mode: m }),
    setTier: (t) => { set({ tier: t }); sync(); },
    setColorBy: (c) => { set({ colorBy: c }); sync(); },
    toggleLayer: (id) => { set((s) => ({ layerOn: { ...s.layerOn, [id]: !s.layerOn[id] } })); sync(); },
    setShowAdmin2: (v) => { set({ showAdmin2: v }); sync(); },
    setBasemapOnline: (v) => set({ basemapOnline: v }),
    select: (s) => { set({ selection: s }); sync(); },
    toggleSummaryCountry: (code) => set((s) => ({
      summaryCountries: s.summaryCountries.includes(code) ? s.summaryCountries.filter((c) => c !== code) : [...s.summaryCountries, code],
      summaryPolygon: null, summaryLabel: null, selection: { type: "summary" },
    })),
    setSummaryPolygon: (poly, label = null) => set({ summaryPolygon: poly, summaryLabel: label, summaryCountries: [], selection: poly ? { type: "summary" } : null }),
    clearSummary: () => set({ summaryCountries: [], summaryPolygon: null, summaryLabel: null }),
    setView: (v) => { set({ view: v }); sync(); },
    setTimeline: (t) => set({ timeline: t, frameIdx: 0, playing: false }),
    setFrame: (i) => set((s) => ({ frameIdx: s.timeline ? Math.max(0, Math.min(s.timeline.frames.length - 1, i)) : 0 })),
    step: (d) => set((s) => ({ frameIdx: s.timeline ? Math.max(0, Math.min(s.timeline.frames.length - 1, s.frameIdx + d)) : 0, playing: false })),
    togglePlay: () => set((s) => ({ playing: !s.playing })),
    setSpeed: (sp) => set({ speed: sp }),
    toggleAiLayer: () => set((s) => ({ aiLayerOn: !s.aiLayerOn })),
  };
});

// Exposed for headless render/screenshot checks (same spirit as window.__map).
if (typeof window !== "undefined") (window as any).__store = useStore;
