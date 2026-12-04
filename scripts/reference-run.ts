// reference-run.ts (§12.6) — runs the coordinated bots + policy + Today baseline and
// writes data/reference-run.json for /pitch. Deterministic, no network.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, log, nowIso } from "./lib/util.js";
import { loadScenario, runHeadlessGame, todayBaseline } from "@one-list/shared";

function main() {
  const scn = loadScenario(JSON.parse(readFileSync(join(ROOT, "data", "scenario-delta26.json"), "utf8")));
  const puente = runHeadlessGame(scn, "coordinated");
  const policy = runHeadlessGame(scn, "policy");
  const today = todayBaseline(scn);
  const out = {
    generatedAt: nowIso(),
    scenario: scn.meta.name,
    note: "Deterministic reference run: Puente (coordinated bots) vs. policy vs. Today (no shared needs list) baseline.",
    headline: {
      shelterNeedsMetBeforeLandfall: { puente: puente.scores.shelterNeedsMetBeforeLandfall, today: today.shelterNeedsMetBeforeLandfall },
      trucksStranded: { puente: puente.scores.trucksStranded, today: today.trucksStranded },
      duplicateDeliveries: { puente: puente.scores.duplicateDeliveries, today: today.duplicateDeliveries },
      needsFilled: { puente: puente.scores.needsFilled, today: today.needsFilled },
      firstShelterDeliveryH: { puente: puente.scores.firstShelterDeliveryH, today: today.firstShelterDeliveryH },
    },
    puente: puente.scores, policy: policy.scores, today,
  };
  writeFileSync(join(ROOT, "data", "reference-run.json"), JSON.stringify(out, null, 2));
  log(`reference-run → data/reference-run.json`);
  const nf = puente.scores.needsFilled == null ? "—" : `${(puente.scores.needsFilled * 100).toFixed(0)}%`;
  log(`  Puente before-landfall ${(puente.scores.shelterNeedsMetBeforeLandfall * 100).toFixed(0)}% · today ${(today.shelterNeedsMetBeforeLandfall * 100).toFixed(0)}% · stranded ${puente.scores.trucksStranded} · needs filled ${nf} (${puente.scores.needsFilledCount}/${puente.scores.needsPosted})`);
}
main();
