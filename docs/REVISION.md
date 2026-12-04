# Puente Revision — Coordination Platform (Dec 3, 2026)

Reviewer: Claude (claude.ai). Coder: Claude Code on Nick’s Mac. Base commit: `3404387` (GitHub `main`, unchanged since Dec 2).

**This file supersedes `docs/spec/*` and the “Platform Rules” in `CLAUDE.md` wherever they conflict.** The demo no longer models a “readiness pact.” Puente is a coordination platform: every participant signs a general, non-binding MOU; the EOC manages the platform; the AI posts a source-labeled needs estimate; government and NGOs amend it; NGOs claim needs (first come, first served); companies choose which needs to fill and always deliver to the NGO that claimed it; government sees and authorizes every shipment but never takes custody. Nothing is pledged, committed, or fired automatically for companies or NGOs.

## Rules for This Revision

1. Keep everything the redesign didn’t touch: routes, Map/role-page split, roles and entities, look and tokens, regional Explore map and layers, Scenario/Review, projector, Control, Requests & Bulletins, log, Today baseline, AI-layer tags, injects 1, 2, and 4, server-enforced permissions, bots, tests, hosting.
2. When something is simpler to cut or hide than to rebuild, cut or hide it.
3. Commit and push after each item tonight. **Never push during the workshop.** Code freezes after the last item passes tests and Nick clicks through once.
4. No new features beyond this file. If something is unclear, take the simplest option consistent with this file, write it in `docs/QUESTIONS.md`, and continue.
5. Facilitator-only surfaces (`/control`, `/admin`) may keep run-the-session words (“inject,” “round,” scores). Player surfaces (`/`, `/join`, `/role`, `/projector`, `/log`, `/cards`, `/about`) must read like a live platform.

## Items

- **V0** `CLAUDE.md`: replace the pact “Platform Rules” with a pointer to this file (section C, last bullet).
- **V1** Remove pledges, commitment responses, offers, capacity recall, receipts/discrepancies, holdings, and stock seeding from engine, scenario, server snapshot, and scripts (section A “Remove”; color bulletin; freeze wording).
- **V2** Add needs, claims, fills, last mile, validation, amendments, recommendations, `POST_BULLETIN` (section A “Needs”).
- **V3** Scenario edits: delete holdings/pledges/badge, add `WCK-ACA`, rename `STG-JRE` and roles, replace INJ3, live-style inject titles (section A “Scenario Data Edits”).
- **V4** Zones in schema, JSON, snapshot (section A “Zones”).
- **V5** Bots, scores, CSV, timeline frame, reference run; report new reference numbers (section A “Bots,” “Scores”).
- **V6** Control: Needs panel, EOC board, scores, RoleConsole (section B).
- **V7** Role pages: Needs module, `data.ts`, Logistics, Requests, Permits, Forecast, Home (section B).
- **V8** Projector and Scenario Map: live counts, alert banner, zones, ActionBar, `format.ts`, `verification.ts` (section B).
- **V9** Role cards and entity blurbs (section C).
- **V10** Stage text, badges, “pact,” “prototype,” rounds and “today” on player views, `/about`, Spanish strings (section C).
- **V11** Map display (section D).
- **V12** Verify (section E).

## Difference List (Code at 3404387 vs. the Revised Plan)

