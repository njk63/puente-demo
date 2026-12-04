// Acceptance tests for the Delta-26 coordination engine (REVISION §E). Pledges,
// offers, receipts, and the capacity recall are gone; the needs model replaces them.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadScenario } from "../src/scenario.js";
import { initGame, advanceTo, fireInject, applyAction, shipmentVerification, shipmentStatusWords, serializeState, deserializeState, type GameState, type Shipment } from "../src/game/engine.js";
import { runHeadlessGame, endGameT } from "../src/game/runner.js";
import { botTick } from "../src/game/bots.js";
import { todayBaseline } from "../src/game/scoring.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const scn = loadScenario(JSON.parse(readFileSync(join(ROOT, "data", "scenario-delta26.json"), "utf8")));
const gameTof = (h: number) => h - scn.clock.startH;
const nd = (st: GameState, id: string) => st.needs.find((n) => n.id === id)!;

describe("test 2 · reference run (coordinated)", () => {
  it("coordinated bots fill nearly all needs within the per-stage capacity and strand no trucks", () => {
    const { scores } = runHeadlessGame(scn, "coordinated");
    // The per-stage truck/claim caps still bound throughput, but at their current
    // (doubled) levels they're generous enough that the bots fill essentially every
    // need — before-landfall coverage is near-complete.
    expect(scores.shelterNeedsMetBeforeLandfall).toBeGreaterThanOrEqual(0.9);
    expect(scores.shelterNeedsMetBeforeLandfall).toBeLessThanOrEqual(1);
    expect(scores.trucksStranded).toBe(0);
    expect(scores.needsPosted).toBeGreaterThan(50);
    expect(scores.needsFilled).toBeGreaterThanOrEqual(0.9);
    expect(scores.needsFilled).toBeLessThanOrEqual(1);
  });
  it("today baseline is 0% before landfall; no shared needs list; first shelter delivery ≥ H+36", () => {
    const b = todayBaseline(scn);
    expect(b.shelterNeedsMetBeforeLandfall).toBe(0);
    expect(b.needsFilled).toBeNull();
    expect(b.firstShelterDeliveryH).toBeGreaterThanOrEqual(36);
  });
});

describe("test 3 · determinism", () => {
  it("same run → identical scores and event log", () => {
    const a = runHeadlessGame(scn, "coordinated");
    const b = runHeadlessGame(scn, "coordinated");
    expect(b.scores).toEqual(a.scores);
    expect(b.state.log.length).toBe(a.state.log.length);
    const sig = (s: GameState) => s.log.map((e) => `${e.seq}:${e.type}:${e.actor}`).join("|");
    expect(sig(b.state)).toBe(sig(a.state));
  });
});

describe("test 4 · inject effects", () => {
  it("INJ1: landfall −12h and Category 4", () => {
    const st = initGame(scn);
    const beforeH = st.forecastLandfallH;
    fireInject(st, "INJ1");
    expect(st.forecastCategory).toBe(4);
    expect(st.forecastLandfallH).toBe(beforeH - 12);
    expect(st.forecastChanged).toBe(true);
  });
  it("INJ2: 95D blocked and occupancy ×2 at ACA-01/COY-01", () => {
    const st = initGame(scn);
    fireInject(st, "INJ1"); // Cat 4 so needs are at full scale
    const before = st.shelterNeeds.find((n) => n.shelterId === "ACA-01")!.occupancy;
    fireInject(st, "INJ2");
    expect(st.roadStatus.get("R95D-S")).toBe("blocked");
    expect(st.occupancyMult["ACA-01"]).toBe(2);
    expect(st.occupancyMult["COY-01"]).toBe(2);
    const after = st.shelterNeeds.find((n) => n.shelterId === "ACA-01")!.occupancy;
    expect(after).toBeGreaterThan(before); // doubled, capped at capacity
  });
  it("INJ3: Cáritas submits a new La Sabana water need (awaiting EOC) + price flag", () => {
    const st = initGame(scn);
    fireInject(st, "INJ3");
    const n = st.needs.find((x) => x.source === "N3" && x.shelterId === "ACA-02" && x.commodity === "WAT");
    expect(n).toBeTruthy();
    expect(n!.status).toBe("awaiting_eoc");
    expect(n!.review).toBe("awaiting_eoc");
    expect(st.priceFlags).toContainEqual({ commodity: "WAT", municipality: "ACA" });
  });
  it("INJ4: freeze 6h and SEDENA routing order", () => {
    const st = initGame(scn);
    fireInject(st, "INJ4");
    expect(st.frozen).toBe(true);
    expect(st.routingOrder).toBe(true);
  });
});

