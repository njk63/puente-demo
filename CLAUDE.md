# Puente: Hurricane Coordination Platform

Demo for the BGAF 4041 Home Depot–sponsored team, Georgetown Business & Global Affairs Conference, Fri Dec 4, 2026. Full spec lives in `docs/spec/` (index below). This file is always loaded; read the spec file for the milestone you are working on before writing code.

## What We Are Building

- A **live map of the whole region** (Mexico, Central America, the Caribbean) with each actor’s data layered on it: government, NGOs, companies, hazard. Usable on its own, at regional scale and across borders; detail appears as you zoom or open a country. This is the product.
- **Action mode** on the same map: load a storm and show how that data mobilizes a coordinated response, color by color (forecast × layers → impact → needs → matched pledges and offers → shipments → deliveries).
- Three modes, one map, one persistent state: **Explore** (default; the pre-season baseline), **Action** (a scenario run that never changes the baseline), **Review** (replay a saved run).
- Uses at the conference: a team-run 4-round workshop war game (Hurricane Delta-26, Guerrero), a pitch view (auto-play, today vs. with the pact), and exported slide frames.

## Non-Negotiables

1. Live basemap online; bundled offline basemap fallback with all data layers intact. No other runtime network dependency.
2. Projector-legible (body ≥ 24 px, numbers ≥ 48 px on `/projector`).
3. Readable for every role: 2–3 pinned actions per color, everything else within two menus; one badge count; exceptions first.
4. Every action can be done from Control (“act as role”); the workshop runs team-operated first, guest phones are an add-on.
5. Real institutions and places; fictional storm; illustrative quantities. Every number carries a source and time. Persistent badge: “Illustrative scenario · fictional storm · no organization has committed to these figures.” No logos.
6. Event-sourced state; append-only log; corrections supersede, never edit.
7. Persistent baseline in SQLite; scenarios never write to it.
8. Regional first, deep on demand; no layer exists only on a card disconnected from the map.
9. Ready for a full dry run Thu Dec 3, 8 pm.

## Platform Model (see docs/REVISION.md)

**`docs/REVISION.md` (Dec 3, 2026) supersedes `docs/spec/*` and this section wherever they conflict. Read it before writing code.** The demo is no longer a “readiness pact.” In one paragraph:

- Puente is a **coordination platform**; every participant signs a general, **non-binding MOU**. Nothing is pledged, committed, or fired automatically.
- The **EOC manages the platform**; the **AI posts a source-labeled needs estimate**; government and NGOs **validate and amend** it.
- **NGOs claim needs** (first come, first served); **companies choose which needs to fill** and always **deliver to the NGO that claimed it**; NGOs do the last mile to the shelter.
- **Government sees and authorizes every shipment but never takes custody.** Goods go only to approved destinations; the SEDENA routing test and the Red/Yellow/waiver rules still hold.
- **Facilitator surfaces** (`/control`, `/admin`) may keep run-the-session words; **player surfaces** (`/`, `/join`, `/role`, `/projector`, `/log`, `/cards`, `/about`) read like a live platform.

## Build Order (One Milestone per Session)

Work one milestone at a time. At the start of each session, read `docs/PROGRESS.md` and the spec files listed, build, run the milestone’s tests, commit, then stop. Deploy to the hosted URL from M2 onward.

**Before ending every session, update `docs/PROGRESS.md`** (create it if missing): milestone status; what was built and where it lives; any deviation from the spec and why; known bugs or shortcuts; data sources that failed or fell back; exact next steps for the next milestone. Keep it under 150 lines by condensing older entries.

| # | Milestone | Read First |
|---|---|---|
| M1 | Regional baseline data (fetch scripts with timeboxes, SQLite, sources table) | 02, 08a |
| M2 | Explore map (layers, clustering, detail, country panel, cross-border summary, access tiers, URL state, `/admin`) | 01, 03, 02 |
| M3 | Action engine + presenter Step/Auto-play + Review | 05, 06, 04a |
| M4 | Team-run Control: coordination records, action menus, verification, actor task lists, EOC board, injects | 04a, 04b, 06, 07 |
| M5 | Guest phones (go/no-go after Wed Dec 2 internal test) | 01, 04b, 07 |
| M6 | AI layer, debrief, poll, `/report` | 03, 04b, 07 |
| M7 | `/pitch`, exports, `/cards` | 07, 09 |
| M8 | Deploy and harden; full acceptance tests | 08b |

