// Headless game driver: advance hour by hour, letting bots act after each step.
// Used by the reference run, the pitch, and acceptance tests 2–4.
import type { Scenario } from "../scenario.js";
import { initGame, advanceTo, type GameState } from "./engine.js";
import { botTick, type BotMode } from "./bots.js";
import { score, type Scores } from "./scoring.js";

export function endGameT(scn: Scenario): number {
  const maxEndH = Math.max(...scn.clock.rounds.map((r) => r.endsAtH));
  return maxEndH - scn.clock.startH;
}

export interface GameResult { state: GameState; scores: Scores }

export function runHeadlessGame(scn: Scenario, mode: BotMode = "coordinated"): GameResult {
  const st = initGame(scn);
  const end = endGameT(scn);
  for (let t = Math.ceil(st.t); t <= end; t++) {
    advanceTo(st, t);
    botTick(st, mode);
  }
  advanceTo(st, end);
  return { state: st, scores: score(st) };
}
