# Puente — Build Progress

One milestone per session. Update this file before ending every session (see CLAUDE.md).

## Status

| # | Milestone | State |
|---|---|---|
| M1 | Regional baseline data | ✅ Done (+ gap fixes) |
| M2 | Explore map | ✅ Done (+ fixes) |
| M3 | Action engine + presenter + Review | ✅ Done |
| M4 | Team-run Control | ✅ Done |

**ALL M1–M4 + Review R3–R62 + DESIGN restyle + Puente merge DONE. Now on the coordination-platform revision
(docs/REVISION.md, Dec 3), items V0–V5 complete** — see the section below. **Never push to main during the
workshop** (Render free disk resets on redeploy, so restart-resume only covers a local crash/restart).

## Revision (docs/REVISION.md, Dec 3, 2026) — remote now `puente-demo`

REVISION.md supersedes `docs/spec/*` and the CLAUDE.md Platform Rules. The demo is no longer a "readiness
pact": it is a coordination platform under a non-binding MOU. The AI posts a needs estimate; the EOC/NGOs
validate and amend; NGOs claim needs (first come, first served); companies fill them and deliver to the
claiming NGO; NGOs run the last mile; government authorizes but never takes custody.

**V0–V5 done (one commit each, pushed to origin=puente-demo).** Engine/data/server/scripts only; **web
(V6–V11) is expected to break until those items land.**
- **V0** CLAUDE.md retitled + points to REVISION.md (5-line summary replaces Platform Rules).
- **V1+V2** (one engine.ts rewrite, see QUESTIONS RV1) remove pledges/commitments/offers/recall/receipts/
  holdings/stock-seeding; add the `Need` record + lifecycle (post→validate→amend→claim→fill→last-mile),
  lapse at 6 h, NGO-need fail-safe at 4 h, `POST_BULLETIN`; SEDENA custody test preserved; snapshot exposes
  needs/zones.
- **V3** scenario data: drop holdings/pledges/badge; add WCK-ACA; rename STG-JRE; tidy roles; INJ3 → Cáritas
  water need (`ngo_need`→SUBMIT_NEED) + price flag; live-style inject titles.
- **V4** four zones (one NGO each) in schema + JSON + snapshot.
- **V5** score 4 = "needs claimed and filled" = filled÷posted; bots rewritten (policy|coordinated); timeline
  Frame + CSV (`metric,puente,today`) + reference-run updated.

**New reference numbers** (`npm run reference-run`, coordinated bots; replaces 83% / 0 / pledges 100% / H-68):
- Shelter needs met before landfall: **100%** (Today 0%)
- Trucks stranded: **0** · Duplicate deliveries: **0**
- Needs claimed and filled: **100%** (111/111 posted) · Today **—** (no shared needs list)
- First shelter delivery: **H-63.25** (Today H+36)
- `policy` ties `coordinated` here: goods reach shelters before landfall, so securing warehouses at Orange
  changes nothing (QUESTIONS RV2). With no capacity scarcity in the new model, coordinated bots reach 100% —
  flagged for review (the old 83% was an artificial top-up cap that no longer exists).

**Tests**: 71/71 Vitest pass — engine.test.ts rewritten to the needs model (36 tests, incl. the V12 engine
checks: AI posts at H-76 with confidence; first-claim-wins; 6 h lapse; 4 h NGO-need fail-safe; fill reaches
only the claimant's site; rerouted-to-SED-CC doesn't fill; score 4 = filled÷posted; INJ3 awaits the EOC);
scenario.test.ts updated for zones/no-pledges. Remaining V12 (verify-*.mjs live-server checks, screenshots)
wait on the web items. shared/server/scripts typecheck clean; web does not yet.

## Merge to Puente (docs/MERGE-PLAN.md) — autopilot

Steps 0–6, Review R42–R55, and Adversarial Triage R56–R62 done. Final screenshots in `docs/checkpoints/final/`.

### Adversarial Review Triage R56–R62 (2026-12-02) — one commit each, pushed; 79/79 Vitest, 9 checks

From docs/ADVERSARIAL.md. **R56** (F3, a83ea9c) a re-logged receipt is a correction, not an edit: the first
RECEIPT stays, the new one supersedes it by seq, the prior Discrepancy is superseded, comparison re-runs once;
identical re-logs no-op (+3 tests). **R57** (F4, 32d43b0) `setColor` gains a force flag so a G1 override can
step down; it emits only on a real change (no-op override errors, logs nothing) — ledger and `/api/game` agree
(+2 tests). **R58** (F1, 976221e) `claim()` takes a seat over from a stale socket at once (latest wins), ping
timeouts → ~10 s; verify-join updated, new verify-reconnect (re-claim + act < 5 s). **R59** (F7, 105473c) the
real 375 px overflow was the wide role tables (not the scenario bar, which already truncates); ≤520 px they
scroll inside their card — no page-level horizontal scroll on /join or any role page. **R60** (F6, 1d2ad5b)
illustrative badge added to /log, /control, /admin. **R61** (F5, 050272e) verify-m4 reads `CONTROL_PIN` (env,
default 0000). **R62** (F2, 473097a) the engine writes a state checkpoint beside the append-only log each
commit (`serializeState`/`deserializeState`); on boot the room rebuilds the latest unfinished run, keeps its
runId, empties seats for re-claim; Control gets "Start a new run" (+round-trip test; verified across a restart).

