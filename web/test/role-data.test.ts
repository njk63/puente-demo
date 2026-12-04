// Role-page data test for the coordination platform: for every player entity,
// Home's "Needs your action" (actionItems) must contain only that entity's own open
// records and offer only the actions its role is allowed. Built on a synthetic
// snapshot of the needs model.
import { describe, it, expect } from "vitest";
import { actionItems, moduleActionItems, nextHours, kpis, issueRows } from "../src/role/data";
import { JOINABLE_IDS, groupOf, type RoleGroup } from "@one-list/shared";
import { MODULE_BY_ID } from "../src/role/modules";

// A snapshot (ORANGE, H-20 → game-time 56) seeding one open record for several
// different entities at once.
const snap = {
  clock: { t: 56 },
  frame: { color: "ORANGE", category: 4, hMinus: -20, needsApproved: false, held: false,
    shelters: [{ id: "ACA-01", name: "Shelter · Ciudad Renacimiento", coverage: 0.4 }] },
  scores: { shelterNeedsMetBeforeLandfall: 0.6, trucksStranded: 0, needsFilled: 0.5, needsPosted: 4, needsFilledCount: 1 },
  today: { shelterNeedsMetBeforeLandfall: 0, trucksStranded: 0, needsFilled: null },
  roles: [
    { id: "N1", name: "Cruz Roja Mexicana", actor: "NGO" }, { id: "N2", name: "Red BAMX", actor: "NGO" },
    { id: "N3", name: "Cáritas Acapulco", actor: "NGO" }, { id: "N4", name: "World Central Kitchen", actor: "NGO" },
    { id: "P3", name: "Coca-Cola FEMSA", actor: "COMPANY" }, { id: "G1", name: "National EOC Director", actor: "GOV" },
  ],
  sites: [
    { id: "ACA-01", role: "G2", kind: "shelter", name: "Shelter · Ciudad Renacimiento" },
    { id: "ACA-02", role: "G2", kind: "shelter", name: "Shelter · La Sabana" },
    { id: "COY-01", role: "G2", kind: "shelter", name: "Shelter · Coyuca" },
    { id: "COY-02", role: "G2", kind: "shelter", name: "Shelter · Barra" },
    { id: "ACA-04", role: "G2", kind: "shelter", name: "Shelter · Llano Largo" },
    { id: "CRM-ACA", role: "N1", kind: "warehouse", name: "Cruz Roja Acapulco" },
    { id: "KOF-MEX-DC", role: "P3", kind: "dc", name: "Coca-Cola DC" },
  ],
  zones: [
    { id: "Z-ACA1", name: "Acapulco 1 (Renacimiento · La Sabana · Emiliano Zapata)", shelters: ["ACA-01", "ACA-02"], ngo: "N3" },
    { id: "Z-ACA2", name: "Acapulco 2 (Llano Largo · Pie de la Cuesta · Centro)", shelters: ["ACA-04"], ngo: "N2" },
    { id: "Z-CGR", name: "Costa Grande (Coyuca · Barra)", shelters: ["COY-01", "COY-02"], ngo: "N1" },
  ],
  needs: [
    { id: "ND1", shelterId: "ACA-01", zoneId: "Z-ACA1", commodity: "WAT", qty: 10, people: 300, source: "AI", review: "ai_estimate", status: "open", confidence: "High", postedT: 0 },
    { id: "ND2", shelterId: "ACA-02", zoneId: "Z-ACA1", commodity: "FOD", qty: 5, people: 200, source: "N3", review: "awaiting_eoc", status: "awaiting_eoc", confidence: "Reported", postedT: 50 },
    { id: "ND3", shelterId: "COY-01", zoneId: "Z-CGR", commodity: "WAT", qty: 8, people: 100, source: "AI", review: "validated", status: "claimed", claimedBy: "N1", claimedT: 40, lastUpdateT: 40, confidence: "High", postedT: 0 },
    { id: "ND4", shelterId: "COY-02", zoneId: "Z-CGR", commodity: "GEN", qty: 2, people: 600, source: "AI", review: "validated", status: "filled", claimedBy: "N1", offeredBy: "P1", toSiteId: "CRM-ACA", filledT: 50, atSite: true, confidence: "High", postedT: 0 },
    { id: "ND5", shelterId: "ACA-04", zoneId: "Z-ACA2", commodity: "HYG", qty: 3, people: 100, source: "AI", review: "validated", status: "open", recommendedTo: "N2", confidence: "High", postedT: 0 },
  ],
  requests: [{ id: "R1", type: "waiver", from: "P1", to: "G4", text: "early waiver", status: "open", defaultIfUnanswered: "granted", deadlineT: 60 }],
  issues: [{ id: "U1", type: "uncovered_need", owners: ["G1", "N3"], status: "open", site: "ACA-01", text: "x" }],
  shipments: [{ id: "S1", ownerRole: "P1", actor: "COMPANY", commodity: "GEN", qty: 2, to: "CRM-ACA", status: "in_transit" }],
  bulletins: [{ id: "B1", kind: "color", text: "CNPC alert: Orange", t: 30 }],
  log: [], lastLooked: {}, logLen: 0,
};