If time runs short, follow the cut order in `08b` (§14.2). Never cut: the regional Explore map with all layers, country panels, and cross-border summary; persistent baseline; Delta-26 step mode; team-run Control core; the four injects and four metrics with the today baseline; the illustrative badge; pitch frames.

## Git and GitHub

- The repo’s remote is `origin` on GitHub, branch `main`. At the end of every milestone: commit (message starts with the milestone, e.g., `M2: Explore map`), update `docs/PROGRESS.md`, then `git push origin main`.
- Never commit secrets (`.env`, API keys, the Control PIN). Keep `.env.example` with placeholder values.
- Don’t commit `node_modules/`, `data/raw/`, `runs/`, or `exports/` (see `.gitignore`). Do commit processed layers in `data/geo/` and `data/onelist.db` if each file is under 50 MB, so the hosted app can deploy straight from GitHub; if larger, generate them in the deploy build step instead.
- The hosted service (Render or Railway) deploys automatically from `main`, so every pushed milestone updates the live URL.

## Data Rules

- Scenario numbers live in `data/scenario-delta26.json`; baseline in `data/onelist.db`; never hard-code numbers in components.
- Fetch real data once at build time (scripts in `scripts/`), cache raw files in `data/raw/`, respect each source’s timebox, fall back as the plan says. If a FETCH value fails, store null and render “n/a”; never invent a real-looking value.
- Never fetch at runtime except the live basemap tiles and the optional LLM briefing.

## Spec Index (§ Numbers Match the Original Single-File Spec)

| File | Sections |
|---|---|
| `docs/spec/01-product-and-surfaces.md` | §1 What this is · §2 Non-negotiables · §3 Where it’s used · §4 Routes |
| `docs/spec/02-regional-baseline-data.md` | §6.0 Regional layers, depth by zoom, country table, data source plan, Kilo-26 |
| `docs/spec/03-map-ai-and-information-design.md` | §9 AI layer · §10.0 Regional map · §10.0a Information design · §11 Visual design |
| `docs/spec/04a-coordination-and-verification.md` | §8.1 Hard rules · §8.5a Coordination records · §8.5b Verification and logging |
| `docs/spec/04b-actor-actions-control-resilience.md` | §8.5c Action menus and funding · §8.5d Balance of control · §8.5e Degrade, don’t block |
| `docs/spec/05-scenario-delta26.md` | §5 Delta-26 scenario, rounds, injects · §6.1–6.8 Guerrero seed data |
| `docs/spec/06-roles-and-game-mechanics.md` | §7 Roles · §8.2–8.5 Shipments, landfall, outage, SEDENA order · §8.6–8.8 Scoring, baseline, bots |
| `docs/spec/07-workshop-screens-and-script.md` | §10.1–10.6 Projector, Control, phones, cards, pitch, report · §16 Facilitation script |
| `docs/spec/08a-architecture.md` | §12 Stack, repo layout, types, sockets, data scripts |
| `docs/spec/08b-deploy-build-tests.md` | §13 Deployment · §14 Milestones and cut order · §15 Acceptance tests |
| `docs/spec/09-rules-decisions-sources.md` | §17 Labels and framing · §18 Decisions · §19 Sources |

When a section references another (e.g., “see §8.5d”), open the file that holds it from this index.

## Usage Rules (Keep Token Use Low)

- Never open or print large data files (GeoJSON, raw downloads, the database) in full; inspect them with `head`, `wc`, `jq`, or SQL counts.
- Keep test and build output short (quiet flags; show only failures).
- Don’t re-read spec files already read this session.
- If a fix fails twice, stop and summarize the problem in `docs/PROGRESS.md` instead of looping.

## Lean Plan for Dec 4 (Decided Dec 1)

- Build M1–M4 only; M5–M8 are optional.
- M3 also includes the minimal AI layer: impact shading by area (§9.1) and the AI-drafted needs list with EOC approve (§9.2), both tagged “AI layer.”
- M4 also includes the printable `/cards` page (§10.4).
- Deploy to the hosted URL from M2 onward so Control and the projector can run on separate laptops.