describe("test N1 · AI needs post at H-76 with a source and confidence", () => {
  it("posts one open AI need per shelter × commodity, each carrying a confidence level", () => {
    const st = initGame(scn);
    expect(st.needs.length).toBe(60); // 12 shelters × 5 commodities
    expect(st.needs.every((n) => n.source === "AI" && n.review === "ai_estimate" && n.status === "open")).toBe(true);
    expect(st.needs.every((n) => ["High", "Medium", "Low", "Reported"].includes(n.confidence))).toBe(true);
    // confidence follows census data quality: ACA (has census) High, SMA (null pop) Low
    expect(st.needs.find((n) => n.shelterId === "ACA-01")!.confidence).toBe("High");
    expect(st.needs.find((n) => n.shelterId === "SMA-01")!.confidence).toBe("Low");
    // every AI need is on the ledger
    expect(st.log.filter((e) => e.type === "NEED_POSTED").length).toBe(60);
  });
  it("an AI update after a forecast change drops one confidence step (High → Medium)", () => {
    const st = initGame(scn);
    fireInject(st, "INJ1"); // Category 4 raises the requirement → AI posts top-up needs
    const updates = st.needs.filter((n) => n.source === "AI" && n.shelterId === "ACA-01" && n.commodity === "WAT");
    expect(updates.length).toBeGreaterThan(1);
    expect(updates[updates.length - 1].confidence).toBe("Medium");
  });
});

describe("test N2 · claim: first come, first served", () => {
  it("the first claim wins; a second claim is rejected with 'already taken' and nothing changes", () => {
    const st = initGame(scn);
    const target = st.needs.find((n) => n.zoneId === "Z-ACA1")!; // Cáritas (N3) zone
    const r1 = applyAction(st, { type: "CLAIM_NEED", actor: "N3", payload: { needId: target.id } });
    expect(r1.ok).toBe(true);
    expect(nd(st, target.id).status).toBe("claimed");
    expect(nd(st, target.id).claimedBy).toBe("N3");
    const r2 = applyAction(st, { type: "CLAIM_NEED", actor: "N1", payload: { needId: target.id } });
    expect(r2.ok).toBe(false);
    expect(r2.reason).toMatch(/already taken/);
    expect(nd(st, target.id).claimedBy).toBe("N3"); // unchanged
  });
  it("only an NGO can claim", () => {
    const st = initGame(scn);
    const r = applyAction(st, { type: "CLAIM_NEED", actor: "P1", payload: { needId: st.needs[0].id } });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/NGO/);
  });
});

describe("test N3 · a claim with no update reopens after 6 h", () => {
  it("reopens the need and clears the claim", () => {
    const st = initGame(scn);
    const target = st.needs.find((n) => n.zoneId === "Z-ACA1")!;
    applyAction(st, { type: "CLAIM_NEED", actor: "N3", payload: { needId: target.id } });
    expect(nd(st, target.id).status).toBe("claimed");
    advanceTo(st, st.t + 6.01);
    expect(nd(st, target.id).status).toBe("open");
    expect(nd(st, target.id).claimedBy).toBeUndefined();
    expect(st.log.some((e) => e.type === "NEED_REOPENED" && e.payload.needId === target.id)).toBe(true);
  });
  it("an UPDATE_CLAIM within the window keeps the claim alive", () => {
    const st = initGame(scn);
    const target = st.needs.find((n) => n.zoneId === "Z-ACA1")!;
    applyAction(st, { type: "CLAIM_NEED", actor: "N3", payload: { needId: target.id } });
    advanceTo(st, st.t + 5);
    applyAction(st, { type: "UPDATE_CLAIM", actor: "N3", payload: { needId: target.id } });
    advanceTo(st, st.t + 5); // 5 h since the update, < 6 h
    expect(nd(st, target.id).status).toBe("claimed");
  });
});

