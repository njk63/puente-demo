// Delta-26 coordination engine (REVISION §A). Deterministic: a fixed event queue +
// seeded RNG, no Date.now / Math.random, so the same actions → identical state and
// scores. Drives colors, the needs list (post → claim → fill → deliver), shipments,
// injects, landfall losses, and the §8.1 hard-rule checks.
//
// REVISION note: there are no pledges, commitments, offers, capacity recalls, or
// two-party receipts. The AI posts a needs estimate; the EOC and NGOs validate and
// amend it; NGOs claim needs; companies fill them and deliver to the claiming NGO;
// NGOs do the last mile to the shelter. Government sees and authorizes every
// shipment but never takes custody.
import type { Scenario, ScColor, ScCommodity } from "../scenario.js";
import { RoadGraph, type RoadStatus } from "./routing.js";
import { zoneOf } from "./geo.js";
import { haversineKm } from "./geo.js";
import {
  computeNeeds, zoneOfShelter, aiConfidence, qtyFromPeople, SHELTER_COMMODITIES,
  type ShelterNeed, type Need,
} from "./needs.js";
import { mulberry32, hashStr } from "./rng.js";

export const COLOR_RANK: Record<ScColor, number> = { BLUE: 0, GREEN: 1, YELLOW: 2, ORANGE: 3, RED: 4, AFTER: 5 };

// Advisory stage actions (REVISION §C, short forms). Shown in color bulletins.
export const STAGE_ADVICE: Record<ScColor, string> = {
  BLUE: "Get ready. Confirm locations.",
  GREEN: "Stage goods outside the zone. Claim needs.",
  YELLOW: "Into NGO warehouses. Waivers issued.",
  ORANGE: "Finish shelter deliveries. Hold the rest outside.",
  RED: "Hold. Everyone shelters.",
  AFTER: "Water, food, power, then debris.",
};

export const NEED_REVIEW_WINDOW_H = 4; // NGO need posts without EOC review after this
export const CLAIM_LAPSE_H = 6;        // a claim with no update reopens after this

export type ShipmentStatus = "loading" | "in_transit" | "arrived" | "stranded" | "held" | "cancelled";
export interface Shipment {
  id: string; ownerRole: string; actor: string; commodity: ScCommodity; qty: number;
  fromSiteId: string; toSiteId: string; departT: number; etaT: number; status: ShipmentStatus;
  needId?: string; toKind: string; duplicate?: boolean;
  arriveT?: number;
  blockedRoad?: boolean;    // §8.2: created with no open route (stopped by a blocked road)
  countedAtH0?: boolean;    // §8.6(3): already tallied into the stranded count at landfall
  heldAt?: { lat: number; lon: number }; // §8.3/R23: where a Red-rule truck stopped in place
}

// ── §8.5a coordination records ───────────────────────────────────────────────
export type IssueType = "blocked_road" | "uncovered_need" | "duplicate";
export interface Issue {
  id: string; type: IssueType; severity: "low" | "med" | "high"; owners: string[];
  text: string; t: number; status: "open" | "resolved"; site?: string; shipmentId?: string;
}
export interface Bulletin { id: string; t: number; kind: string; text: string }

// ── Requests (MERGE-PLAN engine addition 1) ──────────────────────────────────
// A typed ask from one entity to another, each with a deadline and a default that
// applies if nobody answers. Money stays outside the platform, so "funds" and
// "reallocation" are gone from player choices (REVISION diff 14).
export type RequestType =
  | "waiver" | "crew_pass" | "early_color" | "space" | "escort" | "price_notice";
export interface Request {
  id: string; type: RequestType; from: string; to: string;
  text: string; defaultIfUnanswered: string;
  t: number; deadlineT: number;
  status: "open" | "granted" | "denied" | "auto_adopted";
  note?: string; answeredBy?: string; answeredT?: number;
}
export const REQUEST_DEFAULT_WINDOW_H = 8; // deadline ahead of posting if none given

// Per-owner draft review (addition 2). Kept in the engine; it no longer drives UI.
export type NeedsReviewState = { decision: "approved" | "flagged"; note?: string; t: number };

export interface GameEvent { seq: number; t: number; actor: string; type: string; payload: any }
interface Scheduled { t: number; seq: number; type: string; data: any }

export interface GameAction {
  type:
    | "DISPATCH" | "APPROVE_NEEDS" | "OVERRIDE_COLOR" | "ISSUE_WAIVER"
    | "SECURE_WAREHOUSE" | "FIRE_INJECT" | "FREEZE" | "UNFREEZE" | "ROUTING_DECISION"
    | "RECORD" | "HOLD_COLOR" | "RELEASE_HOLD" | "POST_REQUEST" | "ANSWER_REQUEST" | "REVIEW_NEEDS"
    // needs lifecycle (REVISION §A)
    | "SUBMIT_NEED" | "VALIDATE_NEED" | "AMEND_NEED" | "CLAIM_NEED" | "UPDATE_CLAIM" | "RELEASE_CLAIM"
    | "RECOMMEND_NEED" | "DECLINE_RECOMMENDATION" | "OFFER_FILL" | "DELIVER_NEED" | "POST_BULLETIN";
  actor: string; // role id or CONTROL/BOT
  payload?: any;
}

export interface GameState {
  scn: Scenario;
  t: number; color: ScColor;
  forecastCategory: number; forecastLandfallH: number; landfallGameT: number; landfallDone: boolean;
  forecastChanged: boolean;                 // true once an inject changes the forecast
  frozen: boolean; frozenUntilT: number | null;
  waiversActive: boolean; routingOrder: boolean; routingDecision: string | null;
  needsApproved: boolean;
  securedWarehouses: Set<string>;
  occupancyMult: Record<string, number>;
  roadStatus: Map<string, RoadStatus>;
  stock: Record<string, Record<string, number>>;   // internal goods at a site (never shown as stock)
  deliveredTotal: Record<string, Record<string, number>>;
  deliveredByH0: Record<string, Record<string, number>>;
  shipments: Shipment[];
  needs: Need[];                             // the live needs list (records)
  shelterNeeds: ShelterNeed[];               // computed per-shelter requirement (for scoring/coverage)
  needSeq: number;                           // next need number
  injectsFired: string[];
  priceFlags: { commodity: string; municipality: string }[];
  duplicateCount: number;
  strandedTrucks: number;
  issues: Issue[];
  bulletins: Bulletin[];
  requests: Request[];                      // MERGE-PLAN addition 1
  needsReview: Record<string, NeedsReviewState>; // per-owner draft review (addition 2)
  heldColor: ScColor | null;                // G1 hold (addition 3); null = not held
  heldPendingColor: ScColor | null;         // highest auto color suppressed while held
  claimedSeats: Set<string>;                // entities played by a person, not a bot
  lastLooked: Record<string, number>;       // per-entity log length at last visit (addition 4)
  uncoveredRaised: Set<string>;
  usedThisStage: Record<string, number>;    // per-entity OFFER_FILL/CLAIM_NEED count this color; resets when the color changes
  rejectedKeys: Set<string>; // R13: one REJECTED log per (actor, reason, color)
  scheduled: Scheduled[];
  log: GameEvent[];
  seq: number;
  graph: RoadGraph;
  approvedDest: Set<string>;
  siteById: Map<string, Scenario["sites"][number]>;
  queuedDuringFreeze: GameAction[];
}

const gameTof = (scn: Scenario, h: number) => h - scn.clock.startH;

