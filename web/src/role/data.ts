// Role-page data for the coordination platform: everything a role page shows is
// pulled from the live snapshot filtered to this entity (REVISION §B). `actionItems`
// is the single source for the nav badges and Home's "Needs your action"; it is a
// pure function of (snap, seat) so it can be unit-tested per role.
import { groupOf, type RoleGroup } from "@one-list/shared";
import type { ModuleId } from "./modules";
import { commodityLabel, commodityNoun } from "../format";

const ORDER = ["BLUE", "GREEN", "YELLOW", "ORANGE", "RED", "AFTER"];
const nextColor = (c: string) => ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(c) + 1)];
const STAGE_NAME: Record<string, string> = { BLUE: "Blue", GREEN: "Green", YELLOW: "Yellow", ORANGE: "Orange", RED: "Red", AFTER: "After" };
// Advisory stage text (REVISION §C short forms) — the next stage's recommendation.
const STAGE_ADVICE: Record<string, string> = {
  BLUE: "Get ready. Confirm locations.", GREEN: "Stage goods outside the zone. Claim needs.",
  YELLOW: "Into NGO warehouses. Waivers issued.", ORANGE: "Finish shelter deliveries. Hold the rest outside.",
  RED: "Hold. Everyone shelters.", AFTER: "Water, food, power, then debris.",
};
const COMPANY_ITEMS: Record<string, string[]> = { P1: ["GEN", "NFI"], P2: ["FOD", "HYG"], P3: ["WAT"] };
const CLAIM_LAPSE_H = 6;
const isNgo = (id: string) => /^N[1-4]$/.test(id);

const needNoShort = (id: string) => "#" + String(id ?? "").replace(/^ND/, "");
const siteName = (snap: any, id: string) => ((snap?.sites ?? []).find((s: any) => s.id === id)?.name ?? id).replace(/^Shelter\s*·\s*/, "").replace(/\s*·\s*/g, " ");
const roleName = (snap: any, id: string) => (snap?.roles ?? []).find((r: any) => r.id === id)?.name?.replace(/\s*\(.*\)\s*$/, "") ?? id;
const myZone = (snap: any, seat: string) => (snap?.zones ?? []).find((z: any) => z.ngo === seat);

export type Source = "entity" | "ai" | "platform" | "platform_raised";
export interface RowAction { label: string; type: string; payload?: any; variant?: "primary" | "ghost" | "danger"; }
export interface ActionItem {
  id: string; module: ModuleId; title: string; source: Source; from?: string;
  deadline?: string; actions: RowAction[];
}

// Did this entity already record "Confirm your locations" at the current stage?
function confirmedThisStage(snap: any, seat: string, color: string): boolean {
  // the stage opened when the color last changed; look for a RECORD after that.
  const log = snap?.log ?? [];
  let stageStartSeq = 0;
  for (const e of log) if ((e.type === "COLOR" || e.type === "OVERRIDE_COLOR") && e.payload?.color === color) stageStartSeq = e.seq;
  return log.some((e: any) => e.actor === seat && e.type === "RECORD" && e.seq > stageStartSeq && /locations/i.test(e.payload?.record ?? ""));
}