### Last Check fix R55 (2026-12-02) — committed, pushed; Government checkpoint re-shot

### Earlier review rounds R42–R55 (2026-12-01/02) — one commit each, pushed; screenshots re-shot

- **R42–R48**: projector on the light system (positron map, gray cone/track/storm/trucks, `BridgeLogo`); demo
  system fonts (dropped Archivo); Government Home matches its mockup, shared → all roles (two columns, live
  `RoleMiniMap`, source/deadline tags, coverage bars + "Short of", badge/time/source partner rows, scenario
  bar, alert-band); `nextHours` non-empty for every role; Explore contrast; per-role no-leak test; verify
  scripts read `CONTROL_PIN`. **R49–R54**: projector illustrative pill (one-line), white clock pill, dark
  dotted track (`line-cap` moved to `layout`), red/dark coverage bars; every owned issue is a "Needs your
  action" item so the open-issues KPI equals the rows; deadlines show the real time. **R55** (19be129): those
  same-kind issues collapse to one row (`issueRows`) with the KPI reading the same rows; engine copy "X%
  covered"; engine-raised rows tag "Raised by the platform"; +grouping test; Government checkpoint re-shot.

### Steps 0–6 (2026-12-01) — condensed; see git 2b2cfc4…6e10dca + the R42–R48 round above

- **0** R40 rename One List→Puente (repo/pkg names + illustrative badge + "The list" kept); R41 past-storm
  toggle off (`BottomBar` from `summaryLabel`, Escape/× clear). R38/R39 already done.
- **1** `shared/src/roles.ts` (5 groups → 11 joinable entities) + `canActAs`. Server `GameRoom` seats
  (`claim`/`releaseSocket`/`playerAct` rejects acting as another entity; disconnect/reset free seats; sockets
  `join`/`leave`/`looked`/`playerAct`); snapshot adds seats/requests/needsReview/lastLooked. Bots gated on
  `st.claimedSeats` (inert headless). Engine: Requests (`POST_REQUEST`/`ANSWER_REQUEST`+default-on-timeout),
  `REVIEW_NEEDS`, `HOLD_COLOR`/`RELEASE_HOLD` (G1-only), since-you-last-looked. Web `/join` + `/role`.
- **2** demo light system on the Map + role shell (`role/RoleShell`, `modules.ts`, `data.ts`, `icons`).
- **3** Home per role: `data.ts` `actionItems(snap,seat)` (pure, tested) drives nav badges + "Needs your
  action" (only own records, only allowed actions); `role/Home.tsx` one component (Pattern 3–10).
- **4** module pages (`ModulePages.tsx` + `ActionRows`/`useRoleAction`): Needs & Commitments, Logistics &
  Delivery, Permits & Access, Requests & Bulletins (no free chat), Key Contacts, light Forecast. Freeze →
  player actions queue (§8.4).
- **5** `verify-roles.mjs` — four browsers, one role each, two rounds, every action on /log + /projector.
- **6** `web/src/i18n.ts` per-device EN/ES toggle (`useT()`, dict keyed by the English string); role pages
  translate, persist on reload, projector keeps its own language.

---

## Restyle review R27–R37 + DESIGN.md restyle (2026-12-01) — condensed; see git 13b2b7f…39392c4

Polish against DESIGN.md + mockups, one commit each, UI-only. Projector list fixed region (scores·list·
legend, 2 rows, meta under sentence, no overlap, verified ×3 bots); AI impact as 4-step admin-2 violet
polygons (`map/impact.ts`); projector framing + track labels; cone widens to the future (`map/cone.ts`);
natural sentences; Explore region framing, Companies split by brand (DCs/plants Public); Control/rail in
words/sentence case (no codes/all-caps/emoji); WCAG-AA contrast. The restyle itself (git 13b2b7f…82ac46d):
tokens+fonts · shared `components/design.tsx` · graphite `map/basemap.ts` · Explore floating rail/sheet/
bottom bar + Explore/Scenario split · projector mockup · Control three columns.

---

## Review round 8 — R24–R26 (2026-12-01) — condensed; see git 52d1a0d…0e477ed

**R24** (0e477ed): `scripts/fetch-homedepot-mx.ts` focused Overpass query for Home Depot Mexico (brand
Q864407, timeout+fallback+dedup, ~117 stores when up; failed gracefully → Pending re-run). **R25** (e388cf8):
admin vulnerability → NULL (was country INFORM copied down); map shades it at country level, munis n/a.
**R26** (52d1a0d): held truck keeps its Confirmed badge (not Stale); words "Held outside/in the zone, H-6".

## Workshop hosting (R22)

