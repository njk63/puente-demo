# Puente — Build Progress

One milestone per session. Update this file before ending every session (see CLAUDE.md).

## Status

| # | Milestone | State |
|---|---|---|
| M1 | Regional baseline data | ✅ Done (+ gap fixes) |
| M2 | Explore map | ✅ Done (+ fixes) |
| M3 | Action engine + presenter + Review | ✅ Done |
| M4 | Team-run Control | ✅ Done |

**ALL M1–M4 + Review R3–R62 + DESIGN restyle + Puente merge + REVISION V0–V12 DONE** (satellite imagery
ruled out of scope Dec 4 — REVISION §D updated; V11 is the light map only). Plus the two Dec 4 UI tweaks
(/cards join line; Home Next-hours body). Nothing from REVISION is outstanding.
**Never push to main during the workshop** (Render free disk resets on redeploy, so restart-resume only
covers a local crash/restart).

## Dec 4 (session) — Needs list: newest-first, uncapped, forms above the table

- **Newest-first ordering** (`sortNeedsNewest` in `web/src/needs.ts`, shared by the role Needs module and
  Control's Needs panel): sort by `postedT` desc, ties broken by need number (`ND12` → 12) desc, so a
  just-posted need always lands on the first row. Returns a copy; originals untouched.
- **Row cap removed**: role pages dropped `slice(0, 80)` and Control's panel dropped `slice(0, 40)` — every
  need is now listed. Existing filters (NGO "Your zone", company "Your items") still apply before the sort.
- **Forms moved above the table** on every role's Needs page (`ModulePages.tsx`): "Submit a need" /
  "Post an EOC need" / "Relay to local NGOs" / "Relay to companies" now render above the needs section; the
  bulk-action buttons ("Claim all…", "Fill all…", "Validate the AI estimate") already sat above the table.
- **Test** (`web/test/needs-sort.test.ts`): on the real engine, with 111+ needs posted, a need G1 just posts
  and a need an NGO just submits each come out as row 1 of their table (the NGO's within its zone-filtered
  view); plus a unit check of the postedT-then-number ordering. `npm run build` clean; all 87 Vitest pass;
  all 11 `scripts/verify-*.mjs` pass against :8090.

## Dec 4 (session) — projector shrink · per-stage capacity · role-page seat/self-link fixes · sweep

- **Projector overlays scaled** (`Projector.tsx` + `.proj*`): every floating overlay zooms by `--pz`
  (0.75 × min(w/1920, h/1080), recomputed on resize); map stays full-bleed. Event banner 720px / 28px title /
  2-line effect; right rail 400px / 2 list rows. Verified at 1920×1080 and 1280×720.
- **Per-stage capacity limits** (`capacityPerStage` in `scenario-delta26.json`): each company gets N OFFER_FILL
  trucks per color stage (P1 6, P2 10, P3 12), each NGO N CLAIM_NEED claims (N1 12, N2/N3/N4 6). Counts in
  `GameState.usedThisStage` reset on color change; release/lapse never refund. At zero → "No trucks/claims
  left this stage (N of N used)". Bots stop at zero; Needs "Claim all"/"Fill all" stop and report how many
  went through; each role's Home + Needs show its own "Trucks/Claims left this stage: R of N". Caps bound the
  coordinated reference run: before-landfall **100% → 52%**, needs filled **100% → 83% (92/111)**; stranded 0,
  duplicates 0. +4 engine tests; test 2 bounds + test N8 delivery window updated.
- **verify scripts port-configurable**: `verify-action/control/m4` now honor `URL` env (default :8080) so the
  whole suite runs against an isolated server without touching a live :8080.
- **Role-page fix 1 — seat loss** (`gameStore.ts`): after a server-side seat release (Control's "Start a new
  run") a still-open page re-joins the saved seat and retries once on "join a seat first", and auto-re-joins
  when a state update drops its seat. `scripts/verify-seatloss.mjs` covers Home + a module page, no reload.
- **Role-page fix 2 — self-linking rows** (`moduleActionItems`): module pages hide "Needs your action" rows
  whose only button opens that same module; Home/other modules keep the cross-links. +4 web tests.
- **Role-page sweep** (`scripts/sweep-roles.mjs`): 11 orgs × {Blue, Yellow, After} × {Home + 6 modules},
  clicking every content button once. Found one real bug — the Relay form fired an empty `POST_BULLETIN`
  before any alert existed; now the Relay button is disabled until there's text (fix in `RelayForm`). After
  the fix: **0 unexpected ✗, 0 self-links**; 22 ✗ are expected capacity rejections. One sweep-harness flake
  logged in QUESTIONS.md (G1 "Reject" detaches after "Accept" is clicked first — not a product bug).
- **Verification**: all server-based checks ran on an **isolated :8090** server (live :8080 untouched);
  `npm run build` ✓, **85/85 Vitest** ✓, all 10 `verify-*.mjs` ✓, `verify-seatloss.mjs` ✓, sweep clean.
  Reference run regenerated. Pushed to `origin/main` per request (a push redeploys Render — outside a session).

## V13 (Dec 4) — two missing player actions wired to Home + Permits — one commit each, pushed

- **G4 waivers** (`eb4d7ef`): Permits & Access gets an "Issue waivers and crew passes" button for the
  government seat (fires `ISSUE_WAIVER`, hidden once waivers are active). From Yellow on, while waivers are
  off, G4's Home "Needs your action" shows one row "Issue waivers and crew passes (recommended at Yellow)"
  with the same button (`actionItems` in `web/src/role/data.ts`). Engine: granting a `waiver`/`crew_pass`
  request in `doAnswerRequest` now also turns on zone-entry waivers if they were off (emits `ISSUE_WAIVER`,
  dispatches ready fills). Tests: `web/test/role-data.test.ts` row visibility; `shared/test/engine.test.ts`
  grant-activates vs deny-does-not.
- **G1 routing** (`6b7e6af`): when SEDENA's routing order is live and undecided, G1's Home "Needs your
  action" shows one row "SEDENA order: route all aid through the army" with three `ROUTING_DECISION` buttons
  — Accept (goods go to the army) / Negotiate (visibility and authorization, no custody) / Reject. Test
  asserts the row appears only for G1 while live + undecided, and is hidden once decided. ES strings added
  for all four new labels; untranslated fallback keeps English.
- **Verification**: `npm run build` ✓, **74/74 Vitest** ✓, all 10 `scripts/verify-*.mjs` ✓ (action,
  control, forbidden, join, lang, m4, map, reconnect, roles, storms). Both pushed to `origin/main` at the
  user's explicit request (note: a push redeploys Render — do this only outside a live workshop).

## V11 (light map) + V12 (Dec 4, cont.) — one commit each, pushed

- **/cards** join line → "Join: <origin>/join, then choose <group> → <entity>" (G2/L1/L2 played from
  Control); "Room code" removed. **Home Next-hours** body is just the stage text (heading already says
  "Next stage recommends").
- **V11.1** clustering `clusterMaxZoom 4`, `clusterRadius 32` (singles from ~zoom 5; zoom 4 still readable).
- **V11.2** outlines: state lines `admin1.geojson` #5B626C 1 px, municipality lines `admin2.geojson`
  #9AA3AE 0.5 px, under the data layers, every zoom, on the Map and the projector. admin2 loaded at
  startup for the line layer; its vulnerability fill stays lazy. Replaces the near-invisible admin1-line.
- **V11.3** every entity dot (Map sites-pt, projector sites, mini-map mine/others) gets a dark
  rgba(17,24,39,.85) 1.2 px stroke; in-impact-zone keeps its red ring; owner-color fills are all darker
  than #9AA3AE.
- **V11.4** `pact-body`→`regional-body`, group `layer-pact`→`layer-coordination` (DB layers row id too);
  old `off=layer-pact` URLs still work via a store alias (verified).
- **V12** `npm run build` ✓, **70/70 Vitest** ✓, all 9 `scripts/verify-*.mjs` + `verify-forbidden.mjs` ✓.
  Reference run unchanged: before-landfall **100%** (today 0%) · stranded **0** · duplicates **0** · needs
  filled **100% (111/111)** · first delivery **H-63.25**. Leftover-word grep over `web/src`: no player-facing
  pact/pledge/commitment/Illustrative/prototype/inject/judged/stock range — only code identifiers
  (`ctx.inject`, `activeInject`, the `layer-pact` URL alias) and the Control facilitator surface remain.
  Checkpoints re-shot to `docs/checkpoints/final/` via `scripts/shoot-checkpoints.mjs`: explore-z4/z6/z9,
  scenario-mid (Orange H-16), projector-mid, control-scores-end, and role-{gov,company,cenaced,ngo}-{home,
  needs}. Confirmed: state lines render at z4/z6/z9 (423/36/10 in view) and municipality lines at z4/z6/z9
  (4755/2084/53), with Acapulco de Juárez and Coyuca de Benítez present in the admin2 source at z9.

## Dec 4 fix list + V9–V10 + rename (condensed; one commit each, pushed; detail in git)

- **Fix 1** (engine) any shelter arrival marks that shelter's filled, undelivered needs delivered (oldest
  first, up to arrived qty; `NEED_DELIVERED`) — fixes the bot bulk last mile (no needId); snapshot carries
  per-need `atSite`, "Deliver to shelter" shows only with goods on hand (+engine test N8).
- **Fix 2** last-mile rows collapse to one "k filled needs ready for the last mile" + "Deliver all" bulk.
  **Fix 3** projector "100/110" on one line. **Fix 4** act-as pill white text. **Fix 5** alert-band G1 vs
  others wording + "Next stage recommends". **Fix 6** one commodity-label source (snapshot `commodities` +
  `ctx.commodityLabel`); NFI → "Mats/blankets/tarps".
- **V9** /cards real actor briefs under a non-binding MOU; entity blurbs rewritten; NGO `receiverType`→`tier`
  (large/local); group "Retail Association"→"CENACED".
- **V10** illustrative/pact/prototype/(fictional)/rounds removed everywhere player-facing; /about → "About
  Puente"; "Pact"→"Coordination", "Pact readiness"→"Readiness tier"; popups show "Shared by <owner> before
  the season"; baseline text patched (DB + build-baseline + fetch-risk + seed/guerrero, STG-JRE → "Company
  staging"); i18n rewritten; /log shows readable kinds + plain-language detail.
- **Rename** package.json/server log/render.yaml → "puente"/"Puente"; "One List" → "Puente" in source
  headers + the layer-registry source name (@one-list/* + data/onelist.db filename unchanged).
- **V12** `verify-forbidden.mjs` (word-boundary, excludes /control + /admin) replaces the badge checks.
  Reference run unchanged: 100% before landfall / 0 stranded / 0 duplicates / 100% filled (111/111) / H-63.25.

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