// Action types each role group is allowed to fire from Home (plus the _goto helper).
const ALLOWED: Record<RoleGroup, string[]> = {
  government: ["ANSWER_REQUEST", "APPROVE_NEEDS", "VALIDATE_NEED", "ISSUE_WAIVER", "ROUTING_DECISION", "RECORD", "_goto"],
  company: ["ANSWER_REQUEST", "RECORD", "_goto"],
  retail_association: ["ANSWER_REQUEST", "POST_BULLETIN", "RECORD", "_goto"],
  ngo: ["ANSWER_REQUEST", "CLAIM_NEED", "DECLINE_RECOMMENDATION", "UPDATE_CLAIM", "RELEASE_CLAIM", "DELIVER_NEED", "_bulk", "RECORD", "_goto"],
  big_screen: [],
};

describe("actionItems · only your own records, only your allowed actions", () => {
  for (const seat of JOINABLE_IDS) {
    it(`${seat} gets only its own items with allowed actions`, () => {
      const items = actionItems(snap, seat);
      const group = groupOf(seat)!;
      for (const it of items) for (const a of it.actions) expect(ALLOWED[group]).toContain(a.type);
    });
  }

  it("a request is actionable only by its recipient", () => {
    expect(actionItems(snap, "G4").some((i) => i.id === "R1")).toBe(true);  // waiver → G4
    expect(actionItems(snap, "G1").some((i) => i.id === "R1")).toBe(false);
  });

  it("G4 is reminded to issue waivers from Yellow on, with the ISSUE_WAIVER button (hidden once active)", () => {
    // Base snapshot is Orange with waivers off → G4 gets the row; no other seat does.
    const g4 = actionItems(snap, "G4").find((i) => i.id === "issue-waivers");
    expect(g4).toBeTruthy();
    expect(g4!.title).toBe("Issue waivers and crew passes (recommended at Yellow)");
    expect(g4!.actions.map((a) => a.type)).toEqual(["ISSUE_WAIVER"]);
    expect(actionItems(snap, "G1").some((i) => i.id === "issue-waivers")).toBe(false);
    // Hidden once waivers are active.
    const active = { ...snap, frame: { ...snap.frame, waiversActive: true } };
    expect(actionItems(active, "G4").some((i) => i.id === "issue-waivers")).toBe(false);
    // Hidden before Yellow (Green).
    const green = { ...snap, frame: { ...snap.frame, color: "GREEN" } };
    expect(actionItems(green, "G4").some((i) => i.id === "issue-waivers")).toBe(false);
  });

  it("G1 gets the SEDENA routing row (Accept/Negotiate/Reject) only while the order is live and undecided", () => {
    // Base snapshot has no routing order → no row.
    expect(actionItems(snap, "G1").some((i) => i.id === "routing-order")).toBe(false);
    const live = { ...snap, frame: { ...snap.frame, routingOrder: true, routingDecision: null } };
    const row = actionItems(live, "G1").find((i) => i.id === "routing-order");
    expect(row).toBeTruthy();
    expect(row!.title).toBe("SEDENA order: route all aid through the army");
    expect(row!.actions.map((a) => a.type)).toEqual(["ROUTING_DECISION", "ROUTING_DECISION", "ROUTING_DECISION"]);
    expect(row!.actions.map((a) => a.payload.decision)).toEqual(["accept", "negotiate", "reject"]);
    // Only G1 (EOC Director), not another government seat.
    expect(actionItems(live, "G4").some((i) => i.id === "routing-order")).toBe(false);
    // Hidden once a decision is recorded.
    const decided = { ...snap, frame: { ...snap.frame, routingOrder: true, routingDecision: "negotiate" } };
    expect(actionItems(decided, "G1").some((i) => i.id === "routing-order")).toBe(false);
  });

  it("only the EOC validates the AI estimate and reviews awaiting needs", () => {
    expect(actionItems(snap, "G1").some((i) => i.id === "approve-needs")).toBe(true);
    expect(actionItems(snap, "P3").some((i) => i.id === "approve-needs")).toBe(false);
    // Other government seats (e.g. G4) must NOT get the EOC-only validate/review rows —
    // the engine rejects APPROVE_NEEDS/VALIDATE_NEED from non-G1 actors.
    expect(actionItems(snap, "G4").some((i) => i.id === "approve-needs")).toBe(false);
    expect(actionItems(snap, "G4").some((i) => i.id === "rev-ND2")).toBe(false);
    expect(actionItems(snap, "G1").some((i) => i.id === "rev-ND2" && i.actions.some((a) => a.type === "VALIDATE_NEED"))).toBe(true);
    expect(actionItems(snap, "N1").some((i) => i.actions.some((a) => a.type === "VALIDATE_NEED"))).toBe(false);
  });

  it("an NGO's filled needs collapse to one grouped last-mile row (R55), with Deliver all", () => {
    const deliver = actionItems(snap, "N1").find((i) => i.id === "deliver-all");
    expect(deliver).toBeTruthy();
    expect(deliver!.title).toBe("1 filled need ready for the last mile"); // ND4, goods on hand (atSite)
    const bulk = deliver!.actions.find((a) => a.type === "_bulk");
    expect(bulk).toBeTruthy();
    expect(bulk!.payload).toEqual({ action: "DELIVER_NEED", needIds: ["ND4"] });
    expect(actionItems(snap, "N2").some((i) => i.id === "deliver-all")).toBe(false); // N2 didn't claim it
    expect(actionItems(snap, "N1").some((i) => i.id === "upd-ND3" && i.actions.some((a) => a.type === "UPDATE_CLAIM"))).toBe(true);
  });

  it("a recommended need offers Claim/Decline only to the recommended NGO", () => {
    const n2 = actionItems(snap, "N2").find((i) => i.id === "rec-ND5");
    expect(n2).toBeTruthy();
    expect(n2!.actions.map((a) => a.type)).toEqual(expect.arrayContaining(["CLAIM_NEED", "DECLINE_RECOMMENDATION"]));
    expect(actionItems(snap, "N1").some((i) => i.id === "rec-ND5")).toBe(false);
  });

  it("a company sees a row for claimed needs of its items waiting for a supplier", () => {
    expect(actionItems(snap, "P3").some((i) => i.id === "fill")).toBe(true); // ND3 is WAT, claimed, no supplier
  });

  it("CENACED can relay the latest EOC alert to companies", () => {
    expect(actionItems(snap, "P4").some((i) => i.id === "relay" && i.actions.some((a) => a.type === "POST_BULLETIN"))).toBe(true);
  });

  it("every role is reminded to confirm its locations at Orange", () => {
    for (const seat of ["G1", "P3", "N1", "P4"]) {
      const loc = actionItems(snap, seat).find((i) => i.id === "loc-ORANGE");
      expect(loc).toBeTruthy();
      expect(loc!.actions[0].type).toBe("RECORD");
    }
  });
});

