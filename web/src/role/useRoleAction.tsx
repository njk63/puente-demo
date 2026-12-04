// Shared "fire one of my entity's actions" hook for the role module pages. Every
// action goes through playerAct, so the server re-checks the seat + actor and the
// result shows on the map, projector, list, and log at once.
import { useState } from "react";
import { useGame } from "../game/gameStore";

export function useRoleAction() {
  const { playerAct } = useGame();
  const [msg, setMsg] = useState("");
  const fire = async (type: string, payload?: any, label?: string) => {
    if (type === "_goto") { location.href = `/role/${payload.module}`; return; }
    // Bulk action (R55): fire one engine action per id (e.g. "Deliver all" sends one
    // DELIVER_NEED per filled need). The server re-checks the seat on each.
    if (type === "_bulk") {
      let okAll = true, last: any = { ok: true };
      for (const needId of payload.needIds ?? []) { last = await playerAct(payload.action, { needId }); if (!last?.ok) okAll = false; }
      setMsg(okAll ? `✓ ${label ?? payload.action}` : `✗ ${label ?? payload.action}: ${last?.reason ?? "some failed"}`);
      return last;
    }
    const r = await playerAct(type, payload);
    setMsg(r.ok ? `✓ ${label ?? type}` : `✗ ${label ?? type}: ${r.reason ?? "rejected"}`);
    return r;
  };
  // Let callers set a summary line directly (e.g. bulk "Filled 4 of 9" messages).
  const say = (m: string) => setMsg(m);
  const banner = msg ? <div className={"home-msg " + (msg.startsWith("✓") ? "ok" : "bad")}>{msg}</div> : null;
  return { fire, banner, say };
}
