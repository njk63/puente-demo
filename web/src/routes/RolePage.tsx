// Role page: the player's own dashboard, in the demo's shell. Step 2 ships the
// shell + alert band + a Home placeholder and per-module placeholders; Home "Now"
// (step 3) and the modules (step 4) fill the body. Routing: /role = Home,
// /role/<moduleId> = that module.
import { useEffect } from "react";
import { useGame } from "../game/gameStore";
import { useT } from "../i18n";
import { RoleShell } from "../role/RoleShell";
import { Home } from "../role/Home";
import { ModulePage } from "../role/ModulePages";
import { isModuleId, MODULE_BY_ID, type ModuleId } from "../role/modules";

export function RolePage() {
  const { connect, seat } = useGame();
  const { t } = useT();
  useEffect(() => { connect(); }, [connect]);

  if (!seat) return <div className="page"><h1>No seat</h1><p>You are not seated. <a href="/join">Join a role →</a></p></div>;

  // Which module is open? /role = Home, /role/<id> = that module.
  const sub = location.pathname.replace(/^\/role\/?/, "").split("/")[0];
  const active: ModuleId = isModuleId(sub) ? sub : "home";

  return (
    <RoleShell seat={seat} active={active}>
      {active === "home"
        ? <Home seat={seat} />
        : <><h1 className="rs-h1">{t(MODULE_BY_ID[active].name)}</h1><ModulePage seat={seat} id={active} /></>}
    </RoleShell>
  );
}
