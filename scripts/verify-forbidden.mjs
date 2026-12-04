// V12 forbidden-words check (REVISION §E/§13, replaces the old illustrative-badge
// checks): no PLAYER route renders "Illustrative", "pact", "prototype", "inject",
// "judged", "pledge", "commitment", "stock range", "Georgetown", "BGA",
// "conference", or "student". Facilitator surfaces (/control, /admin) are excluded
// — they may keep run-the-session words. Requires the server on :8080.
import { chromium } from "playwright";
import { io } from "socket.io-client";

const URL = process.env.URL || "http://localhost:8080";
const PIN = process.env.CONTROL_PIN || "0000";
let pass = true;
const check = (name, ok, extra = "") => { console.log(`[${name}]`, ok ? "✓" : "✗", extra); pass = pass && ok; };

// Word-boundary patterns so "impact" never trips "pact", etc.
const FORBIDDEN = [
  /\billustrative\b/i, /\bpact\b/i, /\bprototype\b/i, /\binject/i, /\bjudged\b/i,
  /\bpledge/i, /\bcommitment/i, /\bstock range/i,
  /\bgeorgetown\b/i, /\bBGA\b/, /\bconference\b/i, /\bstudent/i,
];
const hits = (text) => FORBIDDEN.filter((re) => re.test(text)).map((re) => re.source);

const ctl = io(URL, { transports: ["websocket"] });
await new Promise((r) => ctl.on("connect", r));
const control = (type, payload) => new Promise((r) => ctl.emit("control", { pin: PIN, type, payload }, r));
await control("reset");
await control("bots", { on: true });

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const p = await ctx.newPage();

  // Seat a player so /role and its modules render fully.
  await p.goto(`${URL}/join`, { waitUntil: "networkidle" });
  await p.waitForSelector(".join-card");
  await p.locator(".join-card", { hasText: "NGO" }).click();
  await p.waitForTimeout(200);
  await p.locator(".join-card", { hasText: "Cruz Roja Mexicana" }).click();
  await p.waitForSelector(".rs-header");
  await control("nextRound"); await control("nextRound"); // Green/Yellow so needs render with claims
  await p.waitForTimeout(600);

  const routes = [
    ["/", ".app"], ["/join", ".join-page"], ["/about", "h1"], ["/cards", ".role-card"],
    ["/log", "h1"],
    ["/role", ".rs-header"], ["/role/needs", ".rs-header"], ["/role/logistics", ".rs-header"],
    ["/role/permits", ".rs-header"], ["/role/requests", ".rs-header"],
    ["/role/forecast", ".rs-header"], ["/role/contacts", ".rs-header"],
  ];
  for (const [route, sel] of routes) {
    await p.goto(`${URL}${route}`, { waitUntil: "networkidle" });
    try { await p.waitForSelector(sel, { timeout: 6000 }); } catch { /* best effort */ }
    await p.waitForTimeout(400);
    const text = await p.locator("body").innerText();
    const bad = hits(text);
    check(`clean: ${route}`, bad.length === 0, bad.join(", "));
  }

  // Projector (its own context, like the real second screen).
  const pj = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await pj.goto(`${URL}/projector`, { waitUntil: "networkidle" });
  await pj.waitForTimeout(2500);
  const pjtext = await pj.locator("body").innerText();
  const pjbad = hits(pjtext);
  check("clean: /projector", pjbad.length === 0, pjbad.join(", "));
} finally {
  await browser.close(); ctl.close();
}
console.log(pass ? "\nFORBIDDEN-WORDS CHECK PASSED" : "\nFORBIDDEN-WORDS CHECK FAILED");
process.exit(pass ? 0 : 1);
