// Policy bots (§8.8), rewritten for the coordination platform (REVISION §A Bots).
// Bots fill seats nobody holds: the EOC validates needs and negotiates the routing
// order; G4 issues waivers at Yellow; NGOs claim needs in their zone and run the
// last mile; companies fill needs for their items from their Mexico City DC. The
// `coordinated` mode also secures NGO warehouses at Orange (the reference numbers);
// `policy` is the same flow without that extra.
import type { GameState, GameAction } from "./engine.js";
import { applyAction, COLOR_RANK, CLAIM_LAPSE_H, shelterRequirement, capacityRemaining } from "./engine.js";
import { haversineKm, zoneOf } from "./geo.js";

export type BotMode = "policy" | "coordinated";
const SHELTER_C = ["GEN", "WAT", "NFI", "FOD", "HYG"]; // GEN/NFI first: fewer pallets, high value

// Which commodities each supplying company fills (REVISION §A Bots).
const COMPANY_ITEMS: Record<string, string[]> = { P1: ["GEN", "NFI"], P2: ["FOD", "HYG"], P3: ["WAT"] };

// Bots only play UNCLAIMED entities: a seat a person has taken is left to them.
// claimedSeats is empty in the headless reference run, so this is a no-op there.
function botAct(st: GameState, action: GameAction) {
  if (st.claimedSeats.has(action.actor)) return { ok: false, reason: "seat claimed by a player" };
  return applyAction(st, action);
}

// R20: never send a truck into the impact zone when it can't arrive before H-6 (it
// would strand at landfall); hold at staging instead. Used by the NGO last mile.
function safeToDispatch(st: GameState, fromId: string, toId: string): boolean {
  const from = st.siteById.get(fromId), to = st.siteById.get(toId);
  if (!from || !to) return true;
  if (!zoneOf(st.scn, to.lat, to.lon).inZone) return true;
  const r = st.graph.route(from.node, to.node);
  if (!r) return false; // no open route → it would strand
  return st.t + 1 + r.hours <= st.landfallGameT - 6;
}

// R13: once the engine rejects a bot dispatch, don't re-attempt the same move every
// tick. Memo is per game state, keyed by actor + color + destination + commodity.
const botSkip = new WeakMap<GameState, Set<string>>();
function botDispatch(st: GameState, action: GameAction) {
  if (st.claimedSeats.has(action.actor)) return; // player-owned seat (bots skip)
  if (!safeToDispatch(st, action.payload.fromSiteId, action.payload.toSiteId)) return; // hold at staging (R20)
  const memo = botSkip.get(st) ?? (() => { const s = new Set<string>(); botSkip.set(st, s); return s; })();
  const key = `${action.actor}|${st.color}|${action.payload.toSiteId}|${action.payload.commodity}`;
  if (memo.has(key)) return;
  const r = applyAction(st, action);
  if (!r.ok) memo.add(key);
}

function remainingNeed(st: GameState, shelterId: string, c: string): number {
  const need = shelterRequirement(st, shelterId, c);
  if (need <= 0) return 0;
  const have = st.deliveredTotal[shelterId]?.[c] ?? 0;
  const inbound = st.shipments.filter((s) => s.toSiteId === shelterId && s.commodity === c && s.status === "in_transit").reduce((a, s) => a + s.qty, 0);
  return Math.max(0, need - have - inbound);
}

// NGO last mile: distribute goods that fills delivered to the NGO's own sites out to
// the nearest shelters that still need them.
function lastMile(st: GameState) {
  const shelters = st.scn.sites.filter((s) => s.kind === "shelter");
  const receivers = st.scn.sites.filter((s) => s.actor === "NGO" && ["warehouse", "collection", "staging"].includes(s.kind));
  for (const w of receivers) {
    const bag = st.stock[w.id]; if (!bag) continue;
    for (const c of SHELTER_C) {
      const targets = shelters.map((s) => ({ s, d: haversineKm(w.lat, w.lon, s.lat, s.lon) })).sort((a, b) => a.d - b.d);
      for (const t of targets) {
        const avail = bag[c] ?? 0; if (avail <= 0) break;
        const need = remainingNeed(st, t.s.id, c); if (need <= 0) continue;
        const qty = Math.min(avail, need);
        botDispatch(st, { type: "DISPATCH", actor: w.role ?? "N1", payload: { fromSiteId: w.id, toSiteId: t.s.id, commodity: c, qty } });
      }
    }
  }
}

// NGOs claim: every open need in their own zone (N4 only FOD); N1 also sweeps up any
// need anywhere that has been open for CLAIM_LAPSE_H or more.
function botClaims(st: GameState) {
  for (const z of st.scn.zones ?? []) {
    for (const n of st.needs) {
      if (capacityRemaining(st, z.ngo) <= 0) break; // this NGO is out of claims this stage
      if (n.status !== "open" || n.zoneId !== z.id) continue;
      if (z.ngo === "N4" && n.commodity !== "FOD") continue;
      botAct(st, { type: "CLAIM_NEED", actor: z.ngo, payload: { needId: n.id } });
    }
  }
  for (const n of st.needs) {
    if (capacityRemaining(st, "N1") <= 0) break;
    if (n.status !== "open") continue;
    if (st.t - n.postedT < CLAIM_LAPSE_H) continue;
    botAct(st, { type: "CLAIM_NEED", actor: "N1", payload: { needId: n.id } });
  }
}

// Companies fill open or claimed needs for their items that have no supplier yet,
// from their Mexico City DC (the engine's default source).
function botFills(st: GameState) {
  for (const [company, items] of Object.entries(COMPANY_ITEMS)) {
    for (const n of st.needs) {
      if (capacityRemaining(st, company) <= 0) break; // this company is out of trucks this stage
      if (n.offeredBy || (n.status !== "open" && n.status !== "claimed")) continue;
      if (!items.includes(n.commodity)) continue;
      botAct(st, { type: "OFFER_FILL", actor: company, payload: { needId: n.id } });
    }
  }
}

export function botTick(st: GameState, mode: BotMode) {
  const rank = COLOR_RANK[st.color];
  // EOC (G1): validate the AI estimate once Green opens; validate any need awaiting
  // review; negotiate a routing order rather than hand custody to the army.
  if (rank >= COLOR_RANK.GREEN && !st.needsApproved) botAct(st, { type: "APPROVE_NEEDS", actor: "G1" });
  for (const n of st.needs) if (n.status === "awaiting_eoc") botAct(st, { type: "VALIDATE_NEED", actor: "G1", payload: { needId: n.id } });
  if (st.routingOrder && !st.routingDecision) botAct(st, { type: "ROUTING_DECISION", actor: "G1", payload: { decision: "negotiate" } });

  // G4 issues waivers at Yellow (pre-drafted).
  if (!st.waiversActive && rank >= COLOR_RANK.YELLOW) botAct(st, { type: "ISSUE_WAIVER", actor: "G4" });

  // From Green onward: NGOs claim, companies fill.
  if (rank >= COLOR_RANK.GREEN) { botClaims(st); botFills(st); }

  // Coordinated mode also secures in-zone NGO warehouses at Orange (cuts landfall loss).
  if (mode === "coordinated" && rank >= COLOR_RANK.ORANGE) {
    for (const s of st.scn.sites)
      if (s.actor === "NGO" && s.kind === "warehouse" && !st.securedWarehouses.has(s.id))
        botAct(st, { type: "SECURE_WAREHOUSE", actor: s.role ?? "N1", payload: { siteId: s.id } });
  }

  lastMile(st);
}
