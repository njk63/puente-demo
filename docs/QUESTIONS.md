# Open questions (autopilot)

Each item: the question, the default I applied, and where it lives (`// Q<n>` in code).
I applied the §18 decision or the most conservative spec reading and kept going.

## Dec 4 — role-page sweep (part 3): one item left unfixed

- **G1 "Reject" (routing order) times out in the sweep harness, not in the app.** `scripts/sweep-roles.mjs`
  clicks every content button once; on G1's Home at After it clicks "Accept (goods go to the army)" first,
  which records the routing decision and removes the sibling "Negotiate"/"Reject" buttons — so the later
  "Reject" click finds a detached element and times out. This is a sweep-ordering artifact (the button
  correctly disappears once a decision is made), not a role-page bug, so I left it. The ROUTING_DECISION
  reject path works when clicked on its own.

## Dec 4 session (fixes + V9–V10 + rename + V12; defaults taken, flag if you disagree)

- **RV8 — forbidden-words check is render-based.** `verify-forbidden.mjs` reads each player route's rendered
  `body.innerText` (not source), and excludes `/control` and `/admin` (facilitator surfaces may keep
  "inject"/"round"/scores per REVISION rule 5). So CSS class names (`.status-illustrative`) and code field
  names (`judged` on the Card type, which REVISION says may stay) don't trip it. Word-boundary patterns so
  "impact" never matches "pact".
- **RV9 — /log reworded to pass the check.** The ledger showed the raw event type (`INJECT`) and raw JSON.
  To honor both "player routes don't render 'inject'" and REVISION rule 5 ("/log reads like a live platform"),
  the Action column now uses `eventKind` (INJECT → "Alert") and the Detail column uses the `fmtEvent`
  narrative. The filter still matches on the raw type.
- **RV10 — baseline STG-JRE renamed too.** V3 renamed STG-JRE only in the scenario JSON; the baseline DB (and
  `seed/guerrero.ts`) still read "Pact staging · Tierra Colorada" / owner "Readiness Pact", which the Explore
  popup renders. Patched the DB + seed to "Company staging · Tierra Colorada" / "Private sector (shared)" /
  actor COMPANY to match the scenario and clear "pact" from Explore.
- **RV11 — commodity labels: one source.** The snapshot now carries `commodities`; `makeFmtCtx` exposes
  `ctx.commodityLabel` from it, and the standalone `format.ts` maps mirror the scenario labels exactly (used
  as the fallback and by `data.ts`). Simplest fix that removes the "tarps" vs "Relief supplies" split without
  threading a label map through every component.
- **RV12 — scope.** Did the six Dec 4 fixes, V9, V10, the rename, and the V12 forbidden-words check (as asked).
  **V11 (map clustering/satellite/outlines) and the V12 checkpoint re-shoot were not requested and are not
  done** — still open for a later session.

## Revision (REVISION.md, Dec 3; defaults taken, flag if you disagree)

- **RV1 — V1+V2 in one commit.** V1 (remove pledges/offers/commitments/recall/receipts/holdings/stock) and
  V2 (add the needs model) are the same `shared/src/game/engine.ts` rewrite and can't compile independently, so
  they are one commit. The other V-items stay separate commits as asked.
- **RV2 — `policy` bot mode.** REVISION details one bot behavior set and says only that *coordinated* additionally
  secures NGO warehouses at Orange. So `policy` runs the same claim→fill→deliver flow **minus** securing warehouses
  (its only documented difference). Reference run reports coordinated vs policy vs today.
- **RV3 — Intermediate commits may not build.** The engine rewrite lands before the scenario-data (V3), zones (V4),
  and scores/bots/timeline (V5) items, so `shared` only typechecks green again at V5. Each V-commit is a checkpoint;
  the tree is verified green after V5. Web (V6–V11) breaks throughout, as REVISION expects.
- **RV4 — Need `people`.** AI needs carry the shelter's occupancy estimate as `people` (there is no per-commodity
  people figure); the per-commodity `qty` comes from `computeNeeds`. Human-submitted needs compute `qty` from the
  `people` on the payload.
- **RV5 — Internal goods tracking.** `st.stock` is kept (not seeded) purely as the internal goods-at-site ledger so
  the NGO last mile can move what a fill delivered; it is never exposed as "stock" in any snapshot.
- **RV6 — format.ts/verification.ts/STAGE_META pulled into V6.** REVISION tags `format.ts`/`verification.ts` under
  V8 and stage text under V10, but Control (V6) and the role pages (V7) consume them, so the shared formatter, the
  badge vocabulary, the `GameSnap` type, and `STAGE_META` advisory text are updated in V6 as shared infrastructure.
  V8/V10 then only touch projector/map/wording specifics. Same overall deliverable, just ordered so each commit
  is closer to building.
- **RV7 — Needs "people" display.** The Needs table shows "Qty (~people)" using the need's `qty` (pallets) and
  `people`; AI needs carry the shelter occupancy as `people` (RV4).

## Merge decisions (Puente steps 0–6; defaults taken, flag if you disagree)

- **Q7 — Explore light / projector dark.** DESIGN.md text says "same style on every map," but the two
  mockups diverge: `explore-mockup.png` is light, `projector-mockup.png` is dark. I matched the **mockups**:
  Explore/Control/role pages use the demo light palette; the projector keeps the dark "room" look (scoped to
  `body.projector`). Easy to make the projector light too if you prefer (remove the `body.projector` block
  in `web/src/tokens.css` + `styles.css`).
