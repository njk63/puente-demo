// Role-page module registry (ported from the demo's registry + MERGE-PLAN "What
// Each Role Page Shows"). Only the modules built by the Wednesday test are listed;
// the demo's Insights/Ledger/People/Security/Scorecard/After-Action/Compact are
// left out (hidden, no empty pages). Access per Puente role group drives which
// actions a page offers; "hidden" removes the module for that role.
import type { RoleGroup } from "@one-list/shared";

export type ModuleId = "home" | "forecast" | "needs" | "logistics" | "permits" | "requests" | "contacts";
export type ModuleGroup = "situation" | "coordination" | "operations";
export type Access = "act" | "view" | "hidden";

export interface ModuleDef {
  id: ModuleId;
  name: string;          // sidebar label (demo vocabulary, MERGE-PLAN item 5)
  short: string;         // phone tab label
  group: ModuleGroup;
  access: Record<RoleGroup, Access>;
}

const A = (government: Access, company: Access, retail_association: Access, ngo: Access): Record<RoleGroup, Access> =>
  ({ government, company, retail_association, ngo, big_screen: "view" });

export const MODULES: ModuleDef[] = [
  { id: "home",      name: "Home",                  short: "Home",     group: "situation",    access: A("act", "act", "act", "act") },
  { id: "forecast",  name: "Forecast & Alerts",     short: "Forecast", group: "situation",    access: A("act", "view", "view", "view") },
  { id: "needs",     name: "Needs",                 short: "Needs",    group: "coordination", access: A("act", "act", "act", "act") },
  { id: "logistics", name: "Logistics & Delivery",  short: "Logistics",group: "coordination", access: A("view", "act", "view", "act") },
  { id: "permits",   name: "Permits & Access",      short: "Permits",  group: "coordination", access: A("act", "act", "view", "act") },
  { id: "requests",  name: "Requests & Bulletins",  short: "Requests", group: "operations",   access: A("act", "act", "act", "act") },
  { id: "contacts",  name: "Key Contacts",          short: "Contacts", group: "operations",   access: A("view", "view", "view", "view") },
];

export const MODULE_BY_ID = Object.fromEntries(MODULES.map((m) => [m.id, m])) as Record<ModuleId, ModuleDef>;
export const GROUPS: { id: ModuleGroup; label: string }[] = [
  { id: "situation", label: "Situation" },
  { id: "coordination", label: "Coordination" },
  { id: "operations", label: "Operations" },
];

export function visibleModules(group: RoleGroup): ModuleDef[] {
  return MODULES.filter((m) => m.access[group] !== "hidden");
}
// Phone tab bar: Home + the role's top three modules.
export const TABS: Record<RoleGroup, ModuleId[]> = {
  government: ["forecast", "needs", "permits"],
  company: ["forecast", "needs", "logistics"],
  retail_association: ["needs", "requests", "logistics"],
  ngo: ["logistics", "needs", "permits"],
  big_screen: ["forecast", "needs", "logistics"],
};
export const isModuleId = (s: string): s is ModuleId => s in MODULE_BY_ID;
