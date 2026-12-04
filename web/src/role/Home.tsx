// Home ("Now") for a role (MERGE-PLAN Role Page Pattern 3–10): the alert band, what
// changed since you last looked, what needs your action (with one engine action per
// row), four KPIs, one role-specific table, a map link, live-from-partners, and the
// next hours. One component for every role; all content is pulled from the live snap
// filtered to this entity. Buttons fire the entity's own actions via playerAct.
import { useState } from "react";
import { entityById } from "@one-list/shared";
import { useGame } from "../game/gameStore";
import { makeFmtCtx, fmtEvent } from "../format";
import { STAGE_META, VerifBadge } from "../components/design";
import { levelForEvent } from "../verification";
import { useT } from "../i18n";
import { actionItems, kpis, roleTable, sinceDigest, partnersRich, nextHours, sheltersShort, nextColorEta, stageCapacity, type RowAction } from "./data";
import { ActionRows } from "./ActionRows";
import { resultLine } from "./useRoleAction";
import { RoleMiniMap } from "./RoleMiniMap";

const SIAT: Record<string, string> = { BLUE: "#1D4ED8", GREEN: "#15803D", YELLOW: "#FACC15", ORANGE: "#C2410C", RED: "#B91C1C", AFTER: "#475569" };
const onStage = (c: string) => (c === "YELLOW" ? "#1B1D20" : "#fff");