| # | Where (files) | Current | Revised plan | Fix | Item |
|---|---|---|---|---|---|
| 1 | `shared/src/game/engine.ts` (`releasePledges`, `firePledge`, `setColor`) | Standing pledges P1–P14 auto-create shipments when their color arrives | No pledges; stages are advisory | Remove pledge firing | V1 |
| 2 | `engine.ts` `doCommitResponse`, `CommitResponse`, overdue issues; `data.ts`; `RoleConsole.tsx`; `ModulePages.tsx` | Companies meet/exceed/partial/cannot a commitment; “overdue” and “shortfall” issues | Companies respond to needs; nothing is committed | Remove | V1, V7 |
| 3 | `engine.ts` recall (`RecallDecision`, `RECALL_*`, `doRecallChoice`), `scenario-delta26.json` INJ3, `RoleConsole.tsx` `RecallChoice` | Capacity clause cancels 40% of Home Depot’s pledged generators/tarps | Inject 3 = NGO logs a new need after a forecast/data change; PROFECO price spike stays | Replace INJ3 | V3 |
| 4 | `scenario-delta26.json` `holdings`; `engine.ts` `stock` seeding; `scripts/seed/*`; cards; `/about`; RoleConsole “Stock range”/“Confirm stock” | Storm-season stock ranges and confirmed holdings | No stock on the platform at all | Delete holdings and every stock range/holding display | V1, V7, V9 |
| 5 | `engine.ts` `doLogReceipt`, `seedDiscrepancyDemo`, `shipmentVerification`; `data.ts` receipt rows; Control “40/28 discrepancy” | Two-party receipts, discrepancies, “Delivered, unverified” | Light reporting: who is where, which needs, filled or not | Remove receipts/discrepancies; arrivals read “Delivered” | V1, V6, V7 |
| 6 | `engine.ts` offers (`POST_OFFER`, `ALLOCATE_OFFER`); Control `OffersPanel`; `ModulePages` `OfferForm` | Over-capacity offers the EOC allocates | Companies fill posted needs | Replace offers with “Fill” on needs | V2, V6, V7 |
| 7 | (none) | No needs records, no claims | AI needs post as live records; NGOs claim; lapsed claims reopen; EOC re-alerts | Add needs + claims | V2 |
| 8 | `engine.ts` `doDispatch`; `ModulePages` `MoveGoods` | Companies may dispatch to any approved site, including shelters | Every company delivery goes to an NGO | Company goods move only through “Fill”; NGOs do the last mile | V2, V7 |
| 9 | (none) | No zones | Each actor knows where it’s responsible; zones on Map and role pages | Add NGO zones | V4, V8 |
| 10 | `scoring.ts`, `scripts/reference-run.ts`, `server/src/index.ts` CSV, Projector, Control, ActionBar, `data.ts` KPIs | Score 4 “Pledges kept”; recalled units | Score 4 “Needs claimed and filled” = needs filled ÷ needs posted | Replace; recompute reference run | V5 |
| 11 | `bots.ts` (`pact-ideal`, `topUpFromDCs`, early pledge release) | Bots release pledges early and top up from DCs | Bots claim, fill, deliver, validate | Rewrite bots | V5 |
| 12 | `engine.ts` `setColor` bulletin; `design.tsx` `STAGE_META`; `data.ts` `nextHours` TRIGGER; `i18n.ts` | “Commitments for X are due”; Blue = “Confirm pledges and receivers” | Advisory stage actions (table below) | Rewrite stage text | V1, V10 |
| 13 | `data.ts` `actionItems` government row; ActionBar note | “Approve the AI-drafted needs list; unreviewed lines auto-adopt” | AI needs post immediately; EOC “validated” mark doesn’t hold them back | Rename to “Validate”; drop auto-adopt wording | V2, V7 |
| 14 | `ModulePages.tsx` Requests form (`funds` default), `data.ts` “Propose reassignment” | Funds requests; CENACED reassigns shortfalls | Money stays outside; CENACED handles communication | Remove `funds`/`reallocation` from player choices; CENACED relays | V6, V7 |
| 15 | `cards.ts`, `Cards.tsx` | “You signed (pact commitment),” “You are judged on,” pledge IDs, stock figures, “inject 3” | Real actor briefs under a non-binding MOU | Replace card text (below) | V9 |
| 16 | `roles.ts` blurbs, receiver types; `/join` group label “Retail Association” | Pledge blurbs; “lead/partner/specialist receiver”; “Retail Association” | Large/local NGOs; CENACED unlabeled | Rewrite (below) | V9 |
| 17 | Every badge (`RoleShell`, `Explore`, `Join`, `Log`, `Control`, `Admin`, `Projector`, `BottomBar`, `About`, `i18n`, `scenario.meta.badge`, `ContextPanel` “illustrative”) | “Illustrative scenario · fictional storm · no organization has committed…” and “(fictional)” | No real-vs-invented labels anywhere | Remove | V10 |
| 18 | Projector tag “readiness pact prototype”; `colors.ts`/`LayerPanel`/`ContextPanel`/`BottomBar` “Pact” group and “Pact readiness”; Control “pact vs today”; CSV header `pact`; `CLAUDE.md` title | “Pact” and “prototype” | Remove “pact” and “prototype” everywhere user-facing | Replace | V10, V11 |
| 19 | Projector `INJECT_ASK`, inject lower third; `format.ts` “Inject —”; ActionBar “Inject:” | Injects labeled as game events with trade-off questions | Show what happened as a live alert | Rename to live-style events; drop the ask line | V10 |
| 20 | Projector scores with “Today, without the pact”; role KPIs with “today”; RoleShell/StageBlock “Round n of 4” | Game scoring and rounds on player views | Scores live in Control (debrief); player views look live | Projector shows live counts; hide rounds and “today” on player views | V8, V10 |
| 21 | `engine.ts` freeze comment, any outage counter | “Standing orders keep running” | Outage is a plain event; no fallback built | Keep freeze mechanics; drop standing-order wording | V1, V10 |
| 22 | `/about` | “What is real, what is illustrative” | Professional About page; alert chain NHC → SMN → CNPC → state/municipal EOCs | Rewrite (below) | V10 |
| 23 | `MapView.tsx` `clusterMaxZoom: 6, clusterRadius: 46` | Entities appear only near zoom 7 | Entities visible sooner | Loosen clustering | V11 |
| 24 | `MapView.tsx` site stroke `rgba(0,0,0,.55)` 0.8 px; slate GOV dots | Low-contrast dots | Every dot visible, incl. on imagery | White stroke on every dot; dark label halos | V11 |
| 25 | `basemap.ts` `restyleBasemap` hides all fills and most lines; `admin1-line` is `rgba(255,255,255,0.08)` from zoom 5; offline style is background only | Blank at high zoom; state lines invisible | Satellite default + state/municipality outlines at every zoom | Add Esri imagery + outlines + toggle | V11 |
| 26 | `CLAUDE.md` “Platform Rules” | Pact rules (auto-firing commitments, receipts, funding) | This file | Replace that section with a pointer here | V0 |

Not changed: SEDENA routing order (inject 4: Accept / Negotiate / Reject) stays as the custody test; `doDispatch` still rejects a government actor moving company goods; waivers from Yellow; Red rule; landfall losses; Requests with deadlines and defaults (waivers keep default-at-deadline); hold/advance/step-down override; regional bodies.

## A. Engine and Data (Items V0–V5)

### Needs (new record, replaces pledges, commitments, offers, and receipts)

```ts
export type NeedStatus = "awaiting_eoc" | "open" | "claimed" | "filled";
export type NeedReview = "ai_estimate" | "validated" | "awaiting_eoc" | "not_reviewed";
export interface Need {
  id: string;            // "ND1", "ND2" … in posting order; shown to people as "#1", "#2"
  shelterId: string; zoneId: string; commodity: ScCommodity; qty: number; people: number;
  source: string;        // "AI" | "G1" | "N1".."N4"  (who created it)
  review: NeedReview; status: NeedStatus;
  claimedBy?: string; claimedT?: number; lastUpdateT?: number;
  offeredBy?: string; fromSiteId?: string; blockedReason?: string;  // company that will fill it
  toSiteId?: string; shipmentId?: string; filledT?: number;         // receiving NGO site, shipment
  deliveredT?: number;   // NGO last mile to the shelter done
  recommendedTo?: string; amendedBy?: string[];
  confidence: "High" | "Medium" | "Low" | "Reported";  // AI needs: from data quality; human needs: "Reported"
  postedT: number;
}
```

