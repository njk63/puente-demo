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
(docs/REVISION.md, Dec 3): items V0–V10 complete + the Dec 4 fix list + rename to Puente; only V11
(map clustering/satellite/outlines) and the V12 screenshot re-shoot remain** — see below.
**Never push to main during the workshop** (Render free disk resets on redeploy, so restart-resume only
covers a local crash/restart).

## Dec 4 fix list + V9–V10 + rename (this session; one commit each, pushed to origin=puente-demo)

Six fixes, then REVISION §C V9–V10 and the Puente rename. `npm run build` ✓, 70/70 Vitest ✓,
all 9 `scripts/verify-*.mjs` + the new `verify-forbidden.mjs` ✓ (live server, PIN 0000).

- **Fix 1** (engine) — any shelter arrival marks that shelter's filled, not-yet-delivered needs for the
  item delivered (oldest first, up to arrived qty; `NEED_DELIVERED`); fixes the bot bulk last mile (no
  needId). Snapshot carries per-need `atSite`; "Deliver to shelter" shows only when goods are on hand.
  +engine test N8 (bots→Orange: needs get delivered; every shown deliver succeeds).
- **Fix 2** — "Needs your action" last-mile rows collapse to one "k filled needs ready for the last mile"
  with a "Deliver all" bulk (`_bulk` → one DELIVER_NEED per need) + Open in Needs; role pages + Control
  act-as. Test updated for the grouped row.
- **Fix 3** — projector "needs filled" reads `100/110` on one line (number 48 px, nowrap).
- **Fix 4** — Control act-as selected pill now white text on the dark ink.
- **Fix 5** — Home alert band: G1 "Issued automatically from the official forecast. You can hold it,
  advance it, or step it down."; others "Issued from the official forecast." Next-hours heading
  "Next stage recommends".
- **Fix 6** — one source for commodity labels (scenario `conversions.commodities[].label`): snapshot
  exposes `commodities`, `makeFmtCtx` gives `ctx.commodityLabel`, data.ts reuses the formatter. No more
  "tarps" vs "Relief supplies" (NFI → "Mats/blankets/tarps").
- **V9** — /cards rewritten to real actor briefs under a non-binding MOU (labels "Your goals / What you
  bring / Your constraints / Under your MOU / Watch for"); entity blurbs (roles.ts) rewritten; NGO
  `receiverType` → `tier` (large/local, `tierLabel`); group "Retail Association" → "CENACED".
- **V10** — illustrative/pact/prototype/(fictional)/"Round n of 4" removed from every player + facilitator
  surface; scenario bar drops them (Landfall stays). /about → "About Puente" (sources table minus the
  Status column). "Pact" layer group → "Coordination"; "Pact readiness" → "Readiness tier"; ContextPanel
  + map popup drop the Verified/Illustrative row and show "Shared by <owner> before the season" for seeded
  sites. Baseline text patched in `data/onelist.db` + `build-baseline.ts` (layer-ngos/companies/pact) and
  `fetch-risk.ts`/`seed/guerrero.ts` (INFORM note, STG-JRE → "Company staging", owner "Private sector
  (shared)"). i18n rewritten for the needs model; pledge/offer/receipt/commitment/badge strings deleted.
  /log ledger now shows readable action kinds + plain-language detail (no raw "INJECT").
- **Rename** — package.json name "puente" + description "Puente: Hurricane Coordination Platform"; server
  log "Puente server on …"; render.yaml service "puente"; "One List" → "Puente" in source header comments
  + the layer-registry source name. @one-list/* workspace names and data/onelist.db filename left as-is.
- **V12** — new `scripts/verify-forbidden.mjs` (playwright, player routes incl. /projector) asserts no
  rendered text contains Illustrative/pact/prototype/inject/judged/pledge/commitment/stock range/Georgetown/
  BGA/conference/student (word-boundary, so "impact" is fine). Replaces the old illustrative-badge checks.
- **Reference run** (unchanged by the arrival fix): before-landfall **100%** (today 0%) · stranded **0** ·
  duplicates **0** · needs filled **100% (111/111)**, today "—" · first shelter delivery **H-63.25**.

## Revision (docs/REVISION.md, Dec 3, 2026) — remote now `puente-demo`

REVISION.md supersedes `docs/spec/*` and the CLAUDE.md Platform Rules. The demo is no longer a "readiness
pact": it is a coordination platform under a non-binding MOU. The AI posts a needs estimate; the EOC/NGOs
validate and amend; NGOs claim needs (first come, first served); companies fill them and deliver to the
claiming NGO; NGOs run the last mile; government authorizes but never takes custody.

**V0–V10 done (condensed; one commit each, pushed; detail in git).** V0 CLAUDE.md retitled → REVISION.md.
V1+V2 engine rewrite: pledges/commitments/offers/recall/receipts/holdings gone; `Need` lifecycle
(post→validate→amend→claim→fill→last-mile), 6 h lapse, 4 h NGO fail-safe, `POST_BULLETIN`; SEDENA custody
preserved. V3 scenario data (drop holdings/pledges/badge; +WCK-ACA; STG-JRE rename; INJ3 → Cáritas water).
V4 four zones. V5 score 4 = filled÷posted; bots policy|coordinated; CSV/timeline/reference-run. V6 Control
(Needs panel, EOC board, Puente-vs-today, RoleConsole) + shared infra (format/verification/STAGE_META/
snapshot needs+zones). V7 role pages (data.ts, Needs module, Logistics/Requests/Permits/Forecast, zone
mini-map). V8 projector live counts + alert banner + zone outlines; Scenario Map; ActionBar. V9/V10 =
this session's Dec 4 section above.

**Remaining**: V11 (map clustering/satellite/outlines) and the V12 screenshot re-shoot of
`docs/checkpoints/final/`. `policy` ties `coordinated` here (goods reach shelters before landfall, so
Orange warehouse-securing changes nothing — QUESTIONS RV2); coordinated bots reach 100% with no capacity
scarcity (flagged — the old 83% was an artificial top-up cap that no longer exists).

**Tests (all green)**: `npm run build` ✓; **70/70 Vitest** (engine.test.ts 38 — V12 engine checks + N8
arrival-marks-delivered; scenario.test.ts zones/no-pledges; role-data.test.ts needs model incl. the grouped
last-mile row). All 9 `scripts/verify-*.mjs` + the new `verify-forbidden.mjs` pass against a live server
(PIN 0000). shared/server/scripts/web all typecheck clean. V12 screenshots still to re-shoot after V11.

## Merge to Puente (docs/MERGE-PLAN.md) — autopilot

Steps 0–6, Review R42–R55, and Adversarial Triage R56–R62 done. Final screenshots in `docs/checkpoints/final/`.

### Adversarial Review Triage R56–R62 (2026-12-02) — condensed; see docs/ADVERSARIAL.md + git

R56 re-logged receipt = correction (supersede by seq). R57 `setColor` force flag → G1 can step down (emits
only on real change). R58 `claim()` takes over a stale socket (latest wins), ~10 s ping; new verify-reconnect.
R59 wide role tables scroll inside their card (no page-level overflow ≤520 px). R60 illustrative badge on
/log,/control,/admin (now removed in V10). R61 verify-m4 reads `CONTROL_PIN`. R62 state checkpoint beside the
log; on boot the room rebuilds the latest unfinished run + "Start a new run". (Receipts/discrepancies later
removed by the Dec 3 revision.)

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
