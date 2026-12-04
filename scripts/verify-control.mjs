import { io } from "socket.io-client";
const URL = process.env.URL || "http://localhost:8080";
const s = io(`${URL}`);
// Read the PIN from the env, defaulting to the server's own default (R48) so the
// check runs against `npm start` with no extra setup.
const PIN = process.env.CONTROL_PIN || "0000";
const ctrl = (type, payload) => new Promise((res) => s.emit("control", { pin: PIN, type, payload }, res));
await new Promise((r) => s.on("connect", r));
let last = null; s.on("state", (st) => last = st);
await ctrl("bots", { on: true });
// drive the 4 rounds from Control
for (let i = 0; i < 6; i++) { await ctrl("nextRound"); await new Promise(r=>setTimeout(r,120)); }
await new Promise(r=>setTimeout(r,300));
// act-as-role: a rejected dispatch (should be logged)
const rej = await ctrl("act", { type: "DISPATCH", actor: "P1", payload: { fromSiteId: "HD-ACA-1", toSiteId: "HD-ACA-2", commodity: "NFI", qty: 5 } });
console.log("rejected dispatch handled:", JSON.stringify(rej));
const r = await fetch(`${URL}/api/game`).then(x=>x.json());
console.log("color", r.frame.color, "| injects", r.injectsFired.join(","), "| logLen", r.logLen,
  "| before-landfall", (r.scores.shelterNeedsMetBeforeLandfall*100).toFixed(0)+"%", "| stranded", r.scores.trucksStranded);
const hasReject = (await fetch(`${URL}/api/game/export.jsonl`).then(x=>x.text())).includes("REJECTED");
console.log("reject logged in jsonl:", hasReject);
const ok = r.frame.color==="AFTER" && r.injectsFired.length===4 && r.logLen>50 && hasReject;
console.log(ok ? "CONTROL GAME PASS" : "CONTROL GAME FAIL");
s.close(); process.exit(ok?0:1);
