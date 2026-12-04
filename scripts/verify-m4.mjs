import { chromium } from "playwright";
const PIN = process.env.CONTROL_PIN || "0000"; // match the running server
const b = await chromium.launch();
const ctx = await b.newContext();
let pass = true;
// /control: drive the rounds
const p = await ctx.newPage();
p.on("dialog", (d) => d.accept());
p.on("console", m => m.type()==="error" && console.log("  ctrl err:", m.text()));
await p.goto("http://localhost:8080/control", { waitUntil: "domcontentloaded" });
await p.waitForSelector("text=Control");
await p.getByRole("textbox").first().fill(PIN);
// fresh run for a deterministic check
await p.getByRole("button", { name: /Start a new run/ }).click();
await p.waitForTimeout(600);

// act-as-role from the UI: validate the AI estimate as G1 → the ledger grows
const before = (await fetch("http://localhost:8080/api/game").then(x=>x.json())).logLen;
await p.locator(`.role-tab[data-role="G1"]`).click();
await p.waitForTimeout(150);
await p.getByRole("button", { name: /Validate the AI estimate/ }).first().click();
await p.waitForTimeout(300);
const gAct = await fetch("http://localhost:8080/api/game").then(x=>x.json());
console.log("after act-as validate logLen", gAct.logLen, "(was", before+")", "needsApproved", gAct.frame.needsApproved);
pass = pass && gAct.logLen > before && gAct.frame.needsApproved === true;

// run the 4 rounds to the end
for (let i=0;i<6;i++){ await p.getByRole("button", { name: /Next round/ }).click(); await p.waitForTimeout(150); }
await p.waitForTimeout(400);
const g = await fetch("http://localhost:8080/api/game").then(x=>x.json());
console.log("control→ color", g.frame.color, "injects", g.injectsFired.length, "logLen", g.logLen, "before", Math.round(g.scores.shelterNeedsMetBeforeLandfall*100)+"%", "needsFilled", g.scores.needsFilled);
pass = pass && g.frame.color==="AFTER" && g.injectsFired.length===4 && g.logLen>50;

// R4: actor task list (glance + worklist; menus removed in the revision)
const rc = await p.locator(".roleconsole").count();
const glance = await p.locator(".glance .glance-num").count();
const worklist = await p.locator(".worklist .wl-col").count();
console.log("roleconsole:", rc, "glance:", glance, "wl-cols:", worklist);
pass = pass && rc===1 && glance>=3 && worklist>=1;

// R11: a non-G1 role has no color-override control in its task list
await p.locator(`.role-tab[data-role="N1"]`).click();
await p.waitForTimeout(150);
const n1Override = await p.locator(".pinned", { hasText: "Override" }).count();
await p.locator(`.role-tab[data-role="G1"]`).click();
await p.waitForTimeout(150);
console.log("N1 override controls:", n1Override, "(want 0)");
pass = pass && n1Override===0;

// EOC board columns for the needs model
const eocHeads = await p.locator(".eoc-cols .eoc-h").allInnerTexts();
const wanted = ["NEEDS UNCOVERED", "NEEDS UNCLAIMED", "AWAITING EOC REVIEW", "REQUESTS PENDING", "ISSUES OPEN"];
const eocOk = eocHeads.length===5 && wanted.every((w,i)=>eocHeads[i].toUpperCase().startsWith(w));
console.log("eoc columns:", JSON.stringify(eocHeads));
pass = pass && eocOk;

// /projector (live counts + map + legend + issue flags)
const pr = await ctx.newPage();
pr.on("console", m => m.type()==="error" && console.log("  proj err:", m.text()));
await pr.goto("http://localhost:8080/projector", { waitUntil: "domcontentloaded" });
await pr.waitForSelector(".proj-scores .score .v", { timeout: 8000 });
const metrics = await pr.locator(".proj-scores .score .v").count();
await pr.waitForFunction(() => window.__projmapReady === true, { timeout: 12000 }).catch(()=>{});
const mapReady = await pr.evaluate(() => window.__projmapReady === true);
const canvas = await pr.locator(".proj-map canvas").count();
const legend = await pr.locator(".proj-legend .ramp i").count();
const issueFlags = await pr.evaluate(() => window.__projmap?.getSource?.("issueflags")?._data?.features?.length ?? 0);
console.log("projector metrics:", metrics, "mapReady:", mapReady, "canvas:", canvas, "legend:", legend, "issueFlags:", issueFlags);
pass = pass && metrics>=3 && mapReady && canvas>=1 && legend===4;

// /cards
const cp = await ctx.newPage();
await cp.goto("http://localhost:8080/cards", { waitUntil: "domcontentloaded" });
const cards = await cp.locator(".role-card").count();
console.log("cards:", cards);
pass = pass && cards===14;

// /log: verification column uses only the needs-model badge vocabulary
const lp = await ctx.newPage();
await lp.goto("http://localhost:8080/log", { waitUntil: "domcontentloaded" });
await lp.waitForSelector("table tbody tr", { timeout: 8000 });
const rows = await lp.locator("table tbody tr").count();
const VOCAB = ["Estimated","Confirmed","Disputed","AI estimate","Validated","Reported"];
const badges = [...new Set(await lp.locator("table tbody tr td:last-child").allInnerTexts())];
const vocabOk = badges.length>0 && badges.every(b => VOCAB.includes(b.trim()));
console.log("log rows:", rows, "badge set:", JSON.stringify(badges), "vocabOk:", vocabOk);
pass = pass && rows>10 && vocabOk;
console.log(pass ? "M4 SURFACES PASS" : "M4 SURFACES FAIL");
await b.close(); process.exit(pass?0:1);