function emptyC(): Record<string, number> { return {}; }

export function initGame(scn: Scenario): GameState {
  const roadStatus = new Map<string, RoadStatus>(scn.roads.map((r) => [r.id, r.status]));
  const siteById = new Map(scn.sites.map((s) => [s.id, s]));
  // approved humanitarian destinations (§8.1)
  const approvedKinds = new Set(["shelter", "warehouse", "collection", "staging", "hospital", "cell"]);
  const approvedDest = new Set(scn.sites.filter((s) => approvedKinds.has(s.kind)).map((s) => s.id));

  const st: GameState = {
    scn, t: gameTof(scn, scn.clock.startH), color: "BLUE",
    forecastCategory: scn.forecast.preInject.category, forecastLandfallH: scn.forecast.preInject.landfallH,
    landfallGameT: gameTof(scn, scn.clock.landfallH), landfallDone: false, forecastChanged: false,
    frozen: false, frozenUntilT: null, waiversActive: false, routingOrder: false, routingDecision: null,
    needsApproved: false, securedWarehouses: new Set(), occupancyMult: {},
    roadStatus, stock: {}, deliveredTotal: {}, deliveredByH0: {},
    shipments: [], needs: [], shelterNeeds: [], needSeq: 0, injectsFired: [], priceFlags: [],
    duplicateCount: 0, strandedTrucks: 0,
    issues: [], bulletins: [], requests: [], needsReview: {},
    heldColor: null, heldPendingColor: null, claimedSeats: new Set(), lastLooked: {},
    uncoveredRaised: new Set(), usedThisStage: {}, rejectedKeys: new Set(),
    scheduled: [], log: [], seq: 0,
    graph: new RoadGraph(scn, roadStatus), approvedDest, siteById, queuedDuringFreeze: [],
  };
  st.shelterNeeds = computeNeeds(scn, st.forecastCategory, st.occupancyMult);

  // schedule color changes, injects, landfall
  for (const r of scn.clock.rounds) {
    schedule(st, gameTof(scn, r.opensAtH), "COLOR", { color: r.color });
    if (r.inject && r.injectAtH != null) schedule(st, gameTof(scn, r.injectAtH), "INJECT", { id: r.inject });
  }
  schedule(st, st.landfallGameT, "LANDFALL", {});
  st.scheduled.sort(cmp);

  // The AI posts the first needs estimate at Blue (H-76): one per shelter × commodity.
  postAiNeeds(st, false, null);
  return st;
}

// R62: a compact checkpoint of the mutable game state, so a restart can rebuild the
// exact run (snapshotting — the append-only log stays the event-sourced record).
const DERIVED_FIELDS = new Set(["scn", "graph", "siteById", "approvedDest"]);
export function serializeState(st: GameState): any {
  const out: any = {};
  for (const [k, v] of Object.entries(st)) {
    if (DERIVED_FIELDS.has(k)) continue;
    out[k] = v instanceof Set ? { __set: [...v] } : v instanceof Map ? { __map: [...v] } : v;
  }
  return out;
}
export function deserializeState(scn: Scenario, data: any): GameState {
  const st = initGame(scn); // rebuilds scn/graph/siteById/approvedDest from the scenario
  for (const [k, v] of Object.entries<any>(data)) {
    if (DERIVED_FIELDS.has(k)) continue;
    (st as any)[k] = v && v.__set ? new Set(v.__set) : v && v.__map ? new Map(v.__map) : v;
  }
  // The graph was rebuilt with the scenario's default road statuses; re-apply the
  // live closures (road injects) so routing matches the restored state.
  for (const [roadId, status] of st.roadStatus) st.graph.setStatus(roadId, status);
  return st;
}

const cmp = (a: Scheduled, b: Scheduled) => a.t - b.t || a.seq - b.seq;
function schedule(st: GameState, t: number, type: string, data: any) { st.scheduled.push({ t, seq: st.seq++, type, data }); }
function emit(st: GameState, actor: string, type: string, payload: any) { st.log.push({ seq: st.seq++, t: st.t, actor, type, payload }); }

// ── naming + lookups ──────────────────────────────────────────────────────────
const isNgo = (id: string) => /^N[1-4]$/.test(id);
const isCompanyFiller = (id: string) => id === "P1" || id === "P2" || id === "P3";
// Per-stage capacity (companies: trucks via OFFER_FILL; NGOs: claims via CLAIM_NEED).
// Absent capacityPerStage means unlimited. Counts live in st.usedThisStage and reset
// on every color change (see setColor); release/lapse never refund.
const capacityPerStageOf = (st: GameState, id: string): number | undefined => st.scn.roles.find((r) => r.id === id)?.capacityPerStage;
export function capacityRemaining(st: GameState, id: string): number {
  const cap = capacityPerStageOf(st, id);
  return cap == null ? Infinity : Math.max(0, cap - (st.usedThisStage[id] ?? 0));
}
function nameOf(st: GameState, id: string): string { return st.scn.roles.find((r) => r.id === id)?.name ?? id; }
function commodityLabel(st: GameState, c: string): string { return st.scn.conversions.commodities[c]?.label ?? c; }
function shelterLabel(st: GameState, shelterId: string): string {
  return (st.siteById.get(shelterId)?.name ?? shelterId).replace("Shelter · ", "");
}
const needById = (st: GameState, id: string) => st.needs.find((n) => n.id === id);
const needNo = (id: string) => "#" + id.replace(/^ND/, "");

// ── coordination-record helpers (§8.5a) ──────────────────────────────────────
function raiseIssue(st: GameState, i: Omit<Issue, "id" | "t" | "status">): Issue {
  const issue: Issue = { id: `I${st.seq}`, t: st.t, status: "open", ...i };
  st.issues.push(issue);
  emit(st, "ENGINE", "ISSUE", { id: issue.id, type: issue.type, severity: issue.severity, owners: issue.owners, text: issue.text, site: issue.site });
  return issue;
}
function addBulletin(st: GameState, kind: string, text: string) {
  st.bulletins.push({ id: `B${st.seq}`, t: st.t, kind, text });
}
// §8.2/§8.3 strand a truck and raise the engine issue (blocked road / in-zone).
function strand(st: GameState, sh: Shipment, reason: string) {
  sh.status = "stranded"; st.strandedTrucks++;
  emit(st, "ENGINE", "STRANDED", { shipmentId: sh.id, reason });
  raiseIssue(st, { type: "blocked_road", severity: "high", owners: ["G3", "G1"], shipmentId: sh.id, site: sh.toSiteId,
    text: `${sh.id} stranded (${reason}): ${sh.commodity}×${sh.qty} → ${sh.toSiteId}` });
}

// coverage of a shelter now, across the scored commodities (0..1)
function shelterCoverageNow(st: GameState, shelterId: string): number {
  const nd = st.shelterNeeds.find((n) => n.shelterId === shelterId); if (!nd) return 1;
  let need = 0, del = 0;
  for (const c of SHELTER_COMMODITIES) {
    const n = nd.byCommodity[c] ?? 0; need += n; del += Math.min(n, st.deliveredTotal[shelterId]?.[c] ?? 0);
  }
  return need ? del / need : 1;
}
// §8.5a engine-raised: a shelter still uncovered when the signal reaches Orange.
// Owners: G1 and the zone's NGO (REVISION §B ISSUE_KIND_LABEL).
function raiseUncoveredAtOrange(st: GameState) {
  for (const s of st.scn.sites) {
    if (s.kind !== "shelter") continue;
    if (st.uncoveredRaised.has(s.id)) continue;
    if (shelterCoverageNow(st, s.id) < 0.999) {
      st.uncoveredRaised.add(s.id);
      const ngo = zoneOfShelter(st.scn, s.id)?.ngo;
      raiseIssue(st, { type: "uncovered_need", severity: "high", owners: ngo ? ["G1", ngo] : ["G1"], site: s.id,
        text: `${shelterLabel(st, s.id)} still short at Orange (${Math.round(shelterCoverageNow(st, s.id) * 100)}% covered)` });
    }
  }
}

