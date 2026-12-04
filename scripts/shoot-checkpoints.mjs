// V12 checkpoint screenshots → docs/checkpoints/final/. Requires the server on
// :8080 (CONTROL_PIN default 0000). Captures Explore at zoom 4/6/9, Scenario
// mid-game, projector mid-game, Control scores at the end, and the Government,
// Company, CENACED, and NGO Home + Needs pages.
import { chromium } from "playwright";
import { io } from "socket.io-client";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const URL = process.env.URL || "http://localhost:8080";
const PIN = process.env.CONTROL_PIN || "0000";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "docs", "checkpoints", "final");

const ctl = io(URL, { transports: ["websocket"] });
await new Promise((r) => ctl.on("connect", r));
const control = (type, payload) => new Promise((r) => ctl.emit("control", { pin: PIN, type, payload }, r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const mapReady = (p) => p.waitForFunction(() => window.__mapReady === true, { timeout: 20000 }).catch(() => {});

async function explore(name, hash) {
  const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
  await p.goto(`${URL}/${hash}`, { waitUntil: "networkidle" });
  await mapReady(p); await sleep(3200);
  await p.screenshot({ path: join(OUT, `${name}.png`) });
  await p.close();
  console.log("✓", name);
}

// ── 1) fresh game for Explore + Scenario ──────────────────────────────────────
await control("reset"); await control("bots", { on: true });

await explore("explore-z4", "#lng=-92&lat=16.8&z=4");
await explore("explore-z6", "#lng=-99.5&lat=17.2&z=6");
await explore("explore-z9", "#lng=-99.98&lat=16.95&z=9"); // Acapulco + Coyuca municipalities

// Scenario mid-game (Explore in Action mode, timeline pushed to the middle).
{
  const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
  await p.goto(`${URL}/#lng=-100.25&lat=17.1&z=7.6`, { waitUntil: "networkidle" });
  await mapReady(p);
  await p.evaluate(() => window.__store.getState().setMode("action"));
  await p.waitForFunction(() => window.__store.getState().timeline, { timeout: 20000 }).catch(() => {});
  await p.evaluate(() => { const n = window.__store.getState().timeline.frames.length; window.__store.getState().setFrame(Math.floor(n * 0.62)); });
  await sleep(2500);
  await p.screenshot({ path: join(OUT, "scenario-mid.png") });
  await p.close();
  console.log("✓ scenario-mid");
}

// ── 2) drive the live game forward for the projector + roles ───────────────────
await control("reset"); await control("bots", { on: true });
await control("nextRound"); await sleep(400);
await control("nextRound"); await sleep(400); // → Yellow (needs claimed + filling)
await sleep(1500);

// Projector mid-game.
{
  const p = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await p.goto(`${URL}/projector`, { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.__projmapReady === true, { timeout: 20000 }).catch(() => {});
  await sleep(3500);
  await p.screenshot({ path: join(OUT, "projector-mid.png") });
  await p.close();
  console.log("✓ projector-mid");
}

// Role Home + Needs (join each seat in its own context; bots run the rest).
const ROLES = [
  ["government", "Government", "National EOC Director", "gov"],
  ["company", "Company", "Home Depot Mexico", "company"],
  ["cenaced", "CENACED", "CENACED", "cenaced"],
  ["ngo", "NGO", "Cruz Roja Mexicana", "ngo"],
];
for (const [, groupText, entityText, slug] of ROLES) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1600 }, deviceScaleFactor: 1.5 });
  const p = await ctx.newPage();
  await p.goto(`${URL}/join`, { waitUntil: "networkidle" });
  await p.waitForSelector(".join-card");
  await p.locator(".join-card", { hasText: groupText }).click();
  await p.waitForTimeout(250);
  await p.locator(".join-card", { hasText: entityText }).click();
  await p.waitForSelector(".rs-header", { timeout: 8000 });
  await sleep(1200);
  await p.screenshot({ path: join(OUT, `role-${slug}-home.png`), fullPage: true });
  await p.goto(`${URL}/role/needs`, { waitUntil: "networkidle" });
  await p.waitForSelector(".needs-table, .rs-card", { timeout: 8000 }).catch(() => {});
  await sleep(1000);
  await p.screenshot({ path: join(OUT, `role-${slug}-needs.png`), fullPage: true });
  await ctx.close();
  console.log("✓ role", slug);
}

// Control scores at the end (advance to After, then shoot /control).
await control("nextRound"); await control("nextRound"); await control("nextRound"); await control("nextRound");
await sleep(2000);
{
  const p = await (await browser.newContext({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 1.5 })).newPage();
  await p.goto(`${URL}/control`, { waitUntil: "networkidle" });
  await p.waitForSelector(".ctrl-cols", { timeout: 10000 }).catch(() => {});
  await sleep(1500);
  await p.screenshot({ path: join(OUT, "control-scores-end.png"), fullPage: true });
  await p.close();
  console.log("✓ control-scores-end");
}

await browser.close();
ctl.close();
console.log("\nAll checkpoints written to docs/checkpoints/final/");