- **Q8 — Font.** Kept the bundled **Archivo** (offline-safe, already accepted in the restyle) rather than the
  demo's system-ui stack that DESIGN.md Type names. One-line change in `tokens.css` `--font-ui` if you want
  the system font.
- **Q9 — Advisory numbering.** The scenario bar shows "Advisory N+6" (round number + 6) as a placeholder so
  "Advisory 9 · Round 3" reads like the demo. Point me at the real advisory numbers and I'll map them.
- **Q10 — Spanish coverage.** Step 6 is the explicit non-blocking last item. The **role pages** (shell, Home,
  all modules, alert band, nav, KPIs, buttons, stage lines) translate on the ES toggle. Still English:
  org/site names (never translated by rule), generated partner/digest sentences (`fmtEvent`), and the
  Explore/Control surfaces. Say the word and I'll extend the dictionary to those.
- **Q11 — `CONTROL_PIN`.** `verify-control.mjs`, `verify-roles.mjs`, and `verify-lang.mjs` assume
  `CONTROL_PIN=1234`; the server defaults to `0000`. Run the server with `CONTROL_PIN=1234` for those checks
  (or set it in `.env`).

## Q1 — Historical-track buffer radius
**Where**: `web/src/components/LayerPanel.tsx` (`TRACK_BUFFER_KM`, `// Q1`).
**Question**: §6.0's illustrative Julia-2022 readout says "4 countries · 61 admin-2 areas". A buffer
wide enough to feel like a storm corridor touches more than that. What radius should the Explore
track-buffer use?
**Default applied**: 150 km (a plausible tropical-storm-force corridor). With it, Julia 2022 touches
5 Central-American pact countries and ~633 admin-2 areas (counted by centroid-in-shape). This exceeds
the spec's illustrative "61", but §6.0 labels that readout an *example*, not an acceptance target, so I
kept a realistic corridor over matching the example. Easy to change in one constant.

## Q2 — Partial-area population basis
**Where**: `web/src/components/ContextPanel.tsx` (`AreaSummary`, `// Q2`).
**Question**: For a drawn/buffer area, what population should the summary show?
**Default applied**: Sum of populated-places population *inside the shape, restricted to the 14 pact
countries* (consistent with the "scope to pact countries" fix). Falls back to summed admin-2 census
population where no places are inside. Basis string is shown. Whole-country totals are used **only** for
the multi-country select (where whole countries are genuinely selected). Never whole-country totals for
a partial area.

## Q6 — Depth of M4 coordination records
**Where**: `web/src/routes/Control.tsx` + `Log.tsx` + `server/src/game-room.ts`.
**Question**: §8.5a/§8.5c specify rich records (Offer, Commitment Response, Reallocation, Draft Packet with
per-owner/per-line review; a 4-column EOC Operations Board; a Commitments Matrix; two-party delivery
reconciliation → Discrepancy issues). How much of that is needed for M4?
**Default applied**: Built to the **user's explicit M4-done gate** — "full 4-round game runnable from
/control with no phones, every action logged" — which is met and headless-verified. Every Control + act-as-
role action flows through the engine and is appended to the persisted, verification-tagged ledger (`/log`),
plus an EOC-board summary (needs uncovered / pledges / issues / injects) and the projector List. The
fuller typed-record set (Offer/CommitmentResponse/Reallocation/DraftPacket per-line review, Commitments
Matrix, automatic two-party reconciliation) is **deferred** — it's broad and not required by the gate; the
cut order (§14.2) also simplifies per-line AI review. Flagged for the reviewer to prioritize if wanted.

## Q5 — Pact-ideal reference-run target coverage
**Where**: `shared/src/game/bots.ts` (`TOPUP_TARGET`, `// Q5`).
**Question**: §6.7 says standing pledges cover ~70% and in-game decisions close the rest; test 2 wants the
reference run's shelter-needs-met-before-landfall in 60–90%. How much extra should the pact-ideal bot release?
**Default applied**: Top up DC stock toward **82%** coverage (self-limiting, can't overshoot). Yields
policy≈67%, pact-ideal≈83% — both inside the band, with pact-ideal clearly better than policy and below the
90% ceiling. The §8.6 example shows 74%; 83% is in the same spirit. Tunable via one constant / seed
quantities per the spec's "tune quantities, not scoring code."

## Q4 — FETCH municipality populations (San Marcos, Benito Juárez, Técpan, Juan R. Escudero, Zihuatanejo)
**Where**: `data/scenario-delta26.json` (`municipalities[].popSource` marked "approx., unverified — Q4").
**Question**: §6.1 marks these five municipality populations FETCH (INEGI/DataMéxico). DataMéxico was
unreachable (see M1) and I can't fetch at this point in the build.
**Default applied**: Used best-known INEGI-2020 figures, each **flagged "approx., unverified"** in
`popSource` (not presented as verified). ACA/COY/CHI are the spec's REAL values. These five only feed the
§9.1 impact choropleth (not shelter scoring, which uses shelter capacity), so precision is non-critical.
Replace with DataMéxico values when reachable. Per org rule, these are labeled, not passed off as real.

## Q3 — admin-2 "touched" test for a polygon
**Where**: `web/src/components/ContextPanel.tsx` (`centroid`, `// Q3`).
**Question**: Which admin-2 areas count as inside a drawn/buffer shape?
**Default applied**: Those whose rough centroid (mean of the outer ring) falls inside the shape —
fast and good enough. True polygon-intersection would be more exact but far heavier client-side;
labeled "approx." in the panel.