// The one list every role page reads from. Only the entity's OWN open records.
export function actionItems(snap: any, seat: string): ActionItem[] {
  if (!snap?.frame) return [];
  const group = groupOf(seat) ?? "ngo";
  const color = snap.frame.color as string;
  const now = snap.clock?.t ?? 0;
  const needs = snap.needs ?? [];
  const out: ActionItem[] = [];

  const startH = (snap.frame.hMinus ?? 0) - now;
  const hStr = (h: number) => "H" + (h > 0 ? "+" : "") + Math.round(h);
  const atH = (gameT: number) => hStr(gameT + startH);
  const gotoNeeds: RowAction[] = [{ label: "Open in Needs", type: "_goto", payload: { module: "needs" }, variant: "primary" }];

  // Requests addressed to me (grant/deny). Permits vs other modules by type.
  for (const r of (snap.requests ?? []).filter((x: any) => x.to === seat && x.status === "open")) {
    const module: ModuleId = ["waiver", "crew_pass", "escort"].includes(r.type) ? "permits" : "requests";
    out.push({
      id: r.id, module, title: r.text || `${r.type.replace("_", " ")} request from ${roleName(snap, r.from)}`,
      source: "entity", from: roleName(snap, r.from), deadline: r.deadlineT != null ? `Auto-adopts at ${atH(r.deadlineT)}` : undefined,
      actions: [
        { label: "Approve", type: "ANSWER_REQUEST", payload: { id: r.id, decision: "grant" }, variant: "primary" },
        { label: "Deny", type: "ANSWER_REQUEST", payload: { id: r.id, decision: "deny" }, variant: "ghost" },
      ],
    });
  }

  // All roles at Blue and Orange: confirm/update your locations, once per stage.
  if ((color === "BLUE" || color === "ORANGE") && !confirmedThisStage(snap, seat, color)) {
    const label = color === "BLUE" ? "Confirm locations" : "Update locations";
    out.push({ id: `loc-${color}`, module: "home", title: `${label} for ${STAGE_NAME[color]}`, source: "platform",
      actions: [{ label, type: "RECORD", payload: { record: color === "BLUE" ? "Confirmed locations" : "Updated locations" }, variant: "primary" }] });
  }

  if (group === "government") {
    // G4 (Federal Waivers & PROFECO): from Yellow on, issue zone-entry waivers and
    // crew passes until they are active — same ISSUE_WAIVER button as the Permits page.
    if (seat === "G4" && !snap.frame.waiversActive && ORDER.indexOf(color) >= ORDER.indexOf("YELLOW"))
      out.push({ id: "issue-waivers", module: "permits", title: "Issue waivers and crew passes (recommended at Yellow)", source: "platform",
        actions: [{ label: "Issue waivers and crew passes", type: "ISSUE_WAIVER", variant: "primary" }] });
    // G1 (EOC Director): rule on SEDENA's routing order while it is live and undecided.
    if (seat === "G1" && snap.frame.routingOrder && !snap.frame.routingDecision)
      out.push({ id: "routing-order", module: "logistics", title: "SEDENA order: route all aid through the army", source: "platform",
        actions: [
          { label: "Accept (goods go to the army)", type: "ROUTING_DECISION", payload: { decision: "accept" }, variant: "primary" },
          { label: "Negotiate (visibility and authorization, no custody)", type: "ROUTING_DECISION", payload: { decision: "negotiate" }, variant: "ghost" },
          { label: "Reject", type: "ROUTING_DECISION", payload: { decision: "reject" }, variant: "danger" },
        ] });
    // Validating the AI estimate and reviewing submitted needs are the EOC's job
    // (G1 only) — the engine rejects both from any other actor, so only offer them to
    // G1 (other government seats would see buttons that always fail).
    if (seat === "G1") {
      // Validate the AI estimate until done (no deadline text).
      if (!snap.frame.needsApproved)
        out.push({ id: "approve-needs", module: "needs", title: "Validate the AI needs estimate", source: "ai",
          actions: [{ label: "Validate the AI estimate", type: "APPROVE_NEEDS", variant: "primary" }] });
      // One row per NGO-submitted need awaiting review.
      for (const n of needs.filter((x: any) => x.status === "awaiting_eoc"))
        out.push({ id: `rev-${n.id}`, module: "needs", title: `Review ${needNoShort(n.id)} ${commodityNoun(n.commodity)} at ${siteName(snap, n.shelterId)} (from ${roleName(snap, n.source)})`,
          source: "entity", from: roleName(snap, n.source),
          actions: [{ label: "Approve", type: "VALIDATE_NEED", payload: { needId: n.id }, variant: "primary" }] });
    }
    // One grouped row for unclaimed needs.
    const unclaimed = needs.filter((x: any) => x.status === "open").length;
    if (unclaimed > 0) out.push({ id: "unclaimed", module: "needs", title: `${unclaimed} need${unclaimed === 1 ? "" : "s"} unclaimed`, source: "platform", actions: gotoNeeds });
  }

  if (group === "company") {
    const items = COMPANY_ITEMS[seat] ?? [];
    const waiting = needs.filter((x: any) => x.status === "claimed" && !x.offeredBy && items.includes(x.commodity)).length;
    if (waiting > 0) out.push({ id: "fill", module: "needs", title: `${waiting} claimed need${waiting === 1 ? "" : "s"} waiting for a supplier for your items`, source: "platform", actions: gotoNeeds });
  }

  if (group === "retail_association") { // CENACED (P4)
    const bulletin = latestEocBulletin(snap);
    if (bulletin && !relayedSince(snap, seat, bulletin))
      out.push({ id: "relay", module: "requests", title: "Relay the latest EOC alert to companies", source: "platform",
        actions: [{ label: "Relay to companies", type: "POST_BULLETIN", payload: { text: bulletin.text }, variant: "primary" }] });
  }

  if (group === "ngo") {
    // EOC recommended a need to you.
    for (const n of needs.filter((x: any) => x.recommendedTo === seat))
      out.push({ id: `rec-${n.id}`, module: "needs", title: `EOC recommends ${needNoShort(n.id)} ${commodityNoun(n.commodity)} at ${siteName(snap, n.shelterId)}`,
        source: "platform", actions: [
          { label: "Claim", type: "CLAIM_NEED", payload: { needId: n.id }, variant: "primary" },
          { label: "Decline", type: "DECLINE_RECOMMENDATION", payload: { needId: n.id }, variant: "ghost" },
        ] });
    // Your claims approaching their reopen time (update to keep them).
    for (const n of needs.filter((x: any) => x.claimedBy === seat && x.status === "claimed" && !x.offeredBy && x.lastUpdateT != null && now - x.lastUpdateT >= CLAIM_LAPSE_H - 2))
      out.push({ id: `upd-${n.id}`, module: "needs", title: `${needNoShort(n.id)} ${commodityNoun(n.commodity)} at ${siteName(snap, n.shelterId)}`,
        source: "entity", deadline: `Reopens at ${atH(n.lastUpdateT + CLAIM_LAPSE_H)} unless updated`,
        actions: [{ label: "Update", type: "UPDATE_CLAIM", payload: { needId: n.id }, variant: "primary" }] });
    // Filled needs whose goods are actually on hand at your site — the last mile.
    // Grouped into one row per R55: "k filled needs ready for the last mile" with a
    // "Deliver all" that sends one DELIVER_NEED per need, plus a link to Needs. (A
    // need whose goods are still in transit has nothing to deliver yet: atSite.)
    const deliverable = needs.filter((x: any) => x.claimedBy === seat && x.status === "filled" && x.deliveredT == null && x.atSite);
    if (deliverable.length > 0)
      out.push({ id: "deliver-all", module: "needs", source: "entity",
        title: `${deliverable.length} filled need${deliverable.length === 1 ? "" : "s"} ready for the last mile`,
        actions: [
          { label: "Deliver all", type: "_bulk", payload: { action: "DELIVER_NEED", needIds: deliverable.map((n: any) => n.id) }, variant: "primary" },
          { label: "Open in Needs", type: "_goto", payload: { module: "needs" }, variant: "ghost" },
        ] });
    // One grouped row for open needs in your zone.
    const z = myZone(snap, seat);
    const openInZone = z ? needs.filter((x: any) => x.zoneId === z.id && x.status === "open").length : 0;
    if (openInZone > 0) out.push({ id: "zone-open", module: "needs", title: `${openInZone} open need${openInZone === 1 ? "" : "s"} in your zone`, source: "platform", actions: gotoNeeds });
  }

  out.push(...issueRows(snap, seat));
  return out;
}

