// /join (MERGE-PLAN "Joining"): pick a role, then an entity (taken ones grayed),
// optional first name, and land on that entity's role page. No accounts. The server
// ties this browser to the entity; its actions may only change that entity's data.
// Big Screen opens the projector instead of taking a seat.
import { useEffect, useState } from "react";
import { ROLE_GROUPS, entityById, type GroupDef } from "@one-list/shared";
import { useGame } from "../game/gameStore";

export function Join() {
  const { snap, connect, connected, join, seat } = useGame();
  const [group, setGroup] = useState<GroupDef | null>(null);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { connect(); }, [connect]);

  // Already seated? Offer to continue to the role page.
  useEffect(() => { if (seat) { /* stay on join until the user picks again */ } }, [seat]);

  const taken = new Set((snap?.seats ?? []).map((s) => s.entity));
  const takenName = (id: string) => (snap?.seats ?? []).find((s) => s.entity === id)?.name;

  const pickEntity = async (id: string) => {
    if (taken.has(id)) return;
    const r = await join(id, name);
    if (r.ok) { location.href = "/role"; }
    else setMsg(r.reason ?? "could not join");
  };

  return (
    <div className="join-page">
      <div className="join-head">
        <div className="join-wm">Puente</div>
      </div>

      {seat && (
        <div className="join-resume">You are seated as <b>{entityById(seat)?.name ?? seat}</b>. <a href="/role">Go to your role page →</a></div>
      )}

      {!seat && /newrun=1/.test(location.search) && <div className="join-resume">A new run started. Pick your role again.</div>}
      {!seat && /freed=1/.test(location.search) && <div className="join-resume">The facilitator freed your seat. Pick a role to rejoin.</div>}
      {!group && (
        <>
          <h1>Pick your role</h1>
          <div className="join-grid">
            {ROLE_GROUPS.map((g) => (
              <button key={g.group} className="join-card"
                onClick={() => g.group === "big_screen" ? (location.href = "/projector") : setGroup(g)}>
                <div className="jc-label">{g.label}</div>
                <div className="jc-sub">{g.group === "big_screen" ? "The projector and the shared map (presenter)" : `${g.entities.length} ${g.entities.length === 1 ? "organization" : "organizations"}`}</div>
              </button>
            ))}
          </div>
        </>
      )}

      {group && (
        <>
          <p className="join-back"><button className="btn ghost" onClick={() => setGroup(null)}>← Roles</button></p>
          <h1>{group.label}: pick an organization</h1>
          <label className="join-name">Your first name (optional)
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ana" />
          </label>
          <div className="join-grid">
            {group.entities.map((e) => (
              <button key={e.id} className={"join-card" + (taken.has(e.id) ? " taken" : "")} disabled={taken.has(e.id)}
                onClick={() => pickEntity(e.id)}>
                <div className="jc-label">{e.name}</div>
                <div className="jc-sub">{e.blurb}</div>
                {taken.has(e.id) && <div className="jc-taken">Taken{takenName(e.id) ? ` · ${takenName(e.id)}` : ""}</div>}
              </button>
            ))}
          </div>
        </>
      )}

      {msg && <div className="join-msg">{msg}</div>}
      {!connected && <div className="join-msg">Connecting…</div>}
    </div>
  );
}
