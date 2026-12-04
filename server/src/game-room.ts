// Server-authoritative live game (§12.1/§12.5). One room holds the GameState
// (shared engine); Control drives the clock + injects, or acts as any role.
// Every action goes through the engine and is appended to the event log, which
// is persisted to runs/<id>.jsonl so Review can replay it. Bots can fill empty
// seats so the 4-round game runs end to end with no phones.
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  loadScenario, initGame, advanceTo, applyAction, fireInject, frameOf, score, todayBaseline,
  botTick, shipmentVerification, shipmentStatusWords, JOINABLE_IDS, canActAs,
  serializeState, deserializeState,
  type GameState, type GameAction, type Scenario, type BotMode,
} from "@one-list/shared";
import { ROOT } from "./db.js";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";

const gameTof = (scn: Scenario, h: number) => h - scn.clock.startH;

export class GameRoom {
  scn: Scenario;
  st!: GameState;
  rate = 3;            // game-hours per real minute (§5.3 default)
  playing = false;
  botsOn = true;       // bots fill empty seats (team-run, no phones)
  mode: BotMode = "coordinated";
  runId = "run-1";
  // Player seats (MERGE-PLAN "Joining"): an entity is "claimed" when a browser holds
  // its seat; that entity is then played by the person, not a bot, and only that
  // browser may submit actions as it (the server enforces it, not the UI).
  seats = new Map<string, { name: string }>();     // entity id → seat holder
  private socketSeat = new Map<string, string>();   // socket id → entity id
  private persistedLog = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  onChange: () => void = () => {};

  constructor() {
    this.scn = loadScenario(JSON.parse(readFileSync(join(ROOT, "data", "scenario-delta26.json"), "utf8")));
    if (!this.tryResume()) this.reset(); // R62: pick up an unfinished run after a crash/restart
  }

  // "Start a new run" (Control): a clean slate with a fresh runId. Frees all seats.
  reset() {
    this.stop();
    this.st = initGame(this.scn);
    this.playing = false;
    this.runId = `run-${Date.now()}`;
    this.persistedLog = 0;
    this.seats.clear(); this.socketSeat.clear(); // Reset frees all seats (MERGE-PLAN)
    mkdirSync(join(ROOT, "runs"), { recursive: true });
    writeFileSync(join(ROOT, "runs", `${this.runId}.jsonl`), "");
    this.persist();
    this.onChange();
  }

  // R62: on start, rebuild the latest unfinished run from its state checkpoint and
  // keep its runId, so a local crash or restart doesn't wipe a game in progress.
  // Seats start empty — players re-claim with their tokens (R58). A finished run
  // (reached "After") or any read error falls through to a clean slate.
  private tryResume(): boolean {
    try {
      const dir = join(ROOT, "runs");
      if (!existsSync(dir)) return false;
      const checkpoints = readdirSync(dir).filter((f) => f.endsWith(".state.json"));
      if (!checkpoints.length) return false;
      const latest = checkpoints.map((f) => ({ f, m: statSync(join(dir, f)).mtimeMs })).sort((a, b) => b.m - a.m)[0].f;
      const runId = latest.replace(/\.state\.json$/, "");
      const st = deserializeState(this.scn, JSON.parse(readFileSync(join(dir, latest), "utf8")));
      if (st.color === "AFTER") return false; // the run finished — start fresh
      this.st = st;
      this.runId = runId;
      this.playing = false;
      this.st.claimedSeats = new Set(); // seats start empty; players re-claim
      this.seats.clear(); this.socketSeat.clear();
      this.persistedLog = this.st.log.length;
      // re-sync the jsonl to the checkpoint so later appends stay consistent
      writeFileSync(join(dir, `${runId}.jsonl`), this.st.log.map((e) => JSON.stringify(e)).join("\n") + (this.st.log.length ? "\n" : ""));
      console.log(`Resumed ${runId} at ${st.color} H${Math.round(st.t + this.scn.clock.startH)} · ${this.st.log.length} events (seats empty; players re-claim)`);
      return true;
    } catch (e) {
      console.warn("Resume failed, starting a fresh run:", (e as Error).message);
      return false;
    }
  }