// The requirement for a shelter × commodity: the larger of the computed per-shelter
// need and the sum of every live need (not awaiting EOC review) for that pair. Using
// the needs sum means an NGO-submitted need — e.g. INJ3's extra La Sabana water —
// counts toward the requirement, so delivering it to the shelter is not flagged as a
// duplicate and the bots keep delivering it. Score 1 still measures the computed need.
export function shelterRequirement(st: GameState, shelterId: string, commodity: string): number {
  const computed = st.shelterNeeds.find((n) => n.shelterId === shelterId)?.byCommodity[commodity] ?? 0;
  const live = st.needs
    .filter((n) => n.shelterId === shelterId && n.commodity === commodity && n.status !== "awaiting_eoc")
    .reduce((acc, n) => acc + n.qty, 0);
  return Math.max(computed, live);
}

function addStock(st: GameState, site: string, c: string, qty: number) { (st.stock[site] ??= emptyC())[c] = (st.stock[site]?.[c] ?? 0) + qty; }
function deliver(st: GameState, shelter: string, c: string, qty: number, byH0: boolean) {
  (st.deliveredTotal[shelter] ??= emptyC())[c] = (st.deliveredTotal[shelter]?.[c] ?? 0) + qty;
  if (byH0) (st.deliveredByH0[shelter] ??= emptyC())[c] = (st.deliveredByH0[shelter]?.[c] ?? 0) + qty;
}

// ── needs: posting + re-estimate (REVISION §A) ───────────────────────────────
function newNeedId(st: GameState): string { return `ND${++st.needSeq}`; }

// Post one AI need per shelter × commodity. On the initial post every pair starts;
// on a re-estimate, only the pair whose new requirement exceeds the sum of its AI
// needs gets a top-up need for the difference (never shrink or delete).
function postAiNeeds(st: GameState, isUpdate: boolean, note: string | null) {
  for (const sn of st.shelterNeeds) {
    const zone = zoneOfShelter(st.scn, sn.shelterId);
    for (const c of SHELTER_COMMODITIES) {
      const want = sn.byCommodity[c] ?? 0;
      if (want <= 0) continue;
      if (isUpdate) {
        const haveAi = st.needs.filter((n) => n.source === "AI" && n.shelterId === sn.shelterId && n.commodity === c)
          .reduce((a, n) => a + n.qty, 0);
        const diff = want - haveAi;
        if (diff <= 0) continue;
        postNeed(st, { shelterId: sn.shelterId, zoneId: zone?.id ?? "", commodity: c, qty: diff, people: sn.occupancy,
          source: "AI", review: "ai_estimate", status: "open", confidence: aiConfidence(st.scn, sn.shelterId, st.forecastChanged), note });
      } else {
        postNeed(st, { shelterId: sn.shelterId, zoneId: zone?.id ?? "", commodity: c, qty: want, people: sn.occupancy,
          source: "AI", review: "ai_estimate", status: "open", confidence: aiConfidence(st.scn, sn.shelterId, false), note: null });
      }
    }
  }
}

function postNeed(st: GameState, p: {
  shelterId: string; zoneId: string; commodity: ScCommodity; qty: number; people: number;
  source: string; review: Need["review"]; status: Need["status"]; confidence: Need["confidence"]; note: string | null;
}): Need {
  const n: Need = {
    id: newNeedId(st), shelterId: p.shelterId, zoneId: p.zoneId, commodity: p.commodity, qty: p.qty, people: p.people,
    source: p.source, review: p.review, status: p.status, confidence: p.confidence, postedT: st.t,
  };
  st.needs.push(n);
  emit(st, p.source === "AI" ? "ENGINE" : p.source, "NEED_POSTED", {
    needId: n.id, shelterId: n.shelterId, commodity: n.commodity, qty: n.qty, people: n.people,
    source: n.source, review: n.review, status: n.status, confidence: n.confidence, ...(p.note ? { note: p.note } : {}),
  });
  return n;
}

// ── advance the clock, processing scheduled engine events in order ───────────
export function advanceTo(st: GameState, targetT: number) {
  st.scheduled.sort(cmp);
  while (st.scheduled.length && st.scheduled[0].t <= targetT) {
    const ev = st.scheduled.shift()!;
    st.t = ev.t;
    processScheduled(st, ev);
    st.scheduled.sort(cmp);
  }
  st.t = Math.max(st.t, targetT);
  // auto-unfreeze
  if (st.frozen && st.frozenUntilT != null && st.t >= st.frozenUntilT) unfreeze(st);
  // a claim with no update reopens after CLAIM_LAPSE_H (only while connectivity is up)
  if (!st.frozen) lapseClaims(st);
  // dispatch any need that now has both a claim and a supplier
  dispatchReadyFills(st);
}

function processScheduled(st: GameState, ev: Scheduled) {
  if (ev.type === "COLOR") {
    // A G1 hold pauses automatic advances above the held color (addition 3): the
    // scheduled color is remembered as pending and applied when the hold releases.
    if (st.heldColor != null && COLOR_RANK[ev.data.color as ScColor] > COLOR_RANK[st.heldColor]) {
      if (st.heldPendingColor == null || COLOR_RANK[ev.data.color as ScColor] > COLOR_RANK[st.heldPendingColor]) st.heldPendingColor = ev.data.color;
    } else setColor(st, ev.data.color);
  }
  else if (ev.type === "INJECT") fireInject(st, ev.data.id);
  else if (ev.type === "LANDFALL") doLandfall(st);
  else if (ev.type === "ARRIVE") arrive(st, ev.data.shipmentId);
  else if (ev.type === "UNFREEZE") unfreeze(st);
  else if (ev.type === "REQ_AUTOADOPT") autoAdoptRequest(st, ev.data.id);
  else if (ev.type === "NEED_REVIEW_FAILSAFE") needReviewFailsafe(st, ev.data.needId);
}

function setColor(st: GameState, color: ScColor, opts: { force?: boolean; override?: boolean } = {}) {
  // The scheduled signal never steps backwards on its own; a forced EOC override may
  // step down (R57). Either way, a no-op change emits nothing.
  if (!opts.force && COLOR_RANK[color] < COLOR_RANK[st.color]) return;
  if (color === st.color) return;
  st.color = color;
  st.usedThisStage = {}; // a new stage refreshes everyone's trucks/claims
  emit(st, "ENGINE", "COLOR", { color });
  const advice = STAGE_ADVICE[color];
  if (opts.override) addBulletin(st, "color", `EOC issued ${color}. Recommended: ${advice}`);
  else addBulletin(st, "color", `CNPC alert: ${color} (from the SMN forecast). Recommended: ${advice}`);
  // Re-alert: one bulletin per zone that still has open, unclaimed needs.
  for (const z of st.scn.zones ?? []) {
    const k = st.needs.filter((n) => n.zoneId === z.id && n.status === "open").length;
    if (k > 0) addBulletin(st, "relay", `EOC: ${k} need${k === 1 ? "" : "s"} unclaimed in ${z.name}.`);
  }
  if (color === "ORANGE") raiseUncoveredAtOrange(st);
}

