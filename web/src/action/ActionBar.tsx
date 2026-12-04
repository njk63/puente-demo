import { useStore } from "../store";
import { StageTimeline } from "../components/design";

const pct = (n: number) => `${Math.round(n * 100)}%`;
// Live-style event titles (no "Inject:" label) for the latest event chip.
const injTitle: Record<string, string> = {
  INJ1: "Category 4, landfall 12 h earlier", INJ2: "Highway 95D closed; shelters over capacity",
  INJ3: "New La Sabana water need; prices rising", INJ4: "Cell network down; SEDENA routing order",
};

// Scenario bottom bar: the stage timeline, a compact live-counts strip, and the
// AI-layer toggle. No "today" on this player view (REVISION §B). Renders only in a
// scenario.
export function ActionBar() {
  const mode = useStore((s) => s.mode);
  const tl = useStore((s) => s.timeline);
  const i = useStore((s) => s.frameIdx);
  const playing = useStore((s) => s.playing);
  const setFrame = useStore((s) => s.setFrame);
  const togglePlay = useStore((s) => s.togglePlay);
  const aiLayerOn = useStore((s) => s.aiLayerOn);
  const toggleAiLayer = useStore((s) => s.toggleAiLayer);
  if (mode === "explore" || !tl) return null;
  const f = tl.frames[i];
  const latestInject = f.injectsFired[f.injectsFired.length - 1];

  return (
    <div className="ex-bottom scenario">
      <div className="glass ex-timeline">
        <StageTimeline nowH={f.hMinus} playing={playing} onToggle={togglePlay} />
        <input className="scrub2" type="range" min={0} max={tl.frames.length - 1} value={i} onChange={(e) => setFrame(+e.target.value)} />
        <div className="sc-row">
          <Metric label="Shelter needs met now" value={pct(f.coverage)} />
          <Metric label="Needs filled" value={`${f.needsFilled}/${f.needsPosted}`} />
          <Metric label="Trucks stranded" value={String(f.strandedSoFar)} />
          <Metric label="Duplicates" value={String(f.duplicatesSoFar)} />
          <label className="ai-toggle2" title="Toggle the AI needs layer">
            <input type="checkbox" checked={aiLayerOn} onChange={toggleAiLayer} /> <span className="ai-word">AI layer</span>
          </label>
          <span className="sc-note">{f.needsApproved ? "AI needs estimate: validated by the EOC" : "AI needs estimate: not yet validated"}</span>
          {latestInject && <span className="sc-inject">{injTitle[latestInject] ?? latestInject}</span>}
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, today }: { label: string; value: string; today?: string }) {
  return (
    <div className="sc-metric">
      <div className="v num">{value}</div>
      <div className="l">{label}{today ? <span className="t"> · {today}</span> : null}</div>
    </div>
  );
}