  // ── seats + server-side permission ──────────────────────────────────────────
  // R58: a re-join for an entity another (likely stale) socket still holds takes it
  // over at once. Phones drop Wi-Fi and reconnect with a NEW socket id, so the player
  // must get their own seat back without waiting for the dead socket to time out. The
  // latest claimer wins; the displaced socket's mapping is dropped, so it can no longer
  // act until it re-claims. (Lowered ping timeouts in index.ts clear dead sockets too.)
  claim(socketId: string, entity: string, name: string, runId?: string): { ok: boolean; reason?: string; entity?: string } {
    if (!JOINABLE_IDS.includes(entity)) return { ok: false, reason: "unknown entity" };
    // A tab left open from an earlier run must not take its seat back after "Start a
    // new run" (its bot would never play). Joins carry the run they were made in.
    if (runId !== this.runId) return { ok: false, reason: "new run" };
    this.releaseSocket(socketId, true); // a browser holds one seat at a time
    for (const [sid, ent] of this.socketSeat) if (ent === entity && sid !== socketId) this.socketSeat.delete(sid); // take over from a stale socket
    this.seats.set(entity, { name: name?.trim() || "" });
    this.socketSeat.set(socketId, entity);
    this.st.claimedSeats.add(entity);
    this.onChange();
    return { ok: true, entity };
  }
  releaseSocket(socketId: string, quiet = false) {
    const entity = this.socketSeat.get(socketId);
    if (!entity) return;
    this.socketSeat.delete(socketId);
    // free the seat only if no other live socket holds it
    if (![...this.socketSeat.values()].includes(entity)) { this.seats.delete(entity); this.st.claimedSeats.delete(entity); }
    if (!quiet) this.onChange();
  }
  // Control "Free seat": drop every socket holding this entity so its bot plays again.
  // Returns the dropped socket ids so the server can tell those pages to re-join.
  freeEntity(entity: string): string[] {
    const dropped = [...this.socketSeat.entries()].filter(([, e]) => e === entity).map(([sid]) => sid);
    for (const sid of dropped) this.socketSeat.delete(sid);
    this.seats.delete(entity); this.st.claimedSeats.delete(entity);
    this.onChange();
    return dropped;
  }
  seatOf(socketId: string): string | null { return this.socketSeat.get(socketId) ?? null; }
  // Next event seq, not log length: scheduled items share the counter, so they diverge.
  markLooked(entity: string) { this.st.lastLooked[entity] = this.st.seq; }

  // A player's action: allowed only if the socket holds that entity's seat and the
  // action's actor IS that entity (MERGE-PLAN "a player cannot change another
  // entity's data; the server rejects it").
  playerAct(socketId: string, a: GameAction): { ok: boolean; reason?: string } {
    const seat = this.seatOf(socketId);
    if (!seat) return { ok: false, reason: "join a seat first" };
    if (!canActAs(seat, a.actor)) return { ok: false, reason: `you are seated as ${seat}; you cannot act as ${a.actor}` };
    return this.act(a);
  }

  private persist() {
    const fresh = this.st.log.slice(this.persistedLog);
    if (fresh.length) appendFileSync(join(ROOT, "runs", `${this.runId}.jsonl`), fresh.map((e) => JSON.stringify(e)).join("\n") + "\n");
    this.persistedLog = this.st.log.length;
    // R62: a state checkpoint beside the log so a restart rebuilds this exact run.
    writeFileSync(join(ROOT, "runs", `${this.runId}.state.json`), JSON.stringify(serializeState(this.st)));
  }

  private commit() { this.persist(); this.onChange(); }
  private tickBots() { if (this.botsOn) botTick(this.st, this.mode); }