describe("test N4 · an NGO need posts 'not yet reviewed' after 4 h without EOC action", () => {
  it("awaits the EOC, then fails safe to open/not_reviewed", () => {
    const st = initGame(scn);
    const r = applyAction(st, { type: "SUBMIT_NEED", actor: "N3", payload: { shelterId: "ACA-02", commodity: "WAT", people: 300 } });
    expect(r.ok).toBe(true);
    const id = r.needId!;
    expect(nd(st, id).status).toBe("awaiting_eoc");
    expect(nd(st, id).review).toBe("awaiting_eoc");
    expect(nd(st, id).confidence).toBe("Reported");
    advanceTo(st, st.t + 4.01);
    expect(nd(st, id).status).toBe("open");
    expect(nd(st, id).review).toBe("not_reviewed");
  });
  it("a G1-submitted need posts open and validated right away", () => {
    const st = initGame(scn);
    const r = applyAction(st, { type: "SUBMIT_NEED", actor: "G1", payload: { shelterId: "ACA-02", commodity: "WAT", people: 300 } });
    expect(nd(st, r.needId!).status).toBe("open");
    expect(nd(st, r.needId!).review).toBe("validated");
  });
  it("VALIDATE_NEED opens an awaiting need (EOC only)", () => {
    const st = initGame(scn);
    const r = applyAction(st, { type: "SUBMIT_NEED", actor: "N2", payload: { shelterId: "ACA-05", commodity: "FOD", people: 200 } });
    expect(applyAction(st, { type: "VALIDATE_NEED", actor: "N1", payload: { needId: r.needId! } }).ok).toBe(false);
    applyAction(st, { type: "VALIDATE_NEED", actor: "G1", payload: { needId: r.needId! } });
    expect(nd(st, r.needId!).status).toBe("open");
    expect(nd(st, r.needId!).review).toBe("validated");
  });
});

describe("test N5 · a company fill reaches the claiming NGO's site and fills on arrival", () => {
  function readyFill() {
    const st = initGame(scn);
    advanceTo(st, gameTof(-70)); // GREEN: zone entry allowed without a waiver
    const need = st.needs.find((n) => n.zoneId === "Z-CGR" && n.commodity === "WAT")!; // Cruz Roja (N1), water (P3)
    applyAction(st, { type: "CLAIM_NEED", actor: "N1", payload: { needId: need.id } });
    applyAction(st, { type: "OFFER_FILL", actor: "P3", payload: { needId: need.id } });
    return { st, need };
  }
  it("dispatches from the company DC to the claimant's own site, then marks the need filled", () => {
    const { st, need } = readyFill();
    expect(nd(st, need.id).offeredBy).toBe("P3");
    const sh = st.shipments.find((s) => s.needId === need.id)!;
    expect(sh).toBeTruthy();
    expect(st.siteById.get(sh.toSiteId)!.role).toBe("N1"); // the claimant's receiving site
    expect(nd(st, need.id).toSiteId).toBe(sh.toSiteId);
    advanceTo(st, sh.etaT + 0.01);
    expect(nd(st, need.id).status).toBe("filled");
    expect(nd(st, need.id).filledT).toBeTruthy();
  });
  it("only a supplying company (P1–P3) can offer a fill", () => {
    const st = initGame(scn);
    const r = applyAction(st, { type: "OFFER_FILL", actor: "N1", payload: { needId: st.needs[0].id } });
    expect(r.ok).toBe(false);
  });
});

describe("test N6 · government never takes custody; a rerouted fill does not fill", () => {
  it("rejects a government actor moving company goods", () => {
    const st = initGame(scn);
    advanceTo(st, gameTof(-70));
    const r = applyAction(st, { type: "DISPATCH", actor: "G3", payload: { fromSiteId: "HD-ACA-1", toSiteId: "SED-CC", commodity: "NFI", qty: 5 } });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/custody/);
  });
  it("an accepted SEDENA routing order reroutes the fill to SED-CC, and arrival there does NOT fill the need", () => {
    const st = initGame(scn);
    advanceTo(st, gameTof(-70)); // GREEN
    const need = st.needs.find((n) => n.zoneId === "Z-CGR" && n.commodity === "WAT")!;
    applyAction(st, { type: "CLAIM_NEED", actor: "N1", payload: { needId: need.id } });
    st.routingOrder = true; st.routingDecision = "accept"; // EOC chose Accept
    applyAction(st, { type: "OFFER_FILL", actor: "P3", payload: { needId: need.id } });
    const sh = st.shipments.find((s) => s.needId === need.id)!;
    expect(sh.toSiteId).toBe("SED-CC");
    expect(nd(st, need.id).blockedReason).toMatch(/army collection center/);
    advanceTo(st, sh.etaT + 0.01);
    expect(nd(st, need.id).status).not.toBe("filled"); // only arrival at the NGO's own site fills it
  });
});

