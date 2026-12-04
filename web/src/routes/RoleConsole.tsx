// Actor task list for the facilitator (team-run: Control switches between roles).
// Picking a role shows its glance, its "Needs your action" rows (the same tested
// actionItems the role page uses), and the needs it can act on — each fired as that
// entity through the engine (REVISION §B). Control may keep run-the-session words.
import { useState } from "react";
import { fmtH, makeFmtCtx, commodityLabel } from "../format";
import { STAGE_META } from "../components/design";
import { actionItems } from "../role/data";
import { needQtyPeople, needStatusLabel, zoneShort } from "../needs";

const SIAT: Record<string, string> = { BLUE: "#2563EB", GREEN: "#16A34A", YELLOW: "#EAB308", ORANGE: "#EA580C", RED: "#DC2626", AFTER: "#64748B" };
const COMPANY_ITEMS: Record<string, string[]> = { P1: ["GEN", "NFI"], P2: ["FOD", "HYG"], P3: ["WAT"] };
const isNgo = (id: string) => /^N[1-4]$/.test(id);

type Run = (type: string, payload?: any) => void;

export function RoleConsole({ snap, run }: { snap: any; run: Run }) {
  const [role, setRole] = useState("N1");
  const r = snap.roles.find((x: any) => x.id === role);
  const actor = r?.actor ?? "NGO";
  const f = snap.frame;
  const color = f.color;
  const ctx = makeFmtCtx(snap);
  const needs = snap.needs ?? [];

  const myIssues = (snap.issues ?? []).filter((i: any) => i.owners?.includes(role) && i.status === "open");
  const uncovered = f.shelters.filter((s: any) => s.coverage < 0.999).length;
  const myClaims = needs.filter((n: any) => n.claimedBy === role);

  const glance = actor === "COMPANY"
    ? [["Needs you fill", String(needs.filter((n: any) => n.offeredBy === role).length)], ["Open needs", String(needs.filter((n: any) => n.status === "open").length)], ["Issues", String(myIssues.length)]]
    : actor === "GOV"
      ? [["Needs list", f.needsApproved ? "validated" : "AI estimate"], ["Awaiting review", String(needs.filter((n: any) => n.status === "awaiting_eoc").length)], ["Shelters uncovered", String(uncovered)]]
      : [["Your claims", String(myClaims.length)], ["Open needs", String(needs.filter((n: any) => n.status === "open").length)], ["Issues", String(myIssues.length)]];

  const items = actionItems(snap, role).filter((it) => it.actions.some((a) => a.type !== "_goto"));

  // Fire one of the role's action-items as this entity. A bulk action (R55, e.g.
  // "Deliver all") sends one engine action per id.
  const fireItem = (a: any) => {
    if (a.type === "_bulk") { for (const needId of a.payload?.needIds ?? []) run("act", { type: a.payload.action, actor: role, payload: { needId } }); return; }
    run("act", { type: a.type, actor: role, payload: a.payload });
  };

  const GROUPS: [string, string][] = [["GOV", "Gov"], ["NGO", "NGOs"], ["COMPANY", "Companies"]];
  return (
    <section className="glass card roleconsole">
      <h3>Act as role</h3>
      <div className="role-tabs">
        {GROUPS.map(([g, label]) => {
          const rs = snap.roles.filter((x: any) => x.actor === g);
          if (!rs.length) return null;
          return (
            <div key={g} className="role-grp">
              <span className="role-grp-l">{label}</span>
              {rs.map((x: any) => (
                <button key={x.id} data-role={x.id} className={"role-tab" + (role === x.id ? " on" : "")} title={x.name}
                  onClick={() => setRole(x.id)}>{x.name.replace(/\s*\(.*\)\s*$/, "")}</button>
              ))}
            </div>
          );
        })}
      </div>

      {/* Glance strip */}
      <div className="glance">
        <span className="color-chip" style={{ background: SIAT[color], color: color === "YELLOW" ? "#111" : "#fff" }}>{STAGE_META[color]?.name ?? color}</span>
        <span className="tabular">{fmtH(f.hMinus)}</span>
        {glance.map(([k, v]) => <span key={k} className="glance-num"><b>{v}</b> <span className="glance-k">{k}</span></span>)}
      </div>

      {/* Primary actions for this entity */}
      <div className="pinned">
        {role === "G1" && !f.needsApproved && <button className="btn" onClick={() => run("act", { type: "APPROVE_NEEDS", actor: role })}>Validate the AI estimate</button>}
        {role === "G4" && !f.waiversActive && <button className="btn" onClick={() => run("act", { type: "ISSUE_WAIVER", actor: role })}>Issue waiver</button>}
        {role === "G1" && f.routingOrder && !f.routingDecision && ["accept", "negotiate", "reject"].map((d) => (
          <button key={d} className="btn ghost xs" onClick={() => run("act", { type: "ROUTING_DECISION", actor: role, payload: { decision: d } })}>Routing: {d}</button>
        ))}
      </div>

      {/* Needs your action (same rows the role page shows), fired as this entity */}
      <div className="worklist">
        <div className="wl-col" style={{ gridColumn: "1 / -1" }}>
          <div className="wl-h">Needs your action</div>
          {items.length === 0 && <div className="wl-item muted">nothing waiting</div>}
          {items.slice(0, 8).map((it) => (
            <div key={it.id} className="wl-item">
              <span>{it.title}</span>
              {it.actions.filter((a) => a.type !== "_goto").map((a, i) => (
                <button key={i} className="btn ghost xs" onClick={() => fireItem(a)}>{a.label}</button>
              ))}
            </div>
          ))}
        </div>
      </div>

      <NeedsActions snap={snap} role={role} actor={actor} run={run} ctx={ctx} />
    </section>
  );
}