describe("issue rows (R55) and the needs model KPIs", () => {
  it("government KPIs read needs posted/filled/unclaimed and shelters short — no 'today'", () => {
    const k = kpis(snap, "G1");
    const byLabel = Object.fromEntries(k.map((x) => [x.label, x.value]));
    expect(byLabel["needs posted"]).toBe("4");          // all except awaiting_eoc
    expect(byLabel["needs filled"]).toBe("1");          // ND4
    expect(byLabel["needs unclaimed"]).toBe("2");       // ND1, ND5
    expect(byLabel["shelters still short"]).toBe("1");  // ACA-01
    expect(k.every((x) => x.today == null)).toBe(true);
  });

  it("many uncovered-need issues collapse to one row naming the lowest three", () => {
    const multi = {
      ...snap,
      frame: { ...snap.frame, shelters: [
        { id: "ACA-01", name: "Shelter · Ciudad Renacimiento", coverage: 0.94 },
        { id: "TEC-01", name: "Shelter · Técpan de Galeana", coverage: 0.03 },
        { id: "SJ-01", name: "Shelter · San Jerónimo de Juárez", coverage: 0.04 },
        { id: "COY-01", name: "Shelter · Coyuca de Benítez", coverage: 0.39 },
      ] },
      issues: ["ACA-01", "TEC-01", "SJ-01", "COY-01"].map((site, i) => ({ id: "U" + i, type: "uncovered_need", owners: ["G1", "N3"], status: "open", site, text: "x" })),
    };
    const rows = issueRows(multi, "G1");
    expect(rows.length).toBe(1);
    expect(rows[0].source).toBe("platform_raised");
    expect(rows[0].title).toBe("4 shelters still short. Lowest: Técpan de Galeana 3%, San Jerónimo de Juárez 4%, Coyuca de Benítez 39%");
  });
});

