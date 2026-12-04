// Shelter needs (§6.5) and the §9.1 impact estimate. Needs are computed by the
// engine, never typed in. Matches the §6.5 worked example (ACA-01 at 90% → WAT 49,
// FOD 9, HYG 3, NFI 18, GEN 2). The ±vuln swing is omitted so needs match the
// reference exactly and the totals stay at ~7,100 people / ~520 pallets at Cat 4.
import type { Scenario, ScCommodity } from "../scenario.js";
import { trackAtH, haversineKm } from "./geo.js";

export const SHELTER_COMMODITIES: ScCommodity[] = ["WAT", "FOD", "HYG", "NFI", "GEN"];

export interface ShelterNeed { shelterId: string; byCommodity: Record<string, number>; occupancy: number }

// ── Need records (REVISION §A) ───────────────────────────────────────────────
// A Need replaces pledges, commitments, offers, and receipts. The AI posts the
// first estimate per shelter × commodity; the EOC and NGOs validate and amend;
// NGOs claim; companies fill and deliver to the NGO that claimed it.
export type NeedStatus = "awaiting_eoc" | "open" | "claimed" | "filled";
export type NeedReview = "ai_estimate" | "validated" | "awaiting_eoc" | "not_reviewed";
export type NeedConfidence = "High" | "Medium" | "Low" | "Reported";

export interface Need {
  id: string;            // "ND1", "ND2" … in posting order; shown to people as "#1", "#2"
  shelterId: string; zoneId: string; commodity: ScCommodity; qty: number; people: number;
  source: string;        // "AI" | "G1" | "N1".."N4"  (who created it)
  review: NeedReview; status: NeedStatus;
  claimedBy?: string; claimedT?: number; lastUpdateT?: number;
  offeredBy?: string; fromSiteId?: string; blockedReason?: string;  // company that will fill it
  toSiteId?: string; shipmentId?: string; filledT?: number;         // receiving NGO site, shipment
  deliveredT?: number;   // NGO last mile to the shelter done
  recommendedTo?: string; amendedBy?: string[];
  confidence: NeedConfidence;  // AI needs: from data quality; human needs: "Reported"
  postedT: number;
}

// The zone a shelter belongs to (REVISION V4). Undefined if it is in no zone.
export function zoneOfShelter(scn: Scenario, shelterId: string) {
  return (scn.zones ?? []).find((z) => z.shelters.includes(shelterId));
}

// AI-need confidence from data quality (REVISION §A): "High" if the shelter's
// municipality has a census population in the scenario, "Low" if it is null, and
// one step lower for AI updates posted after a forecast change ("Low" stays "Low").
export function aiConfidence(scn: Scenario, shelterId: string, afterForecastChange: boolean): NeedConfidence {
  const site = scn.sites.find((s) => s.id === shelterId);
  const muni = scn.municipalities.find((m) => m.code === site?.municipality || m.name === site?.municipality);
  let c: NeedConfidence = muni && muni.population != null ? "High" : "Low";
  if (afterForecastChange) c = c === "High" ? "Medium" : "Low";
  return c;
}

// Pallets for a human-submitted need of `people` people (REVISION §A): GEN is one
// per 600 people (min 1); the rest use the §6.5 per-person-72h ÷ pallet-units rule.
export function qtyFromPeople(scn: Scenario, commodity: ScCommodity, people: number): number {
  if (commodity === "GEN") return Math.max(1, Math.ceil(people / 600));
  const cc = scn.conversions.commodities[commodity];
  if (!cc) return 0;
  return Math.ceil((people * cc.perPerson72h) / cc.palletUnits);
}

export function occupancyFactor(scn: Scenario, category: number): number {
  const f = scn.conversions.occupancyFactor;
  return category >= 3 ? f.cat3plus : f.cat1;
}

// Per-shelter needs in whole pallets. occupancyMult defaults to 1 (inject 2 doubles ACA-01/COY-01).
export function computeNeeds(scn: Scenario, category: number, occupancyMult: Record<string, number> = {}): ShelterNeed[] {
  const vulnByMuni = new Map(scn.municipalities.map((m) => [m.code, m.vulnerability]));
  const factor = occupancyFactor(scn, category);
  const conv = scn.conversions;
  const out: ShelterNeed[] = [];
  for (const s of scn.sites) {
    if (s.kind !== "shelter" || s.capacityPeople == null) continue;
    void vulnByMuni; // (vuln swing intentionally omitted — see header)
    const mult = occupancyMult[s.id] ?? 1;
    const occupancy = Math.min(s.capacityPeople, Math.round(s.capacityPeople * factor * mult));
    const byCommodity: Record<string, number> = {};
    for (const c of SHELTER_COMMODITIES) {
      if (c === "GEN") {
        byCommodity.GEN = s.capacityPeople > 600 ? conv.generatorRule.capGT600 : conv.generatorRule.capLE600;
      } else {
        const cc = conv.commodities[c];
        if (!cc) continue;
        byCommodity[c] = Math.ceil((occupancy * cc.perPerson72h) / cc.palletUnits);
      }
    }
    out.push({ shelterId: s.id, byCommodity, occupancy });
  }
  return out;
}

export type ImpactBand = "Low" | "Moderate" | "High" | "Severe" | "n/a";
// affected is null where the municipality population was not fetched (Q4): the
// shading still shows the storm band, but the people estimate renders "n/a".
export interface MuniImpact { code: string; name: string; lat: number; lon: number; affected: number | null; ratio: number; band: ImpactBand; popMissing: boolean }

// §9.1 AI-layer impact estimate per municipality (deterministic, documented).
export function computeImpact(scn: Scenario, category: number): MuniImpact[] {
  return scn.municipalities.map((m) => {
    // damage ratio from the storm's closest approach to the seat vs. wind radii
    let best = Infinity, rHur = 0, rTS = 0;
    for (let h = -6; h <= 6; h++) {
      const s = trackAtH(scn, h);
      const d = haversineKm(m.lat, m.lon, s.lat, s.lon);
      if (d < best) { best = d; rHur = s.rHur; rTS = s.rTS; }
    }
    const catScale = category >= 4 ? 1 : category >= 3 ? 0.8 : category >= 2 ? 0.5 : 0.3;
    let ratio: number;
    if (best <= rHur) ratio = 0.55 * catScale;
    else if (best <= rTS) ratio = 0.25 * catScale * (1 - (best - rHur) / Math.max(1, rTS - rHur) * 0.5);
    else ratio = 0.05 * catScale * Math.max(0, 1 - (best - rTS) / 150);
    const popMissing = m.population == null;
    const affected = popMissing ? null : Math.round(m.population! * ratio * (0.6 + 0.4 * m.vulnerability));
    const band: ImpactBand = popMissing ? "n/a" : ratio >= 0.4 ? "Severe" : ratio >= 0.2 ? "High" : ratio >= 0.08 ? "Moderate" : "Low";
    return { code: m.code, name: m.name, lat: m.lat, lon: m.lon, affected, ratio: +ratio.toFixed(3), band, popMissing };
  });
}