function createShipment(st: GameState, a: { ownerRole: string; commodity: ScCommodity; qty: number; fromSiteId: string; toSiteId: string; needId?: string }): Shipment | null {
  const from = st.siteById.get(a.fromSiteId), to = st.siteById.get(a.toSiteId);
  if (!from || !to) return null;
  const r = st.graph.route(from.node, to.node);
  const hours = r ? r.hours : null;
  const id = `S${st.seq}`;
  const sh: Shipment = {
    id, ownerRole: a.ownerRole, actor: from.actor, commodity: a.commodity, qty: a.qty,
    fromSiteId: a.fromSiteId, toSiteId: a.toSiteId, departT: st.t, etaT: hours == null ? Infinity : st.t + 1 + hours,
    status: hours == null ? "stranded" : "in_transit", needId: a.needId, toKind: to.kind,
    blockedRoad: hours == null,
  };
  st.shipments.push(sh);
  emit(st, a.ownerRole, "DISPATCH", { shipmentId: id, from: a.fromSiteId, to: a.toSiteId, commodity: a.commodity, qty: a.qty, ...(a.needId ? { needId: a.needId } : {}) });
  if (hours != null) schedule(st, sh.etaT, "ARRIVE", { shipmentId: id });
  else raiseIssue(st, { type: "blocked_road", severity: "high", owners: ["G3", "G1"], shipmentId: id, site: a.toSiteId,
    text: `No open route for ${id}: ${a.commodity}×${a.qty} → ${a.toSiteId}` });
  return sh;
}

function arrive(st: GameState, shipmentId: string) {
  const sh = st.shipments.find((x) => x.id === shipmentId);
  if (!sh || sh.status !== "in_transit") return;
  // Red rule (§8.3): into the impact zone it must arrive before H-6, else it stops
  // in place (held). The H0 sweep then strands it only if the stopped position is core.
  const to = st.siteById.get(sh.toSiteId)!;
  const zone = zoneOf(st.scn, to.lat, to.lon);
  if (st.landfallDone === false && st.color === "RED" && zone.inZone && sh.etaT > st.landfallGameT - 6) {
    sh.status = "held";
    sh.heldAt = shipmentPos(st, sh, st.landfallGameT - 6);
    emit(st, "ENGINE", "HELD", { shipmentId: sh.id, reason: "stopped at H-6: no safe entry to the impact zone" });
    return;
  }
  sh.status = "arrived"; sh.arriveT = st.t;
  const byH0 = sh.etaT <= st.landfallGameT;
  if (sh.toKind === "shelter") {
    deliver(st, sh.toSiteId, sh.commodity, sh.qty, byH0);
    // Last-mile completion: any arrival at the shelter closes out that shelter's
    // filled, not-yet-delivered needs for the same item — oldest first, up to the
    // arrived quantity. A bot's bulk last mile (one truck covering several needs,
    // no needId on the shipment) marks all the needs it satisfies, so no delivered
    // need keeps showing "Deliver to shelter."
    let remaining = sh.qty;
    const cands = st.needs
      .filter((n) => n.shelterId === sh.toSiteId && n.commodity === sh.commodity && n.status === "filled" && n.deliveredT == null)
      .sort((a, b) => a.postedT - b.postedT || a.id.localeCompare(b.id, undefined, { numeric: true }));
    for (const nd of cands) {
      if (remaining <= 0) break;
      nd.deliveredT = st.t;
      emit(st, "ENGINE", "NEED_DELIVERED", { needId: nd.id });
      remaining -= nd.qty;
    }
  } else {
    addStock(st, sh.toSiteId, sh.commodity, sh.qty);
    // fill completion: only arrival at the claiming NGO's own site fills a need
    // (goods rerouted to the army collection center do NOT fill it — custody check).
    if (sh.needId) {
      const nd = needById(st, sh.needId);
      if (nd && nd.status !== "filled" && nd.toSiteId === sh.toSiteId) {
        nd.status = "filled"; nd.filledT = st.t; nd.blockedReason = undefined;
        emit(st, "ENGINE", "NEED_FILLED", { needId: nd.id, shelterId: nd.shelterId, commodity: nd.commodity });
      }
    }
  }
  emit(st, "ENGINE", "ARRIVED", { shipmentId, byH0 });
}

// Interpolated position of a shipment along its from→to leg at time `atT` (default now).
function shipmentPos(st: GameState, sh: Shipment, atT: number = st.t): { lat: number; lon: number } {
  const from = st.siteById.get(sh.fromSiteId)!, to = st.siteById.get(sh.toSiteId)!;
  const span = sh.etaT - sh.departT;
  const pr = span > 0 && isFinite(span) ? Math.max(0, Math.min(1, (atT - sh.departT) / span)) : 0;
  return { lat: from.lat + (to.lat - from.lat) * pr, lon: from.lon + (to.lon - from.lon) * pr };
}

// ── injects (§5.4) ───────────────────────────────────────────────────────────
export function fireInject(st: GameState, id: string) {
  if (st.injectsFired.includes(id)) return;
  const inj = st.scn.injects.find((x) => x.id === id);
  if (!inj) return;
  st.injectsFired.push(id);
  emit(st, "CONTROL", "INJECT", { id });
  for (const e of inj.effects) applyInjectEffect(st, e);
  // recompute the per-shelter requirement after any forecast/occupancy change and
  // top up AI needs where the new requirement exceeds what the AI already posted.
  st.shelterNeeds = computeNeeds(st.scn, st.forecastCategory, st.occupancyMult);
  postAiNeeds(st, true, "AI update");
}

function applyInjectEffect(st: GameState, e: any) {
  switch (e.type) {
    case "forecast":
      if (e.category != null) st.forecastCategory = e.category;
      if (e.landfallShiftH != null) st.forecastLandfallH += e.landfallShiftH;
      st.forecastChanged = true;
      break;
    case "road":
      st.roadStatus.set(e.roadId, e.status); st.graph.setStatus(e.roadId, e.status);
      break;
    case "occupancy":
      for (const sid of e.sites) st.occupancyMult[sid] = (st.occupancyMult[sid] ?? 1) * e.factor;
      break;
    // REVISION INJ3: an NGO logs a new need after a forecast/data change. The engine
    // runs it as a SUBMIT_NEED from that NGO (goes to the EOC for review).
    case "ngo_need":
      applyAction(st, { type: "SUBMIT_NEED", actor: e.from, payload: { shelterId: e.shelterId, commodity: e.commodity, people: e.people, note: "field report" } });
      break;
    case "price_flag": st.priceFlags.push({ commodity: e.commodity, municipality: e.municipality }); break;
    case "freeze": freeze(st, e.hours); break;
    case "routing_order": st.routingOrder = true; break;
  }
}