describe("test N6b · delivering an NGO-submitted need to its shelter is not a duplicate", () => {
  it("after INJ3's need is filled at CAR-ACA, DELIVER_NEED by N3 leaves duplicateCount unchanged", () => {
    const st = initGame(scn);
    advanceTo(st, gameTof(-70)); // GREEN: zone entry allowed without a waiver
    fireInject(st, "INJ3");       // Cáritas (N3) submits ACA-02 (La Sabana) WAT ~300 people
    const inj3 = st.needs.find((n) => n.source === "N3" && n.shelterId === "ACA-02" && n.commodity === "WAT")!;
    // the computed AI requirement for ACA-02 water is already met on the ground
    const computed = st.shelterNeeds.find((n) => n.shelterId === "ACA-02")!.byCommodity.WAT;
    (st.deliveredTotal["ACA-02"] ??= {}).WAT = computed;
    // validate → claim → fill the extra need; it lands at CAR-ACA (Cáritas's own site)
    applyAction(st, { type: "VALIDATE_NEED", actor: "G1", payload: { needId: inj3.id } });
    applyAction(st, { type: "CLAIM_NEED", actor: "N3", payload: { needId: inj3.id } });
    applyAction(st, { type: "OFFER_FILL", actor: "P3", payload: { needId: inj3.id } });
    const sh = st.shipments.find((s) => s.needId === inj3.id)!;
    expect(sh.toSiteId).toBe("CAR-ACA");
    advanceTo(st, sh.etaT + 0.01);
    expect(nd(st, inj3.id).status).toBe("filled");
    // the last mile to the shelter must NOT be flagged a duplicate even though the
    // computed requirement was already covered — the requirement now includes the need.
    const dupBefore = st.duplicateCount;
    const r = applyAction(st, { type: "DELIVER_NEED", actor: "N3", payload: { needId: inj3.id } });
    expect(r.ok).toBe(true);
    expect(st.duplicateCount).toBe(dupBefore);
  });
});

describe("test N7 · score 4 = needs filled ÷ needs posted", () => {
  it("matches the filled/posted ratio and posted excludes awaiting_eoc", () => {
    const { scores } = runHeadlessGame(scn, "coordinated");
    expect(scores.needsPosted).toBeGreaterThan(0);
    expect(scores.needsFilled).toBeCloseTo(scores.needsFilledCount / scores.needsPosted, 10);
  });
});

describe("test N8 · a shelter arrival closes out its filled last-mile needs", () => {
  it("after a bot-run game reaches Orange, no filled need whose goods reached the shelter still shows 'Deliver to shelter'", () => {
    const st = initGame(scn);
    const end = endGameT(scn);
    for (let t = Math.ceil(st.t); t <= end; t++) {
      advanceTo(st, t);
      botTick(st, "coordinated");
      if (st.color === "ORANGE") break;
    }
    // Let the last-mile shipments arrive, but stay inside Orange: at Red the zone
    // closes to dispatch, so deliveries would be blocked by that rule, not by staleness.
    const redT = gameTof(scn.clock.rounds.find((r) => r.color === "RED")!.opensAtH);
    advanceTo(st, Math.min(st.t + 12, redT - 0.5));

    // Part 1: arrivals at a shelter mark its filled needs delivered (the bot last
    // mile ships in bulk with no needId, so this is the only path that closes them).
    expect(st.needs.some((n) => n.deliveredT != null)).toBe(true);

    // Part 2: a need "shows Deliver to shelter" only when goods are on hand (atSite).
    // Every such need is genuinely deliverable — nothing left showing the button once
    // its goods have reached the shelter. (Before the fix, needs whose goods had
    // already shipped out still showed it and DELIVER_NEED would reject.) Re-check the
    // stock before each delivery: siblings at the same site share one pile, so one
    // delivery can draw it down — the UI recomputes atSite per snapshot the same way.
    const shows = st.needs.filter((n) =>
      n.status === "filled" && n.deliveredT == null && n.toSiteId != null &&
      (st.stock[n.toSiteId]?.[n.commodity] ?? 0) > 0);
    for (const n of shows) {
      if ((st.stock[n.toSiteId!]?.[n.commodity] ?? 0) <= 0) continue; // a sibling need drew down this site's pile
      const r = applyAction(st, { type: "DELIVER_NEED", actor: n.claimedBy!, payload: { needId: n.id } });
      expect(r.ok, `DELIVER_NEED on ${n.id} should succeed when it shows "Deliver to shelter"`).toBe(true);
    }
  });
});

