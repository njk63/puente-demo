// Acceptance test 1 (§15): scenario loads; a deliberately broken copy fails with
// readable errors. Updated for the coordination platform (no pledges; zones added).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadScenario } from "../src/scenario.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const raw = JSON.parse(readFileSync(join(ROOT, "data", "scenario-delta26.json"), "utf8"));

describe("scenario schema (test 1)", () => {
  it("loads the real Delta-26 scenario (zones present, no pledges/holdings)", () => {
    const s = loadScenario(raw);
    expect(s.meta.name).toBe("Hurricane Delta-26");
    expect(s.sites.length).toBeGreaterThan(20);
    expect(s.zones.length).toBe(4);
    expect((s as any).pledges).toBeUndefined();
    expect((s as any).holdings).toBeUndefined();
    expect((s.meta as any).badge).toBeUndefined();
  });

  it("rejects a broken copy with a readable, field-listing error", () => {
    const broken = structuredClone(raw);
    broken.forecast.track = []; // violates .min(2)
    delete broken.meta.name;    // missing required field
    expect(() => loadScenario(broken)).toThrow(/Invalid scenario/);
    try { loadScenario(broken); } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toMatch(/forecast\.track|meta\.name/);
    }
  });

  it("flags dangling zone references", () => {
    const broken = structuredClone(raw);
    broken.zones[0].shelters[0] = "GHOST-SHELTER";
    expect(() => loadScenario(broken)).toThrow(/GHOST-SHELTER not a site/);
  });
});