// The needs this entity can act on, each fired as that entity (claim / fill /
// deliver / validate), so the facilitator can drive any seat.
function NeedsActions({ snap, role, actor, run, ctx }: { snap: any; role: string; actor: string; run: Run; ctx: any }) {
  const needs = snap.needs ?? [];
  let rows: { n: any; actions: { label: string; type: string; payload: any }[] }[] = [];
  if (isNgo(role)) {
    const myZone = (snap.zones ?? []).find((z: any) => z.ngo === role)?.id;
    const open = needs.filter((n: any) => n.status === "open").sort((a: any, b: any) => (a.zoneId === myZone ? -1 : 0) - (b.zoneId === myZone ? -1 : 0));
    rows = open.slice(0, 6).map((n: any) => ({ n, actions: [{ label: "Claim", type: "CLAIM_NEED", payload: { needId: n.id } }] }));
    const deliverable = needs.filter((n: any) => n.claimedBy === role && n.status === "filled" && n.deliveredT == null && n.atSite);
    rows.push(...deliverable.slice(0, 4).map((n: any) => ({ n, actions: [{ label: "Deliver to shelter", type: "DELIVER_NEED", payload: { needId: n.id } }, { label: "Update", type: "UPDATE_CLAIM", payload: { needId: n.id } }] })));
  } else if (COMPANY_ITEMS[role]) {
    const fillable = needs.filter((n: any) => !n.offeredBy && (n.status === "open" || n.status === "claimed") && COMPANY_ITEMS[role].includes(n.commodity));
    rows = fillable.slice(0, 8).map((n: any) => ({ n, actions: [{ label: "Fill", type: "OFFER_FILL", payload: { needId: n.id } }] }));
  } else if (role === "G1") {
    const awaiting = needs.filter((n: any) => n.status === "awaiting_eoc");
    rows = awaiting.slice(0, 8).map((n: any) => ({ n, actions: [{ label: "Approve", type: "VALIDATE_NEED", payload: { needId: n.id } }] }));
  } else if (role === "P4") {
    return (
      <div className="pinned" style={{ marginTop: 8 }}>
        <button className="btn ghost xs" onClick={() => run("act", { type: "POST_BULLETIN", actor: role, payload: { text: latestBulletin(snap) } })}>Relay latest EOC alert to companies</button>
      </div>
    );
  }
  if (!rows.length) return null;
  return (
    <div className="worklist" style={{ marginTop: 8 }}>
      <div className="wl-col" style={{ gridColumn: "1 / -1" }}>
        <div className="wl-h">{actor === "COMPANY" ? "Needs you can fill" : role === "G1" ? "Needs awaiting review" : "Needs in reach"}</div>
        {rows.map(({ n, actions }) => (
          <div key={n.id} className="wl-item">
            <span>{n.id.replace(/^ND/, "#")} {commodityLabel(n.commodity)} {needQtyPeople(n)} · {ctx.siteName(n.shelterId)} <span className="muted">{zoneShort(snap, n.zoneId)}</span> — {needStatusLabel(n, ctx.roleName)}</span>
            {actions.map((a, i) => <button key={i} className="btn ghost xs" onClick={() => run("act", { type: a.type, actor: role, payload: a.payload })}>{a.label}</button>)}
          </div>
        ))}
      </div>
    </div>
  );
}

function latestBulletin(snap: any): string {
  const b = (snap.bulletins ?? []).filter((x: any) => x.kind === "color" || x.kind === "relay").slice(-1)[0];
  return b?.text ?? "No EOC alert yet.";
}