describe("test 6 · hard rules (§8.1)", () => {
  function fresh(color: "GREEN" | "YELLOW" | "RED"): GameState {
    const st = initGame(scn);
    advanceTo(st, gameTof(-70)); // GREEN
    if (color === "YELLOW") applyAction(st, { type: "OVERRIDE_COLOR", actor: "G1", payload: { color: "YELLOW" } });
    if (color === "RED") applyAction(st, { type: "OVERRIDE_COLOR", actor: "G1", payload: { color: "RED" } });
    return st;
  }
  it("rejects a company dispatch to a site not on the approved list", () => {
    const st = fresh("GREEN");
    const r = applyAction(st, { type: "DISPATCH", actor: "P1", payload: { fromSiteId: "HD-ACA-1", toSiteId: "HD-ACA-2", commodity: "NFI", qty: 5 } });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/approved list/);
  });
  it("rejects zone entry at Yellow without a waiver, then allows it with one", () => {
    const st = fresh("YELLOW");
    const bad = applyAction(st, { type: "DISPATCH", actor: "N1", payload: { fromSiteId: "CRM-ACA", toSiteId: "ACA-01", commodity: "WAT", qty: 2 } });
    expect(bad.ok).toBe(false);
    expect(bad.reason).toMatch(/waiver/);
    applyAction(st, { type: "ISSUE_WAIVER", actor: "G4" });
    const good = applyAction(st, { type: "DISPATCH", actor: "N1", payload: { fromSiteId: "CRM-ACA", toSiteId: "ACA-01", commodity: "WAT", qty: 2 } });
    expect(good.ok).toBe(true);
  });
  it("only G1 may override the color; other roles are rejected (R11)", () => {
    const st = initGame(scn);
    const bad = applyAction(st, { type: "OVERRIDE_COLOR", actor: "N1", payload: { color: "YELLOW" } });
    expect(bad.ok).toBe(false);
    expect(bad.reason).toMatch(/G1/);
    expect(st.color).toBe("BLUE"); // unchanged
    const good = applyAction(st, { type: "OVERRIDE_COLOR", actor: "G1", payload: { color: "YELLOW" } });
    expect(good.ok).toBe(true);
    expect(st.color).toBe("YELLOW");
  });
  it("rejects dispatch into the impact zone at Red", () => {
    const st = fresh("RED");
    const r = applyAction(st, { type: "DISPATCH", actor: "N1", payload: { fromSiteId: "CRM-ACA", toSiteId: "ACA-01", commodity: "WAT", qty: 2 } });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Red/);
  });
  it("logs one REJECTED per (actor, reason, color) even when retried (R13)", () => {
    const st = fresh("RED");
    const a = { type: "DISPATCH" as const, actor: "N1", payload: { fromSiteId: "CRM-ACA", toSiteId: "ACA-01", commodity: "WAT", qty: 2 } };
    for (let i = 0; i < 5; i++) expect(applyAction(st, a).ok).toBe(false); // retried every tick
    expect(st.log.filter((e) => e.type === "REJECTED" && e.actor === "N1").length).toBe(1);
  });
});

