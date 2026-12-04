import { useState } from "react";
import { entityById } from "@one-list/shared";
import { useStore } from "../store";
import { sitesOnce } from "../api";
import { BridgeLogo } from "./BridgeLogo";

// Floating top controls (DESIGN Explore mockup): wordmark + search pill + mode
// segment top-left; access tier top-right. The segment reads Explore / Scenario /
// Review ("action" stays the internal mode id so the engine is untouched).
export function Topbar() {
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);
  const tier = useStore((s) => s.tier);
  const setTier = useStore((s) => s.setTier);
  const select = useStore((s) => s.select);
  const meta = useStore((s) => s.meta)!;
  const [q, setQ] = useState("");

  // A way back to where you came from. A seated player (seat saved in sessionStorage,
  // the same key gameStore uses) returns to their role console; otherwise the map
  // offers the facilitator's Control page. Without this, "Map" from a role page or
  // Control was a one-way trip.
  const seat = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("puente.seat") : null;
  const seatName = seat ? (entityById(seat)?.name ?? seat) : null;

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim().toLowerCase();
    if (!term) return;
    const country = meta.countries.find((c) => c.name.toLowerCase().includes(term) || c.code.toLowerCase() === term);
    if (country) { select({ type: "country", code: country.code }); return; }
    const sites = await sitesOnce();
    const hit = sites.features.find((f) => {
      const p = f.properties as any;
      return String(p.id).toLowerCase() === term || String(p.name).toLowerCase().includes(term) || String(p.owner).toLowerCase().includes(term);
    });
    if (hit) select({ type: "site", id: (hit.properties as any).id });
  }

  return (
    <>
      <div className="ex-top">
        <div className="pillbox ex-brand"><BridgeLogo size={24} /><span>Puente</span></div>
        <form className="pillbox ex-search" onSubmit={search}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input type="search" placeholder="Search a place, organization, or site" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <div className="pillbox ex-seg" title="Explore · Scenario (run Delta-26) · Review (replay)">
          <button className={mode === "explore" ? "on" : ""} onClick={() => setMode("explore")}>Explore</button>
          <button className={mode === "action" ? "on" : ""} onClick={() => setMode("action")}>Scenario</button>
          <button className={mode === "review" ? "on" : ""} onClick={() => setMode("review")}>Review</button>
        </div>
      </div>
      <div className="pillbox ex-seg ex-tier" title="Access tier — hides or reveals Member/EOC fields and layers">
        {([["PUBLIC", "Public"], ["MEMBER", "Member"], ["EOC", "EOC"]] as const).map(([t, label]) => (
          <button key={t} className={tier === t ? "on" : ""} onClick={() => setTier(t)}>{label}</button>
        ))}
      </div>
      <div className="ex-links">
        {seatName
          ? <a className="pillbox" href="/role">← {seatName}</a>
          : <a className="pillbox" href="/control">Control</a>}
        <a className="pillbox" href="/about">About</a>
        <a className="pillbox" href="/admin">Admin</a>
      </div>
    </>
  );
}