describe("Next hours ladder is non-empty for every role", () => {
  it("Government at Orange has open items and the next stage's recommendation", () => {
    const l = nextHours(snap, "G1");
    expect(l.now.length).toBeGreaterThan(0);
    expect(l.nextColorSets.length).toBeGreaterThan(0); // "The next stage recommends: …"
  });
  it("a role with no open items still gets the next stage recommendation", () => {
    expect(nextHours(snap, "P4").nextColorSets.length).toBeGreaterThan(0);
  });
});

describe("module pages hide self-linking 'Needs your action' rows (bug fix 2)", () => {
  const MODULE_IDS = Object.keys(MODULE_BY_ID) as (keyof typeof MODULE_BY_ID)[];
  const selfGoto = (items: any[], mod: string) =>
    items.some((i) => i.actions.some((a: any) => a.type === "_goto" && a.payload?.module === mod));

  it("no module page shows a button that just opens that same module, for any seat", () => {
    for (const seat of JOINABLE_IDS) {
      for (const mod of MODULE_IDS) {
        const items = moduleActionItems(snap, seat, mod);
        expect(selfGoto(items, mod), `${seat} on ${mod} still has an "Open in <this module>" button`).toBe(false);
        expect(items.every((i) => i.actions.length > 0), `${seat} on ${mod} has an empty-action row`).toBe(true);
      }
    }
  });

  it("the Government 'needs unclaimed' shortcut is hidden on Needs but kept on Home", () => {
    const home = actionItems(snap, "G1");
    expect(home.some((i) => i.id === "unclaimed")).toBe(true);              // Home keeps the cross-link
    expect(selfGoto(home.filter((i) => i.module === "needs"), "needs")).toBe(true);
    const needs = moduleActionItems(snap, "G1", "needs");
    expect(needs.some((i) => i.id === "unclaimed")).toBe(false);           // Needs hides the self-link
  });

  it("a row with a real action keeps it, only the redundant self-link is dropped", () => {
    // N1's "deliver-all" row has Deliver all (_bulk) + Open in Needs (_goto). On the
    // Needs page the goto is dropped but the real action survives.
    const row = moduleActionItems(snap, "N1", "needs").find((i) => i.id === "deliver-all");
    expect(row).toBeTruthy();
    expect(row!.actions.some((a) => a.type === "_bulk")).toBe(true);
    expect(row!.actions.some((a) => a.type === "_goto")).toBe(false);
  });

  it("cross-links to a different module are kept (not self-links)", () => {
    // A blocked-road issue row lives in Logistics with an 'Open in Logistics' link;
    // shown on another module it would be a kept cross-link. Here we assert the
    // Logistics self-link is dropped on Logistics but the row is a real goto elsewhere.
    const withRoad = { ...snap, issues: [{ id: "BR1", type: "blocked_road", owners: ["N1"], status: "open", text: "Hwy 95D closed" }] };
    const onLogistics = moduleActionItems(withRoad, "N1", "logistics");
    expect(selfGoto(onLogistics, "logistics")).toBe(false); // self-link dropped (row hidden, only button was the goto)
    // On Home the same issue row still carries its 'Open in Logistics' cross-link.
    expect(actionItems(withRoad, "N1").some((i) => i.actions.some((a) => a.type === "_goto" && a.payload?.module === "logistics"))).toBe(true);
  });
});