// What a module page shows in "Needs your action": this module's items, minus any
// button that just opens this same module (a self-link to the page you're already
// on), and minus rows left with no real action. Home and other module pages keep
// those cross-links — only the current module strips its own "Open in <this>".
export function moduleActionItems(snap: any, seat: string, moduleId: ModuleId): ActionItem[] {
  const isSelfGoto = (a: RowAction) => a.type === "_goto" && a.payload?.module === moduleId;
  return actionItems(snap, seat)
    .filter((i) => i.module === moduleId)
    .map((i) => ({ ...i, actions: i.actions.filter((a) => !isSelfGoto(a)) }))
    .filter((i) => i.actions.length > 0);
}

const ISSUE_KIND_LABEL: Record<string, string> = {
  uncovered_need: "shelters still short", blocked_road: "blocked roads", duplicate: "duplicate records",
};
function issueGroupTitle(kind: string, list: any[], snap: any): string {
  const n = list.length;
  if (kind === "uncovered_need") {
    const shelters = snap?.frame?.shelters ?? [];
    const shn = (s: any) => (s.name || "").replace(/^Shelter\s*·\s*/, "").replace(/\s*·\s*/g, " ");
    const lowest = list.map((i: any) => shelters.find((s: any) => s.id === i.site)).filter(Boolean)
      .sort((a: any, b: any) => a.coverage - b.coverage).slice(0, 3)
      .map((s: any) => `${shn(s)} ${Math.round(s.coverage * 100)}%`);
    return lowest.length ? `${n} shelters still short. Lowest: ${lowest.join(", ")}` : `${n} shelters still short`;
  }
  return `${n} ${ISSUE_KIND_LABEL[kind] ?? "issues"} need your attention`;
}