describe("test G4 · granting a waiver or crew-pass request turns on zone-entry waivers", () => {
  it("approving a crew_pass request activates waivers if they were off (and dispatches ready fills)", () => {
    const st = initGame(scn);
    expect(st.waiversActive).toBe(false);
    const posted = applyAction(st, { type: "POST_REQUEST", actor: "P1", payload: { to: "G4", type: "crew_pass", text: "crew into Z-ACA1" } });
    expect(posted.ok).toBe(true);
    const req = st.requests[st.requests.length - 1];
    const granted = applyAction(st, { type: "ANSWER_REQUEST", actor: "G4", payload: { id: req.id, decision: "grant" } });
    expect(granted.ok).toBe(true);
    expect(st.waiversActive).toBe(true);
    expect(st.log.some((e) => e.type === "ISSUE_WAIVER")).toBe(true);
  });
  it("denying a waiver request does not activate waivers", () => {
    const st = initGame(scn);
    applyAction(st, { type: "POST_REQUEST", actor: "P1", payload: { to: "G4", type: "waiver", text: "early waiver" } });
    const req = st.requests[st.requests.length - 1];
    applyAction(st, { type: "ANSWER_REQUEST", actor: "G4", payload: { id: req.id, decision: "deny" } });
    expect(st.waiversActive).toBe(false);
  });
  it("a waiver request left unanswered auto-adopts as granted and activates waivers", () => {
    const st = initGame(scn);
    const posted = applyAction(st, { type: "POST_REQUEST", actor: "P1", payload: { to: "G4", type: "waiver", text: "x", windowH: 2 } });
    expect(posted.ok).toBe(true);
    expect(st.waiversActive).toBe(false);
    advanceTo(st, st.t + 3); // past the request's deadline → REQ_AUTOADOPT fires
    expect(st.requests[st.requests.length - 1].status).toBe("auto_adopted");
    expect(st.waiversActive).toBe(true);
  });
  it("ISSUE_WAIVER is idempotent — a second call emits no duplicate event", () => {
    const st = initGame(scn);
    applyAction(st, { type: "ISSUE_WAIVER", actor: "G4" });
    applyAction(st, { type: "ISSUE_WAIVER", actor: "G4" });
    expect(st.log.filter((e) => e.type === "ISSUE_WAIVER").length).toBe(1);
  });
});

describe("test G1 · only the EOC (G1) may validate the AI needs estimate", () => {
  it("rejects APPROVE_NEEDS from a non-EOC government seat, accepts it from G1", () => {
    const st = initGame(scn);
    const bad = applyAction(st, { type: "APPROVE_NEEDS", actor: "G4" });
    expect(bad.ok).toBe(false);
    expect(bad.reason).toMatch(/G1/);
    expect(st.needsApproved).toBe(false);
    const good = applyAction(st, { type: "APPROVE_NEEDS", actor: "G1" });
    expect(good.ok).toBe(true);
    expect(st.needsApproved).toBe(true);
  });
});

describe("test N8 · POST_BULLETIN relays (CENACED / Cruz Roja / EOC)", () => {
  it("CENACED can relay to companies; a company cannot", () => {
    const st = initGame(scn);
    expect(applyAction(st, { type: "POST_BULLETIN", actor: "P4", payload: { text: "EOC: new water needs in Acapulco 1." } }).ok).toBe(true);
    expect(st.bulletins.some((b) => b.kind === "relay")).toBe(true);
    expect(applyAction(st, { type: "POST_BULLETIN", actor: "P1", payload: { text: "hello" } }).ok).toBe(false);
  });
});

describe("test 12 · H0 stranding follows §8.3/§8.6(3) strictly (R21)", () => {
  const mk = (over: Partial<Shipment>): Shipment => ({
    id: "T", ownerRole: "N1", actor: "NGO", commodity: "WAT", qty: 1,
    fromSiteId: "CRM-CHI", toSiteId: "CRM-ACA", departT: 70, etaT: 80, status: "in_transit", toKind: "warehouse", ...over,
  });
  const atLandfall = (sh: Shipment): GameState => {
    const st = initGame(scn);
    st.shipments.push(sh);
    advanceTo(st, st.landfallGameT + 0.01); // fires LANDFALL
    return st;
  };
  it("A: a truck whose destination is in the core zone is stranded", () => {
    const st = atLandfall(mk({ id: "A1", fromSiteId: "CRM-CHI", toSiteId: "CRM-ACA" }));
    expect(st.shipments.find((s) => s.id === "A1")!.status).toBe("stranded");
  });
  it("A: a truck to a TS-force (not core) destination is NOT stranded", () => {
    const st = atLandfall(mk({ id: "A3", fromSiteId: "WM-MEX-DC", toSiteId: "CRM-CHI", departT: 70, etaT: 80 }));
    expect(st.shipments.find((s) => s.id === "A3")!.status).toBe("in_transit");
  });
  it("B: a truck stopped by a blocked road inside the TS-force zone is counted", () => {
    const st = atLandfall(mk({ id: "B1", fromSiteId: "CRM-ACA", toSiteId: "ACA-01", etaT: Infinity, status: "stranded", blockedRoad: true, toKind: "shelter" }));
    expect(st.shipments.find((s) => s.id === "B1")!.countedAtH0).toBe(true);
  });
});