- **Confidence (handoff §11.5: every need shows its source and a confidence level).** AI needs: “High” if the shelter’s municipality has a census population in the scenario (ACA, COY, CHI), “Low” if its population is null (n/a), and one step lower (High → Medium, Medium → Low) for AI updates posted after a forecast change. EOC- and NGO-submitted needs: “Reported.”

- **Posting.** At `initGame` (Blue, H-76) the AI posts one need per shelter × commodity from `computeNeeds` (WAT, FOD, HYG, NFI, GEN) with `source:"AI"`, `review:"ai_estimate"`, `status:"open"`. Emit `NEED_POSTED`. AI needs are live immediately; anyone can act on them.
- **Re-estimate.** Whenever `computeNeeds` is recomputed (after a forecast or occupancy change), for each shelter × commodity: if the new value exceeds the sum of that pair’s AI-source needs, post one new AI need for the difference (`NEED_POSTED`, note “AI update”). Never shrink or delete existing needs.
- **NGO-submitted needs.** `SUBMIT_NEED` from an NGO → `status:"awaiting_eoc"`, `review:"awaiting_eoc"`, schedule `NEED_REVIEW_FAILSAFE` at `t + NEED_REVIEW_WINDOW_H` (4 h). If the EOC hasn’t acted by then: `status:"open"`, `review:"not_reviewed"`, bulletin “Posted without EOC review: #n …”. From G1 → `status:"open"`, `review:"validated"`, `source:"G1"`. Payload `{ shelterId, commodity, people, note }`; qty = `ceil(people × perPerson72h ÷ palletUnits)` (GEN: 1 per 600 people, min 1).
- **Validate.** `VALIDATE_NEED {needId}` (G1 only): `review:"validated"`; if `awaiting_eoc`, also `status:"open"`. Keep the existing `APPROVE_NEEDS` action but redefine it as “validate every AI-estimate need” (sets `needsApproved` and marks them validated). Nothing waits on validation.
- **Amend.** `AMEND_NEED {needId, qty}` (G1 or any NGO; not after `filled`). Sets qty, pushes the actor to `amendedBy`, emits `NEED_AMENDED {needId, from, to}`.
- **Claim.** `CLAIM_NEED {needId}` (NGO entities only). If `open` → `claimed`, `claimedBy`, `claimedT = lastUpdateT = t`, clear `recommendedTo`, emit `NEED_CLAIMED`. If already claimed → `{ok:false, reason:"#n already taken by <name>"}` (no state change). The engine applies actions in arrival order, so the first claim the server receives wins.
- **Update / release.** `UPDATE_CLAIM {needId, note}` (claimant): `lastUpdateT = t`. `RELEASE_CLAIM {needId}` (claimant): back to `open`, bulletin re-alert.
- **Lapse.** In `advanceTo`, after scheduled events and when not frozen: any `claimed` need with no `offeredBy` and `t - lastUpdateT >= CLAIM_LAPSE_H` (6 h) reopens (`open`, clear claim), emit `NEED_REOPENED`, bulletin “EOC: #n <item> ~<people> people at <shelter> reopened (no update in 6 h).” On unfreeze, set `lastUpdateT = t` for every claimed need (nobody could update during the outage).
- **Re-alert unclaimed.** On every color change, one bulletin per zone with open needs: “EOC: <k> needs unclaimed in <zone>.”
- **Recommend.** `RECOMMEND_NEED {needId, to}` (G1 only; `to` is any NGO; non-binding): sets `recommendedTo`, bulletin. `DECLINE_RECOMMENDATION {needId}` (that NGO): clears it, emits `RECOMMENDATION_DECLINED`.
- **Fill (company).** `OFFER_FILL {needId, fromSiteId?}` (P1–P3 only) on an `open` or `claimed` need with no `offeredBy`. Default `fromSiteId` = that company’s site outside the impact zone (its Mexico City DC). Emits `NEED_OFFERED`. No stock check: the company decides its capacity privately; quantity comes from the need.
- **Dispatch when both sides exist.** `dispatchReadyFills(st)` runs at the end of `advanceTo` and after `CLAIM_NEED`, `OFFER_FILL`, `ISSUE_WAIVER`, `ROUTING_DECISION`, and unfreeze. For each need with `claimedBy` and `offeredBy` and no `shipmentId`: destination = the claimant’s site (kind warehouse/collection/staging, `role === claimedBy`) nearest the need’s shelter. Apply the same rules as `doDispatch` (approved list, routing order, no zone entry at Red, waiver needed for zone entry from Yellow). If blocked, set `blockedReason` (e.g., “Zone entry needs a waiver”) and retry next time; otherwise create the shipment (`needId` on the shipment, owner = the company), emit `DISPATCH`.
- **Custody check.** If the SEDENA routing order reroutes a fill to `SED-CC` (EOC chose Accept), the need is **not** filled on arrival: it stays `claimed` with `blockedReason: "Goods went to the army collection center"`. Only arrival at the claimant’s own site fills a need.
- **Filled.** On arrival at the claiming NGO’s site (`toSiteId`): `status:"filled"`, `filledT`, add the goods to that site (internal tracking for the last mile, never displayed as stock), emit `NEED_FILLED`. A need counts as filled once a company has delivered it to the NGO that claimed it.
- **Last mile.** `DELIVER_NEED {needId}` (claimant): dispatch `min(need qty, goods of that item at the site)` (landfall losses can reduce it) from `toSiteId` to the need’s shelter with `doDispatch` rules; set `deliveredT` on arrival. Bots keep using `lastMile` for NGO seats nobody holds.
- **Duplicate warning.** In `doDispatch`, compare against `max(computeNeeds value, sum of live needs for that shelter × commodity)`, so filling an NGO-submitted need is not a duplicate.
- **Remove:** `pledges` state, `releasePledges`, `firePledge`, `RELEASE_PLEDGE`, `COMMIT_RESPONSE`, `commitmentResponses`, overdue issues, `POST_OFFER`, `ALLOCATE_OFFER`, `offers`, `RECALL_*`, `recallDecision`, `recalledPledgeQty`, `LOG_RECEIPT`, `seedDiscrepancyDemo`, issue types `shortfall` (pledge), `discrepancy`, `capacity_recall`, `overdue`. `REVIEW_NEEDS` may stay in the engine but leaves the UI.
- **Verification.** `shipmentVerification`: in transit, arrived, and held → “Confirmed”; stranded → “Disputed.” `shipmentStatusWords`: arrived → “Delivered.” No “unverified.”
- **New action: `POST_BULLETIN {text}`** (G1, P4, N1 only): `addBulletin(st, "relay", text)` and emit `BULLETIN {from, text}`. This is how CENACED relays EOC alerts to companies and Cruz Roja relays to local NGOs.
- **Color change.** Bulletin: scheduled → “CNPC alert: <Color> (from the SMN forecast). Recommended: <stage text>.” EOC override → “EOC issued <Color>. Recommended: <stage text>.” Delete the “Commitments for X are due” text.
- **Freeze (inject 4, part 1).** Keep the mechanics (player actions queue for 6 h and post when connectivity returns). Delete the “standing orders keep running” comment/wording; there is no outage counter in the UI to keep.