function freeze(st: GameState, hours: number) {
  // Inject 4: player actions queue for the outage and post when connectivity returns.
  st.frozen = true; st.frozenUntilT = st.t + hours;
  schedule(st, st.frozenUntilT, "UNFREEZE", {});
  emit(st, "CONTROL", "FREEZE", { hours });
}
function unfreeze(st: GameState) {
  if (!st.frozen) return;
  st.frozen = false; st.frozenUntilT = null;
  emit(st, "ENGINE", "UNFREEZE", {});
  // Nobody could update a claim during the outage: reset the lapse clock.
  for (const n of st.needs) if (n.status === "claimed") n.lastUpdateT = st.t;
  const q = st.queuedDuringFreeze; st.queuedDuringFreeze = [];
  for (const a of q) applyAction(st, a); // queued actions post on unfreeze
  dispatchReadyFills(st);
}

function doLandfall(st: GameState) {
  st.landfallDone = true;
  emit(st, "ENGINE", "LANDFALL", {});
  const conv = st.scn.conversions.losses;
  for (const s of st.scn.sites) {
    const bag = st.stock[s.id]; if (!bag) continue;
    const zone = zoneOf(st.scn, s.lat, s.lon);
    if (!zone.inZone) continue;
    let frac = 0;
    if (s.actor === "COMPANY") frac = conv.inZoneCompany;
    else if (s.actor === "NGO" && s.kind === "warehouse") frac = st.securedWarehouses.has(s.id) ? conv.inZoneNgoSecured : conv.inZoneNgo;
    if (frac <= 0) continue;
    // seeded per site so runs reproduce
    const r = mulberry32(hashStr(s.id + "|loss"))();
    const applied = frac * (0.8 + 0.4 * r); // vary around the nominal loss, deterministic
    for (const c of Object.keys(bag)) bag[c] = Math.round(bag[c] * (1 - Math.min(1, applied)));
    emit(st, "ENGINE", "ZONE_LOSS", { site: s.id, fraction: +applied.toFixed(2) });
  }
  // Stranded count at H0 (§8.3, §8.6(3), R21): a truck still in transit whose
  // current position OR destination is inside the CORE zone; plus a blocked-road
  // truck sitting in the TS-force zone; plus a Red-rule held truck stopped in core.
  for (const sh of st.shipments) {
    if (sh.status === "in_transit") {
      if (sh.departT >= st.landfallGameT) continue;
      // A truck due to arrive by H0 (etaT <= landfall) is delivered by its ARRIVE
      // event, which fires on this same tick right after LANDFALL — don't strand it.
      if (sh.etaT <= st.landfallGameT) continue;
      const to = st.siteById.get(sh.toSiteId)!;
      const pos = shipmentPos(st, sh);
      if (zoneOf(st.scn, to.lat, to.lon).inCore || zoneOf(st.scn, pos.lat, pos.lon).inCore) {
        strand(st, sh, "in the core zone at landfall");
        sh.countedAtH0 = true;
      }
    } else if (sh.status === "stranded" && sh.blockedRoad && !sh.countedAtH0) {
      const from = st.siteById.get(sh.fromSiteId)!;
      if (zoneOf(st.scn, from.lat, from.lon).inZone) { st.strandedTrucks++; sh.countedAtH0 = true; }
    } else if (sh.status === "held" && !sh.countedAtH0) {
      const at = sh.heldAt ?? st.siteById.get(sh.toSiteId)!;
      if (zoneOf(st.scn, at.lat, at.lon).inCore) { strand(st, sh, "held truck stopped in the core zone at landfall"); sh.countedAtH0 = true; }
    }
  }
}

// ── actions (players / Control / bots) with §8.1 rule enforcement ────────────
export interface ActionResult { ok: boolean; reason?: string; shipmentId?: string; needId?: string }
export function applyAction(st: GameState, a: GameAction): ActionResult {
  // During the outage (inject 4), player actions queue and post on unfreeze.
  // The EOC's SEDENA ruling is exempt: the EOC sits outside the outage zone, and the
  // room votes on it at landfall, so it must apply (and show) at once, not on unfreeze.
  if (st.frozen && a.actor !== "CONTROL" && a.type !== "UNFREEZE" && a.type !== "ROUTING_DECISION") {
    st.queuedDuringFreeze.push(a); return { ok: true, reason: "queued (frozen)" };
  }
  switch (a.type) {
    case "DISPATCH": return doDispatch(st, a);
    // APPROVE_NEEDS = "validate every AI-estimate need" (nothing waits on validation).
    case "APPROVE_NEEDS": {
      if (a.actor !== "G1") return reject(st, a, "only the EOC (G1) can validate the AI estimate");
      st.needsApproved = true;
      for (const n of st.needs) if (n.source === "AI" && n.review === "ai_estimate") n.review = "validated";
      emit(st, a.actor, "APPROVE_NEEDS", {});
      return { ok: true };
    }
    // §8.5d reserved power: only the EOC (G1) can override the signal — advance early,
    // hold, or step down (R57). A no-op override logs nothing.
    case "OVERRIDE_COLOR": {
      if (a.actor !== "G1") return reject(st, a, "only the EOC (G1) can override the color");
      const target = a.payload?.color as ScColor;
      if (!(target in COLOR_RANK)) return reject(st, a, "unknown color");
      if (target === st.color) return { ok: false, reason: `signal is already ${target}` };
      st.heldColor = null; st.heldPendingColor = null; // an override clears any hold
      setColor(st, target, { force: true, override: true });
      emit(st, a.actor, "OVERRIDE_COLOR", { color: target });
      dispatchReadyFills(st);
      return { ok: true };
    }
    case "ISSUE_WAIVER": if (!st.waiversActive) { st.waiversActive = true; emit(st, a.actor, "ISSUE_WAIVER", {}); dispatchReadyFills(st); } return { ok: true };
    case "SECURE_WAREHOUSE": st.securedWarehouses.add(a.payload.siteId); emit(st, a.actor, "SECURE_WAREHOUSE", a.payload); return { ok: true };
    case "FIRE_INJECT": fireInject(st, a.payload.id); return { ok: true };
    case "FREEZE": freeze(st, a.payload.hours ?? 6); return { ok: true };
    case "UNFREEZE": unfreeze(st); return { ok: true };
    case "ROUTING_DECISION": st.routingDecision = a.payload.decision; if (a.payload.decision !== "accept") st.routingOrder = a.payload.decision === "negotiate"; emit(st, a.actor, "ROUTING_DECISION", a.payload); dispatchReadyFills(st); return { ok: true };
    // §8.5d / addition 3: only the EOC (G1) may hold or release the signal.
    case "HOLD_COLOR":
      if (a.actor !== "G1") return reject(st, a, "only the EOC (G1) can hold the color");
      st.heldColor = st.color; st.heldPendingColor = null;
      emit(st, a.actor, "HOLD_COLOR", { color: st.color });
      addBulletin(st, "color", `Signal held at ${st.color} by the EOC.`);
      return { ok: true };
    case "RELEASE_HOLD": {
      if (a.actor !== "G1") return reject(st, a, "only the EOC (G1) can release a hold");
      const target = st.heldPendingColor; st.heldColor = null; st.heldPendingColor = null;
      emit(st, a.actor, "RELEASE_HOLD", {});
      if (target) setColor(st, target); // catch up to where the schedule now stands
      return { ok: true };
    }
    case "POST_REQUEST": return doPostRequest(st, a);
    case "ANSWER_REQUEST": return doAnswerRequest(st, a);
    case "REVIEW_NEEDS": {
      const decision = a.payload?.decision === "flag" ? "flagged" : "approved";
      st.needsReview[a.actor] = { decision, note: a.payload?.note, t: st.t };
      emit(st, a.actor, "REVIEW_NEEDS", { decision, note: a.payload?.note });
      return { ok: true };
    }
    // ── needs lifecycle (REVISION §A) ──────────────────────────────────────────
    case "SUBMIT_NEED": return doSubmitNeed(st, a);
    case "VALIDATE_NEED": return doValidateNeed(st, a);
    case "AMEND_NEED": return doAmendNeed(st, a);
    case "CLAIM_NEED": return doClaimNeed(st, a);
    case "UPDATE_CLAIM": return doUpdateClaim(st, a);
    case "RELEASE_CLAIM": return doReleaseClaim(st, a);
    case "RECOMMEND_NEED": return doRecommendNeed(st, a);
    case "DECLINE_RECOMMENDATION": return doDeclineRecommendation(st, a);
    case "OFFER_FILL": return doOfferFill(st, a);
    case "DELIVER_NEED": return doDeliverNeed(st, a);
    case "POST_BULLETIN": return doPostBulletin(st, a);
    // Generic typed record (§8.5c Update/Report/Log actions with no engine effect).
    case "RECORD": emit(st, a.actor, "RECORD", { record: a.payload?.record, detail: a.payload?.detail }); return { ok: true };
  }
  return { ok: false, reason: "unknown action" };
}