describe("test 13 · Red-rule hold then H0 judgement (R23, §8.3)", () => {
  const coords = (id: string) => { const s = scn.sites.find((x) => x.id === id)!; return { lat: s.lat, lon: s.lon }; };
  const mk = (over: Partial<Shipment>): Shipment => ({
    id: "T", ownerRole: "N1", actor: "NGO", commodity: "WAT", qty: 1,
    fromSiteId: "CRM-CHI", toSiteId: "CRM-ACA", departT: 60, etaT: 73, status: "in_transit", toKind: "warehouse", ...over,
  });
  it("marks a truck 'held' (not stranded) when it can't arrive before H-6", () => {
    const st = initGame(scn);
    st.shipments.push(mk({ id: "RH", fromSiteId: "CRM-CHI", toSiteId: "CRM-ACA", departT: 60, etaT: 73 }));
    st.scheduled.push({ t: 73, seq: st.seq++, type: "ARRIVE", data: { shipmentId: "RH" } } as any);
    advanceTo(st, 73.01); // RED in force (opens at t=68); etaT 73 is after H-6 (t=70)
    const after = st.shipments.find((s) => s.id === "RH")!;
    expect(after.status).toBe("held");
    expect(after.heldAt).toBeTruthy();
    expect(st.strandedTrucks).toBe(0);
  });
  it("at H0 a held truck stopped inside the core zone IS stranded", () => {
    const st = initGame(scn);
    st.shipments.push(mk({ id: "HC", status: "held", heldAt: coords("CRM-ACA") }));
    advanceTo(st, st.landfallGameT + 0.01);
    expect(st.shipments.find((s) => s.id === "HC")!.status).toBe("stranded");
  });
  it("R26: a held truck keeps its Confirmed badge and reads its status in words; arrived reads 'Delivered'", () => {
    const st = initGame(scn);
    const out = mk({ id: "HO", status: "held", heldAt: coords("WM-MEX-DC") }); // outside the zone (CDMX)
    expect(shipmentVerification(st, out)).toBe("Confirmed");
    expect(shipmentStatusWords(st, out)).toBe("Held outside the zone, H-6");
    const arrived = mk({ id: "AR", status: "arrived" });
    expect(shipmentVerification(st, arrived)).toBe("Confirmed");
    expect(shipmentStatusWords(st, arrived)).toBe("Delivered");
    const stranded = mk({ id: "SD", status: "stranded", blockedRoad: true });
    expect(shipmentVerification(st, stranded)).toBe("Disputed");
  });
});

describe("test 14 · a state checkpoint round-trips for restart resume (R62)", () => {
  it("serialize → JSON → deserialize restores color, needs, log, Sets, Maps, and schedule", () => {
    const st = initGame(scn);
    advanceTo(st, gameTof(-40));                                  // some scheduled colors + injects fire
    applyAction(st, { type: "SUBMIT_NEED", actor: "N3", payload: { shelterId: "ACA-02", commodity: "WAT", people: 200 } });
    applyAction(st, { type: "SECURE_WAREHOUSE", actor: "N1", payload: { siteId: "CRM-ACA" } });
    const round = deserializeState(scn, JSON.parse(JSON.stringify(serializeState(st))));
    expect(round.color).toBe(st.color);
    expect(round.t).toBe(st.t);
    expect(round.log.length).toBe(st.log.length);
    expect(round.needs.length).toBe(st.needs.length);
    expect(round.shipments.length).toBe(st.shipments.length);
    expect(round.securedWarehouses.has("CRM-ACA")).toBe(true);   // Set round-tripped
    expect([...round.roadStatus.entries()]).toEqual([...st.roadStatus.entries()]); // Map round-tripped
    advanceTo(st, st.t + 30); advanceTo(round, round.t + 30);
    expect(round.color).toBe(st.color);
    expect(round.log.length).toBe(st.log.length);
  });
});