### Zones (new seed data)

Add `zones` to the scenario schema and JSON. One NGO per zone; zones scope the default view on role pages; anyone may still claim anywhere.

| zoneId | Name shown | Shelters | NGO |
|---|---|---|---|
| Z-ACA1 | Acapulco 1 (Renacimiento · La Sabana · Emiliano Zapata) | ACA-01, ACA-02, ACA-03 | N3 Cáritas Acapulco |
| Z-ACA2 | Acapulco 2 (Llano Largo · Pie de la Cuesta · Centro) | ACA-04, ACA-05, ACA-06 | N2 Red BAMX |
| Z-CGR | Costa Grande (Coyuca · Barra de Coyuca · San Jerónimo · Técpan) | COY-01, COY-02, BJZ-01, TEC-01 | N1 Cruz Roja Mexicana |
| Z-SMT | San Marcos and Tierra Colorada | SMA-01, JRE-01 | N4 World Central Kitchen |

Government and CENACED see all zones. Companies have no zone (they deliver to whichever NGO claimed the need).

### Scenario Data Edits (`data/scenario-delta26.json`, schema in `shared/src/scenario.ts`)

- Delete `holdings` and `pledges` (remove them from the schema and the loader’s cross-checks; update `scripts/seed/*` and `scripts/build-baseline.ts` if they read them).
- Add site `WCK-ACA`: “World Central Kitchen · Field kitchen Acapulco,” kind `staging`, actor NGO, role N4, owner “World Central Kitchen,” municipality ACA, same node and approximate coordinates as `CAR-ACA`, `real:false`. (WCK needs a place to receive goods.)
- Rename `STG-JRE` to “Company staging · Tierra Colorada,” owner “Private sector (shared),” actor COMPANY.
- Roles list: “Cruz Roja Mexicana” (drop “(Lead Receiver)”), “Red BAMX,” “CENACED” (drop “(Convener)”).
- Replace INJ3: id stays `INJ3`, round 3, atH -18. Title “Cáritas reports new evacuees at La Sabana; water prices rising in Acapulco.” Text “About 300 more people reached the La Sabana shelter after the forecast shift. Cáritas Acapulco has submitted a water need to the EOC. PROFECO reports water price increases in Acapulco.” Effects: `{type:"ngo_need", from:"N3", shelterId:"ACA-02", commodity:"WAT", people:300}` (engine runs it as `SUBMIT_NEED` from N3) and the existing `price_flag`.
- Inject text for players (titles used on live screens):
  - INJ1 → title “SMN forecast update: Category 4, landfall 12 hours earlier,” text “Rapid intensification overnight. Delta-26 is now Category 4; expected landfall moved up 12 hours.”
  - INJ2 → title “EOC alert: Highway 95D closed by a landslide; two shelters over capacity,” text unchanged in substance.
  - INJ4 → title “Cell network down along the Guerrero coast; SEDENA order on aid routing,” text “Cell service is down for about 6 hours; updates from the area will post when it returns. SEDENA has ordered that all aid be routed through the army.”
- `meta.badge`: delete the field (schema too).

### Bots (`shared/src/game/bots.ts`)

Rename mode `pact-ideal` → `coordinated` (keep `policy`). Delete early pledge release and `topUpFromDCs`. Each tick, for seats nobody holds:
- G1 validates AI needs once Green opens (`APPROVE_NEEDS`), and validates any `awaiting_eoc` need. On a routing order: `negotiate`.
- G4 issues waivers at Yellow.
- NGO bots (Green onward): claim every open need in their own zone (N4 claims only FOD in its zone). N1 also claims any need anywhere that has been open 6 h or more. Deliver via `lastMile` as now.
- Company bots (Green onward): `OFFER_FILL` on open or claimed needs with no supplier for their items: P1 GEN, NFI; P2 FOD, HYG; P3 WAT. Source = their Mexico City DC.
- Coordinated mode also secures NGO warehouses at Orange (as now).

### Scores (`shared/src/game/scoring.ts`)

