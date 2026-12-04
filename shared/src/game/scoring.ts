// The four workshop metrics (§8.6) and the Today (no shared needs list) baseline.
// Score 4 is now "Needs claimed and filled" = needs filled ÷ needs posted (REVISION
// §A Scores). Pledges are gone.
import type { GameState } from "./engine.js";
import type { Scenario } from "../scenario.js";
import { SHELTER_COMMODITIES } from "./needs.js";

export interface Scores {
  shelterNeedsMetBeforeLandfall: number; // 0..1
  perCommodity: Record<string, { need: number; met: number; pct: number }>;
  duplicateDeliveries: number;
  trucksStranded: number;
  needsFilled: number | null; // 0..1 (filled ÷ posted); null in the today baseline ("—")
  needsPosted: number;        // all needs except awaiting_eoc
  needsFilledCount: number;
  firstShelterDeliveryH: number | null; // hours after landfall
}

export function score(st: GameState): Scores {
  const per: Record<string, { need: number; met: number; pct: number }> = {};
  let totalNeed = 0, totalMet = 0;
  for (const c of SHELTER_COMMODITIES) per[c] = { need: 0, met: 0, pct: 0 };
  for (const n of st.shelterNeeds) {
    for (const c of SHELTER_COMMODITIES) {
      const need = n.byCommodity[c] ?? 0;
      if (need <= 0) continue;
      const met = Math.min(need, st.deliveredByH0[n.shelterId]?.[c] ?? 0);
      per[c].need += need; per[c].met += met;
      totalNeed += need; totalMet += met;
    }
  }
  for (const c of SHELTER_COMMODITIES) per[c].pct = per[c].need ? per[c].met / per[c].need : 1;

  // needs claimed and filled = filled ÷ posted (posted = everything except awaiting_eoc)
  const posted = st.needs.filter((n) => n.status !== "awaiting_eoc");
  const filled = posted.filter((n) => n.status === "filled");
  const needsPosted = posted.length;
  const needsFilledCount = filled.length;

  // first shelter delivery, hours after landfall
  let firstH: number | null = null;
  for (const sh of st.shipments) {
    if (sh.toKind === "shelter" && sh.status === "arrived") {
      const h = sh.etaT - st.landfallGameT;
      if (firstH == null || h < firstH) firstH = h;
    }
  }

  return {
    shelterNeedsMetBeforeLandfall: totalNeed ? totalMet / totalNeed : 0,
    perCommodity: per,
    duplicateDeliveries: st.duplicateCount,
    trucksStranded: st.strandedTrucks,
    needsFilled: needsPosted ? needsFilledCount / needsPosted : null,
    needsPosted,
    needsFilledCount,
    firstShelterDeliveryH: firstH,
  };
}

// Today (no shared needs list): deterministic current-practice replay. No needs
// list, no claims; no goods move before landfall; deliveries flow from H+36. There
// is no shared needs list today, so needsFilled is null (shown as "—").
export function todayBaseline(_scn: Scenario): Scores {
  return {
    shelterNeedsMetBeforeLandfall: 0,
    perCommodity: { WAT: z(), FOD: z(), HYG: z(), NFI: z(), GEN: z() },
    duplicateDeliveries: 0,
    trucksStranded: 0,
    needsFilled: null,
    needsPosted: 0,
    needsFilledCount: 0,
    firstShelterDeliveryH: 36, // first shelter delivery ≥ H+36
  };
}
const z = () => ({ need: 0, met: 0, pct: 0 });