- **Primary**: free Render URL (auto-deploys from `main`). Open `/control` + `/projector` **~10 min before**
  to wake it; the keep-alive (GET `/api/health` every 5 min) holds it awake. **Never push to `main` during a
  live session** (a push redeploys/resets). **Backup (no network)**: `npm start` on the Control laptop, drag
  the `/projector` window onto the projector.

## Review rounds 5–7 — R19–R23 (2026-12-01) — condensed; see git abd97dc…081ae2d

**R19** cap the capacity-clause choice at N (`doRecallChoice` trims last pledge). **R20** pact-ideal strands
0 (bots hold trucks that can't reach in-zone before H-6; landfall sweep skips at/after-landfall convoys);
83% kept, `reference-run.json` regen. **R21** H0 stranding per §8.3/§8.6(3): only if position OR dest in the
**core** zone and not arrived, or stopped by a blocked road in the TS zone. **R22** Render `plan: free` +
`/api/health` keep-alive. **R23** Red-rule truck stops as **held**; H0 sweep strands only if in core. +8 tests.

## Review rounds 2–4 — R3–R18 + Q4 (2026-12-01) — condensed; see git 679f4c4…f058b44

**R3–R11, Q4** built the full M4 coordination layer Q6 deferred: /projector live map, actor task list,
`COMMIT_RESPONSE`, Offers + `ALLOCATE_OFFER`, two-party `LOG_RECEIPT` + 40/28, engine typed issues + map
flags, EOC four columns, one badge vocabulary, G1-only OVERRIDE_COLOR; Q4 pops → null/n/a. **R12–R16** whole
hours, plain-language ticker/List/commitments, "Landfall" label. **R17–R18** capacity clause scoped to Home
Depot GEN/NFI with a choice widget + pluralized units. Skipped: Commitments Matrix, funder map, hash chain.

## M4 — Team-run Control (2026-12-01) — condensed

- **Server-authoritative live game** (`server/src/game-room.ts` + Socket.IO): shared `GameState`; real-time
  clock, 4 injects, freeze/reset, bots-fill-seats; every action → engine → persisted `runs/<id>.jsonl`
  (PIN-gated). Surfaces `/control`, `/projector` (§10.1), `/log`, `/cards`. Headless-verified.

## M3 — Action engine (2026-12-01) — condensed

- **M3a–d** `scenario-delta26.json` (§5–6) + zod loader; deterministic engine `shared/src/game/` (seeded RNG,
  event queue): clock/colors, Dijkstra routing, §6.5 needs, §9.1 impact, pledge auto-fire, last-mile, landfall
  losses/stranding, §8.6 metrics, §8.7 today-baseline, §8.1 rules; policy + pact-ideal bots; headless runner.
  **Acceptance 1–4, 6 pass.** **M3e** web Action mode: `timeline.ts` playback; Explore/Action/Review switch;
  map overlays (impact, coverage, shipments, storm+track); bottom bar (scrub, §9.2 needs AI-draft→EOC-approved,
  score strip, injects). Headless-verified. (Q4/Q5 logged; Q4 → null+n/a.)

## M2 — Explore map ✅ (2026-12-01) — condensed; see git 3b5ac9c

- **Server** (Express + better-sqlite3, no runtime net): web app + `/geo` static + read API + PIN-gated
  versioned `POST /api/admin/site`; SPA fallback. **Web** (Vite + React 18 + MapLibre + Zustand, plain CSS):
  full-screen map, OpenFreeMap + 6 s offline fallback; owner-grouped layer rail w/ tier locks; clustering;
  site/country panels; cross-border summary (+CSV); color-areas-by; tier switch; URL state; `/about`+`/admin`.
  Deploy `render.yaml` (committed DB+geo → no fetch at deploy). **M2 fixes (R1/R2)**: symbol-layer fonts +
  bundled glyph PBFs (online AND network-blocked); partial-area pop [Q2]; track buffer [Q1]; airports/ports
  scoped to 14 pact countries; Pact tier-gated; MEX store brand query. Headless-verified.

## M1 (regional baseline) + gap fixes ✅ — condensed; see git fe853f7 / 091f6e3 / debb145

- **Baseline**: npm-workspace monorepo; timeboxed source-tagged fetch scripts (Natural Earth, geoBoundaries
  ADM2, HURDAT2, OSM Overpass, DataMéxico, INFORM) with §6.0 fallbacks; `optimize-geo` (≤15 MB); `build-baseline`
  writes `data/onelist.db` v1 (sites=6709, sources=17), degrades with zero fetch; 5 tracks; NE country pop (REAL).
  Gap fixes: OSM hospitals/stores (MEX stores blocked by Overpass 502), brand normalization, 30 Guerrero sites,
  Red Cross HQs, airports/ports scoped to 14 pact countries. Fell back (labeled): admin-2 pop n/a; INFORM →
  illustrative vulnerability. **Rebuild**: `npm install && npm run fetch:all && npx tsx scripts/optimize-geo.ts
  && npm run build:baseline` (network only at build time); re-run `fetch-osm` when Overpass recovers.