- 1 Shelter needs met before landfall — unchanged. 2 Duplicate deliveries — unchanged. 3 Trucks stranded — unchanged.
- 4 **Needs claimed and filled** = needs with `status:"filled"` ÷ needs posted (all needs except `awaiting_eoc`), as a percentage; final value at the end of the game. Field `needsFilled` (0..1) plus `needsPosted`, `needsFilledCount`. Delete `pledgesKept` and `pledgesRecalledUnits`.
- Today baseline: `needsFilled: null` (no shared needs list today); display “—”.
- `scripts/reference-run.ts`: modes `coordinated` vs `policy` vs today; key `needsFilled`; note text without “pact.” Re-run and **report the new numbers** (they replace 83% / 0 stranded / pledges kept 100% / H-68 in the deck).
- `server/src/index.ts` CSV: header `metric,puente,today`; row `needs_claimed_and_filled`.
- `timeline.ts` `Frame`: replace `pledgesReleased/pledgesTotal` with `needsPosted`, `needsClaimed`, `needsFilled`.
- Server `snapshot()`: replace `pledges`, `offers`, `recallDecision` with `needs` and `zones`.

## B. Screens (Items V6–V8)

### Role page “Needs” module (rename “Needs & Commitments” → “Needs”; same layout and card style)

One table, default filter “Your zone” for NGOs, “All” for everyone else (toggle). Columns: `#` · Shelter (zone) · Item · Qty (~people) · Confidence · Source (“AI estimate,” “EOC,” or the NGO’s name; “· amended by …” when amended) · Review (“Validated,” “Not yet reviewed,” “Awaiting EOC,” or blank for AI estimate) · Status (“Open,” “Claimed by …,” “Filled,” “Delivered to shelter”) · Supplier · Action.

| Role | Actions on a row | Forms / bulk buttons |
|---|---|---|
| NGO | Claim (open) · Update / Release (your claim; show “Reopens at H… unless updated”) · Deliver to shelter (filled, at your site) · Amend qty · Claim / Decline (EOC recommended it to you) | “Submit a need” (shelter, item, people, note). “Claim all open needs in your zone” (fires one `CLAIM_NEED` per row). Cruz Roja Mexicana (N1) only: “Relay to local NGOs” (`POST_BULLETIN`, prefilled with the latest EOC bulletin). |
| Company (P1–P3) | Fill (open or claimed, no supplier; site select defaulting to your Mexico City DC) · shows “Waiting for an NGO to claim” or the `blockedReason` | Filter defaults to your items, “Show all items” toggle. “Fill all claimed needs for your items” (one `OFFER_FILL` per row). |
| G1 (EOC) | Validate · Amend qty · Recommend to (NGO select) · Approve (awaiting EOC) | “Validate the AI estimate” (`APPROVE_NEEDS`), “Post an EOC need” (`SUBMIT_NEED`). |
| G3, G4 | View only | — |
| CENACED (P4) | View only | “Relay to companies” (`POST_BULLETIN`, prefilled with the latest EOC bulletin). |

Put a one-line explainer at the top: “The AI posts the first estimate. The EOC and NGOs amend it. NGOs claim needs; companies fill them and deliver to the NGO that claimed them. Nothing here is binding.”

### `web/src/role/data.ts`

- `actionItems` — remove commitment, recall, receipt, offer, and “Propose reassignment” rows. Add, grouped per R55 so the badge stays one count:
  - NGO: EOC recommendations to you (Claim / Decline); your claims within 2 h of reopening (Update); filled needs at your site (Deliver to shelter); one row “k open needs in your zone” → Needs.
  - Company: one row “k claimed needs waiting for a supplier for your items” → Needs.
  - G1: one row per NGO-submitted need awaiting review (Approve); one row “k needs unclaimed” → Needs; keep “Validate the AI estimate” until done (no deadline text).
  - CENACED: one row “Relay the latest EOC alert to companies” when there is an EOC bulletin it hasn’t relayed.
  - All roles at Blue and Orange: “Confirm your locations” (`RECORD` “Confirmed locations” / “Updated locations”), once per stage.
- `kpis` — no “today” on player views:
  - Government: needs posted · needs filled · needs unclaimed · shelters still short.
  - Company: needs you’re filling · your deliveries in transit · needs waiting for a supplier · shelters still short.
  - CENACED: needs waiting for a supplier · company deliveries in transit · requests pending at the EOC · shelters still short.
  - NGO: open needs in your zone · your claims · deliveries coming to you · shelters still short in your zone.
- `roleTable` — Company: “Needs you’re filling” (item, to NGO, shelter, status). CENACED: “Needs waiting for a supplier.” NGO: “Your zone” (shelter, covered %). Government: unchanged.
- `nextHours` — “now” lines from the new rows; replace the “next color sets off” list with “The next stage recommends: <stage text>.” Delete pledge lines.
- `EVENT_MODULE` — add the new event types; delete pledge/offer/commit/receipt ones.
- `ISSUE_KIND_LABEL` — keep `uncovered_need`, `blocked_road`, `duplicate` only. Uncovered-at-Orange issue owners: G1 and the zone’s NGO (not P4).

### Other screens