// ── Requests (addition 1): a typed ask with a deadline + a default that applies
// if nobody answers. Money stays off the platform (no funds/reallocation).
function doPostRequest(st: GameState, a: GameAction): ActionResult {
  const p = a.payload ?? {};
  if (!p.to || !p.type) return reject(st, a, "a request needs a recipient and a type");
  const deadlineT = p.deadlineT ?? st.t + (p.windowH ?? REQUEST_DEFAULT_WINDOW_H);
  const req: Request = {
    id: `R${st.seq}`, type: p.type, from: a.actor, to: p.to,
    text: p.text ?? "", defaultIfUnanswered: p.defaultIfUnanswered ?? "auto-adopted (granted)",
    t: st.t, deadlineT, status: "open",
  };
  st.requests.push(req);
  emit(st, a.actor, "REQUEST", { id: req.id, type: req.type, to: req.to, text: req.text });
  schedule(st, deadlineT, "REQ_AUTOADOPT", { id: req.id });
  st.scheduled.sort(cmp);
  return { ok: true };
}
function doAnswerRequest(st: GameState, a: GameAction): ActionResult {
  const req = st.requests.find((r) => r.id === a.payload?.id);
  if (!req) return reject(st, a, "request not found");
  if (req.status !== "open") return reject(st, a, "request already settled");
  if (a.actor !== req.to && a.actor !== "CONTROL") return reject(st, a, `only ${req.to} can answer this request`);
  req.status = a.payload?.decision === "deny" ? "denied" : "granted";
  req.answeredBy = a.actor; req.answeredT = st.t; req.note = a.payload?.note;
  emit(st, a.actor, "REQUEST_ANSWER", { id: req.id, status: req.status, note: req.note });
  // Granting a waiver or crew-pass exception also turns on zone-entry waivers if they
  // are still off (G4, §7): the approval is itself an authorization to enter the zone.
  if (req.status === "granted" && (req.type === "waiver" || req.type === "crew_pass") && !st.waiversActive) {
    st.waiversActive = true; emit(st, a.actor, "ISSUE_WAIVER", {}); dispatchReadyFills(st);
  }
  return { ok: true };
}
function autoAdoptRequest(st: GameState, id: string) {
  const req = st.requests.find((r) => r.id === id);
  if (!req || req.status !== "open") return;
  req.status = "auto_adopted"; req.answeredT = st.t;
  emit(st, "ENGINE", "REQUEST_AUTOADOPT", { id: req.id, applied: req.defaultIfUnanswered });
  addBulletin(st, "request", `Request ${req.id} auto-adopted at its deadline: ${req.defaultIfUnanswered}.`);
  // An auto-adopted waiver/crew-pass defaults to granted, so mirror the explicit-grant
  // side effect (doAnswerRequest): turn on zone-entry waivers if they were off.
  if ((req.type === "waiver" || req.type === "crew_pass") && !st.waiversActive) {
    st.waiversActive = true; emit(st, "ENGINE", "ISSUE_WAIVER", {}); dispatchReadyFills(st);
  }
}

