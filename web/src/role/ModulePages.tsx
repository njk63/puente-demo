// Role module pages (REVISION §B): Needs, Logistics & Delivery, Permits & Access,
// Requests & Bulletins, Key Contacts, Forecast & Alerts. One component per module,
// configured by role. The "Needs your action" rows reuse the tested actionItems; the
// records below are pulled from the live snap filtered to this entity.
import { useEffect, useState } from "react";
import { entityById, groupOf, ROLE_GROUPS, JOINABLE_ENTITIES } from "@one-list/shared";
import { useGame } from "../game/gameStore";
import { makeFmtCtx, fmtEvent, commodityLabel, titleStages } from "../format";
import { useT } from "../i18n";
import { moduleActionItems, stageCapacity } from "./data";
import { ActionRows } from "./ActionRows";
import { useRoleAction } from "./useRoleAction";
import type { ModuleId } from "./modules";
import {
  zoneShort, needSourceLabel, needReviewLabel, needStatusLabel, needSupplierLabel, needQtyPeople, confidenceLabel, sortNeedsNewest,
} from "../needs";

const STAGE_NAME: Record<string, string> = { BLUE: "Blue", GREEN: "Green", YELLOW: "Yellow", ORANGE: "Orange", RED: "Red", AFTER: "After" };
const COMMODITIES = ["WAT", "FOD", "HYG", "NFI", "GEN"];
const COMPANY_ITEMS: Record<string, string[]> = { P1: ["GEN", "NFI"], P2: ["FOD", "HYG"], P3: ["WAT"] };
const CLAIM_LAPSE_H = 6;
const siteWords = (n: string) => (n || "").replace(/^Shelter\s*·\s*/, "").replace(/\s*·\s*/g, " ");
const isNgo = (id: string) => /^N[1-4]$/.test(id);
const Vbadge = ({ v }: { v?: string }) => v ? <span className={"vbadge " + badgeClass(v)}>{v}</span> : null;
function badgeClass(v: string) {
  if (["Confirmed", "Validated"].includes(v)) return "b-ok";
  if (["Disputed"].includes(v)) return "b-bad";
  if (["Estimated", "Reported"].includes(v)) return "b-warn";
  return "b-ai";
}

const PURPOSE: Record<ModuleId, string> = {
  home: "", forecast: "", contacts: "Who to reach, by role. Role titles only, no personal details.",
  needs: "The AI posts the first estimate. The EOC and NGOs amend it. NGOs claim needs; companies fill them and deliver to the NGO that claimed them. Nothing here is binding.",
  logistics: "Shipments on the move and where goods are going.",
  permits: "Truck-weight and driving-hour waivers and zone-entry crew passes. Exceptions go to the EOC's queue.",
  requests: "Typed asks between organizations, each with a deadline and a default, plus the EOC's bulletins.",
};

