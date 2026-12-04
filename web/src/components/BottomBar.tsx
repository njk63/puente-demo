import { useEffect, useState } from "react";
import buffer from "@turf/buffer";
import { useStore, type ColorBy } from "../store";
import { ramp } from "../colors";
import { tracksOnce } from "../api";

const TRACK_BUFFER_KM = 150; // Q1 storm-corridor width
const COLORBY: { id: ColorBy; label: string; member?: boolean }[] = [
  { id: "none", label: "None" },
  { id: "population", label: "Population" },
  { id: "risk", label: "Vulnerability" },
  { id: "tier", label: "Readiness tier", member: true },
  { id: "early_action", label: "Early-action money", member: true },
];

// Explore bottom bar (DESIGN mockup): "Shade areas by" + its legend steps (left),
// past storms as pills that draw a 150 km corridor + area summary (centre), and
// "Run a scenario · Start" (right). In Scenario mode this space becomes the stage
// timeline instead (handled in Explore).
export function BottomBar() {
  const colorBy = useStore((s) => s.colorBy);
  const setColorBy = useStore((s) => s.setColorBy);
  const tier = useStore((s) => s.tier);
  const setMode = useStore((s) => s.setMode);
  const setSummaryPolygon = useStore((s) => s.setSummaryPolygon);
  // Which storm is active is derived from the shared summary label, so the pill
  // stays in sync when the corridor is cleared elsewhere (× close, Escape). (R41)
  const summaryLabel = useStore((s) => s.summaryLabel);
  const [tracks, setTracks] = useState<{ name: string; year: number; feat: any }[]>([]);

  useEffect(() => {
    tracksOnce().then((fc) => setTracks(fc.features.map((f) => ({ name: (f.properties as any).name, year: (f.properties as any).year, feat: f }))))
      .catch(() => setTracks([]));
  }, []);

  const stormLabel = (t: { name: string; year: number }) => `${titleCase(t.name)} ${t.year} corridor`;
  const pickStorm = (t: { name: string; year: number; feat: any }) => {
    if (!t.feat) return;
    // Re-clicking the selected storm turns it off: remove the corridor and close
    // the summary sheet (setSummaryPolygon(null) also clears the selection). (R41)
    if (summaryLabel === stormLabel(t)) { setSummaryPolygon(null); return; }
    const buffered = buffer(t.feat, TRACK_BUFFER_KM, { units: "kilometers" }) as any;
    if (buffered?.geometry) setSummaryPolygon(buffered.geometry, stormLabel(t));
  };
  const canMember = tier !== "PUBLIC";

  return (
    <div className="ex-bottom">
      <div className="glass colorby2">
        <div className="cbnote">No scenario running. Shelter and warehouse figures are a planning baseline.</div>
        <div className="t">Shade areas by</div>
        <div className="opts">
          {COLORBY.map((c) => (
            <button key={c.id} className={"opt" + (colorBy === c.id ? " on" : "")} disabled={c.member && !canMember}
              title={c.member && !canMember ? "Member tier" : ""} onClick={() => setColorBy(c.id)}>{c.label}</button>
          ))}
        </div>
        {colorBy !== "none" && (
          <div className="scale-row">
            <div className="scale">{[0.25, 0.5, 0.75].map((s) => <i key={s} style={{ background: ramp(s) }} />)}</div>
          </div>
        )}
        {colorBy === "risk" && <div className="cbnote">Vulnerability is country level (INFORM). Municipalities are n/a.</div>}
      </div>

      <div className="glass storms">
        <span className="t">Past storms</span>
        {(tracks.length ? tracks : FALLBACK).map((t) => (
          <button key={t.name + t.year} className={"storm" + (summaryLabel === stormLabel(t) ? " on" : "")} onClick={() => pickStorm(t)}>{titleCase(t.name)} {t.year}</button>
        ))}
      </div>

      <div className="glass start">
        <div className="txt"><b>Run a scenario</b>Hurricane Delta-26, Guerrero</div>
        <button className="go" onClick={() => setMode("action")}>Start</button>
      </div>
    </div>
  );
}

const FALLBACK = [{ name: "OTIS", year: 2023, feat: null }, { name: "JULIA", year: 2022, feat: null }];
function titleCase(s: string) { return s.charAt(0) + s.slice(1).toLowerCase(); }
