// Step 1 check (MERGE-PLAN "Joining" + permission model). Over the live socket:
//  1. a browser joins as P1 and can act as P1 (its action lands in the log);
//  2. the same browser cannot act as another entity (server rejects);
//  3. a second browser TAKES OVER P1 (R58: latest claimer wins); the displaced
//     browser can no longer act as P1, the taker can;
//  4. the displaced browser joins N1 and acts as N1 (independent seat);
//  5. on disconnect the seat frees. Requires the server on :8080.
import { io } from "socket.io-client";

const URL = process.env.URL || "http://localhost:8080";
const connect = () => new Promise((res) => { const s = io(URL, { transports: ["websocket"] }); s.on("connect", () => res(s)); });
// Joins carry the current runId (a tab from an earlier run can't re-take a seat).
const runIdNow = () => fetch(URL + "/api/game").then((r) => r.json()).then((g) => g.runId);
const emit = async (s, ev, msg) => { if (ev === "join") msg = { ...msg, runId: await runIdNow() }; return new Promise((res) => s.emit(ev, msg, (r) => res(r))); };
const nextState = (s) => new Promise((res) => s.once("state", res));

let pass = true;
const check = (name, ok, extra = "") => { console.log(`[${name}]`, ok ? "✓" : "✗", extra); pass = pass && ok; };

const a = await connect();
const b = await connect();
try {
  // 1. join as P1 and act as P1
  const j1 = await emit(a, "join", { entity: "P1", name: "Ana" });
  check("join P1", j1?.ok === true, JSON.stringify(j1));
  const act1 = await emit(a, "playerAct", { type: "RECORD", actor: "P1", payload: { record: "Confirmed stock range" } });
  check("P1 can act as P1", act1?.ok === true, JSON.stringify(act1));

  // 2. P1 browser cannot act as P2
  const act2 = await emit(a, "playerAct", { type: "RECORD", actor: "P2", payload: { record: "sneaky" } });
  check("P1 cannot act as P2 (server rejects)", act2?.ok === false, JSON.stringify(act2));

  // 3. second browser takes over P1 (R58); the displaced one can no longer act as it
  const j2 = await emit(b, "join", { entity: "P1", name: "Beto" });
  check("2nd browser takes over P1 (R58)", j2?.ok === true, JSON.stringify(j2));
  const aStale = await emit(a, "playerAct", { type: "RECORD", actor: "P1", payload: { record: "stale" } });
  check("displaced browser can no longer act as P1", aStale?.ok === false, JSON.stringify(aStale));
  const bAct = await emit(b, "playerAct", { type: "RECORD", actor: "P1", payload: { record: "Beto now holds P1" } });
  check("the taker can act as P1", bAct?.ok === true, JSON.stringify(bAct));

  // 4. the displaced browser joins N1 and acts (independent seat)
  const j3 = await emit(a, "join", { entity: "N1", name: "Ana" });
  check("join N1", j3?.ok === true, JSON.stringify(j3));
  const act3 = await emit(a, "playerAct", { type: "RECORD", actor: "N1", payload: { record: "Confirmed warehouse capacity" } });
  check("N1 can act as N1", act3?.ok === true, JSON.stringify(act3));

  // seats visible in a fresh viewer's snapshot: P1 (b) and N1 (a)
  const v = await connect();
  const st = await nextState(v);
  const seats = (st.seats ?? []).map((s) => s.entity).sort();
  check("both seats listed", seats.includes("P1") && seats.includes("N1"), JSON.stringify(seats));
  v.close();

  // 5. disconnect A → N1 frees; P1 (held by B) stays
  a.close();
  await new Promise((r) => setTimeout(r, 400));
  const v2 = await connect();
  const st2 = await nextState(v2);
  const seats2 = (st2.seats ?? []).map((s) => s.entity);
  check("N1 freed on disconnect", !seats2.includes("N1"), JSON.stringify(seats2));
  check("P1 still held by its taker", seats2.includes("P1"), JSON.stringify(seats2));
  v2.close();
} finally {
  a.close(); b.close();
}
console.log(pass ? "\nJOIN + PERMISSION CHECK PASSED" : "\nJOIN + PERMISSION CHECK FAILED");
process.exit(pass ? 0 : 1);
