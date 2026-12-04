import { useEffect, useState } from "react";
import { useStore } from "../store";
import { LAYER_GROUPS, KIND_LABEL } from "../colors";
import { sitesOnce } from "../api";

const RANK = { PUBLIC: 0, MEMBER: 1, EOC: 2 } as const;
// Member-tier sub-kinds (§6.0): only NGO warehouse pallet-space. Stores, DCs, and
// plants are Public — only storm-season stock ranges and supply routes are Member.
const MEMBER_KINDS = new Set(["warehouse"]);
// Visible swatches on the light theme (R46): no near-white dots.
const SWATCH: Record<string, string> = { Hazard: "#64748B", Government: "#475569", NGOs: "#0E9FB8", Companies: "#D6368E", Coordination: "#8B5CF6" };
const TOG_CLASS: Record<string, string> = { Government: "gov", NGOs: "", Companies: "co", Coordination: "" };

// Layer rail (DESIGN Explore mockup): one pill per owner group with a round
// swatch and a count; a group opens to its sub-layers. Toggling the group or any
// of its sub-rows flips the whole owner layer (the engine toggles by owner).
export function LayerPanel() {
  const meta = useStore((s) => s.meta)!;
  const layerOn = useStore((s) => s.layerOn);
  const toggleLayer = useStore((s) => s.toggleLayer);
  const tier = useStore((s) => s.tier);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [brand, setBrand] = useState<{ hd: number; wm: number }>({ hd: 0, wm: 0 });
  const [open, setOpen] = useState<string>("layer-companies");
  const myRank = RANK[tier];
  const layerMeta = new Map(meta.layers.map((l) => [l.id, l]));

  useEffect(() => {
    sitesOnce().then((fc) => {
      const c: Record<string, number> = {}; let hd = 0, wm = 0;
      for (const f of fc.features) {
        const p = f.properties as any; const k = p.kind; if (k) c[k] = (c[k] ?? 0) + 1;
        if (k === "store") { if (/home\s*depot/i.test(p.owner)) hd++; else if (/walmart/i.test(p.owner)) wm++; }
      }
      setCounts(c); setBrand({ hd, wm });
    }).catch(() => {});
  }, []);

  // Companies group splits stores by brand (layer catalog); all rows Public.
  const companySubs = (on: boolean) => (
    <>
      <div className="sub" onClick={() => toggleLayer("layer-companies")}><span className={"tog" + (on ? " on co" : "")} />Home Depot Mexico stores<span className="sub-warn">incomplete</span><span className="n num">{brand.hd.toLocaleString()}</span></div>
      <div className="sub" onClick={() => toggleLayer("layer-companies")}><span className={"tog" + (on ? " on co" : "")} />Walmart banners stores<span className="n num">{brand.wm.toLocaleString()}</span></div>
      <div className="sub" onClick={() => toggleLayer("layer-companies")}><span className={"tog" + (on ? " on co" : "")} />Distribution centers<span className="n num">{(counts["dc"] ?? 0).toLocaleString()}</span></div>
      <div className="sub" onClick={() => toggleLayer("layer-companies")}><span className={"tog" + (on ? " on co" : "")} />Plants<span className="n num">{(counts["plant"] ?? 0).toLocaleString()}</span></div>
    </>
  );

  return (
    <div className="rail">
      {LAYER_GROUPS.map((g) => {
        const lm = layerMeta.get(g.id);
        const needRank = lm ? (RANK[lm.owner_tier as keyof typeof RANK] ?? 0) : 0;
        const locked = myRank < needRank;
        const on = !!layerOn[g.id] && !locked;
        const isOpen = open === g.id;
        const groupCount = g.kinds.reduce((s, k) => s + (counts[k] ?? 0), 0);
        const descriptor = g.id === "layer-hazard" ? "5 past storms" : g.id === "layer-coordination" ? "tiers, regional bodies" : `${groupCount.toLocaleString()} sites`;
        if (!isOpen) {
          return (
            <div key={g.id} className={"pillbox grp" + (on ? "" : " off")} title={lm?.contents} onClick={() => setOpen(g.id)}>
              <span className="sw" style={{ background: SWATCH[g.group] }} />
              {g.group}
              <span className="cnt">{locked ? <span className="lock">members only</span> : descriptor}</span>
            </div>
          );
        }
        return (
          <div key={g.id} className="glass open">
            <div className="head" onClick={() => setOpen("")}>
              <span className="sw" style={{ background: SWATCH[g.group] }} />{g.group}
            </div>
            {g.kinds.length === 0 && <div className="sub"><span className={"tog" + (on ? " on" : "")} onClick={() => !locked && toggleLayer(g.id)} />Readiness tiers & regional bodies</div>}
            {g.id === "layer-companies" ? companySubs(on) : g.kinds.map((k) => {
              const memberLock = MEMBER_KINDS.has(k) && myRank < 1;
              return (
                <div key={k} className="sub" onClick={() => !locked && !memberLock && toggleLayer(g.id)}>
                  <span className={"tog" + (on && !memberLock ? " on " + TOG_CLASS[g.group] : "")} />
                  {KIND_LABEL[k] ?? k}
                  {memberLock ? <span className="sublock">Member</span> : <span className="n num">{(counts[k] ?? 0).toLocaleString()}</span>}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
