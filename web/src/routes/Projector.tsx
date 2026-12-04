import { useEffect, useState } from "react";
import { useGame } from "../game/gameStore";
import { ProjectorMap } from "../map/ProjectorMap";
import { levelForEvent } from "../verification";
import { fmtH, fmtEvent, makeFmtCtx, eventKind } from "../format";
import { StageBlock, StageTimeline, Ticker, ImpactLegend, VerifBadge, stageVar } from "../components/design";
import { BridgeLogo } from "../components/BridgeLogo";

const pct = (n: number) => `${Math.round(n * 100)}%`;
// Overlay zoom: 0.75 of the window's fit against the 1920×1080 design canvas.
const overlayScale = () => 0.75 * Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
const LAYERS = { gov: true, ngo: true, companies: true, forecast: true, impact: true };
const LIST_TYPES = ["NEED_POSTED", "NEED_CLAIMED", "NEED_FILLED", "DISPATCH", "ARRIVED"];

// Projector: full-bleed map; stage block hero top-left; brand + live counts + The
// list on the right; an alert banner lower-third; impact legend; stage timeline +
// ticker along the bottom. Driven by the live Control game. Reads like a platform —
// no rounds, no scores, no "today" (those live in Control for the debrief).
export function Projector() {
  const { snap, connect } = useGame();
  useEffect(() => { connect(); document.body.classList.add("projector"); return () => document.body.classList.remove("projector"); }, [connect]);
  // Scale every overlay to the window so the panels never swallow the map. The
  // map stays full-bleed; only the floating overlays zoom by --pz (styles.css).
  const [projZoom, setProjZoom] = useState(() => overlayScale());
  useEffect(() => {
    const onResize = () => setProjZoom(overlayScale());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  if (!snap) return <div className="proj proj-connecting"><div className="ex-wm">Puente</div><p>Connecting…</p></div>;
  const f = snap.frame;
  const ctx = makeFmtCtx(snap);
  const activeInject = snap.injectsFired.length ? snap.injects.find((i: any) => i.id === snap.injectsFired[snap.injectsFired.length - 1]) : null;
  const listRows = snap.log.filter((e) => LIST_TYPES.includes(e.type)).slice(-2).reverse();
  const tickerLines = snap.log.slice(-8).reverse().map((e) => fmtEvent(e, ctx));
  const open = Math.max(0, (f.needsPosted ?? 0) - (f.needsClaimed ?? 0) - (f.needsFilled ?? 0));

  return (
    <div className="proj" style={{ ["--pz" as any]: projZoom }}>
      <ProjectorMap frame={f} layers={LAYERS} issues={snap.issues} />

      <div className="proj-stage"><StageBlock color={f.color} hMinus={f.hMinus} category={f.category} /></div>
      <div className="proj-brand glass">
        <BridgeLogo size={40} />
        <div>
          <div className="wordmark">Puente</div>
          <div className="tag">one shared map for every hurricane response</div>
        </div>
      </div>
      {snap.clock.frozen && <div className="proj-frozen">Platform frozen · network down</div>}

      <div className="proj-rail">
        <div className="glass proj-scores">
          <Score v={`${f.needsFilled ?? 0}/${f.needsPosted ?? 0}`} label="needs filled" />
          <Score v={String(open)} label="needs open" />
          <Score v={pct(f.coverage ?? 0)} label="of shelter supplies delivered" />
        </div>
        <div className="glass proj-list">
          <h2>The list, latest</h2>
          {listRows.length === 0 && <div className="row">No activity logged yet.</div>}
          {listRows.map((e) => (
            <div key={e.seq} className="row">
              <span className="sentence">{fmtEvent(e, ctx)}</span>
              <div className="meta"><VerifBadge level={levelForEvent(e)} /><span className="num">{fmtH(e.t - 76)}</span><span>{eventKind(e.type)}</span></div>
            </div>
          ))}
        </div>
        <div className="proj-legend"><ImpactLegend /></div>
      </div>

      {activeInject && (
        <div className="glass proj-inject" style={{ ["--edge" as any]: stageVar(f.color) }}>
          <div className="title">{activeInject.title}</div>
          <div className="effect">{activeInject.text}</div>
        </div>
      )}

      <div className="proj-timeline"><StageTimeline nowH={f.hMinus} /></div>
      <Ticker lines={tickerLines} />
    </div>
  );
}

function Score({ v, label }: { v: string; label: string }) {
  return (
    <div className="score">
      <div className="v num">{v}</div>
      <div className="l">{label}</div>
    </div>
  );
}
