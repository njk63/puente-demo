// MERGE-PLAN step 6: the EN/ES toggle on a role page translates the visible strings,
// the choice is per device (persists on reload), and the projector keeps its own
// language. Requires the server on :8080 (CONTROL_PIN default 0000).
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

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  const errs = []; p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await p.goto(`${URL}/join`, { waitUntil: "networkidle" });
  await p.waitForSelector(".join-card");
  await p.locator(".join-card", { hasText: "Government" }).click();
  await p.waitForTimeout(200);
  await p.locator(".join-card", { hasText: "National EOC Director" }).click();
  await p.waitForSelector(".rs-navlink");
  await control("nextRound"); await control("nextRound"); await control("nextRound"); // Orange
  await p.waitForTimeout(700);

  const navEn = await p.locator(".rs-navlink span").first().innerText();
  check("English before toggle", navEn === "Home", navEn);
  await p.locator(".rs-lang").click();
  await p.waitForTimeout(400);
  const navEs = (await p.locator(".rs-navlink span").allInnerTexts()).join(" ");
  check("Spanish after toggle", navEs.includes("Inicio") && navEs.includes("Necesidades"), navEs.slice(0, 60));
  const band = await p.locator(".ab-name").innerText();
  check("alert band translated", band === "Naranja", band);
  // persists per device on reload
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForSelector(".rs-navlink");
  await p.waitForTimeout(300);
  check("ES persists on reload", (await p.locator(".rs-navlink span").first().innerText()) === "Inicio");

  // projector (separate device/context) keeps English
  const pj = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await pj.goto(`${URL}/projector`, { waitUntil: "networkidle" });
  await pj.waitForTimeout(2500);
  const pjtext = await pj.locator("body").innerText();
  check("projector keeps its own language (English)", /Orange|Green|Blue|Yellow/.test(pjtext) && !/Naranja/.test(pjtext));

  check("no console errors", errs.length === 0, errs.slice(0, 2).join(" ;; "));
} finally {
  await browser.close(); ctl.close();
}
console.log(pass ? "\nES TOGGLE CHECK PASSED" : "\nES TOGGLE CHECK FAILED");
process.exit(pass ? 0 : 1);
