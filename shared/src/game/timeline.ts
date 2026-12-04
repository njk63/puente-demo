// Precomputed, deterministic playback timeline for Action/Review (§10.0). The
// whole run is the coordinated reference run; the presenter Step/Auto-plays or
// scrubs through these frames (no re-simulation during playback).
import type { Scenario, ScColor } from "../scenario.js";
import { initGame, advanceTo, type GameState } from "./engine.js";
import { botTick, type BotMode } from "./bots.js";
import { computeImpact, type MuniImpact } from "./needs.js";
import { endGameT } from "./runner.js";
import { score, todayBaseline, type Scores } from "./scoring.js";

export interface Frame {
  t: number; hMinus: number; color: ScColor; category: number; landfallDone: boolean; frozen: boolean;
  impact: MuniImpact[];
  shelters: { id: string; name: string; lat: number; lon: number; need: number; delivered: number; coverage: number; short: string }[];
  shipments: { id: string; actor: string; commodity: string; from: [number, number]; to: [number, number]; pos: [number, number]; progress: number }[];
  deliveredTotal: number; needTotal: number; coverage: number;
  strandedSoFar: number; duplicatesSoFar: number; needsPosted: number; needsClaimed: number; needsFilled: number;
  injectsFired: string[]; needsApproved: boolean;
  roadStatus: Record<string, string>; // live road id → open|slow|blocked (projector road styling)
  waiversActive: boolean; routingOrder: boolean; routingDecision: string | null; // EOC board "requests pending"
  held: boolean; heldColor: ScColor | null; // G1 hold, shown on every page + projector
  capacityUsed: Record<string, number>; // per-entity trucks/claims used this stage (role page shows only its own)
}

export interface Timeline {
  scenario: string; startT: number; endT: number; landfallT: number;
  track: { lon: number; lat: number; h: number; rTS: number; cone: number }[];
  frames: Frame[]; final: Scores; today: Scores;
}

const SHELTER_C = ["GEN", "WAT", "NFI", "FOD", "HYG"];

export function frameOf(st: GameState): Frame { return snapshot(st); }
function snapshot(st: GameState): Frame {
  const impact = computeImpact(st.scn, st.forecastCategory);
  let dTot = 0, nTot = 0;
  const shelters = st.scn.sites.filter((s) => s.kind === "shelter").map((s) => {
    const nd = st.shelterNeeds.find((n) => n.shelterId === s.id);
    let need = 0, del = 0, worst = "", worstGap = 0;
    for (const c of SHELTER_C) {
      const n = nd?.byCommodity[c] ?? 0;
      const d = Math.min(n, st.deliveredTotal[s.id]?.[c] ?? 0);
      need += n; del += d;
      const gap = n - d; if (gap > worstGap) { worstGap = gap; worst = c; } // commodity most short (R44)
    }
    dTot += del; nTot += need;
    return { id: s.id, name: s.name, lat: s.lat, lon: s.lon, need, delivered: del, coverage: need ? del / need : 1, short: worst };
  });
  const shipments = st.shipments.filter((s) => s.status === "in_transit" && s.departT <= st.t && s.etaT >= st.t).map((s) => {
    const from = st.siteById.get(s.fromSiteId)!, to = st.siteById.get(s.toSiteId)!;
    const pr = s.etaT > s.departT ? Math.max(0, Math.min(1, (st.t - s.departT) / (s.etaT - s.departT))) : 1;
    const pos: [number, number] = [from.lon + (to.lon - from.lon) * pr, from.lat + (to.lat - from.lat) * pr];
    return { id: s.id, actor: s.actor, commodity: s.commodity, from: [from.lon, from.lat] as [number, number], to: [to.lon, to.lat] as [number, number], pos, progress: pr };
  });
  const needsPosted = st.needs.filter((n) => n.status !== "awaiting_eoc").length;
  const needsClaimed = st.needs.filter((n) => n.status === "claimed").length;
  const needsFilled = st.needs.filter((n) => n.status === "filled").length;
  return {
    t: st.t, hMinus: st.t + st.scn.clock.startH, color: st.color, category: st.forecastCategory,
    landfallDone: st.landfallDone, frozen: st.frozen, impact, shelters, shipments,
    deliveredTotal: dTot, needTotal: nTot, coverage: nTot ? dTot / nTot : 0,
    strandedSoFar: st.strandedTrucks, duplicatesSoFar: st.duplicateCount,
    needsPosted, needsClaimed, needsFilled, injectsFired: [...st.injectsFired], needsApproved: st.needsApproved,
    roadStatus: Object.fromEntries(st.roadStatus),
    waiversActive: st.waiversActive, routingOrder: st.routingOrder, routingDecision: st.routingDecision,
    held: st.heldColor != null, heldColor: st.heldColor,
    capacityUsed: { ...st.usedThisStage },
  };
}

export function buildTimeline(scn: Scenario, mode: BotMode = "coordinated"): Timeline {
  const st = initGame(scn);
  const end = endGameT(scn);
  const frames: Frame[] = [snapshot(st)];
  for (let t = Math.ceil(st.t) + 1; t <= end; t++) {
    advanceTo(st, t);
    botTick(st, mode);
    frames.push(snapshot(st));
  }
  return {
    scenario: scn.meta.name, startT: frames[0].t, endT: end, landfallT: st.landfallGameT,
    track: scn.forecast.track.map((p) => ({ lon: p.lon, lat: p.lat, h: p.h, rTS: p.rTS, cone: p.cone })),
    frames, final: score(st), today: todayBaseline(scn),
  };
}
