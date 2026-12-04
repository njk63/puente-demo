import { useEffect, useState } from "react";
import { useGame } from "../game/gameStore";
import { levelForEvent, VERIF_CLASS } from "../verification";
import { fmtH, makeFmtCtx, fmtEvent, eventKind } from "../format";

// Append-only event ledger (§8.5b): time, actor, action, detail, verification —
// one badge vocabulary (see verification.ts), shared with The List and popups.
export function Log() {
  const { snap, connect } = useGame();
  const [filter, setFilter] = useState("");
  useEffect(() => { connect(); }, [connect]);
  if (!snap) return <div className="page"><p><a href="/control">← Control</a></p><h1>Ledger</h1><p>Connecting…</p></div>;
  const ctx = makeFmtCtx(snap);
  const rows = snap.log.filter((e) => !filter || e.actor.includes(filter) || e.type.includes(filter.toUpperCase())).slice().reverse();
  return (
    <div className="page">
      <p><a href="/control">← Control</a> · <a href="/">Map</a></p>
      <h1>Ledger <span className="pill">{snap.logLen} events · {snap.runId}</span></h1>
      <p>Append-only; a correction is a new entry that supersedes the old one. Verification per §8.5b.
        <input placeholder="filter actor/type…" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginLeft: 10 }} /></p>
      <table>
        <thead><tr><th>#</th><th>Game&nbsp;H</th><th>Actor</th><th>Action</th><th>Detail</th><th>Verification</th></tr></thead>
        <tbody>
          {rows.map((e) => {
            const level = levelForEvent(e);
            return (
              <tr key={e.seq}>
                <td>{e.seq}</td>
                <td className="tabular">{fmtH(e.t - 76)}</td>
                <td>{ctx.roleName(e.actor)}</td>
                <td>{eventKind(e.type)}</td>
                <td style={{ color: "var(--muted)" }}>{fmtEvent(e, ctx)}</td>
                <td className={VERIF_CLASS[level]}>{level}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
