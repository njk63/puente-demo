// fetch-risk.ts — subnational risk / vulnerability. Tries INFORM Subnational
// Latin America & Caribbean (admin-1); falls back to INFORM country-level, then
// to a clearly-illustrative index (§6.0). Any illustrative value is tagged so
// build-baseline attaches the illustrative badge. Timebox 30 min.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { MAIN } from "./lib/util.js";
import { RAW, log, nowIso, writeManifest, budget, fetchJson } from "./lib/util.js";
import type { Source } from "@one-list/shared";

// INFORM country-level risk (JRC DRMKC). Subnational LAC is published as
// spreadsheets, not a stable API, so within the timebox we take country-level
// INFORM where reachable and fall back to illustrative otherwise.
const INFORM_URL =
  "https://drmkc.jrc.ec.europa.eu/Inform-Index/API/InformAPI/countries/Scores/?WorkflowId=464&IndicatorId=INFORM";

interface RiskRow { countryCode: string; vulnerability: number; basis: string; illustrative: boolean }

// Deterministic illustrative 0..1 index (NOT real) — labeled illustrative.
const ILLUSTRATIVE: Record<string, number> = {
  MEX: 0.45, GTM: 0.60, BLZ: 0.42, SLV: 0.52, HND: 0.63, NIC: 0.58,
  CRI: 0.35, PAN: 0.40, CUB: 0.44, JAM: 0.46, HTI: 0.78, DOM: 0.47, BHS: 0.38,
};

function normalize(score: number): number {
  // INFORM scores are 0..10; map to 0..1.
  return Math.max(0, Math.min(1, score / 10));
}

async function main() {
  log("fetch-risk: INFORM subnational/country risk");
  mkdirSync(RAW, { recursive: true });
  const b = budget(30 * 60_000);
  const rows: RiskRow[] = [];
  let informOk = false;
  try {
    const json = await fetchJson<any[]>(INFORM_URL, 60_000);
    const byIso = new Map<string, number>();
    for (const r of json) {
      const iso = r.Iso3 ?? r.ISO3 ?? r.iso3;
      const score = Number(r.INFORMRiskValue ?? r.Value ?? r.score);
      if (iso && Number.isFinite(score)) byIso.set(iso, score);
    }
    for (const iso of MAIN) {
      if (byIso.has(iso)) rows.push({ countryCode: iso, vulnerability: normalize(byIso.get(iso)!), basis: "INFORM country-level", illustrative: false });
    }
    informOk = rows.length >= MAIN.length / 2;
    log(`  INFORM returned risk for ${rows.length}/${MAIN.length} countries`);
  } catch (e) {
    log(`  ✗ INFORM: ${(e as Error).message}`);
  }
  if (b.expired()) log("  risk timebox hit");

  // Fill any country INFORM missed with the labeled illustrative index.
  for (const iso of MAIN) {
    if (!rows.find((r) => r.countryCode === iso)) {
      rows.push({ countryCode: iso, vulnerability: ILLUSTRATIVE[iso] ?? 0.5, basis: "illustrative", illustrative: true });
    }
  }
  writeFileSync(join(RAW, "risk.json"), JSON.stringify(rows));
  const anyReal = rows.some((r) => !r.illustrative);
  const sources: Source[] = [{
    id: "inform-risk",
    name: "INFORM Risk (JRC DRMKC) — country level, with modeled fallback",
    url: INFORM_URL, fetchedAt: nowIso(), license: "INFORM / EC JRC open",
    note: anyReal
      ? `INFORM country-level for ${rows.filter((r) => !r.illustrative).length} countries; modeled estimates for the rest`
      : "FALLBACK — INFORM unreachable; vulnerability values are modeled estimates",
    status: anyReal ? "ok" : "illustrative",
  }];
  writeManifest("fetch-risk", sources, { countries: rows.length, informReal: rows.filter((r) => !r.illustrative).length, informOk });
  log(`fetch-risk done. real=${rows.filter((r) => !r.illustrative).length} illustrative=${rows.filter((r) => r.illustrative).length}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
