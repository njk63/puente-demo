// Shared presentational pieces for the restyle (docs/DESIGN.md step 2): the stage
// block, stage timeline, ticker, impact legend, and verification badge. All read
// the design tokens; used by the projector and Explore's scenario bar so the two
// states share one visual language. No engine logic here.
import { fmtH } from "../format";

// SIAT-CT stages: name, token color, and the one-line advisory job (REVISION §C).
export const STAGE_META: Record<string, { name: string; token: string; meaning: string }> = {
  BLUE:   { name: "Blue",   token: "--stage-blue",   meaning: "Get ready. Confirm locations." },
  GREEN:  { name: "Green",  token: "--stage-green",  meaning: "Stage goods outside the zone. Claim needs." },
  YELLOW: { name: "Yellow", token: "--stage-yellow", meaning: "Into NGO warehouses. Waivers issued." },
  ORANGE: { name: "Orange", token: "--stage-orange", meaning: "Finish shelter deliveries. Hold the rest outside." },
  RED:    { name: "Red",    token: "--stage-red",    meaning: "Hold. Everyone shelters." },
  AFTER:  { name: "After",  token: "--stage-after",  meaning: "Water, food, power, then debris." },
};
export const stageVar = (c: string) => `var(${STAGE_META[c]?.token ?? "--stage-after"})`;
export const onStage = (c: string) => (c === "YELLOW" ? "var(--stage-ink-on-yellow)" : "#fff");

// Fictional clock: landfall (H0) is Day 4, 10:00; the scenario starts H-76.
export function dayTime(hMinus: number): string {
  const t = Math.round(hMinus) + 76 + 6;
  const d = Math.floor(((t % (24 * 7)) + 24 * 7) % (24 * 7) / 24) + 1;
  return `Day ${d}, ${String(((t % 24) + 24) % 24).padStart(2, "0")}:00`;
}

// Hero stage block: color chip (name + job) joined to a glass clock (hours to
// landfall, category). Used as the projector hero and Explore's top-left. Player
// views show no "Round n of 4" — the game scoring lives in Control (REVISION §B).
export function StageBlock({ color, hMinus, category }: {
  color: string; hMinus: number; category: number;
}) {
  const m = STAGE_META[color] ?? STAGE_META.AFTER;
  const h = Math.round(hMinus);
  const landed = h >= 0;
  return (
    <div className="stage">
      <div className="chip" style={{ background: stageVar(color), color: onStage(color) }}>
        <div className="name">{m.name}</div>
        <div className="meaning">{m.meaning}</div>
      </div>
      <div className="clock">
        <div className="big num">{landed ? h : Math.abs(h)}<small>{landed ? "h after landfall" : "h to landfall"}</small></div>
        <div className="sub"><b>Category {category}</b> · {dayTime(hMinus)}</div>
      </div>
    </div>
  );
}

// The SIAT-CT colors as the time axis (Windy-style scrubber). nowH is the live
// game time; segments left of it are past, the current one is boxed, a playhead
// bubble shows the whole-hour H-minus and fictional clock.
const STAGES: [string, number, number, string][] = [
  ["Blue", -76, -70, "--stage-blue"], ["Green", -70, -40, "--stage-green"],
  ["Yellow", -40, -20, "--stage-yellow"], ["Orange", -20, -8, "--stage-orange"],
  ["Red", -8, 0, "--stage-red"], ["After", 0, 48, "--stage-after"],
];
const H0 = -76, H1 = 48;
const pct = (h: number) => Math.max(0, Math.min(100, (h - H0) / (H1 - H0) * 100));

export function StageTimeline({ nowH, playing, onToggle }: { nowH: number; playing?: boolean; onToggle?: () => void }) {
  return (
    <div className="timeline">
      {onToggle && <button className="play" onClick={onToggle} aria-label={playing ? "Pause" : "Play"}>{playing ? "❚❚" : "►"}</button>}
      <div className="bar">
        {STAGES.map(([n, a, b, v]) => {
          const cls = b <= nowH ? "past" : a <= nowH && nowH < b ? "now" : "";
          return <div key={n} className={"seg " + cls} style={{ width: (pct(b) - pct(a)) + "%", background: `var(${v})`, color: n === "Yellow" ? "var(--stage-ink-on-yellow)" : undefined }}>{b - a >= 12 ? n : ""}</div>;
        })}
        <div className="ph" style={{ left: pct(nowH) + "%" }}>
          <div className="bubble num">{fmtH(nowH)}, {dayTime(nowH)}</div>
        </div>
        <div className="ticks num">
          {[-72, -48, -24, 0, 24, 48].map((h) => (
            <span key={h} style={{ left: pct(h) + "%" }}>{h === 0 ? "Landfall" : h > 0 ? "H+" + h : "H" + h}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

// Plain-language crawl along the bottom.
export function Ticker({ lines }: { lines: string[] }) {
  const content = lines.length ? lines : ["No activity yet."];
  return (
    <div className="ticker"><div className="crawl">{[...content, ...content].map((l, i) => <span key={i}>{l}</span>)}</div></div>
  );
}

// AI impact ramp + storm keys (projector legend).
export function ImpactLegend() {
  return (
    <div className="glass legend">
      <div><span className="ai-word">AI layer</span> expected impact, by municipality</div>
      <div className="ramp"><i style={{ background: "var(--impact-1)" }} /><i style={{ background: "var(--impact-2)" }} /><i style={{ background: "var(--impact-3)" }} /><i style={{ background: "var(--impact-4)" }} /></div>
      <div className="ramp-l"><span>Low</span><span>Moderate</span><span>High</span><span>Severe</span></div>
      <div className="keys">
        <span className="key"><span className="sw" style={{ background: "var(--cone-fill)", border: "1px solid var(--cone-edge)" }} />Path</span>
        <span className="key"><span className="sw" style={{ background: "var(--stage-orange)" }} />Coast alert</span>
        <span className="key"><span className="sw" style={{ background: "var(--ngo)", borderRadius: "50%", width: 12 }} />NGO</span>
        <span className="key"><span className="sw" style={{ background: "var(--company)", borderRadius: "50%", width: 12 }} />Company</span>
      </div>
    </div>
  );
}

// Verification badge pill in one vocabulary, colored by level.
const BADGE_CLASS: Record<string, string> = {
  Confirmed: "b-ok", Validated: "b-ok", Disputed: "b-bad",
  Estimated: "b-warn", Reported: "b-warn", "AI estimate": "b-ai",
};
export function VerifBadge({ level }: { level: string }) {
  return <span className={"vbadge " + (BADGE_CLASS[level] ?? "b-warn")}>{level}</span>;
}
