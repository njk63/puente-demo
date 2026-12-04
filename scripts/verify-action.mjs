import { chromium } from "playwright";
const URL = process.env.URL || "http://localhost:8080";
const b = await chromium.launch();
const p = await b.newContext().then(c=>c.newPage());
p.on("console", m => m.type()==="error" && console.log("  err:", m.text()));
await p.goto(`${URL}/`, { waitUntil: "domcontentloaded" });
await p.waitForFunction(() => window.__mapReady === true, { timeout: 25000 });
// click Scenario (the mode formerly labelled "Action"; internal id unchanged)
await p.getByRole("button", { name: "Scenario", exact: true }).click();
// wait for timeline to build + overlays
await p.waitForFunction(() => { try { return window.__map.getSource("act-shelters")?._data?.features?.length > 0; } catch { return false; } }, { timeout: 20000 });
// scrub ~40 frames in to get the storm moving + shipments (restyled bottom bar)
await p.waitForSelector(".scrub2", { timeout: 10000 });
await p.locator(".scrub2").evaluate((el) => { el.value = "40"; el.dispatchEvent(new Event("input", { bubbles: true })); });
await p.waitForTimeout(800);
const r = await p.evaluate(() => {
  const m = window.__map;
  const q = (l) => { try { return m.queryRenderedFeatures({layers:[l]}).length; } catch { return -1; } };
  return { impact: q("act-impact"), shelters: q("act-shelters"), ship: q("act-ship"), storm: (()=>{try{return m.getSource("act-storm")._data?.geometry?1:0}catch{return -1}})(), track: q("act-track-line") };
});
console.log("Action overlays:", JSON.stringify(r));
const ok = r.impact>0 && r.shelters>0 && r.storm>0 && r.track>0;
console.log(ok ? "ACTION RENDER PASS" : "ACTION RENDER FAIL");
await b.close();
process.exit(ok?0:1);