// ── needs lifecycle handlers ─────────────────────────────────────────────────
// SUBMIT_NEED: an NGO's need goes to the EOC (awaiting review, fail-safe to posted
// after NEED_REVIEW_WINDOW_H); a G1 need posts open and validated right away.
function doSubmitNeed(st: GameState, a: GameAction): ActionResult {
  const p = a.payload ?? {};
  if (a.actor !== "G1" && !isNgo(a.actor)) return reject(st, a, "only the EOC or an NGO can submit a need");
  const site = st.siteById.get(p.shelterId);
  if (!site || site.kind !== "shelter") return reject(st, a, "a need is submitted for a shelter");
  const commodity = p.commodity as ScCommodity;
  if (!st.scn.conversions.commodities[commodity] && commodity !== "GEN") return reject(st, a, "unknown commodity");
  const people = Math.max(0, Math.round(p.people ?? 0));
  const qty = Math.max(1, qtyFromPeople(st.scn, commodity, people));
  const zoneId = zoneOfShelter(st.scn, p.shelterId)?.id ?? "";
  const fromEoc = a.actor === "G1";
  const n = postNeed(st, {
    shelterId: p.shelterId, zoneId, commodity, qty, people,
    source: a.actor, review: fromEoc ? "validated" : "awaiting_eoc", status: fromEoc ? "open" : "awaiting_eoc",
    confidence: "Reported", note: p.note ?? null,
  });
  if (!fromEoc) { schedule(st, st.t + NEED_REVIEW_WINDOW_H, "NEED_REVIEW_FAILSAFE", { needId: n.id }); st.scheduled.sort(cmp); }
  return { ok: true, needId: n.id };
}
// Fail-safe: if the EOC hasn't acted within the window, the need posts anyway.
function needReviewFailsafe(st: GameState, needId: string) {
  const n = needById(st, needId);
  if (!n || n.status !== "awaiting_eoc") return;
  n.status = "open"; n.review = "not_reviewed";
  addBulletin(st, "relay", `Posted without EOC review: ${needNo(n.id)} ${commodityLabel(st, n.commodity)} at ${shelterLabel(st, n.shelterId)}.`);
  emit(st, "ENGINE", "NEED_POSTED_NO_REVIEW", { needId: n.id });
}
function doValidateNeed(st: GameState, a: GameAction): ActionResult {
  if (a.actor !== "G1") return reject(st, a, "only the EOC (G1) validates needs");
  const n = needById(st, a.payload?.needId);
  if (!n) return reject(st, a, "unknown need");
  n.review = "validated";
  if (n.status === "awaiting_eoc") n.status = "open";
  emit(st, a.actor, "NEED_VALIDATED", { needId: n.id });
  return { ok: true };
}
function doAmendNeed(st: GameState, a: GameAction): ActionResult {
  if (a.actor !== "G1" && !isNgo(a.actor)) return reject(st, a, "only the EOC or an NGO can amend a need");
  const n = needById(st, a.payload?.needId);
  if (!n) return reject(st, a, "unknown need");
  if (n.status === "filled") return reject(st, a, "a filled need can't be amended");
  const to = Math.max(1, Math.round(a.payload?.qty ?? n.qty));
  const from = n.qty;
  n.qty = to;
  (n.amendedBy ??= []).push(a.actor);
  emit(st, a.actor, "NEED_AMENDED", { needId: n.id, from, to });
  return { ok: true };
}
// CLAIM_NEED (NGO only). The engine applies actions in arrival order, so the first
// claim the server receives wins; a later claim gets "#n already taken by <name>".
function doClaimNeed(st: GameState, a: GameAction): ActionResult {
  if (!isNgo(a.actor)) return reject(st, a, "only an NGO can claim a need");
  const n = needById(st, a.payload?.needId);
  if (!n) return reject(st, a, "unknown need");
  if (n.status === "claimed") return { ok: false, reason: `${needNo(n.id)} already taken by ${nameOf(st, n.claimedBy!)}` };
  if (n.status !== "open") return { ok: false, reason: `${needNo(n.id)} is ${n.status}` };
  const cap = capacityPerStageOf(st, a.actor);
  if (cap != null && (st.usedThisStage[a.actor] ?? 0) >= cap) return reject(st, a, `No claims left this stage (${cap} of ${cap} used)`);
  n.status = "claimed"; n.claimedBy = a.actor; n.claimedT = n.lastUpdateT = st.t; n.recommendedTo = undefined;
  st.usedThisStage[a.actor] = (st.usedThisStage[a.actor] ?? 0) + 1;
  emit(st, a.actor, "NEED_CLAIMED", { needId: n.id, by: a.actor });
  dispatchReadyFills(st);
  return { ok: true, needId: n.id };
}
function doUpdateClaim(st: GameState, a: GameAction): ActionResult {
  const n = needById(st, a.payload?.needId);
  if (!n) return reject(st, a, "unknown need");
  if (n.claimedBy !== a.actor) return reject(st, a, "only the claimant can update this need");
  n.lastUpdateT = st.t;
  emit(st, a.actor, "CLAIM_UPDATED", { needId: n.id, note: a.payload?.note });
  return { ok: true };
}
function doReleaseClaim(st: GameState, a: GameAction): ActionResult {
  const n = needById(st, a.payload?.needId);
  if (!n) return reject(st, a, "unknown need");
  if (n.claimedBy !== a.actor) return reject(st, a, "only the claimant can release this need");
  n.status = "open"; n.claimedBy = undefined; n.claimedT = undefined; n.lastUpdateT = undefined;
  emit(st, a.actor, "CLAIM_RELEASED", { needId: n.id });
  addBulletin(st, "relay", `EOC: ${needNo(n.id)} ${commodityLabel(st, n.commodity)} at ${shelterLabel(st, n.shelterId)} is open again.`);
  return { ok: true };
}
function doRecommendNeed(st: GameState, a: GameAction): ActionResult {
  if (a.actor !== "G1") return reject(st, a, "only the EOC (G1) recommends needs");
  const n = needById(st, a.payload?.needId);
  if (!n) return reject(st, a, "unknown need");
  const to = a.payload?.to;
  if (!isNgo(to)) return reject(st, a, "recommend to an NGO");
  n.recommendedTo = to;
  emit(st, a.actor, "NEED_RECOMMENDED", { needId: n.id, to });
  addBulletin(st, "relay", `EOC recommends ${needNo(n.id)} ${commodityLabel(st, n.commodity)} at ${shelterLabel(st, n.shelterId)} to ${nameOf(st, to)}.`);
  return { ok: true };
}
function doDeclineRecommendation(st: GameState, a: GameAction): ActionResult {
  const n = needById(st, a.payload?.needId);
  if (!n) return reject(st, a, "unknown need");
  if (n.recommendedTo !== a.actor) return reject(st, a, "this need wasn't recommended to you");
  n.recommendedTo = undefined;
  emit(st, a.actor, "RECOMMENDATION_DECLINED", { needId: n.id });
  return { ok: true };
}
// OFFER_FILL (P1–P3): the company takes on a need; its goods will ship when a
// claimant exists. No stock check — the company decides its capacity privately.
function doOfferFill(st: GameState, a: GameAction): ActionResult {
  if (!isCompanyFiller(a.actor)) return reject(st, a, "only a supplying company can fill a need");
  const n = needById(st, a.payload?.needId);
  if (!n) return reject(st, a, "unknown need");
  if (n.status !== "open" && n.status !== "claimed") return reject(st, a, "that need isn't open to fill");
  if (n.offeredBy) return reject(st, a, "that need already has a supplier");
  const fromSiteId = a.payload?.fromSiteId ?? companyDefaultSite(st, a.actor);
  if (!fromSiteId || !st.siteById.get(fromSiteId)) return reject(st, a, "no source site for this company");
  const cap = capacityPerStageOf(st, a.actor);
  if (cap != null && (st.usedThisStage[a.actor] ?? 0) >= cap) return reject(st, a, `No trucks left this stage (${cap} of ${cap} used)`);
  n.offeredBy = a.actor; n.fromSiteId = fromSiteId; n.blockedReason = undefined;
  st.usedThisStage[a.actor] = (st.usedThisStage[a.actor] ?? 0) + 1;
  emit(st, a.actor, "NEED_OFFERED", { needId: n.id, by: a.actor, from: fromSiteId });
  dispatchReadyFills(st);
  return { ok: true, needId: n.id };
}
// DELIVER_NEED (claimant): the NGO's last mile from its site to the shelter.
function doDeliverNeed(st: GameState, a: GameAction): ActionResult {
  const n = needById(st, a.payload?.needId);
  if (!n) return reject(st, a, "unknown need");
  if (n.claimedBy !== a.actor) return reject(st, a, "only the claiming NGO can deliver this need");
  if (n.status !== "filled" || !n.toSiteId) return reject(st, a, "nothing to deliver yet");
  const have = st.stock[n.toSiteId]?.[n.commodity] ?? 0;
  const qty = Math.min(n.qty, have);
  if (qty <= 0) return reject(st, a, "no goods at your site yet");
  return doDispatch(st, { type: "DISPATCH", actor: a.actor, payload: { fromSiteId: n.toSiteId, toSiteId: n.shelterId, commodity: n.commodity, qty, needId: n.id } });
}
// POST_BULLETIN (G1, P4, N1): CENACED relays EOC alerts to companies; Cruz Roja
// relays to local NGOs.
function doPostBulletin(st: GameState, a: GameAction): ActionResult {
  if (a.actor !== "G1" && a.actor !== "P4" && a.actor !== "N1") return reject(st, a, "only the EOC, CENACED, or Cruz Roja can relay");
  const text = String(a.payload?.text ?? "").trim();
  if (!text) return reject(st, a, "a relay needs text");
  addBulletin(st, "relay", text);
  emit(st, a.actor, "BULLETIN", { from: a.actor, text });
  return { ok: true };
}

// The company's default source site: its distribution center outside the zone.
function companyDefaultSite(st: GameState, company: string): string | undefined {
  const dc = st.scn.sites.find((s) => s.role === company && s.kind === "dc");
  if (dc) return dc.id;
  const any = st.scn.sites.find((s) => s.role === company && !zoneOf(st.scn, s.lat, s.lon).inZone);
  return any?.id;
}

