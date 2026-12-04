// Four browsers (one per role) join, play two rounds on the coordination platform,
// and every action shows on /projector and /log. Each player acts from their own
// role page UI; a presenter (control socket) advances the clock. Requires the server
// on :8080 with CONTROL_PIN (default 0000). Exits non-zero if an action fails.
import { chromium } from "playwright";
import { io } from "socket.io-client";

const URL = process.env.URL || "http://localhost:8080";
const PIN = process.env.CONTROL_PIN || "0000";
let pass = true;
const check = (name, ok, extra = "") => { console.log(`[${name}]`, ok ? "✓" : "✗", extra); pass = pass && ok; };

const ctl = io(URL, { transports: ["websocket"] });
await new Promise((r) => ctl.on("connect", r));
const control = (type, payload) => new Promise((r) => ctl.emit("control", { pin: PIN, type, payload }, r));
await control("reset");
await control("bots", { on: true });

const browser = await chromium.launch();
const errors = [];
async function joinAs(groupText, entityText) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const p = await ctx.newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(`${URL}/join`, { waitUntil: "networkidle" });
  await p.waitForSelector(".join-card");
  await p.locator(".join-card", { hasText: groupText }).click();
  await p.waitForTimeout(250);
  await p.locator(".join-card", { hasText: entityText }).click();
  await p.waitForSelector(".rs-header", { timeout: 8000 });
  return p;
}

try {
  // join Government FIRST so its validate-needs action stays with the player (bots
  // don't act for a claimed seat).
  const gov = await joinAs("Government", "National EOC Director");
  const co = await joinAs("Company", "Home Depot Mexico");
  const ngo = await joinAs("NGO", "Cruz Roja Mexicana");
  const ra = await joinAs("Retail Association", "CENACED");
  check("four seats joined", true);

  const clickBtn = async (page, text, waitSel) => {
    if (waitSel) await page.waitForSelector(waitSel, { timeout: 6000 });
    await page.locator(".btn", { hasText: text }).first().click();
    await page.waitForTimeout(500);
  };

  // ── Round 1 → Green ──
  await control("nextRound");
  await new Promise((r) => setTimeout(r, 400));
  // Government: validate the AI needs estimate (Home)
  await gov.goto(`${URL}/role`, { waitUntil: "networkidle" });
  await clickBtn(gov, "Validate the AI estimate", ".home-action");
  // NGO: claim the open needs in its zone (Needs module)
  await ngo.goto(`${URL}/role/needs`, { waitUntil: "networkidle" });
  await clickBtn(ngo, "Claim all open needs in your zone", ".needs-bulk");
  // Company: fill claimed needs for its items (Needs module)
  await co.goto(`${URL}/role/needs`, { waitUntil: "networkidle" });
  await clickBtn(co, "Fill all claimed needs for your items", ".needs-bulk");
  // Retail Association: post a request (Requests module)
  await ra.goto(`${URL}/role/requests`, { waitUntil: "networkidle" });
  await ra.waitForSelector(".mod-form");
  await ra.locator(".mod-form input").last().fill("Warehouse space in Acapulco");
  await ra.locator(".btn", { hasText: "Send" }).first().click();
  await new Promise((r) => setTimeout(r, 700));

  // ── Round 2 → Yellow (fills dispatch to the claiming NGO on their own) ──
  await control("nextRound");
  await new Promise((r) => setTimeout(r, 1200));

  // ── Verify the actions reached shared state ──
  const game = await fetch(`${URL}/api/game`).then((x) => x.json());
  const jsonl = await fetch(`${URL}/api/game/export.jsonl`).then((x) => x.text());
  const has = (actor, type) => game.log.some((e) => e.actor === actor && e.type === type) || jsonl.includes(`"actor":"${actor}","type":"${type}"`);
  check("G1 validated the needs estimate", game.frame.needsApproved === true);
  check("N1 NEED_CLAIMED logged", has("N1", "NEED_CLAIMED"));
  check("P1 NEED_OFFERED logged", has("P1", "NEED_OFFERED"));
  check("P4 REQUEST logged", (game.requests ?? []).some((r) => r.from === "P4"));
  check("a DISPATCH logged", game.log.some((e) => e.type === "DISPATCH") || jsonl.includes('"type":"DISPATCH"'));

  // ── /log shows the records ──
  const logp = await (await browser.newContext()).newPage();
  await logp.goto(`${URL}/log`, { waitUntil: "networkidle" });
  await logp.waitForTimeout(1500);
  const logText = await logp.locator("body").innerText();
  check("/log shows a claim/fill/move", /claim|fill|moved|need|delivered/i.test(logText));

  // ── /projector reflects the activity ──
  const projp = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await projp.goto(`${URL}/projector`, { waitUntil: "networkidle" });
  await projp.waitForTimeout(3000);
  const projText = await projp.locator("body").innerText();
  check("/projector shows the stage + activity", projText.length > 50 && /Yellow|Green|needs|filled|water|food|pallet/i.test(projText));

  check("no console errors", errors.length === 0, errors.slice(0, 3).join(" ;; "));
} finally {
  await browser.close();
  ctl.close();
}
console.log(pass ? "\nFOUR-ROLE INTEGRATION CHECK PASSED" : "\nFOUR-ROLE INTEGRATION CHECK FAILED");
process.exit(pass ? 0 : 1);