- **Logistics module** — companies: “Your deliveries” (no free “Move goods” form; company goods move only through Fill). NGOs: keep “Move goods” from your own sites to shelters (last mile). Remove receipt columns and the two-party text; header text “Shipments on the move and where goods are going.”
- **Requests module** — remove “Funds” and “Reallocation” from the type list (default “Warehouse space”). Bulletins card shows relays too.
- **Permits module** — “You issue them to pledged carriers at Yellow” → “Recommended at Yellow for deliveries to NGOs, or earlier if the EOC authorizes.”
- **Forecast & Alerts** — card title “The EOC issues the alert color from the official forecast.” Add one line for G1: “You issue alerts. If you don’t, the alert issues automatically from the official forecast.” Show the stage table below (advisory).
- **Home** — keep layout. Mini-map (`RoleMiniMap`) outlines the player’s zone and labels it.
- **Control (`/control`)** — replace `OffersPanel` with “Needs” (posted / claimed / filled counts + the needs table, read-only, with an “act as G1” Validate/Recommend). EOC board: replace “Commitments late” with “Needs unclaimed” and “Needs awaiting EOC review.” Scores panel: “Scores · Puente vs today,” fourth row “Needs claimed and filled” (today “—”). Remove “Extra: 40/28 discrepancy.” `RoleConsole`: delete `MENUS`, `pinnedFor`, `CommitResponder`, `OfferMaker`, `ReceiptLogger`, `RecallChoice`; render the selected entity’s `actionItems` rows plus its Needs table actions, fired as that entity. Control may keep “inject,” “round,” and scores.
- **Projector** — replace the four score tiles with live counts (no “today”): “<f> of <p> needs filled,” “<o> needs open,” “<c>% of shelter supplies delivered.” “The list” shows `NEED_POSTED`, `NEED_CLAIMED`, `NEED_FILLED`, `DISPATCH`, `ARRIVED`. Inject lower third → alert banner with the event title and text only (delete `INJECT_ASK`). Remove “Round n of 4” from `StageBlock` on the projector. Tag line: “Puente · one shared map for every hurricane response.”
- **Map (Scenario mode)** — ActionBar metrics: “Shelter needs met now,” “Needs filled” (`needsFilled/needsPosted`), “Trucks stranded,” “Duplicates”; no “today”; note “AI needs estimate: validated by the EOC” / “AI needs estimate: not yet validated”; latest event shows its live title (no “Inject:”). Draw zones: thin dashed ink outline around each zone’s shelters (buffered hull ~6 km) with a small label “<zone> · <NGO>”, in Scenario mode and on the projector. No new saturated colors.
- **`format.ts` / `verification.ts`** — add phrasing for `NEED_POSTED` (“AI estimate: #n water ~x people at Ciudad Renacimiento”), `NEED_CLAIMED`, `NEED_REOPENED`, `NEED_OFFERED`, `NEED_FILLED`, `NEED_AMENDED`, `BULLETIN`, `RECOMMENDATION_DECLINED`. `INJECT` events render as the inject’s live title (no “Inject —”). Badges: AI posts → “AI estimate,” validated → “Validated.”

## C. Wording (Items V9–V10)

### Stage text (advisory; use in `STAGE_META`, `nextHours`, color bulletins, `i18n`)

| Stage | Recommended (advisory) |
|---|---|
| Blue | Get ready; liaisons to the EOC. Confirm your locations. The AI posts the first needs estimate. |
| Green | Companies move goods toward staging outside the zone, on their own decision. Review, amend, and claim needs. |
| Yellow | Goods into NGO warehouses near the coast. Waivers and crew passes issued. Main window to fill and claim needs. |
| Orange | Finish shelter deliveries; hold everything else outside. Last location updates. |
| Red | Hold. Everyone shelters. |
| After | Water, food, power, then debris. NGOs submit new needs from the field. |

Short forms for chips: Blue “Get ready. Confirm locations.” Green “Stage goods outside the zone. Claim needs.” Yellow “Into NGO warehouses. Waivers issued.” Orange “Finish shelter deliveries. Hold the rest outside.” Red “Hold. Everyone shelters.” After “Water, food, power, then debris.”

### Entity blurbs (`shared/src/roles.ts`)

- Group label `retail_association`: “CENACED” (was “Retail Association”). `receiverType` → `tier: "large" | "local"`; shown as “Large NGO” / “Local NGO.” N1 large, N4 large, N2 local, N3 local.
- G1 “Manages Puente: alerts, the needs list, requests, and authorizations.” · G4 “Issues waivers and crew passes; watches prices.” · G3 “Roads and security; sees and authorizes shipments without taking custody.”
- P1 “Generators, tarps, and tools; fills the needs it chooses and delivers to NGOs.” · P2 “Food and hygiene; fills the needs it chooses and delivers to NGOs.” · P3 “Water; fills the needs it chooses and delivers to NGOs.”
- P4 “The private sector’s point of contact with the EOC; relays alerts and requests.”
- N1 “Holds the NGO seat at the EOC; claims needs, receives goods, and delivers the last mile.” · N2 “Food bank; claims needs in its zone and delivers the last mile.” · N3 “Parish network; claims needs in its zone and delivers the last mile.” · N4 “Hot meals; claims meal needs and serves from its field kitchen.”

### Role cards (`web/src/data/cards.ts`, labels in `Cards.tsx`)

Labels: “You are” · “Your goals” (was “You are judged on”) · “What you bring” (was hold) · “Your constraints” · “Under your MOU” (was “You signed (pact commitment)”) · “Watch for” (was pressure). Keep field names in code if that’s simpler.

| id | You are | Your goals | What you bring | Your constraints | Under your MOU | Watch for |
|---|---|---|---|---|---|---|
| G1 National EOC Director (CNPC) | Head of Mexico’s national EOC, working with Guerrero State Civil Protection. You manage Puente and hold final authority. | Zero preventable deaths in shelters · Public trust in the alert · Aid reaches the right places without duplication | Alert authority (issue, hold, advance, step down) · Needs validation · Recommendations and assignments · Infrastructure and shelter data | Recommendations and assignments aren’t binding; actors can decline · Government never takes custody of goods · A premature Orange or Red costs tourism; a late one costs lives | Issue alerts and keep the needs list current; re-alert needs that go unclaimed; see and authorize every shipment | SEDENA wants control of distribution after landfall |
| G2 Guerrero State Civil Protection | Runs evacuations and shelters on the Guerrero coast; works inside the EOC. | Every open shelter supplied before Red · Evacuee counts reported fast | 12 shelters and their occupancy reports | You open and close shelters; you don’t move goods | Report shelter status by municipality at every stage | Shelters filling faster than planned |
| G3 SEDENA Liaison (Plan DN-III-E) | The army’s disaster-response liaison: roads, security, convoy escorts. | Order and security; no looting · Roads open fast after landfall | Road-clearing teams · Convoy escorts · Visibility and authorization over every shipment | Government sees and authorizes shipments but never takes custody · Your institution expects to run distribution after a disaster | Secure roads and drop points; authorize convoys | Pressure to route all aid through the army |
| G4 Federal Waivers & PROFECO | Issues trucking waivers (weight, hours, zone access) and crew passes; enforces against price gouging. | No unsafe trucks · No price-gouging headlines | Pre-drafted waivers and crew passes · Price monitoring | Waivers are recommended at Yellow unless the EOC authorizes earlier | Issue waivers and crew passes for deliveries to NGOs; act on price reports | Forecast changes that compress the timeline · Price spikes |
| N1 Cruz Roja Mexicana (large NGO) | Holds the NGO seat at the EOC and relays information to local NGOs. | Every shelter in your zone supplied · Goods reach the people who need them · No volunteers out above wind limits | Warehouses in Chilpancingo and Acapulco · Volunteers · Vulnerability data shared before the season | Nothing is binding, but your capacity is finite · Local NGOs depend on you for information | Share where you work and which needs you’re filling; claim needs you can cover; receive company goods and deliver the last mile | Unsuitable donated goods · Pressure to route aid through the army |
| N2 Red BAMX (local NGO) | Food-bank network in Acapulco. | Food reaches the most vulnerable colonias · No spoilage | Acapulco food bank (dry storage) · Local distribution | No cold chain · Your warehouse is inside the impact zone | Share where you work and which needs you’re filling; claim needs in your zone | Price spikes · Access problems |
| N3 Cáritas Acapulco (local NGO) | Parish network in Acapulco. | Reach neighborhoods larger groups miss · Community trust | Small trucks · Parish network in Renacimiento and La Sabana | Small vehicles only · No warehouse outside the zone | Share where you work and which needs you’re filling; submit needs your network finds | New evacuees arriving · Access after landfall |
| N4 World Central Kitchen (large NGO) | Hot meals at scale; works with local restaurants. | Hot meals within 24 h after landfall | A field kitchen in Acapulco (10,000 meals a day once it has water and a generator) | Needs water and a generator at its site to run | Claim meal needs; share where you’re serving | Power and water at your site |
| P1 Home Depot Mexico | Specialized goods and logistics: generators, tarps, tools, building materials. | Associates safe; stores reopen fast · Brand trust: no markup, no misdirected generators | Two Acapulco stores · Mexico City distribution center · Trucks · Store locations shared before the season | You decide your capacity, privately · Deliveries go to an NGO · No entry above ~45 mph winds | Fill the needs you choose and deliver to the NGO that claimed them; keep store status current | Competing demand from a US storm · Price-gouging accusations |
| P2 Walmart de México | Food and hygiene supply and logistics. | Stores stocked for customers · No price-gouging accusations · Reputation | Acapulco store · Mexico City distribution center · Trucks | Acapulco stores close at Orange · You decide your capacity, privately · Deliveries go to an NGO | Fill the needs you choose and deliver to the NGO that claimed them; keep store status current | Looting · Price spikes |
| P3 Coca-Cola FEMSA | Water supply and beverage logistics. | Protect the Acapulco plant and staff · Restart production · Visible help with water | Acapulco plant · Mexico City distribution center · Trucks · Purifier trucks | The Acapulco plant is inside the impact zone · You decide your capacity, privately · Deliveries go to an NGO | Fill the needs you choose and deliver to the NGO that claimed them | Price spikes |
| P4 CENACED | The private sector’s point of contact with the EOC: you speak for companies there and pass information to them. | Companies get alerts, requests, and authorizations fast · Company effort goes where needs are | A seat at the EOC · Direct lines to companies | You don’t order companies, fill needs, or move goods | Relay EOC alerts and requests to companies; bring company requests to the EOC | Companies missing an alert or a waiver |
| L1 National Carrier | Trucking and air. | Trucks and drivers back safely · Contracts honored | Trucks at the Mexico City hub and the Chilpancingo yard · Air slots Mexico City–Acapulco until H-12 | No truck into the zone after Yellow without a crew pass · No driving above wind limits | Move goods for companies on request; get crew passes before Yellow | Airport closing early · Fuel |
| L2 Trucking Association (CANACAR) | Represents member drivers. | Member drivers’ safety · Fuel access | Member fleets | Advisory only | Support safe routing | Fuel shortages |

### Professional platform (§13 answers 19–20)

- Remove the badge “Illustrative scenario · fictional storm · no organization has committed to these figures” everywhere (RoleShell banner, Explore, Join, Log, Control, Admin, Projector, About, i18n, scenario meta) and the words “illustrative” and “(fictional)” from player-facing and Map text (ContextPanel notes, BottomBar notes, popups’ source tags may keep source names and dates). Delete the R44/R49/R60 badge tests and add a test that no player route renders “Illustrative,” “pact,” “prototype,” “inject,” “Georgetown,” “BGA,” “conference,” “student,” or “judged.”
- Scenario bar (RoleShell): “Hurricane Delta-26 · Advisory 9 · Day 3, 15:00” (drop “(fictional)” and “Round n of 4”; keep “Landfall” at Red).
- `/about` → title “About Puente.” Short sections: What Puente is (one shared map for every hurricane response; a coordination platform run through national EOCs; participants sign a general, non-binding MOU; nothing on the platform binds anyone). How alerts work (NHC guidance → SMN official forecast and warnings → CNPC sets the SIAT-CT color → state and municipal civil protection and their EOCs manage the response; CDEMA and CEPREDENAC host the regional platform for their members; Mexico hosts its own instance through CNPC). What each actor shares (before the season: government infrastructure, NGO vulnerability data, company locations; during a response: who is where, which needs are claimed and filled; no inventories). Data sources table (drop the Status column) and Map layers table.
- **Baseline database text (Explore Map, layer panel, `/about`, popups).** Patch `data/onelist.db` directly with SQL `UPDATE`s (do not re-run the full baseline build; it needs raw downloads) and make the same edits in `scripts/build-baseline.ts` so a rebuild matches:
  - `layers`: `layer-companies` contents → “Stores by brand (Home Depot, Walmart banners); distribution centers; store status”; `layer-ngos` → “Large and local NGOs; national Red Cross; regional hubs (CLRAH, IFRC, CDEMA); early-action plans”; `layer-pact` name → “Coordination,” contents → “Readiness tier per country; NGO and business seats at the EOC; regional support body.”
  - Site popups (`ContextPanel.tsx` and the `MapView.tsx` popup): delete the “Data: Verified/real / Illustrative” row. Where a site’s `source_tag` starts with “Delta-26 seed,” show “Shared by <owner> before the season” instead of the tag (no “§6.3,” no “illustrative”). Other source tags stay.
  - `ContextPanel` text “country level, illustrative” → “country level”; “pact countries (illustrative)” → “Puente countries.”
- **Spanish.** Add `i18n.ts` entries for every new role-page string (Needs module, rows, KPIs, buttons, stage text, card labels) and delete entries for removed strings (pledges, offers, receipts, commitments, the badge).
- Everywhere: “pact” → remove or replace (“Puente,” “coordination”); Layer group “Pact” → “Coordination”; BottomBar “Pact readiness” → “Readiness tier”; ContextPanel “Pact (Member)” → “Coordination (Member)”; Control “pact vs today” → “Puente vs today”; Spanish strings to match.
- `CLAUDE.md` title → “Puente: Hurricane Coordination Platform”; replace “Platform Rules (Decided; Do Not Reinterpret)” with a five-line summary of this file and a pointer to it.

## D. Map (Item V11; drop it if it isn’t clean by the freeze)

1. **Clustering** — `MapView.tsx` sites source: `clusterMaxZoom: 4`, `clusterRadius: 32` (was 6 / 46), so single entities show from zoom 5. Check the regional view at zoom 4 is still readable.
2. **Satellite default** — add a raster source `esri` (`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`, `tileSize: 256`, `maxzoom: 19`, attribution “Esri, Maxar, Earthstar Geographics, and the GIS User Community”) on the Map (`MapView.tsx`) and projector (`ProjectorMap.tsx`). Insert the raster layer directly above the basemap background and below every data layer. In satellite mode hide the positron fill layers and our `admin0-fill` (it would cover the imagery). Small “Satellite / Map” toggle (glass pill, bottom-left near attribution); Map restores today’s light look exactly. Default: Satellite.
3. **Offline** — if the basemap already fell back offline, or the `esri` source errors (no tiles after ~6 s, or repeated tile errors), switch to Map mode automatically. Nothing else about offline behavior changes.
4. **Outlines** — state lines from `data/geo/admin1.geojson` and municipality lines from `data/geo/admin2.geojson` (load admin2 at startup for the line layer; the vulnerability fill stays lazy), visible at every zoom: satellite mode white (state 1.2 px at 85% opacity, municipality 0.6 px at 50%); Map mode `#5B626C` (state) and `#9AA3AE` (municipality). Replace the near-invisible `admin1-line`.
5. **Readability** — every entity dot (`sites-pt`, projector `sites`, role mini-map) gets a white 1.5 px stroke (keep the red stroke for in-impact-zone sites); every symbol layer gets a dark halo in satellite mode (`text-color #fff`, `text-halo-color rgba(17,24,39,.85)`, width 1.4) and today’s style in Map mode.
6. Rename layer id `pact-body` → `regional-body` and layer group id `layer-pact` → `layer-coordination` (keep URL-state compatibility if it reads old ids).

## E. Verify (Item V12)

- `npm test` (all Vitest) and every `scripts/verify-*.mjs` pass. Update tests built on pledges, offers, receipts, recall, or the badge to the new model; keep at least the same number of checks. Add: AI needs post at H-76; first claim wins and the second gets “already taken”; a claim with no update reopens after 6 h; an NGO need posts “not yet reviewed” after 4 h without EOC action; a company fill dispatches only to the claiming NGO’s site and the need is filled on arrival; government still can’t take custody, and a fill rerouted to `SED-CC` by an accepted routing order is not filled; AI needs carry a confidence level; score 4 = filled ÷ posted; inject 3 creates an NGO need awaiting the EOC.
- Re-run `npm run reference-run` (or the script) and write the new reference numbers in `docs/PROGRESS.md`.
- Re-shoot `docs/checkpoints/final/` for Explore (satellite and Map), Scenario mid-game, projector mid-game, Control scores at the end, and the Government, Company, CENACED, and NGO Home and Needs pages. Grep `web/src` for player-facing “pact,” “pledge,” “commitment,” “Illustrative,” “prototype,” “inject,” “judged,” “stock range,” and list any left (comments are fine).

## Decisions Taken Where the Handoff Was Silent

- NGO-need review window: 4 game hours (no number given; shorter than the 6 h claim window).
- Zones are for NGOs only; companies deliver to whichever NGO claimed.
- WCK gets a field-kitchen site so it can receive goods.
- Bulk “Claim all in your zone” and “Fill all claimed for your items” are UI conveniences that send one normal action per need (about 60 needs exist at the start).
- Outage keeps today’s freeze: all player actions queue for 6 h.
- Scores show only in Control; screenshots of final scores for the deck come from Control.
- AI-need confidence comes from data quality (census population present or not, lowered one step for post-forecast-change updates); human-submitted needs show “Reported.”