  // real-time clock: advance game-time by rate each second while playing
  play() {
    if (this.timer) return;
    this.playing = true;
    this.timer = setInterval(() => {
      const dt = this.rate / 60; // game-hours per second
      advanceTo(this.st, this.st.t + dt);
      this.tickBots();
      this.commit();
    }, 1000);
    this.onChange();
  }
  pause() { this.stop(); this.playing = false; this.onChange(); }
  private stop() { if (this.timer) { clearInterval(this.timer); this.timer = null; } }

  setRate(r: number) { this.rate = Math.max(1, Math.min(6, r)); this.onChange(); }
  stepHours(h: number) { advanceTo(this.st, this.st.t + h); this.tickBots(); this.commit(); }
  jumpToH(H: number) { const t = gameTof(this.scn, H); if (t >= this.st.t) { advanceTo(this.st, t); this.tickBots(); } this.commit(); }

  // advance to the next round's open time and fire its inject
  nextRound() {
    const curH = this.st.t + this.scn.clock.startH;
    const next = this.scn.clock.rounds.find((r) => r.opensAtH > curH + 0.001);
    if (!next) { this.stepHours(6); return; }
    advanceTo(this.st, gameTof(this.scn, next.opensAtH));
    if (next.inject) fireInject(this.st, next.inject);
    this.tickBots();
    this.commit();
  }

  fireInjectNow(id: string) { fireInject(this.st, id); this.commit(); }
  freeze(h: number) { applyAction(this.st, { type: "FREEZE", actor: "CONTROL", payload: { hours: h } }); this.commit(); }
  unfreeze() { applyAction(this.st, { type: "UNFREEZE", actor: "CONTROL" }); this.commit(); }

  // Control acts as any role; result (incl. rejections) is logged by the engine.
  act(a: GameAction) { const r = applyAction(this.st, a); this.commit(); return r; }

  snapshot() {
    return {
      runId: this.runId,
      clock: { t: this.st.t, playing: this.playing, rate: this.rate, botsOn: this.botsOn, frozen: this.st.frozen },
      frame: frameOf(this.st),
      scores: score(this.st),
      today: todayBaseline(this.scn),
      log: this.st.log.slice(-200),
      logLen: this.st.log.length,
      // `atSite`: the claiming NGO's site is actually holding goods of this item, so
      // the last mile can run now. Goods still in transit (dispatched, not arrived)
      // leave the need filled but with nothing on hand — no "Deliver to shelter" then.
      needs: this.st.needs.map((n) => ({
        ...n,
        atSite: n.status === "filled" && n.deliveredT == null && n.toSiteId != null
          && (this.st.stock[n.toSiteId]?.[n.commodity] ?? 0) > 0,
      })),
      zones: this.st.scn.zones ?? [],
      issues: this.st.issues,
      requests: this.st.requests,
      seats: [...this.seats.entries()].map(([entity, s]) => ({ entity, name: s.name })),
      lastLooked: this.st.lastLooked,
      bulletins: this.st.bulletins.slice(-12),
      shipments: this.st.shipments.map((s) => ({
        id: s.id, actor: s.actor, ownerRole: s.ownerRole, commodity: s.commodity, qty: s.qty,
        from: s.fromSiteId, to: s.toSiteId, status: s.status, needId: s.needId,
        verification: shipmentVerification(this.st, s), statusWords: shipmentStatusWords(this.st, s),
      })),
      commodities: this.scn.conversions.commodities, // code → { label, … }; the one source of commodity labels
      roles: this.scn.roles,
      sites: this.scn.sites.map((s) => ({ id: s.id, name: s.name, kind: s.kind, actor: s.actor, role: s.role, municipality: s.municipality, lat: s.lat, lon: s.lon })),
      rounds: this.scn.clock.rounds,
      injects: this.scn.injects.map((i) => ({ id: i.id, title: i.title, text: i.text, round: i.round })),
      injectsFired: this.st.injectsFired,
    };
  }

  exportJsonl(): string {
    const p = join(ROOT, "runs", `${this.runId}.jsonl`);
    return existsSync(p) ? readFileSync(p, "utf8") : this.st.log.map((e) => JSON.stringify(e)).join("\n");
  }
}
