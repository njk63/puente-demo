// Role-page sweep (bug-fix task, part 3). For each of the 11 organizations, join
// through /join, then at Blue, Yellow, and After (Control's Next round) visit Home
// and every module and click every visible content button once. We log: every "✗"
// action result, every console/page error, and every in-content link that leads to
// the page it's already on (self-link). Expected rejections (capacity, already
// taken, filled-need amend, etc.) are flagged but not treated as bugs.
//
// Read-only to disk; run against an isolated server:  URL=http://localhost:8090 npx tsx scripts/sweep-roles.mjs
import { chromium } from "playwright";
import { io } from "socket.io-client";
import { writeFileSync } from "node:fs";

const URL = process.env.URL || "http://localhost:8080";
const PIN = process.env.CONTROL_PIN || "0000";

// group card label → entity card substring, G1 last so its color controls don't
// move the stage out from under the other orgs in the same pass.
const ORGS = [
  { id: "G3", group: "Government", ent: "SEDENA" },
  { id: "G4", group: "Government", ent: "Federal Waivers" },
  { id: "P1", group: "Company", ent: "Home Depot" },
  { id: "P2", group: "Company", ent: "Walmart" },
  { id: "P3", group: "Company", ent: "Coca-Cola" },
  { id: "P4", group: "CENACED", ent: "CENACED" },
  { id: "N1", group: "NGO", ent: "Cruz Roja" },
  { id: "N2", group: "NGO", ent: "Red BAMX" },
  { id: "N3", group: "NGO", ent: "Cáritas" },
  { id: "N4", group: "NGO", ent: "World Central Kitchen" },
  { id: "G1", group: "Government", ent: "National EOC" },
];
const MODULES = ["home", "needs", "logistics", "permits", "requests", "contacts", "forecast"];
const STAGES = [{ name: "Blue", rounds: 0 }, { name: "Yellow", rounds: 2 }, { name: "After", rounds: 5 }];

// A "✗ …" that is normal game logic, not a bug.
const EXPECTED = [
  /No trucks left this stage/i, /No claims left this stage/i, /already taken/i, /already has a supplier/i,
  /a filled need/i, /isn't open to fill/i, /is filled/i, /is claimed/i, /nothing to deliver/i,
  /no goods at your site/i, /only the claimant/i, /not on the approved list/i, /waiver/i,
  /join a seat first/i, /unknown need/i, /recommend to an NGO/i, /wasn't recommended/i,
];
const isExpected = (msg) => EXPECTED.some((re) => re.test(msg));

const ctl = io(URL, { transports: ["websocket"] });
await new Promise((r) => ctl.on("connect", r));
const control = (type, payload) => new Promise((r) => ctl.emit("control", { pin: PIN, type, payload }, r));

const xs = [];        // ✗ action results
const errors = [];    // console/page errors
const selfLinks = []; // in-content links to the current page
let where = {};

const browser = await chromium.launch();

