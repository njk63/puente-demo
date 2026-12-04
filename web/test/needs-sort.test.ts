// Needs list is ordered newest-first on every role's Needs page and in Control's
// Needs table (sortNeedsNewest). The headline check: with 111+ needs already posted,
// a need G1 just posted — and a need an NGO just submitted — each lands on the FIRST
// row of its table. Built on the real engine so postedT/id ordering is exercised end
// to end, not mocked.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadScenario, initGame, applyAction, advanceTo } from "@one-list/shared";
import { sortNeedsNewest, needNumber } from "../src/needs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const scn = loadScenario(JSON.parse(readFileSync(join(ROOT, "data", "scenario-delta26.json"), "utf8")));

// N1 owns zone Z-CGR, which contains shelter COY-01 — so a need N1 submits for COY-01
// shows up on N1's own (zone-filtered) Needs page.
const N1_SHELTER = "COY-01";
const N1_ZONE = "Z-CGR";

describe("needs sort · newest first, no row cap", () => {
  it("a just-posted EOC need and a just-submitted NGO need each top their table (111+ needs)", () => {
    const st = initGame(scn);

    // Pad past 111 needs (initGame seeds 60 AI needs). G1 needs post immediately as
    // open/validated; fire enough to clear 111 with headroom.
    for (let i = 0; i < 60; i++) {
      applyAction(st, { type: "SUBMIT_NEED", actor: "G1", payload: { shelterId: "ACA-01", commodity: "WAT", people: 100 } });
    }
    expect(st.needs.length).toBeGreaterThan(111);

    // Advance the clock so the next posts carry a strictly larger postedT than the
    // backlog — the realistic case where a fresh need is also the most recent.
    advanceTo(st, st.t + 10);
    const eoc = applyAction(st, { type: "SUBMIT_NEED", actor: "G1", payload: { shelterId: "ACA-02", commodity: "FOD", people: 150 } });
    expect(eoc.ok).toBe(true);

    // Control's table / G1's page list every need, newest first → the EOC need is row 1.
    const all = sortNeedsNewest(st.needs);
    expect(all.length).toBe(st.needs.length);            // no cap: every need is present
    expect(all[0].id).toBe(eoc.needId);

    // Now an NGO submits. It becomes the newest need overall and the first row of N1's
    // own zone-filtered Needs page.
    advanceTo(st, st.t + 10);
    const ngo = applyAction(st, { type: "SUBMIT_NEED", actor: "N1", payload: { shelterId: N1_SHELTER, commodity: "WAT", people: 120 } });
    expect(ngo.ok).toBe(true);

    expect(sortNeedsNewest(st.needs)[0].id).toBe(ngo.needId);   // newest overall

    // N1's page: filter to its zone (the default for an NGO), then sort — still row 1.
    const n1Rows = sortNeedsNewest(st.needs.filter((n: any) => n.zoneId === N1_ZONE));
    expect(n1Rows[0].id).toBe(ngo.needId);
    expect(st.needs.find((n: any) => n.id === ngo.needId)!.zoneId).toBe(N1_ZONE);
  });

  it("orders by postedT desc, then need number desc; returns a copy", () => {
    const needs = [
      { id: "ND1", postedT: 0 },
      { id: "ND10", postedT: 5 },
      { id: "ND2", postedT: 5 },   // same postedT as ND10 → higher number wins
      { id: "ND3", postedT: 2 },
    ];
    const sorted = sortNeedsNewest(needs);
    expect(sorted.map((n) => n.id)).toEqual(["ND10", "ND2", "ND3", "ND1"]);
    expect(sorted).not.toBe(needs);          // copy, not in place
    expect(needs[0].id).toBe("ND1");         // original untouched
    expect(needNumber({ id: "ND42" })).toBe(42);
  });
});
