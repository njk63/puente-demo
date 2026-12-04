# Puente — Build Progress

One milestone per session. Update this file before ending every session (see CLAUDE.md).

## Status

| # | Milestone | State |
|---|---|---|
| M1 | Regional baseline data | ✅ Done (+ gap fixes) |
| M2 | Explore map | ✅ Done (+ fixes) |
| M3 | Action engine + presenter + Review | ✅ Done |
| M4 | Team-run Control | ✅ Done |

**ALL M1–M4 + Review R3–R62 + DESIGN restyle + Puente merge DONE. Coordination-platform revision
(docs/REVISION.md, Dec 3): items V0–V8 complete; V9–V11 (cards/wording/map polish) remain** — see below.
**Never push to main during the workshop** (Render free disk resets on redeploy, so restart-resume only
covers a local crash/restart).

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
- **Bug fix** (post-V5) `shelterRequirement()` = max(computed need, sum of live needs not awaiting EOC); used
  in the duplicate check + bot last mile so delivering INJ3's extra NGO need isn't a duplicate (+1 engine test).

**V6–V8 done (web; one commit each, pushed).** Web now builds (`npm run build`) and typechecks clean.
- **V6** Control: Needs panel (posted/claimed/filled + table with act-as-G1 Validate/Recommend), EOC board with
  Needs-unclaimed/Awaiting-review columns, scores "Puente vs today", RoleConsole rebuilt on actionItems + needs
  actions. Shared infra pulled forward (QUESTIONS RV6): format.ts/verification.ts speak needs events + the
  AI-estimate/Validated badge vocabulary; STAGE_META advisory text; GameSnap exposes needs/zones.
- **V7** Role pages: data.ts (actionItems/kpis/roleTable/nextHours) and the Needs module table (claim/fill/
  deliver/validate/submit/bulk/relay), Logistics (company goods only via Fill; NGO last mile; no receipts),
  Requests (no funds/reallocation), Permits + Forecast wording; `map/zones.ts` buffered-hull zone outlines on
  the Home mini-map; module renamed "Needs".
- **V8** Projector live counts (needs filled/open, % delivered — no rounds/scores/today), alert banner, zone
  outlines + tag line; Scenario Map zone outlines; ActionBar needs metrics. format.ts/verification.ts were
  done in V6.

**Remaining**: V9 (role cards + entity blurbs), V10 (wording/badges/`/about`/Spanish — the "Illustrative" badge
still shows on player routes), V11 (map clustering/satellite/outlines), V12 re-shoot `docs/checkpoints/final/`.

**New reference numbers** (`npm run reference-run`, coordinated bots; replaces 83% / 0 / pledges 100% / H-68):
- Shelter needs met before landfall: **100%** (Today 0%)
- Trucks stranded: **0** · Duplicate deliveries: **0**
- Needs claimed and filled: **100%** (111/111 posted) · Today **—** (no shared needs list)
- First shelter delivery: **H-63.25** (Today H+36)
- `policy` ties `coordinated` here: goods reach shelters before landfall, so securing warehouses at Orange
  changes nothing (QUESTIONS RV2). With no capacity scarcity in the new model, coordinated bots reach 100% —
  flagged for review (the old 83% was an artificial top-up cap that no longer exists).

**Tests (all green)**: `npm run build` ✓; 69/69 Vitest (engine.test.ts 37 incl. V12 engine checks — AI posts at
H-76 with confidence, first-claim-wins, 6 h lapse, 4 h NGO-need fail-safe, fill reaches only the claimant's
site, rerouted-to-SED-CC doesn't fill, score 4 = filled÷posted, INJ3 awaits the EOC, duplicate-safe delivery;
scenario.test.ts for zones/no-pledges; role-data.test.ts rewritten for the needs model). All 9
`scripts/verify-*.mjs` pass against a live server (join, lang, control, action, map, reconnect, storms, roles,
m4 — roles/m4/lang updated off pledges/offers/receipts/the module rename). shared/server/scripts/web all
typecheck clean. V12 screenshots (`docs/checkpoints/final/`) still to re-shoot after V9–V11.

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

## Earlier review rounds R3–R37 + DESIGN restyle (2026-12-01) — condensed; see git 679f4c4…39392c4

R3–R18 built the full M4 coordination layer (projector live map, actor task lists, engine typed issues, EOC
board, one badge vocabulary, G1-only override; whole-hours/plain-language ticker; capacity-clause scope).
R19–R23 hardened H0 stranding / Red-rule holds + Render keep-alive. R24–R26 Home Depot MX fetch, admin
vulnerability → null, held-truck badge wording. R27–R37 = DESIGN.md restyle + projector/Explore/Control
polish. **Much of this touched pledges/offers/receipts/recall — superseded by the Dec 3 revision above.**

**Hosting**: open `/control` + `/projector` ~10 min early to wake the free Render URL (keep-alive GET
`/api/health` holds it awake); **never push to `main` during a live session** (a push redeploys/resets);
backup with no network is `npm start` on the Control laptop.

## M1–M4 (2026-12-01) — condensed; see git fe853f7 / 3b5ac9c / M3 / M4 commits

- **M1 baseline**: npm-workspace monorepo; timeboxed source-tagged fetch scripts (Natural Earth, geoBoundaries,
  HURDAT2, OSM, DataMéxico, INFORM) with fallbacks; `build-baseline` → `data/onelist.db` (sites 6709). Rebuild:
  `npm install && npm run fetch:all && npx tsx scripts/optimize-geo.ts && npm run build:baseline`.
- **M2 Explore map**: Express + better-sqlite3 server (no runtime net) + Vite/React/MapLibre web — full-screen
  map, OpenFreeMap + offline fallback, owner-grouped layers, clustering, country/summary panels, URL state,
  `/about`+`/admin`; Render deploy (committed DB+geo).
- **M3 Action engine**: `scenario-delta26.json` + zod loader; deterministic engine (seeded RNG, event queue);
  web Action/Review playback via `timeline.ts`. (Now superseded by the Dec 3 revision above.)
- **M4 Control**: server-authoritative live game (`server/src/game-room.ts` + Socket.IO); real-time clock, 4
  injects, freeze/reset, bots; every action → engine → persisted `runs/<id>.jsonl`; `/control`, `/projector`,
  `/log`, `/cards`.