for (const stage of STAGES) {
  await control("reset");
  await control("bots", { on: false });
  for (let i = 0; i < stage.rounds; i++) { await control("nextRound"); await new Promise((r) => setTimeout(r, 120)); }
  await new Promise((r) => setTimeout(r, 300));
  const color = await fetch(`${URL}/api/game`).then((x) => x.json()).then((g) => g.frame.color);
  console.log(`\n═══ stage ${stage.name} (color ${color}) ═══`);

  for (const org of ORGS) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    page.on("dialog", (d) => d.dismiss().catch(() => {})); // amend/recommend use window.prompt
    page.on("console", (m) => { if (m.type() === "error") errors.push({ ...where, kind: "console", text: m.text().slice(0, 200) }); });
    page.on("pageerror", (e) => errors.push({ ...where, kind: "pageerror", text: String(e).slice(0, 200) }));
    where = { stage: stage.name, org: org.id, page: "join" };

    try {
      await page.goto(`${URL}/join`, { waitUntil: "domcontentloaded" });
      await page.locator(".join-card", { hasText: org.group }).first().click();
      await page.locator(".join-card", { hasText: org.ent }).first().click();
      await page.waitForURL(/\/role/, { timeout: 10000 });
    } catch (e) {
      errors.push({ stage: stage.name, org: org.id, page: "join", kind: "join-failed", text: String(e).slice(0, 160) });
      await ctx.close();
      continue;
    }

    for (const mod of MODULES) {
      where = { stage: stage.name, org: org.id, page: mod };
      try {
        await page.goto(`${URL}/role${mod === "home" ? "" : "/" + mod}`, { waitUntil: "domcontentloaded" });
        await page.locator(".rs-body").first().waitFor({ timeout: 8000 });
        await page.waitForTimeout(250);

        // Self-links: content anchors whose href resolves to the page we're already on.
        const sl = await page.evaluate(() => {
          const norm = (p) => { p = p.replace(/\/+$/, ""); return p === "" ? "/" : p; }; // keep root "/" distinct from "/role"
          const here = norm(location.pathname);
          const out = [];
          for (const a of document.querySelectorAll(".rs-body a[href]")) {
            const p = norm(new URL(a.href, location.href).pathname);
            if (p === here) out.push({ text: (a.textContent || "").trim().slice(0, 40), href: a.getAttribute("href") });
          }
          return out;
        });
        for (const s of sl) selfLinks.push({ stage: stage.name, org: org.id, page: mod, ...s });

        // Click each distinct content button label once.
        const labels = await page.$$eval(".rs-body button", (bs) =>
          [...new Set(bs.map((b) => (b.textContent || "").trim()).filter(Boolean))]);
        for (const label of labels) {
          const btn = page.locator(".rs-body button", { hasText: label }).first();
          try {
            if (!(await btn.isVisible()) || !(await btn.isEnabled())) continue;
            await btn.click({ timeout: 2500 });
            await page.waitForTimeout(180);
            const msg = await page.locator(".home-msg").first().innerText().catch(() => "");
            if (/^✗/.test(msg)) xs.push({ stage: stage.name, org: org.id, page: mod, label, msg: msg.replace(/\s+/g, " ").trim(), expected: isExpected(msg) });
          } catch (e) {
            errors.push({ stage: stage.name, org: org.id, page: mod, kind: "click-threw", text: `${label}: ${String(e).slice(0, 120)}` });
          }
        }
      } catch (e) {
        errors.push({ stage: stage.name, org: org.id, page: mod, kind: "page-threw", text: String(e).slice(0, 160) });
      }
    }
    await ctx.close();
  }
}

await browser.close();
ctl.close();

// ── Report ────────────────────────────────────────────────────────────────────
const unexpectedXs = xs.filter((x) => !x.expected);
const expectedXs = xs.filter((x) => x.expected);
const report = { summary: { xTotal: xs.length, xUnexpected: unexpectedXs.length, xExpected: expectedXs.length, errors: errors.length, selfLinks: selfLinks.length }, unexpectedXs, errors, selfLinks, expectedXs };
writeFileSync("/tmp/sweep-report.json", JSON.stringify(report, null, 2));

console.log("\n══════════ SWEEP REPORT ══════════");
console.log("summary:", JSON.stringify(report.summary));
console.log("\n--- UNEXPECTED ✗ (candidate bugs) ---");
for (const x of unexpectedXs) console.log(`  [${x.stage}/${x.org}/${x.page}] "${x.label}" → ${x.msg}`);
console.log("\n--- console / page / click errors ---");
for (const e of errors) console.log(`  [${e.stage}/${e.org}/${e.page}] (${e.kind}) ${e.text}`);
console.log("\n--- self-links (button/link to the page it's on) ---");
for (const s of selfLinks) console.log(`  [${s.stage}/${s.org}/${s.page}] "${s.text}" → ${s.href}`);
console.log("\n--- expected ✗ (normal game logic, not bugs) ---");
const byMsg = {};
for (const x of expectedXs) { const k = x.msg.replace(/#?\d+/g, "#").replace(/\s+/g, " ").slice(0, 70); byMsg[k] = (byMsg[k] || 0) + 1; }
for (const [k, n] of Object.entries(byMsg)) console.log(`  ×${n}  ${k}`);
console.log("\nfull report → /tmp/sweep-report.json");
