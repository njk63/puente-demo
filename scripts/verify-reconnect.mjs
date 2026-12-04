// R58 check: a player drops Wi-Fi and reconnects with a NEW socket. The re-claim must
// take the seat over at once — even while the old socket lingers as a ghost — and the
// player must be able to act within 5 s. The displaced ghost can no longer act.
// Requires the server on :8080 (default PIN 0000). Exits non-zero on any failure.
import { io } from "socket.io-client";

const URL = process.env.URL || "http://localhost:8080";
const PIN = process.env.CONTROL_PIN || "0000";
const connect = () => new Promise((res) => { const s = io(URL, { transports: ["websocket"], forceNew: true }); s.on("connect", () => res(s)); });
// Joins carry the current runId (a tab from an earlier run can't re-take a seat).
const runIdNow = () => fetch(URL + "/api/game").then((r) => r.json()).then((g) => g.runId);
const emit = async (s, ev, msg) => { if (ev === "join") msg = { ...msg, runId: await runIdNow() }; return new Promise((res) => s.emit(ev, msg, (r) => res(r))); };
const act = (s) => emit(s, "playerAct", { type: "RECORD", actor: "G1", payload: { record: "reconnect test" } });

let pass = true;
const check = (name, ok, extra = "") => { console.log(`[${name}]`, ok ? "✓" : "✗", extra); pass = pass && ok; };

const ctl = await connect();
await emit(ctl, "control", { pin: PIN, type: "reset" });
await emit(ctl, "control", { pin: PIN, type: "bots", payload: { on: false } });

try {
  // Player takes the Government seat and acts once.
  const A = await connect();
  const jA = await emit(A, "join", { entity: "G1", name: "Phone" });
  check("player claims G1", jA?.ok === true, JSON.stringify(jA));
  check("player acts as G1", (await act(A))?.ok === true);

  // Wi-Fi drops: A's TCP dies but lingers as a ghost (we deliberately do NOT close it).
  // The client reconnects as a fresh socket B and re-claims the same seat token.
  const t0 = Date.now();
  const B = await connect();
  const jB = await emit(B, "join", { entity: "G1", name: "Phone" });
  const bAct = await act(B);
  const dt = Date.now() - t0;
  check("reconnect re-claims own seat at once (takeover)", jB?.ok === true, JSON.stringify(jB));
  check("player acts within 5 s of reconnect", bAct?.ok === true && dt < 5000, `${dt}ms`);

  // The ghost socket can no longer act as G1.
  const ghost = await act(A);
  check("displaced ghost socket can no longer act as G1", ghost?.ok === false, JSON.stringify(ghost));

  A.close(); B.close();
} finally {
  ctl.close();
}
console.log(pass ? "\nRECONNECT CHECK PASSED" : "\nRECONNECT CHECK FAILED");
process.exit(pass ? 0 : 1);
