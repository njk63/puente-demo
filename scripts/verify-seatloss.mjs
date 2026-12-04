// Seat-loss recovery (bug fix 1): after Control's "Start a new run" releases every
// seat server-side, a role page that stayed open must keep working — the next action
// re-joins the saved seat and succeeds, with no manual reload. We check it on Home
// and on a module page (Needs). Requires a server on URL (default :8080).
import { chromium } from "playwright";
import { io } from "socket.io-client";

const URL = process.env.URL || "http://localhost:8080";
const PIN = process.env.CONTROL_PIN || "0000";
let pass = true;
const check = (name, ok, extra = "") => { console.log(`[${name}]`, ok ? "✓" : "✗", extra); pass = pass && ok; };

const ctl = io(URL, { transports: ["websocket"] });
await new Promise((r) => ctl.on("connect", r));
const control = (type, payload) => new Promise((r) => ctl.emit("control", { pin: PIN, type, payload }, r));
const reset = async () => { await control("reset"); await control("bots", { on: false }); await new Promise((r) => setTimeout(r, 400)); };

await reset();

const browser = await chromium.launch();
const page = await browser.newContext().then((c) => c.newPage());
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));

// Join as Cruz Roja (N1) through /join.
await page.goto(`${URL}/join`, { waitUntil: "domcontentloaded" });
await page.locator(".join-card", { hasText: "NGO" }).first().click();
await page.locator(".join-card", { hasText: "Cruz Roja" }).first().click();
await page.waitForURL(/\/role$/, { timeout: 10000 });
await page.getByRole("button", { name: "Confirm locations" }).first().waitFor({ timeout: 10000 });
check("seated on Home (Confirm locations offered)", true);

// Baseline: the action works while the seat is live.
await page.getByRole("button", { name: "Confirm locations" }).first().click();
await page.waitForSelector(".home-msg.ok", { timeout: 8000 });
check("baseline Home action succeeds", true);

// Release every seat from Control while this page stays open.
await reset();
// The page must recover without a reload: click Home's action again.
await page.getByRole("button", { name: "Confirm locations" }).first().waitFor({ timeout: 10000 });
await page.getByRole("button", { name: "Confirm locations" }).first().click();
const homeMsg = await page.waitForSelector(".home-msg", { timeout: 8000 }).then((h) => h.innerText());
check("Home action succeeds after reset (no reload)", /^✓/.test(homeMsg) && !/join a seat first/.test(homeMsg), JSON.stringify(homeMsg));

// Now a module page: navigate to Needs (a load; the seat re-claims on connect).
await page.goto(`${URL}/role/needs`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Claim", exact: true }).first().waitFor({ timeout: 10000 });
// Release seats again while the Needs page is open, then act without reloading.
await reset();
await page.getByRole("button", { name: "Claim", exact: true }).first().waitFor({ timeout: 10000 });
await page.getByRole("button", { name: "Claim", exact: true }).first().click();
const modMsg = await page.waitForSelector(".home-msg", { timeout: 8000 }).then((h) => h.innerText());
check("module (Needs) action succeeds after reset (no reload)", /^✓/.test(modMsg) && !/join a seat first/.test(modMsg), JSON.stringify(modMsg));

check("no page errors", pageErrors.length === 0, pageErrors.join(" | "));

console.log(pass ? "\nSEAT-LOSS RECOVERY CHECK PASSED" : "\nSEAT-LOSS RECOVERY CHECK FAILED");
await browser.close();
ctl.close();
process.exit(pass ? 0 : 1);