// A claim with no update for CLAIM_LAPSE_H reopens (unless a supplier is already on
// it). Re-alert so another NGO can take it.
function lapseClaims(st: GameState) {
  for (const n of st.needs) {
    if (n.status !== "claimed" || n.offeredBy) continue;
    const since = n.lastUpdateT ?? n.claimedT ?? n.postedT;
    if (st.t - since < CLAIM_LAPSE_H) continue;
    n.status = "open"; n.claimedBy = undefined; n.claimedT = undefined; n.lastUpdateT = undefined;
    emit(st, "ENGINE", "NEED_REOPENED", { needId: n.id });
    addBulletin(st, "relay", `EOC: ${needNo(n.id)} ${commodityLabel(st, n.commodity)} ~${n.people} people at ${shelterLabel(st, n.shelterId)} reopened (no update in ${CLAIM_LAPSE_H} h).`);
  }
}

// The claimant's receiving site (warehouse/collection/staging) nearest the shelter.
function nearestClaimantSite(st: GameState, ngo: string, shelterId: string) {
  const shelter = st.siteById.get(shelterId);
  const sites = st.scn.sites.filter((s) => s.actor === "NGO" && s.role === ngo && ["warehouse", "collection", "staging"].includes(s.kind));
  if (!sites.length || !shelter) return sites[0];
  return sites.slice().sort((a, b) => haversineKm(a.lat, a.lon, shelter.lat, shelter.lon) - haversineKm(b.lat, b.lon, shelter.lat, shelter.lon))[0];
}

// For every need that now has both a claim and a supplier, create the fill shipment
// from the company to the claimant's site (REVISION §A). The §8.1 gates apply; a
// blocked gate sets blockedReason and the fill retries next time.
function dispatchReadyFills(st: GameState) {
  if (st.frozen) return;
  for (const n of st.needs) {
    if (!n.claimedBy || !n.offeredBy || n.shipmentId || n.status === "filled") continue;
    const dest = nearestClaimantSite(st, n.claimedBy, n.shelterId);
    if (!dest) { n.blockedReason = "No receiving site for the NGO"; continue; }
    n.toSiteId = dest.id;
    // SEDENA routing order reroutes to the army collection center unless the EOC
    // negotiated or rejected it (R57/§8.5). Rerouted goods do NOT fill the need.
    const rerouted = st.routingOrder && st.routingDecision !== "negotiate" && st.routingDecision !== "reject";
    const shipToId = rerouted ? (st.siteById.get("SED-CC") ? "SED-CC" : dest.id) : dest.id;
    const shipTo = st.siteById.get(shipToId)!;
    const zone = zoneOf(st.scn, shipTo.lat, shipTo.lon);
    if (st.color === "RED" && zone.inZone) { n.blockedReason = "No entry to the impact zone at Red"; continue; }
    if (COLOR_RANK[st.color] >= COLOR_RANK.YELLOW && zone.inZone && !st.waiversActive) { n.blockedReason = "Zone entry needs a waiver"; continue; }
    const sh = createShipment(st, { ownerRole: n.offeredBy, commodity: n.commodity, qty: n.qty, fromSiteId: n.fromSiteId!, toSiteId: shipToId, needId: n.id });
    if (!sh) { n.blockedReason = "No source or destination site"; continue; }
    n.shipmentId = sh.id;
    n.blockedReason = rerouted ? "Goods went to the army collection center" : undefined;
  }
}

// Derived verification level for a shipment (REVISION §A): in transit / arrived /
// held → Confirmed; stranded → Disputed.
export function shipmentVerification(_st: GameState, sh: Shipment): string {
  if (sh.status === "stranded") return "Disputed";
  if (sh.status === "in_transit" || sh.status === "arrived" || sh.status === "held") return "Confirmed";
  return "Estimated";
}

// Plain-language shipment status. Arrived reads "Delivered" (no "unverified").
export function shipmentStatusWords(st: GameState, sh: Shipment): string {
  switch (sh.status) {
    case "held": {
      const at = sh.heldAt;
      const inZone = at ? zoneOf(st.scn, at.lat, at.lon).inZone : false;
      return `Held ${inZone ? "in" : "outside"} the zone, H-6`;
    }
    case "in_transit": return "In transit";
    case "arrived": return "Delivered";
    case "stranded": return sh.blockedRoad ? "Stranded (blocked road)" : "Stranded in the zone";
    case "loading": return "Loading";
    case "cancelled": return "Cancelled";
    default: return sh.status;
  }
}

function doDispatch(st: GameState, a: GameAction): ActionResult {
  const { fromSiteId, toSiteId, commodity, qty, needId } = a.payload;
  const from = st.siteById.get(fromSiteId), to = st.siteById.get(toSiteId);
  if (!from || !to) return reject(st, a, "unknown site");
  // Rule: destinations must be on the approved list (§8.1).
  if (!st.approvedDest.has(toSiteId)) return reject(st, a, "destination not on the approved list");
  // Rule: government never takes custody of private goods (§8.5d).
  if (a.actor.startsWith("G") && from.actor === "COMPANY") return reject(st, a, "government cannot take custody of private goods");
  // Rule: SEDENA routing order forces destinations to SED-CC until G1 rules (§8.5).
  let dest = to, destId = toSiteId;
  if (st.routingOrder && st.routingDecision !== "negotiate" && st.routingDecision !== "reject") {
    dest = st.siteById.get("SED-CC") ?? to; destId = dest.id;
  }
  const zone = zoneOf(st.scn, dest.lat, dest.lon);
  // Rule: no dispatch into the zone at Red (§8.3).
  if (st.color === "RED" && zone.inZone) return reject(st, a, "no dispatch into the impact zone at Red");
  // Rule: zone entry from Yellow needs an active waiver (§7 G4, §8.1).
  if (COLOR_RANK[st.color] >= COLOR_RANK.YELLOW && zone.inZone && !st.waiversActive) return reject(st, a, "zone entry requires a waiver (Yellow+)");
  // duplicate warning (§8.2): already ≥100% covered, measured against the larger of
  // the computed requirement and the sum of live needs (so filling an NGO-submitted
  // need is not flagged as a duplicate).
  if (dest.kind === "shelter") {
    const need = shelterRequirement(st, destId, commodity);
    const have = (st.deliveredTotal[destId]?.[commodity] ?? 0) + inbound(st, destId, commodity);
    if (need > 0 && have >= need) {
      st.duplicateCount++;
      raiseIssue(st, { type: "duplicate", severity: "low", owners: ["G1"], site: destId,
        text: `Duplicate inbound to ${destId}: ${commodity} already ≥100% covered` });
    }
  }
  const sh = createShipment(st, { ownerRole: a.actor, commodity, qty, fromSiteId, toSiteId: destId, needId });
  // decrement source goods if tracked (internal last-mile accounting)
  if (st.stock[fromSiteId]?.[commodity] != null) st.stock[fromSiteId][commodity] = Math.max(0, st.stock[fromSiteId][commodity] - qty);
  return { ok: true, shipmentId: sh?.id };
}
function inbound(st: GameState, shelter: string, c: string): number {
  return st.shipments.filter((s) => s.toSiteId === shelter && s.commodity === c && s.status === "in_transit").reduce((a, s) => a + s.qty, 0);
}
// §8.5e R13: cap the ledger at one REJECTED per (actor, reason, color) so a bot (or
// a player) re-attempting a blocked action each tick doesn't flood the log.
function reject(st: GameState, a: GameAction, reason: string): ActionResult {
  const key = `${a.actor}|${reason}|${st.color}`;
  if (!st.rejectedKeys.has(key)) {
    st.rejectedKeys.add(key);
    emit(st, a.actor, "REJECTED", { action: a.type, reason, payload: a.payload });
  }
  return { ok: false, reason };
}