export function ModulePage({ seat, id }: { seat: string; id: ModuleId }) {
  const { snap } = useGame();
  const { t } = useT();
  const items = snap ? moduleActionItems(snap, seat, id) : [];
  const group = groupOf(seat) ?? "ngo";
  const body =
    id === "needs" ? <NeedsBody seat={seat} snap={snap} group={group} />
    : id === "logistics" ? <LogisticsBody seat={seat} snap={snap} group={group} />
    : id === "permits" ? <PermitsBody seat={seat} snap={snap} group={group} />
    : id === "requests" ? <RequestsBody seat={seat} snap={snap} />
    : id === "contacts" ? <ContactsBody />
    : <ForecastBody seat={seat} snap={snap} />;
  return (
    <>
      {PURPOSE[id] && <p className="rs-blurb">{t(PURPOSE[id])}</p>}
      <section className="rs-card">
        <h2>{t("Needs your action")} <span className="rs-count">{items.length}</span></h2>
        <ActionRows items={items} showModule={false} />
      </section>
      {body}
    </>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  const { t } = useT();
  return <section className="rs-card"><h2>{t(title)}</h2>{children}</section>;
}

// ── Needs ───────────────────────────────────────────────────────────────────────
// Phones: the action column moves next to the need number so Claim / Fill / Deliver
// are on screen without swiping the table sideways.
function useNarrow(px = 600) {
  const [n, setN] = useState(() => typeof window !== "undefined" && window.matchMedia(`(max-width: ${px}px)`).matches);
  useEffect(() => { const m = window.matchMedia(`(max-width: ${px}px)`); const f = () => setN(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, [px]);
  return n;
}

function NeedsBody({ seat, snap, group }: any) {
  const narrow = useNarrow();
  const { fire, banner, say } = useRoleAction();
  const cap = stageCapacity(snap, seat);
  const ctx = snap ? makeFmtCtx(snap) : null;
  const needs: any[] = snap?.needs ?? [];
  const myZone = (snap?.zones ?? []).find((z: any) => z.ngo === seat);
  const startH = (snap?.frame?.hMinus ?? 0) - (snap?.clock?.t ?? 0);
  const atH = (gameT: number) => "H" + (Math.round(gameT + startH) > 0 ? "+" : "") + Math.round(gameT + startH);

  const [zoneOnly, setZoneOnly] = useState(group === "ngo");
  const [myItemsOnly, setMyItemsOnly] = useState(group === "company");
  const myItems = COMPANY_ITEMS[seat] ?? [];

  let rows = needs;
  if (zoneOnly && myZone) rows = rows.filter((n) => n.zoneId === myZone.id);
  if (myItemsOnly && myItems.length) rows = rows.filter((n) => myItems.includes(n.commodity));
  rows = sortNeedsNewest(rows);  // newest first, so a just-posted need tops the list

  const dcForSeat = (snap?.sites ?? []).find((s: any) => s.role === seat && s.kind === "dc")?.id;
  const [fillFrom, setFillFrom] = useState<Record<string, string>>({});
  const [recTo, setRecTo] = useState<Record<string, string>>({});

  // Bulk claim/fill: stop as soon as this stage's claims/trucks run out and report
  // how many went through (the engine enforces the cap; this keeps the UI honest).
  const bulkRun = async (targets: any[], type: string, payload: (n: any) => any, noun: string) => {
    if (cap && cap.remaining <= 0) { say(`✗ No ${cap.noun} left this stage (${cap.cap} of ${cap.cap} used)`); return; }
    let done = 0, stopped = false;
    for (const n of targets) {
      const r = await fire(type, payload(n), noun);
      if (r?.ok) done++;
      if (/No (trucks|claims) left this stage/.test(r?.reason ?? "")) { stopped = true; break; }
    }
    say(`${done > 0 ? "✓" : "✗"} ${done} of ${targets.length} went through${stopped ? ` — out of ${cap?.noun ?? "capacity"} this stage` : ""}`);
  };
  const claimAllZone = () => bulkRun(needs.filter((x) => x.status === "open" && (!myZone || x.zoneId === myZone.id)), "CLAIM_NEED", (n) => ({ needId: n.id }), "Claim");
  const fillAll = () => bulkRun(needs.filter((x) => x.status === "claimed" && !x.offeredBy && myItems.includes(x.commodity)), "OFFER_FILL", (n) => ({ needId: n.id, fromSiteId: dcForSeat }), "Fill");

  function rowActions(n: any) {
    const a: any[] = [];
    if (isNgo(seat)) {
      if (n.recommendedTo === seat) {
        a.push(<button key="c" className="btn xs" onClick={() => fire("CLAIM_NEED", { needId: n.id }, "Claim")}>Claim</button>);
        a.push(<button key="d" className="btn ghost xs" onClick={() => fire("DECLINE_RECOMMENDATION", { needId: n.id }, "Decline")}>Decline</button>);
      } else if (n.status === "open") {
        a.push(<button key="c" className="btn xs" onClick={() => fire("CLAIM_NEED", { needId: n.id }, "Claim")}>Claim</button>);
      } else if (n.claimedBy === seat && n.status === "claimed") {
        a.push(<button key="u" className="btn ghost xs" title={n.lastUpdateT != null ? `Reopens at ${atH(n.lastUpdateT + CLAIM_LAPSE_H)} unless updated` : ""} onClick={() => fire("UPDATE_CLAIM", { needId: n.id }, "Update")}>Update</button>);
        a.push(<button key="r" className="btn ghost xs" onClick={() => fire("RELEASE_CLAIM", { needId: n.id }, "Release")}>Release</button>);
      } else if (n.claimedBy === seat && n.status === "filled" && n.deliveredT == null && n.atSite) {
        a.push(<button key="dl" className="btn xs" onClick={() => fire("DELIVER_NEED", { needId: n.id }, "Deliver")}>Deliver to shelter</button>);
      }
      if (n.status !== "filled") a.push(<button key="am" className="btn ghost xs" onClick={() => amend(n)}>Amend</button>);
    } else if (COMPANY_ITEMS[seat]) {
      if (!n.offeredBy && n.status === "claimed") {
        a.push(
          <span key="f" className="responder">
            <select value={fillFrom[n.id] ?? dcForSeat ?? ""} onChange={(e) => setFillFrom((d) => ({ ...d, [n.id]: e.target.value }))}>
              {(snap?.sites ?? []).filter((s: any) => s.role === seat).map((s: any) => <option key={s.id} value={s.id}>{siteWords(s.name)}</option>)}
            </select>
            <button className="btn xs" onClick={() => fire("OFFER_FILL", { needId: n.id, fromSiteId: fillFrom[n.id] ?? dcForSeat }, "Fill")}>Fill</button>
          </span>
        );
      } else if (n.offeredBy === seat) a.push(<span key="w" className="muted xs">{n.blockedReason ?? (n.status === "filled" ? "filled" : n.status === "open" ? "waiting for an NGO to claim" : "en route")}</span>);
      else if (n.status === "claimed" && !n.offeredBy) a.push(<span key="w" className="muted xs">waiting for a supplier</span>);
      else if (n.status === "open") a.push(<span key="w" className="muted xs">waiting for an NGO to claim</span>);
    } else if (seat === "G1") {
      if (n.review !== "validated") a.push(<button key="v" className="btn xs" onClick={() => fire("VALIDATE_NEED", { needId: n.id }, "Validate")}>Validate</button>);
      if (n.status !== "filled") {
        a.push(<button key="am" className="btn ghost xs" onClick={() => amend(n)}>Amend</button>);
        a.push(
          <span key="re" className="responder">
            <select value={recTo[n.id] ?? (myZoneNgo(n) ?? "N1")} onChange={(e) => setRecTo((d) => ({ ...d, [n.id]: e.target.value }))}>
              {["N1", "N2", "N3", "N4"].map((g) => <option key={g} value={g}>{ctx ? ctx.roleName(g) : g}</option>)}
            </select>
            <button className="btn ghost xs" onClick={() => fire("RECOMMEND_NEED", { needId: n.id, to: recTo[n.id] ?? (myZoneNgo(n) ?? "N1") }, "Recommend")}>Recommend</button>
          </span>
        );
      }
    }
    return a.length ? a : <span className="muted xs">—</span>;
  }
  function amend(n: any) { const q = window.prompt("New quantity (pallets):", String(n.qty)); if (q && +q > 0) fire("AMEND_NEED", { needId: n.id, qty: +q }, "Amend"); }
  // Default the recommendation to the NGO whose zone the shelter is in.
  function myZoneNgo(n: any): string | undefined { return (snap?.zones ?? []).find((z: any) => z.id === n.zoneId)?.ngo; }

  const viewOnly = seat === "G3" || seat === "G4" || seat === "P4";

  return (
    <>
      {banner}
      {/* Forms and bulk actions first, so the controls you act with sit above the list. */}
      {isNgo(seat) && <SubmitNeedForm snap={snap} fire={fire} label="Submit a need" />}
      {seat === "G1" && <SubmitNeedForm snap={snap} fire={fire} label="Post an EOC need" />}
      {(seat === "N1" || seat === "P4") && <RelayForm snap={snap} fire={fire} target={seat === "N1" ? "local NGOs" : "companies"} />}
      <section className="rs-card">
        <div className="needs-filters">
          <h2 style={{ margin: 0, flex: 1 }}>Needs</h2>
          {myZone && <label className="ctrl-chk"><input type="checkbox" checked={zoneOnly} onChange={(e) => setZoneOnly(e.target.checked)} /> Your zone</label>}
          {myItems.length > 0 && <label className="ctrl-chk"><input type="checkbox" checked={myItemsOnly} onChange={(e) => setMyItemsOnly(e.target.checked)} /> Your items</label>}
        </div>
        {cap && <p className="rs-note" style={{ margin: "2px 0 8px" }}>{cap.noun === "trucks" ? "Trucks" : "Claims"} left this stage: <b>{cap.remaining} of {cap.cap}</b></p>}
        <div className="needs-bulk">
          {isNgo(seat) && myZone && <button className="btn ghost xs" onClick={claimAllZone}>Claim all open needs in your zone</button>}
          {COMPANY_ITEMS[seat] && <button className="btn ghost xs" onClick={fillAll}>Fill all claimed needs for your items</button>}
          {seat === "G1" && !snap?.frame?.needsApproved && <button className="btn ghost xs" onClick={() => fire("APPROVE_NEEDS", {}, "Validate the AI estimate")}>Validate the AI estimate</button>}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="home-table needs-table">
            <thead><tr><th>#</th>{narrow && <th>Item</th>}{narrow && !viewOnly && <th>Action</th>}<th>Shelter (zone)</th>{!narrow && <th>Item</th>}<th>Qty (~ppl)</th><th>Conf.</th><th>Source</th><th>Review</th><th>Status</th><th>Supplier</th>{!narrow && !viewOnly && <th>Action</th>}</tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={viewOnly ? 9 : 10} className="rs-note">No needs match this filter.</td></tr>}
              {rows.map((n: any) => (
                <tr key={n.id}>
                  <td>{n.id.replace(/^ND/, "#")}</td>
                  {narrow && <td>{ctx ? ctx.commodityLabel(n.commodity) : commodityLabel(n.commodity)}</td>}
                  {narrow && !viewOnly && <td className="btns" style={{ gap: 4 }}>{rowActions(n)}</td>}
                  <td>{siteWords((snap?.sites ?? []).find((s: any) => s.id === n.shelterId)?.name ?? n.shelterId)}<span className="muted"> {zoneShort(snap, n.zoneId)}</span></td>
                  {!narrow && <td>{ctx ? ctx.commodityLabel(n.commodity) : commodityLabel(n.commodity)}</td>}
                  <td>{needQtyPeople(n)}</td>
                  <td>{confidenceLabel(n)}</td>
                  <td>{ctx ? needSourceLabel(n, ctx.roleName) : n.source}</td>
                  <td>{needReviewLabel(n)}</td>
                  <td>{ctx ? needStatusLabel(n, ctx.roleName) : n.status}</td>
                  <td>{ctx ? needSupplierLabel(n, ctx.roleName) : "—"}</td>
                  {!narrow && !viewOnly && <td className="btns" style={{ gap: 4, flexWrap: "wrap" }}>{rowActions(n)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function SubmitNeedForm({ snap, fire, label }: any) {
  const { t } = useT();
  const shelters = (snap?.sites ?? []).filter((s: any) => s.kind === "shelter");
  const [shelterId, setShelterId] = useState(shelters[0]?.id ?? "");
  const [commodity, setCommodity] = useState("WAT");
  const [people, setPeople] = useState(100);
  const [note, setNote] = useState("");
  return <Card title={label}>
    <div className="mod-form">
      <select value={shelterId} onChange={(e) => setShelterId(e.target.value)}>{shelters.map((s: any) => <option key={s.id} value={s.id}>{siteWords(s.name)}</option>)}</select>
      <select value={commodity} onChange={(e) => setCommodity(e.target.value)}>{COMMODITIES.map((c) => <option key={c} value={c}>{commodityLabel(c)}</option>)}</select>
      <input type="number" min={1} value={people} onChange={(e) => setPeople(+e.target.value)} style={{ width: 90 }} placeholder="people" />
      <input value={note} placeholder="note (optional)" onChange={(e) => setNote(e.target.value)} style={{ minWidth: 160 }} />
      <button className="btn" disabled={!(people >= 1)} onClick={() => fire("SUBMIT_NEED", { shelterId, commodity, people, note }, label)}>{t(label)}</button>
    </div>
  </Card>;
}

function RelayForm({ snap, fire, target }: any) {
  const [text, setText] = useState("");
  const latest = (snap?.bulletins ?? []).filter((b: any) => b.kind === "color" || b.kind === "relay").slice(-1)[0]?.text ?? "";
  // Pre-fill with the latest alert; before any alert exists there's nothing to relay,
  // so disable the button instead of firing an empty POST_BULLETIN (which is rejected).
  const value = text || latest;
  return <Card title={`Relay to ${target}`}>
    <div className="mod-form">
      <input value={value} onChange={(e) => setText(e.target.value)} style={{ minWidth: 320 }} placeholder="nothing to relay yet" />
      <button className="btn" disabled={!value.trim()} onClick={() => fire("POST_BULLETIN", { text: value }, "Relay")}>Relay</button>
    </div>
  </Card>;
}

// ── Logistics & Delivery ──────────────────────────────────────────────────────
function LogisticsBody({ seat, snap, group }: any) {
  const ships = snap?.shipments ?? [];
  const mine = group === "company" ? ships.filter((s: any) => s.ownerRole === seat) : ships;
  return (
    <>
      <Card title="Shipments on the move and where goods are going">
        {mine.length === 0 ? <p className="rs-note">Nothing moving yet.</p> : (
          <table className="home-table"><thead><tr><th>Owner</th><th>Item</th><th>To</th><th>Status</th><th>Check</th></tr></thead>
            <tbody>{mine.slice(-20).reverse().map((s: any) => (
              <tr key={s.id}><td>{entityById(s.ownerRole)?.name ?? s.ownerRole}</td><td>{s.qty} {commodityLabel(s.commodity)}</td>
                <td>{siteWords(nameOf(snap, s.to))}</td><td>{s.statusWords ?? s.status}</td><td><Vbadge v={s.verification} /></td></tr>
            ))}</tbody></table>
        )}
      </Card>
      {group === "ngo" && <MoveGoods seat={seat} snap={snap} />}
      {group === "company" && <p className="rs-note">Your goods move through <b>Fill</b> on a need in the Needs tab; the engine routes them to the NGO that claimed it.</p>}
    </>
  );
}
// NGOs keep a last-mile move from their own sites to shelters.
function MoveGoods({ seat, snap }: any) {
  const { fire, banner } = useRoleAction(); const { t } = useT();
  const sites = snap?.sites ?? [];
  const mineSites = sites.filter((s: any) => s.role === seat);
  const shelters = sites.filter((s: any) => s.kind === "shelter");
  const [from, setFrom] = useState(mineSites[0]?.id ?? ""); const [to, setTo] = useState(shelters[0]?.id ?? "");
  const [c, setC] = useState("WAT"); const [qty, setQty] = useState(10);
  return <Card title="Move goods to a shelter (your last mile)">{banner}
    <div className="mod-form">
      <select value={from} onChange={(e) => setFrom(e.target.value)}>{mineSites.map((s: any) => <option key={s.id} value={s.id}>{siteWords(s.name)}</option>)}</select>
      <span>{t("To").toLowerCase()}</span>
      <select value={to} onChange={(e) => setTo(e.target.value)}>{shelters.map((s: any) => <option key={s.id} value={s.id}>{siteWords(s.name)}</option>)}</select>
      <select value={c} onChange={(e) => setC(e.target.value)}>{COMMODITIES.map((x) => <option key={x} value={x}>{commodityLabel(x)}</option>)}</select>
      <input type="number" value={qty} min={1} onChange={(e) => setQty(+e.target.value)} style={{ width: 64 }} />
      <button className="btn" onClick={() => fire("DISPATCH", { fromSiteId: from, toSiteId: to, commodity: c, qty }, "Dispatch")}>{t("Dispatch")}</button>
    </div></Card>;
}

// ── Permits & Access ──────────────────────────────────────────────────────────
function PermitsBody({ seat, snap, group }: any) {
  const { fire, banner } = useRoleAction(); const { t } = useT();
  const waivers = snap?.frame?.waiversActive;
  const permitReqs = (snap?.requests ?? []).filter((r: any) => ["waiver", "crew_pass", "escort"].includes(r.type));
  const [type, setType] = useState("waiver"); const [text, setText] = useState("");
  return (
    <>
      <Card title="Waivers">{group === "government" && banner}
        <p className="rs-note">Trucking waivers (weight, driving hours) and crew passes are <b>recommended at Yellow for deliveries to NGOs, or earlier if the EOC authorizes</b>.
          Status now: <b>{waivers ? "active" : "not yet active"}</b>.</p>
        {group === "government" && !waivers && (
          <button className="btn" onClick={() => fire("ISSUE_WAIVER", {}, "Issue waivers and crew passes")}>{t("Issue waivers and crew passes")}</button>
        )}
      </Card>
      <Card title={`Exception queue (${permitReqs.filter((r: any) => r.status === "open").length} open)`}>
        {permitReqs.length === 0 ? <p className="rs-note">No permit requests.</p> : (
          <table className="home-table"><thead><tr><th>From</th><th>Type</th><th>Ask</th><th>Status</th></tr></thead>
            <tbody>{permitReqs.map((r: any) => <tr key={r.id}><td>{entityById(r.from)?.name ?? r.from}</td><td>{r.type.replace("_", " ")}</td><td>{r.text}</td><td>{r.status.replace("_", " ")}</td></tr>)}</tbody></table>
        )}
      </Card>
      {group !== "government" && (
        <Card title="Request a waiver or crew pass">{banner}
          <div className="mod-form">
            <select value={type} onChange={(e) => setType(e.target.value)}><option value="waiver">Trucking waiver</option><option value="crew_pass">Crew pass (zone entry)</option><option value="escort">Convoy escort</option></select>
            <input value={text} placeholder="what you need and where" onChange={(e) => setText(e.target.value)} style={{ minWidth: 220 }} />
            <button className="btn" onClick={() => fire("POST_REQUEST", { to: type === "escort" ? "G3" : "G4", type, text: text || "permit request" }, "Request")}>{t("Send to the EOC")}</button>
          </div>
        </Card>
      )}
    </>
  );
}

// ── Requests & Bulletins ──────────────────────────────────────────────────────
function RequestsBody({ seat, snap }: any) {
  const { fire, banner } = useRoleAction(); const { t } = useT();
  const reqs = (snap?.requests ?? []).filter((r: any) => r.from === seat || r.to === seat);
  const bulletins = (snap?.bulletins ?? []).slice(-10).reverse();
  const targets = JOINABLE_ENTITIES.filter((e) => e.id !== seat);
  const [to, setTo] = useState(targets[0]?.id ?? ""); const [type, setType] = useState("space"); const [text, setText] = useState("");
  return (
    <>
      <Card title="Your requests">
        {reqs.length === 0 ? <p className="rs-note">No requests involving you yet.</p> : (
          <table className="home-table"><thead><tr><th>From → To</th><th>Type</th><th>Ask</th><th>Status</th></tr></thead>
            <tbody>{reqs.map((r: any) => <tr key={r.id}><td>{(entityById(r.from)?.name ?? r.from)} → {(entityById(r.to)?.name ?? r.to)}</td><td>{r.type.replace("_", " ")}</td><td>{r.text}</td><td>{r.status.replace("_", " ")}</td></tr>)}</tbody></table>
        )}
      </Card>
      <Card title="Post a request (typed records only — money stays outside the platform)">{banner}
        <div className="mod-form">
          <span>{t("To")}</span>
          <select value={to} onChange={(e) => setTo(e.target.value)}>{targets.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
          <select value={type} onChange={(e) => setType(e.target.value)}><option value="space">Warehouse space</option><option value="escort">Convoy escort</option><option value="price_notice">Price notice</option></select>
          <input value={text} placeholder="what you are asking for" onChange={(e) => setText(e.target.value)} style={{ minWidth: 200 }} />
          <button className="btn" onClick={() => fire("POST_REQUEST", { to, type, text: text || "request" }, "Send request")}>{t("Send")}</button>
        </div>
      </Card>
      <Card title="Bulletins and relays">
        {bulletins.length === 0 ? <p className="rs-note">No bulletins yet.</p> : (
          <ul className="home-list">{bulletins.map((b: any) => <li key={b.id}>{titleStages(b.text)}</li>)}</ul>
        )}
      </Card>
    </>
  );
}

// ── Key Contacts ──────────────────────────────────────────────────────────────
function ContactsBody() {
  return (
    <Card title="Key contacts">
      <table className="home-table"><thead><tr><th>Organization</th><th>Contact</th></tr></thead>
        <tbody>{ROLE_GROUPS.flatMap((g) => g.entities).map((e) => (
          <tr key={e.id}><td>{e.name}</td><td>Duty officer, {e.name}</td></tr>
        ))}</tbody></table>
      <p className="rs-note" style={{ marginTop: 10 }}>Role titles only — no personal names, phone numbers, or emails.</p>
    </Card>
  );
}

// ── Forecast & Alerts ─────────────────────────────────────────────────────────
const STAGE_ADVICE: [string, string][] = [
  ["Blue", "Get ready; liaisons to the EOC. Confirm your locations. The AI posts the first needs estimate."],
  ["Green", "Companies move goods toward staging outside the zone, on their own decision. Review, amend, and claim needs."],
  ["Yellow", "Goods into NGO warehouses near the coast. Waivers and crew passes issued. Main window to fill and claim needs."],
  ["Orange", "Finish shelter deliveries; hold everything else outside. Last location updates."],
  ["Red", "Hold. Everyone shelters."],
  ["After", "Water, food, power, then debris. NGOs submit new needs from the field."],
];
function ForecastBody({ seat, snap }: any) {
  const ctx = snap ? makeFmtCtx(snap) : null;
  const colorEvents = ctx ? (snap?.log ?? []).filter((e: any) => ["COLOR", "OVERRIDE_COLOR", "HOLD_COLOR", "RELEASE_HOLD"].includes(e.type)).slice(-8).reverse().map((e: any) => fmtEvent(e, ctx)) : [];
  return (
    <>
      <Card title="The EOC issues the alert color from the official forecast.">
        <p className="rs-note">One forecast (NHC guidance → SMN official forecast → CNPC SIAT-CT color) is the shared trigger.
          {seat === "G1" ? " You issue alerts. If you don't, the alert issues automatically from the official forecast." : ""} <a href="/" target="_blank" rel="noopener">Open the full map →</a></p>
      </Card>
      <Card title="Recommended by stage (advisory)">
        <table className="home-table"><thead><tr><th>Stage</th><th>Recommended</th></tr></thead>
          <tbody>{STAGE_ADVICE.map(([s, text]) => <tr key={s}><td>{s}</td><td>{text}</td></tr>)}</tbody></table>
      </Card>
      <Card title="Alert-color history">
        {colorEvents.length === 0 ? <p className="rs-note">Still at the opening color.</p> : <ul className="home-list">{colorEvents.map((t: string, i: number) => <li key={i}>{titleStages(t)}</li>)}</ul>}
      </Card>
    </>
  );
}

function nameOf(snap: any, id: string) { return (snap?.sites ?? []).find((s: any) => s.id === id)?.name ?? id; }
