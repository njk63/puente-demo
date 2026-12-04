import { useEffect, useState } from "react";
import { useGame } from "../game/gameStore";
import { RoleConsole } from "./RoleConsole";
import { fmtH, makeFmtCtx, qtyItem, issueLabel, issueText, fmtEvent } from "../format";
import { onStage, STAGE_META } from "../components/design";
import { zoneShort, needSourceLabel, needReviewLabel, needStatusLabel, needSupplierLabel, needQtyPeople, confidenceLabel, sortNeedsNewest } from "../needs";

const SIAT: Record<string, string> = { BLUE: "#2F6FEB", GREEN: "#1FA35B", YELLOW: "#E7B416", ORANGE: "#EA6A12", RED: "#D8322E", AFTER: "#8C96A3" };
const NGOS = ["N1", "N2", "N3", "N4"];

export function Control() {
  const { snap, connected, pin, setPin, connect, control } = useGame();
  const [msg, setMsg] = useState("");
  useEffect(() => { connect(); }, [connect]);

  const run = async (type: string, payload?: any) => {
    const r = await control(type, payload);
    setMsg(r.ok ? `✓ ${type}` : `✗ ${type}: ${r.reason || r.error || "failed"}`);
  };

  if (!snap) return <div className="page"><p><a href="/">← Map</a></p><h1>Control</h1><p>{connected ? "Loading game…" : "Connecting…"}</p></div>;
  const f = snap.frame;
  const round = snap.rounds.find((r: any) => r.color === f.color);
  const roundLabel = round ? (Number.isInteger(round.n) && round.n > 0 ? `Round ${round.n} of 4` : round.n === 3.5 ? "Landfall" : "") : "";
  const injTitle = new Map<string, string>(snap.injects.map((i: any) => [i.id, i.title]));
  const ctx = makeFmtCtx(snap);

  return (
    <div className="control-page">
      {/* Top bar: stage, time, and the one primary button (Next round). Facilitator
          surface — run-the-session words (inject, round, scores) are allowed here. */}
      <div className="glass ctrl-bar">
        <span className="ctrl-wm">Puente</span>
        <a className="ctrl-home" href="/">Map</a>
        <span className="color-chip" style={{ background: SIAT[f.color], color: onStage(f.color) }}>{STAGE_META[f.color]?.name ?? f.color}</span>
        <span className="ctrl-h num">{fmtH(f.hMinus)}</span>
        <span className="ctrl-sub">Category {f.category}{roundLabel ? ` · ${roundLabel}` : ""}{snap.clock.frozen ? " · frozen" : ""}</span>
        <button className="btn primary" onClick={() => run("nextRound")}>Next round</button>
        <button className="btn ghost" onClick={() => run(snap.clock.playing ? "pause" : "play")}>{snap.clock.playing ? "Pause" : "Play"}</button>
        <label className="ctrl-rate">Rate <input type="range" min={1} max={6} value={snap.clock.rate} onChange={(e) => run("setRate", { rate: +e.target.value })} /> <span className="num">{snap.clock.rate}</span></label>
        <label className="ctrl-chk" title="Bots fill empty seats"><input type="checkbox" checked={snap.clock.botsOn} onChange={(e) => run("bots", { on: e.target.checked })} /> bots</label>
        <span className="spacer" />
        <span className="pill">{connected ? "live" : "offline"}</span>
        <label className="ctrl-pin">PIN <input value={pin} onChange={(e) => setPin(e.target.value)} /></label>
        <a className="btn ghost" href="/projector" target="_blank">Projector</a>
        <button className="btn ghost" title="Clean slate: a fresh run (the current one is kept on disk). A restart otherwise resumes the run in progress."
          onClick={() => { if (confirm("Start a new run? This clears the live game for everyone and begins a fresh run.")) run("reset"); }}>Start a new run</button>
      </div>
      {msg && <div className="ctrl-msg">{msg}</div>}
      {/* Seats people hold: their bots are off. Free a forgotten one so its bot plays. */}
      <div className="ctrl-msg">
        {(snap.seats ?? []).length === 0
          ? "No seats held: bots play every organization."
          : <>Held by people (bot off): {(snap.seats ?? []).map((s: any) => (
              <span key={s.entity} style={{ marginRight: 12 }}>
                <b>{ctx.roleName(s.entity)}</b>{s.name ? ` (${s.name})` : ""}{" "}
                <button className="btn ghost xs" onClick={() => run("freeSeat", { entity: s.entity })}>Free seat</button>
              </span>))}</>}
      </div>

      <div className="ctrl-cols">
        {/* Column 1: run of show */}
        <section className="glass col">
          <h3>Run of show</h3>
          <div className="ros">
            {snap.rounds.filter((r: any) => Number.isInteger(r.n)).map((r: any) => {
              const cur = r.color === f.color;
              const past = ["BLUE", "GREEN", "YELLOW", "ORANGE", "RED", "AFTER"].indexOf(f.color) > ["BLUE", "GREEN", "YELLOW", "ORANGE", "RED", "AFTER"].indexOf(r.color);
              return (
                <div key={r.n} className={"ros-row" + (cur ? " cur" : past ? " past" : "")}>
                  <span className="ros-dot" style={{ background: SIAT[r.color] }} />
                  <span className="ros-n num">{r.n}</span>
                  <span className="ros-name">{STAGE_META[r.color]?.name ?? r.color}</span>
                  {r.inject && <span className="ros-inj">{injTitle.get(r.inject) ?? r.inject}</span>}
                  <span className="ros-stat">{past ? "✓" : cur ? "now" : ""}</span>
                </div>
              );
            })}
          </div>
          <div className="ctrl-sub2">Extra injects</div>
          <div className="btns">
            {snap.injects.map((inj) => (
              <button key={inj.id} className="btn ghost xs" disabled={snap.injectsFired.includes(inj.id)} title={inj.text} onClick={() => run("inject", { id: inj.id })}>
                {snap.injectsFired.includes(inj.id) ? "✓ " : ""}{inj.title}
              </button>
            ))}
          </div>
          <div className="ctrl-sub2">Resilience & clock</div>
          <div className="btns">
            <button className="btn ghost xs" onClick={() => run("freeze", { hours: 6 })}>Outage 6h</button>
            <button className="btn ghost xs" onClick={() => run("unfreeze")}>Unfreeze</button>
          </div>
          <div className="btns">
            <button className="btn ghost xs" onClick={() => run("step", { hours: 2 })}>Step +2h</button>
            <label className="ctrl-chk">Jump H <input type="number" defaultValue={Math.round(f.hMinus)} id="jumpH" style={{ width: 60 }} /></label>
            <button className="btn ghost xs" onClick={() => run("jump", { H: +(document.getElementById("jumpH") as HTMLInputElement).value })}>Jump</button>
            <button className="btn ghost xs danger" onClick={() => confirm("Reset to pre-game?") && run("reset")}>Reset</button>
          </div>
        </section>

        {/* Column 2: act as role */}
        <RoleConsole snap={snap} run={run} />

        {/* Column 3: EOC board + scores */}
        <div className="col-eoc">
          <EocBoard snap={snap} />
          <section className="glass card">
            <h3>Scores · Puente vs today</h3>
            <div className="kv">
              <span className="k">Shelter needs met (H0)</span><span>{pctN(snap.scores.shelterNeedsMetBeforeLandfall)} <span className="m-today">· today {pctN(snap.today.shelterNeedsMetBeforeLandfall)}</span></span>
              <span className="k">Trucks stranded</span><span>{snap.scores.trucksStranded} <span className="m-today">· today {snap.today.trucksStranded}</span></span>
              <span className="k">Needs claimed and filled</span><span>{pctN(snap.scores.needsFilled)} <span className="m-today">· today {pctN(snap.today.needsFilled)}</span></span>
              <span className="k">Duplicates</span><span>{snap.scores.duplicateDeliveries}</span>
              <span className="k">Needs list</span><span>{f.needsApproved ? "EOC-validated" : "AI estimate (not yet validated)"}</span>
            </div>
            <div className="btns" style={{ marginTop: 8 }}>
              <a className="btn ghost xs" href="/api/game/export.jsonl" download>Events .jsonl</a>
              <a className="btn ghost xs" href="/api/game/scores.csv" download>Scores .csv</a>
              <a className="btn ghost xs" href="/log">Ledger</a>
            </div>
          </section>
        </div>
      </div>

      <NeedsPanel snap={snap} run={run} />

      <section className="glass card">
        <h3>Event log (latest) · {snap.logLen} total</h3>
        <div className="logfeed">
          {snap.log.slice(-14).reverse().map((e) => (
            <div key={e.seq} className="logrow">
              {fmtEvent(e, ctx)} <span className="num" style={{ color: "var(--haze)" }}>{fmtH(e.t - 76)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// Needs panel: posted / claimed / filled counts and the read-only needs table, with
// an "act as G1" Validate / Recommend on each row (REVISION §B Control).
function NeedsPanel({ snap, run }: { snap: any; run: (t: string, p?: any) => void }) {
  const ctx = makeFmtCtx(snap);
  const needs = (snap.needs ?? []);
  const posted = needs.filter((n: any) => n.status !== "awaiting_eoc").length;
  const claimed = needs.filter((n: any) => n.status === "claimed").length;
  const filled = needs.filter((n: any) => n.status === "filled").length;
  const [rec, setRec] = useState<Record<string, string>>({});
  const shown = sortNeedsNewest(needs);  // newest first, every need listed (no cap)
  return (
    <section className="card">
      <h3>Needs · {posted} posted · {claimed} claimed · {filled} filled (act as G1)</h3>
      <div style={{ overflowX: "auto" }}>
        <table className="home-table">
          <thead><tr><th>#</th><th>Shelter (zone)</th><th>Item</th><th>Qty (~ppl)</th><th>Conf.</th><th>Source</th><th>Review</th><th>Status</th><th>Supplier</th><th>Act as G1</th></tr></thead>
          <tbody>
            {shown.map((n: any) => (
              <tr key={n.id}>
                <td>{n.id.replace(/^ND/, "#")}</td>
                <td>{ctx.siteName(n.shelterId)}<span className="muted"> {zoneShort(snap, n.zoneId)}</span></td>
                <td>{ctx.commodityLabel(n.commodity)}</td>
                <td>{needQtyPeople(n)}</td>
                <td>{confidenceLabel(n)}</td>
                <td>{needSourceLabel(n, ctx.roleName)}</td>
                <td>{needReviewLabel(n)}</td>
                <td>{needStatusLabel(n, ctx.roleName)}</td>
                <td>{needSupplierLabel(n, ctx.roleName)}</td>
                <td className="btns" style={{ gap: 4 }}>
                  {(n.review !== "validated") && <button className="btn ghost xs" onClick={() => run("act", { type: "VALIDATE_NEED", actor: "G1", payload: { needId: n.id } })}>Validate</button>}
                  {n.status !== "filled" && (
                    <span className="responder">
                      <select value={rec[n.id] ?? "N1"} onChange={(e) => setRec((d) => ({ ...d, [n.id]: e.target.value }))}>
                        {NGOS.map((g) => <option key={g} value={g}>{ctx.roleName(g)}</option>)}
                      </select>
                      <button className="btn ghost xs" onClick={() => run("act", { type: "RECOMMEND_NEED", actor: "G1", payload: { needId: n.id, to: rec[n.id] ?? "N1" } })}>Recommend</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// EOC Operations Board. Exceptions first; needs unclaimed by zone and needs awaiting
// EOC review replace the pact's "Commitments late" column (REVISION §B).
function EocBoard({ snap }: { snap: any }) {
  const f = snap.frame;
  const ctx = makeFmtCtx(snap);
  const needs = (snap.needs ?? []);
  const uncovered = f.shelters.filter((s: any) => s.coverage < 0.999).sort((a: any, b: any) => a.coverage - b.coverage);
  const covered = f.shelters.length - uncovered.length;

  const requests: string[] = [];
  if (["YELLOW", "ORANGE", "RED", "AFTER"].includes(f.color) && !f.waiversActive) requests.push("Zone-entry waiver awaiting G4");
  if (f.routingOrder && (!f.routingDecision || f.routingDecision === "")) requests.push("SEDENA routing order awaiting G1 ruling");
  for (const r of (snap.requests ?? [])) if (r.status === "open") requests.push(`${r.type.replace("_", " ")} request from ${ctx.roleName(r.from)}`);

  const openIssues = (snap.issues ?? []).filter((i: any) => i.status === "open");
  const exceptions = openIssues.filter((i: any) => i.severity !== "low");
  const lowCount = openIssues.length - exceptions.length;

  const awaiting = needs.filter((n: any) => n.status === "awaiting_eoc");
  const unclaimedByZone = (snap.zones ?? []).map((z: any) => ({ z, k: needs.filter((n: any) => n.zoneId === z.id && n.status === "open").length })).filter((x: any) => x.k > 0);

  return (
    <section className="card">
      <h3>EOC Operations Board</h3>
      <div className="eoc-cols">
        <div>
          <div className="eoc-h">Needs uncovered ({uncovered.length})</div>
          {uncovered.slice(0, 6).map((s: any) => <div key={s.id} className="eoc-item ex">{s.name.replace("Shelter · ", "")} <span className="pill">{pct(s.coverage)}</span></div>)}
          {covered > 0 && <div className="eoc-item eoc-count">{covered} covered ✓</div>}
          {uncovered.length === 0 && <div className="eoc-item">all shelters covered</div>}
        </div>
        <div>
          <div className="eoc-h">Needs unclaimed ({unclaimedByZone.reduce((a: number, x: any) => a + x.k, 0)})</div>
          {unclaimedByZone.map((x: any) => <div key={x.z.id} className="eoc-item ex">{zoneShort(snap, x.z.id)} <span className="pill">{x.k}</span></div>)}
          {unclaimedByZone.length === 0 && <div className="eoc-item eoc-count">all claimed</div>}
        </div>
        <div>
          <div className="eoc-h">Awaiting EOC review ({awaiting.length})</div>
          {awaiting.slice(0, 8).map((n: any) => <div key={n.id} className="eoc-item ex">{n.id.replace(/^ND/, "#")} {ctx.commodityLabel(n.commodity)} · {ctx.roleName(n.source)}</div>)}
          {awaiting.length === 0 && <div className="eoc-item eoc-count">none waiting</div>}
        </div>
        <div>
          <div className="eoc-h">Requests pending ({requests.length})</div>
          {requests.slice(0, 6).map((r, i) => <div key={i} className="eoc-item ex">{r}</div>)}
          {requests.length === 0 && <div className="eoc-item eoc-count">none pending</div>}
        </div>
        <div>
          <div className="eoc-h">Issues open ({openIssues.length})</div>
          {exceptions.slice(0, 6).map((i: any) => <div key={i.id} className="eoc-item ex"><span className={"sev sev-" + i.severity}>{issueLabel(i.type)}</span> {issueText(i, ctx)}</div>)}
          {lowCount > 0 && <div className="eoc-item eoc-count">{lowCount} low-severity</div>}
          {openIssues.length === 0 && <div className="eoc-item eoc-count">none open</div>}
        </div>
      </div>
    </section>
  );
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const pctN = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n * 100)}%`);
