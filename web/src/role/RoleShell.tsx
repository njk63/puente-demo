// Role-page shell in the demo's layout (MERGE-PLAN step 2): header (Puente logo,
// alert chip, ES, notifications, role + entity), scenario bar (storm, advisory,
// round, Map button), grouped sidebar (only built modules, with count badges), and
// a phone tab bar. One shell for every role; the body is passed in.
import { entityById, type RoleGroup } from "@one-list/shared";
import { useGame } from "../game/gameStore";
import { fmtH } from "../format";
import { STAGE_META } from "../components/design";
import { useT } from "../i18n";
import { GROUPS, visibleModules, TABS, type ModuleId } from "./modules";
import { roleView } from "./data";
import { Icon } from "./icons";
import { BridgeLogo } from "../components/BridgeLogo";

// Fictional game clock (H0 = landfall = Day 4, 10:00), matching the projector.
const dayTime = (h: number) => { const t = Math.round(h) + 76 + 6; return `Day ${Math.floor(t / 24) + 1}, ${String(((t % 24) + 24) % 24).padStart(2, "0")}:00`; };

const SIAT: Record<string, string> = { BLUE: "#1D4ED8", GREEN: "#15803D", YELLOW: "#FACC15", ORANGE: "#C2410C", RED: "#B91C1C", AFTER: "#475569" };
const onStage = (c: string) => (c === "YELLOW" ? "#1B1D20" : "#fff");
export const ROLE_ACCENT: Record<RoleGroup, string> = {
  government: "#4F46E5", company: "#DB2777", retail_association: "#B45309", ngo: "#0891B2", big_screen: "#475569",
};

function Badge({ count }: { count: number }) {
  if (!count) return null;
  return <span className="role-badge">{count}</span>;
}

export function RoleShell({ seat, active, children }: { seat: string; active: ModuleId; children: React.ReactNode }) {
  const { snap, leave } = useGame();
  const { t, lang, setLang } = useT();
  const ent = entityById(seat);
  const group = ent?.group ?? "ngo";
  const accent = ROLE_ACCENT[group];
  const f = snap?.frame;
  const color = f?.color ?? "BLUE";
  const rv = roleView(snap, seat);
  const round = (snap?.rounds ?? []).find((r: any) => r.color === color);
  const go = (id: ModuleId) => { location.href = id === "home" ? "/role" : `/role/${id}`; };

  const mods = visibleModules(group);
  const tabIds: ModuleId[] = ["home", ...TABS[group]];

  // Scenario-bar line: "Hurricane Delta-26 (fictional) · Advisory 9 · Round 3 of 4 · Day 3, 15:00"
  const advisory = round && Number.isInteger(round.n) ? round.n + 6 : null;
  const roundTxt = round ? (Number.isInteger(round.n) && round.n > 0 ? `${t("Round")} ${round.n} ${t("of")} 4` : round.n === 3.5 ? t("Landfall") : "") : "";

  return (
    <div className="role-shell" style={{ ["--accent" as any]: accent }}>
      {/* Illustrative badge as the full-width top banner (R44 / non-negotiable #5) */}
      <div className="rs-illus">{t("Illustrative scenario · fictional storm · no organization has committed to these figures")}</div>

      {/* Header */}
      <header className="rs-header">
        <a className="rs-brand" href="/role"><BridgeLogo size={30} /><span className="rs-name">Puente</span></a>
        <a className="rs-alert" href="/role" style={{ background: SIAT[color], color: onStage(color) }}>
          <span className="rs-dot" />{t(STAGE_META[color]?.name ?? color)}
          {f && <span className="rs-alert-t">· {fmtH(f.hMinus)}{f.held ? ` · ${t("held")}` : ""}</span>}
        </a>
        <span className="spacer" />
        <button className="rs-lang" title="English / Español" onClick={() => setLang(lang === "en" ? "es" : "en")}>{lang === "en" ? "ES" : "EN"}</button>
        <button className="rs-bell" title={t("Notifications")}><Icon name="bell" /><Badge count={rv.totalActions} /></button>
        <button className="rs-user" onClick={() => { leave(); location.href = "/join"; }} title={t("Change role")}>
          <span className="rs-avatar" style={{ background: accent }}><Icon name="user" /></span>
          <span className="rs-who"><b>{ent?.name ?? seat}</b><span>{t(GROUP_LABEL[group])}</span></span>
        </button>
      </header>

      {/* Scenario bar */}
      <div className="rs-scenario">
        <p className="rs-storm"><b>Hurricane Delta-26</b> <span>{t("(fictional)")}</span>
          {advisory != null && <span> · {t("Advisory")} {advisory}</span>}
          {roundTxt && <span> · {roundTxt}</span>}
          {f && <span> · {dayTime(f.hMinus)}</span>}
        </p>
        <a className="rs-map" href="/"><Icon name="map" /> {t("Map")}</a>
      </div>

      <div className="rs-main">
        {/* Sidebar (desktop) */}
        <nav className="rs-sidebar">
          {GROUPS.map((g) => {
            const list = mods.filter((m) => m.group === g.id);
            if (!list.length) return null;
            return (
              <div key={g.id} className="rs-navgrp">
                <h2>{t(g.label)}</h2>
                <ul>
                  {list.map((m) => (
                    <li key={m.id}>
                      <a className={"rs-navlink" + (active === m.id ? " on" : "")} href={m.id === "home" ? "/role" : `/role/${m.id}`}
                        onClick={(e) => { e.preventDefault(); go(m.id); }}>
                        <Icon name={m.id} /><span>{t(m.name)}</span><Badge count={rv.counts[m.id] ?? 0} />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <main className="rs-body">{children}</main>
      </div>

      {/* Phone tab bar */}
      <nav className="rs-tabs">
        {tabIds.map((id) => {
          const m = mods.find((x) => x.id === id); if (!m) return null;
          return (
            <a key={id} className={"rs-tab" + (active === id ? " on" : "")} href={id === "home" ? "/role" : `/role/${id}`}
              onClick={(e) => { e.preventDefault(); go(id); }}>
              <span className="rs-tab-ic"><Icon name={id} /><Badge count={rv.counts[id] ?? 0} /></span>
              <span>{t(m.short)}</span>
            </a>
          );
        })}
      </nav>
    </div>
  );
}

const GROUP_LABEL: Record<RoleGroup, string> = {
  government: "Government", company: "Company", retail_association: "CENACED", ngo: "NGO", big_screen: "Big Screen",
};