export function issueRows(snap: any, seat: string): ActionItem[] {
  const mine = (snap?.issues ?? []).filter((x: any) => x.owners?.includes(seat) && x.status === "open");
  const byKind = new Map<string, any[]>();
  for (const i of mine) { const arr = byKind.get(i.type) ?? []; arr.push(i); byKind.set(i.type, arr); }
  const rows: ActionItem[] = [];
  for (const [kind, list] of byKind) {
    const module: ModuleId = kind === "blocked_road" ? "logistics" : "needs";
    const actions: RowAction[] = [{ label: module === "logistics" ? "Open in Logistics" : "Open in Needs", type: "_goto", payload: { module }, variant: "primary" }];
    rows.push(list.length === 1
      ? { id: `issue-${list[0].id}`, module, title: list[0].text, source: "platform_raised", actions }
      : { id: `issues-${kind}`, module, title: issueGroupTitle(kind, list, snap), source: "platform_raised", actions });
  }
  return rows;
}

// Latest EOC alert (color or relay bulletin), and whether P4 has relayed it since.
function latestEocBulletin(snap: any): any {
  const bs = (snap?.bulletins ?? []).filter((b: any) => b.kind === "color" || b.kind === "relay");
  return bs.length ? bs[bs.length - 1] : null;
}
function relayedSince(snap: any, seat: string, bulletin: any): boolean {
  return (snap?.log ?? []).some((e: any) => e.actor === seat && e.type === "BULLETIN" && e.t >= bulletin.t);
}

export interface RoleView { seat: string; group: RoleGroup; counts: Record<ModuleId, number>; totalActions: number; }
export function roleView(snap: any, seat: string): RoleView {
  const group = groupOf(seat) ?? "ngo";
  const items = actionItems(snap, seat);
  const counts: Record<ModuleId, number> = { home: 0, forecast: 0, needs: 0, logistics: 0, permits: 0, requests: 0, contacts: 0 };
  for (const it of items) counts[it.module] = (counts[it.module] ?? 0) + 1;
  counts.home = items.length;
  return { seat, group, counts, totalActions: items.length };
}

// ── KPIs: one row of four values, no "today" on player views (REVISION §B) ─────
export interface Kpi { label: string; value: string; today?: string; }
export function kpis(snap: any, seat: string): Kpi[] {
  const f = snap?.frame; if (!f) return [];
  const group = groupOf(seat) ?? "ngo";
  const needs = snap.needs ?? [];
  const ships = snap.shipments ?? [];
  const shelters = f.shelters ?? [];
  const short = shelters.filter((s: any) => s.coverage < 0.999).length;
  const posted = needs.filter((n: any) => n.status !== "awaiting_eoc").length;
  const filled = needs.filter((n: any) => n.status === "filled").length;
  const open = needs.filter((n: any) => n.status === "open").length;
  if (group === "government") return [
    { label: "needs posted", value: String(posted) },
    { label: "needs filled", value: String(filled) },
    { label: "needs unclaimed", value: String(open) },
    { label: "shelters still short", value: String(short) },
  ];
  if (group === "company") {
    const items = COMPANY_ITEMS[seat] ?? [];
    const waiting = needs.filter((n: any) => n.status === "claimed" && !n.offeredBy && items.includes(n.commodity)).length;
    const mine = ships.filter((s: any) => s.ownerRole === seat && s.status === "in_transit").length;
    return [
      { label: "needs you're filling", value: String(needs.filter((n: any) => n.offeredBy === seat).length) },
      { label: "your deliveries in transit", value: String(mine) },
      { label: "needs waiting for a supplier", value: String(waiting) },
      { label: "shelters still short", value: String(short) },
    ];
  }
  if (group === "retail_association") return [
    { label: "needs waiting for a supplier", value: String(needs.filter((n: any) => n.status === "claimed" && !n.offeredBy).length) },
    { label: "company deliveries in transit", value: String(ships.filter((s: any) => s.actor === "COMPANY" && s.status === "in_transit").length) },
    { label: "requests pending at the EOC", value: String((snap.requests ?? []).filter((r: any) => r.status === "open").length) },
    { label: "shelters still short", value: String(short) },
  ];
  // NGO
  const z = myZone(snap, seat);
  const zoneIds = z ? new Set<string>(z.shelters) : null;
  const openZone = z ? needs.filter((n: any) => n.zoneId === z.id && n.status === "open").length : 0;
  const incoming = ships.filter((s: any) => s.status === "in_transit" && (snap.sites ?? []).find((x: any) => x.id === s.to)?.role === seat).length;
  const shortZone = shelters.filter((s: any) => s.coverage < 0.999 && (!zoneIds || zoneIds.has(s.id))).length;
  return [
    { label: "open needs in your zone", value: String(openZone) },
    { label: "your claims", value: String(needs.filter((n: any) => n.claimedBy === seat).length) },
    { label: "deliveries coming to you", value: String(incoming) },
    { label: "shelters still short in your zone", value: String(shortZone) },
  ];
}