export function Home({ seat }: { seat: string }) {
  const { snap, playerAct, since } = useGame();
  const { t } = useT();
  const ent = entityById(seat);
  const group = ent?.group ?? "ngo";
  const [msg, setMsg] = useState("");
  const f = snap?.frame;
  const ctx = snap ? makeFmtCtx(snap) : null;

  const items = snap ? actionItems(snap, seat) : [];
  const kpiRow = snap ? kpis(snap, seat) : [];
  const digest = snap && ctx ? sinceDigest(snap, seat, (e) => fmtEvent(e, ctx), since) : [];
  const live = snap && ctx ? partnersRich(snap, seat, (e) => fmtEvent(e, ctx), (e) => levelForEvent(e), (a) => ctx.roleName(a)) : [];
  const ladder = snap ? nextHours(snap, seat) : { now: [], nextColorSets: [] };
  const useShelterTable = group === "government" || group === "ngo";
  const shelters = snap && useShelterTable ? sheltersShort(snap, seat, group === "ngo") : [];
  const genTable = snap && !useShelterTable ? roleTable(snap, seat) : { title: "", head: [], rows: [] };
  const nextC = snap ? nextColorEta(snap) : null;
  const cap = snap ? stageCapacity(snap, seat) : null;

  const fire = async (a: RowAction) => {
    if (a.type === "_goto") { location.href = `/role/${a.payload.module}`; return; }
    const r = await playerAct(a.type, a.payload);
    setMsg(resultLine(r, a.label));
  };

  const colorControls = seat === "G1" && f && f.color !== "AFTER" ? (
    <div className="home-colorctl">
      {f.held
        ? <button className="btn ab-btn" onClick={() => fire({ label: "Release hold", type: "RELEASE_HOLD" })}>{t("Release hold")}</button>
        : <button className="btn ab-btn" onClick={() => fire({ label: "Hold color", type: "HOLD_COLOR" })}>{t("Hold at")} {t(STAGE_META[f.color]?.name ?? f.color)}</button>}
      <button className="btn ab-btn" onClick={() => fire({ label: "Advance early", type: "OVERRIDE_COLOR", payload: { color: nextOf(f.color) } })}>{t("Advance early")}</button>
    </div>
  ) : null;

  return (
    <>
      {/* 3 · Alert band (full width) */}
      {f && (
        <div className="alert-band" style={{ background: SIAT[f.color], color: onStage(f.color) }}>
          <div className="ab-top"><span className="ab-name">{t(STAGE_META[f.color]?.name ?? f.color)}</span>
            <span className="ab-meta">{f.category ? `${t("Category")} ${f.category}` : "—"} · {landfallWords(f.hMinus, t)}{f.held ? ` · ${t("held")}` : ""}</span></div>
          <div className="ab-job">{t(STAGE_META[f.color]?.meaning ?? "")}</div>
          <div className="ab-auto">{seat === "G1" && f.color !== "AFTER" ? t("Issued automatically from the official forecast. You can hold it, advance it, or step it down.") : t("Issued from the official forecast.")}{nextC ? <> · <span style={{ whiteSpace: "nowrap" }}>{t(nextC.color)} {t("in about")} {nextC.inH} h</span></> : ""}</div>
          {colorControls}
        </div>
      )}

      <h1 className="rs-h1">{ent?.name ?? seat}</h1>
      {cap && <p className="rs-note" style={{ marginTop: -4 }}>{cap.noun === "trucks" ? "Trucks" : "Claims"} left this stage: <b>{cap.remaining} of {cap.cap}</b></p>}
      {msg && <div className={"home-msg " + (msg.startsWith("✓") ? "ok" : msg.startsWith("⏳") ? "wait" : "bad")}>{msg}</div>}

      <div className="home-cols">
        <div className="home-main">
          {/* 4 · Since you last looked */}
          <section className="rs-card">
            <h2>{t("Since you last looked")}</h2>
            {digest.length === 0 && <p className="rs-note">{t("Nothing new since your last visit.")}</p>}
            <ul className="home-list">
              {digest.map((d, i) => <li key={i}><a href={`/role/${d.module === "home" ? "" : d.module}`}>{d.text}</a></li>)}
            </ul>
          </section>

          {/* 5 · Needs your action */}
          <section className="rs-card" id="needs-your-action">
            <h2>{t("Needs your action")} <span className="rs-count">{items.length}</span></h2>
            <ActionRows items={items} />
          </section>

          {/* 6 · KPIs */}
          <section className="rs-card">
            <div className="home-kpis">
              {kpiRow.map((k, i) => (
                <div key={i} className="home-kpi">
                  <div className="hk-v num">{k.value}</div>
                  <div className="hk-l">{t(k.label)}</div>
                  {k.today != null && <div className="hk-t">{t("Today:")} {k.today}</div>}
                </div>
              ))}
            </div>
          </section>

          {/* 7 · Shelters still short (coverage bar + "Short of") OR the generic role table */}
          {useShelterTable ? (
            <section className="rs-card">
              <h2>{group === "ngo" ? t("Incoming deliveries and your shelters") : t("Shelters still short")}</h2>
              {shelters.length === 0 ? <p className="rs-note">{t("All shelters are covered.")}</p> : (
                <table className="home-table shelters-table">
                  <thead><tr><th>{t("Shelter")}</th><th>{t("Covered")}</th><th>{t("Short of")}</th></tr></thead>
                  <tbody>{shelters.map((s, i) => (
                    <tr key={i}><td>{s.name}</td>
                      <td><div className="cov"><div className="cov-bar"><i style={{ width: `${Math.round(s.coverage * 100)}%`, background: s.coverage < 0.5 ? "var(--bad)" : "var(--ink)" }} /></div><span className="num">{Math.round(s.coverage * 100)}%</span></div></td>
                      <td>{s.shortOf}</td></tr>
                  ))}</tbody>
                </table>
              )}
            </section>
          ) : (
            <section className="rs-card">
              <h2>{t(genTable.title)}</h2>
              {genTable.rows.length === 0 ? <p className="rs-note">{t("None right now.")}</p> : (
                <table className="home-table">
                  <thead><tr>{genTable.head.map((h, i) => <th key={i}>{t(h)}</th>)}</tr></thead>
                  <tbody>{genTable.rows.slice(0, 10).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
                </table>
              )}
            </section>
          )}
        </div>

        {/* Right rail */}
        <div className="home-rail">
          {/* 8 · Your view of the map (live mini map with the role lens) */}
          <section className="rs-card">
            <h2>{t("Your view of the map")}</h2>
            <RoleMiniMap seat={seat} />
            <a className="btn ghost home-openmap" href="/" target="_blank" rel="noopener" style={{ marginTop: 10, display: "inline-block" }}>{t("Open map →")}</a>
          </section>

          {/* 9 · Live from partners (each row with its badge, time, source) */}
          <section className="rs-card">
            <h2>{t("Live from partners")}</h2>
            {live.length === 0 && <p className="rs-note">{t("No partner activity yet.")}</p>}
            <div className="partner-list">
              {live.map((p, i) => (
                <div key={i} className="partner-row">
                  <div className="pr-text">{p.text}</div>
                  <div className="pr-meta"><VerifBadge level={p.badge} /><span className="num">{p.time}</span><span className="pr-src">{p.source}</span></div>
                </div>
              ))}
            </div>
          </section>

          {/* 10 · Next hours */}
          <section className="rs-card">
            <h2>{t("Next hours")}</h2>
            {ladder.now.length === 0 && ladder.nextColorSets.length === 0 && <p className="rs-note">{t("Nothing scheduled for you before the next color.")}</p>}
            {ladder.now.length > 0 && <><div className="home-sub">{t("Due now")}</div><ul className="home-list">{ladder.now.map((line, i) => <li key={i}>{line}</li>)}</ul></>}
            {ladder.nextColorSets.length > 0 && <><div className="home-sub">{t("Next stage recommends")}</div><ul className="home-list">{ladder.nextColorSets.map((line, i) => <li key={i}>{line}</li>)}</ul></>}
          </section>
        </div>
      </div>
    </>
  );
}

const ORDER = ["BLUE", "GREEN", "YELLOW", "ORANGE", "RED", "AFTER"];
const nextOf = (c: string) => ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(c) + 1)];
const landfallWords = (hMinus: number, t: (s: string) => string) => {
  const h = Math.round(hMinus);
  return h < 0 ? `${t("landfall in")} ${Math.abs(h)} h` : h === 0 ? t("at landfall") : `${t("landfall")} ${h} h ${t("ago")}`;
};