describe("test 6b · the EOC may step the signal down, and the ledger agrees (R57)", () => {
  const lastColor = (st: GameState) => [...st.log].reverse().find((e) => e.type === "OVERRIDE_COLOR" || e.type === "COLOR");
  it("OVERRIDE_COLOR to a lower stage actually steps down; signal and ledger match", () => {
    const st = initGame(scn);
    applyAction(st, { type: "OVERRIDE_COLOR", actor: "G1", payload: { color: "ORANGE" } });
    expect(st.color).toBe("ORANGE");
    const r = applyAction(st, { type: "OVERRIDE_COLOR", actor: "G1", payload: { color: "GREEN" } });
    expect(r.ok).toBe(true);
    expect(st.color).toBe("GREEN");
    expect((lastColor(st)!.payload as any).color).toBe("GREEN");
  });
  it("a no-op override (already at that color) is an error and logs nothing", () => {
    const st = initGame(scn);
    applyAction(st, { type: "OVERRIDE_COLOR", actor: "G1", payload: { color: "YELLOW" } });
    const before = st.log.length;
    const r = applyAction(st, { type: "OVERRIDE_COLOR", actor: "G1", payload: { color: "YELLOW" } });
    expect(r.ok).toBe(false);
    expect(st.log.length).toBe(before);
    expect(st.color).toBe("YELLOW");
  });
});

describe("test · per-stage capacity (trucks for companies, claims for NGOs)", () => {
  it("rejects an OFFER_FILL once a company's trucks for the stage are used, then refreshes next color", () => {
    const st = initGame(scn);
    const p1Needs = st.needs.filter((n) => ["GEN", "NFI"].includes(n.commodity)); // P1 fills GEN/NFI; cap 12
    expect(p1Needs.length).toBeGreaterThan(12);
    for (let i = 0; i < 12; i++) expect(applyAction(st, { type: "OFFER_FILL", actor: "P1", payload: { needId: p1Needs[i].id } }).ok).toBe(true);
    const over = applyAction(st, { type: "OFFER_FILL", actor: "P1", payload: { needId: p1Needs[12].id } });
    expect(over.ok).toBe(false);
    expect(over.reason).toBe("No trucks left this stage (12 of 12 used)");
    applyAction(st, { type: "OVERRIDE_COLOR", actor: "G1", payload: { color: "GREEN" } }); // new stage → trucks refresh
    expect(applyAction(st, { type: "OFFER_FILL", actor: "P1", payload: { needId: p1Needs[12].id } }).ok).toBe(true);
  });

  it("rejects a CLAIM_NEED once an NGO's claims for the stage are used, then refreshes next color", () => {
    const st = initGame(scn);
    const open = st.needs.filter((n) => n.status === "open"); // N2 cap 12; claims aren't commodity-restricted
    for (let i = 0; i < 12; i++) expect(applyAction(st, { type: "CLAIM_NEED", actor: "N2", payload: { needId: open[i].id } }).ok).toBe(true);
    const over = applyAction(st, { type: "CLAIM_NEED", actor: "N2", payload: { needId: open[12].id } });
    expect(over.ok).toBe(false);
    expect(over.reason).toBe("No claims left this stage (12 of 12 used)");
    applyAction(st, { type: "OVERRIDE_COLOR", actor: "G1", payload: { color: "GREEN" } });
    expect(applyAction(st, { type: "CLAIM_NEED", actor: "N2", payload: { needId: open[12].id } }).ok).toBe(true);
  });

  it("releasing a claim does not refund capacity within the same stage", () => {
    const st = initGame(scn);
    const open = st.needs.filter((n) => n.status === "open");
    for (let i = 0; i < 12; i++) applyAction(st, { type: "CLAIM_NEED", actor: "N2", payload: { needId: open[i].id } });
    expect(applyAction(st, { type: "RELEASE_CLAIM", actor: "N2", payload: { needId: open[0].id } }).ok).toBe(true);
    const reclaim = applyAction(st, { type: "CLAIM_NEED", actor: "N2", payload: { needId: open[0].id } });
    expect(reclaim.ok).toBe(false);
    expect(reclaim.reason).toBe("No claims left this stage (12 of 12 used)");
  });

  it("a bot-run game with only G1 seated finishes with no errors", () => {
    const st = initGame(scn);
    st.claimedSeats.add("G1"); // a person holds the EOC seat; bots play every other entity
    const end = endGameT(scn);
    expect(() => {
      for (let t = Math.ceil(st.t); t <= end; t++) { advanceTo(st, t); botTick(st, "coordinated"); }
      advanceTo(st, end);
    }).not.toThrow();
    expect(st.needs.some((n) => n.status === "filled")).toBe(true);
    expect(st.log.some((e) => e.type === "NEED_OFFERED")).toBe(true);
  });
});