// ── Role-specific table (REVISION §B) ──────────────────────────────────────────
export interface TableSpec { title: string; head: string[]; rows: string[][]; }
export function roleTable(snap: any, seat: string): TableSpec {
  const f = snap?.frame; const group = groupOf(seat) ?? "ngo";
  const needs = snap?.needs ?? [];
  const statusWord = (n: any) => n.status === "filled" ? (n.deliveredT != null ? "Delivered" : "Filled") : n.status === "claimed" ? "Claimed" : n.status === "open" ? "Open" : "Awaiting EOC";
  if (group === "company") {
    const rows = needs.filter((n: any) => n.offeredBy === seat).map((n: any) => [
      commodityLabel(n.commodity), n.claimedBy ? roleName(snap, n.claimedBy) : "—", siteName(snap, n.shelterId), statusWord(n),
    ]);
    return { title: "Needs you're filling", head: ["Item", "To NGO", "Shelter", "Status"], rows };
  }
  if (group === "retail_association") {
    const rows = needs.filter((n: any) => n.status === "claimed" && !n.offeredBy).map((n: any) => [
      commodityLabel(n.commodity), roleName(snap, n.claimedBy), siteName(snap, n.shelterId),
    ]);
    return { title: "Needs waiting for a supplier", head: ["Item", "Claimed by", "Shelter"], rows };
  }
  if (group === "ngo") {
    const z = myZone(snap, seat);
    const ids = z ? new Set<string>(z.shelters) : null;
    const rows = (f?.shelters ?? []).filter((s: any) => !ids || ids.has(s.id)).map((s: any) => [
      siteName(snap, s.id), `${Math.round(s.coverage * 100)}%`,
    ]);
    return { title: "Your zone", head: ["Shelter", "Covered"], rows };
  }
  const rows = (f?.shelters ?? []).filter((s: any) => s.coverage < 0.999).map((s: any) => [siteName(snap, s.id), `${Math.round(s.coverage * 100)}%`]);
  return { title: "Shelters still short", head: ["Shelter", "Covered"], rows };
}

// ── "Since you last looked" ─────────────────────────────────────────────────────
const EVENT_MODULE: Record<string, ModuleId> = {
  COLOR: "forecast", OVERRIDE_COLOR: "forecast", HOLD_COLOR: "forecast", RELEASE_HOLD: "forecast",
  NEED_POSTED: "needs", NEED_POSTED_NO_REVIEW: "needs", NEED_CLAIMED: "needs", NEED_OFFERED: "needs",
  NEED_FILLED: "needs", NEED_AMENDED: "needs", NEED_VALIDATED: "needs", NEED_RECOMMENDED: "needs",
  RECOMMENDATION_DECLINED: "needs", CLAIM_UPDATED: "needs", CLAIM_RELEASED: "needs", NEED_REOPENED: "needs", APPROVE_NEEDS: "needs",
  DISPATCH: "logistics", ARRIVED: "logistics", NEED_DELIVERED: "logistics",
  REQUEST: "requests", REQUEST_ANSWER: "permits", BULLETIN: "requests", ISSUE: "needs",
};
export function sinceDigest(snap: any, seat: string, fmt: (e: any) => string, since: number | null): { module: ModuleId; text: string }[] {
  if (since == null) return []; // first visit this run: nothing to compare against
  const recent = (snap?.log ?? []).filter((e: any) => e.seq >= since && e.actor !== seat);
  return recent.slice(-8).reverse()
    .filter((e: any) => e.type !== "RECORD")
    .map((e: any) => ({ module: EVENT_MODULE[e.type] ?? "home", text: fmt(e) }));
}

// ── "Live from partners" — recent records from other entities ───────────────────
export function partners(snap: any, seat: string, fmt: (e: any) => string): string[] {
  return (snap?.log ?? []).filter((e: any) => e.actor !== seat && e.actor !== "ENGINE" && e.actor !== "CONTROL")
    .slice(-8).reverse().map(fmt).slice(0, 6);
}
export interface PartnerRow { text: string; badge: string; time: string; source: string; }
export function partnersRich(
  snap: any, seat: string, fmt: (e: any) => string, badgeOf: (e: any) => string, roleNameFn: (a: string) => string,
): PartnerRow[] {
  const startH = (snap?.frame?.hMinus ?? 0) - (snap?.clock?.t ?? 0);
  return (snap?.log ?? [])
    .filter((e: any) => e.actor !== seat && e.actor !== "ENGINE" && e.actor !== "CONTROL")
    .slice(-10).reverse().slice(0, 6)
    .map((e: any) => {
      const h = Math.round(e.t + startH);
      return { text: fmt(e), badge: badgeOf(e), time: "H" + (h > 0 ? "+" : "") + h, source: roleNameFn(e.actor) };
    });
}

// Shelters still short, with coverage and the commodity they are most short of.
export interface ShelterRow { name: string; coverage: number; shortOf: string; }
export function sheltersShort(snap: any, seat: string, limitToZone = false): ShelterRow[] {
  const z = limitToZone ? myZone(snap, seat) : null;
  const ids = z ? new Set<string>(z.shelters) : null;
  return (snap?.frame?.shelters ?? [])
    .filter((s: any) => s.coverage < 0.999 && (!ids || ids.has(s.id)))
    .map((s: any) => ({ name: siteName(snap, s.id), coverage: s.coverage, shortOf: s.short ? commodityNoun(s.short) : "supplies" }));
}

// Per-stage capacity for this seat only (companies: trucks via Fill; NGOs: claims).
// Returns null for entities without a cap, so no line shows. Each page renders only
// its own seat's value — nobody sees another entity's count.
export function stageCapacity(snap: any, seat: string): { noun: "trucks" | "claims"; remaining: number; cap: number } | null {
  const cap = (snap?.roles ?? []).find((r: any) => r.id === seat)?.capacityPerStage;
  if (cap == null) return null;
  const used = snap?.frame?.capacityUsed?.[seat] ?? 0;
  return { noun: /^N[1-4]$/.test(seat) ? "claims" : "trucks", remaining: Math.max(0, cap - used), cap };
}

// Hours until the next color opens, for the alert band "Red in about N h" line.
export function nextColorEta(snap: any): { color: string; inH: number } | null {
  const f = snap?.frame; if (!f) return null;
  const nc = nextColor(f.color); if (nc === f.color) return null;
  const startH = (f.hMinus ?? 0) - (snap?.clock?.t ?? 0);
  const round = (snap?.rounds ?? []).find((r: any) => r.color === nc);
  if (!round) return null;
  const inH = Math.round(round.opensAtH - (f.t + startH));
  return { color: STAGE_NAME[nc] ?? nc, inH: Math.max(0, inH) };
}

// ── "Next hours" — the entity's own open items, then what the next stage advises ──
export function nextHours(snap: any, seat: string): { now: string[]; nextColorSets: string[] } {
  const f = snap?.frame; const color = f?.color ?? "BLUE";
  const nc = nextColor(color);
  const now = actionItems(snap, seat)
    .filter((it) => it.module !== "home" && it.actions.some((a) => a.type !== "_goto"))
    .map((it) => it.title).slice(0, 6);
  // Heading already reads "Next stage recommends"; the body is just the stage text.
  const nextColorSets: string[] = nc !== color ? [STAGE_ADVICE[nc]] : [];
  return { now, nextColorSets };
}
