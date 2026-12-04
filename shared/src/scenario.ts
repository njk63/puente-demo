// Scenario schema + loader (§12.4). Validates data/scenario-delta26.json with zod
// and refuses to load with a readable error listing the bad fields (acceptance
// test 1). The engine consumes the parsed Scenario.
import { z } from "zod";

const Color = z.enum(["BLUE", "GREEN", "YELLOW", "ORANGE", "RED", "AFTER"]);
const Commodity = z.enum(["WAT", "FOD", "HYG", "NFI", "GEN", "SAW", "TRUCK"]);
const Actor = z.enum(["GOV", "NGO", "COMPANY", "CONTROL"]);

const Round = z.object({
  n: z.number(), color: Color, opensAtH: z.number(), endsAtH: z.number(),
  inject: z.string().nullable(), injectAtH: z.number().optional(),
});
const TrackPoint = z.object({
  h: z.number(), lat: z.number(), lon: z.number(), kt: z.number(),
  rHur: z.number(), rTS: z.number(), cone: z.number(),
});
const Municipality = z.object({
  code: z.string(), name: z.string(), lat: z.number(), lon: z.number(),
  // Q4: FETCH populations we could not source are null and render "n/a"; never a
  // recalled/invented value (org data rule). Only ACA/COY/CHI are REAL census.
  population: z.number().nonnegative().nullable(), popSource: z.string(), vulnerability: z.number().min(0).max(1),
});
const Road = z.object({
  id: z.string(), name: z.string(), nodes: z.array(z.string()).min(2),
  hours: z.number().positive(), status: z.enum(["open", "slow", "blocked"]),
});
const Site = z.object({
  id: z.string(), name: z.string(), kind: z.string(), actor: Actor, owner: z.string(),
  role: z.string().optional(), lat: z.number(), lon: z.number(), municipality: z.string(),
  node: z.string(), capacityPeople: z.number().optional(), capacityPallets: z.number().optional(),
  generators: z.number().optional(), real: z.boolean(),
});
const Holding = z.object({
  siteId: z.string(), commodity: Commodity, rangeLow: z.number(), rangeHigh: z.number(), confirmed: z.number(),
});
const Pledge = z.object({
  id: z.string(), company: z.string(), commodity: Commodity, qty: z.number().positive(),
  fromSiteId: z.string(), releaseColor: Color, receiver: z.string(), toSiteId: z.string(),
});
const Inject = z.object({
  id: z.string(), round: z.number(), atH: z.number(), title: z.string(), text: z.string(),
  effects: z.array(z.record(z.any())),
});
const Role = z.object({ id: z.string(), name: z.string(), actor: Actor, table: z.string() });
// Zones (REVISION V4): one NGO per zone; zones scope the default view on role pages
// and the dashed outlines on the Map. Anyone may still claim anywhere.
const Zone = z.object({
  id: z.string(), name: z.string(), shelters: z.array(z.string()).min(1), ngo: z.string(),
});

export const ScenarioSchema = z.object({
  meta: z.object({ name: z.string(), illustrative: z.literal(true), badge: z.string() }),
  clock: z.object({ startH: z.number(), landfallH: z.number(), defaultRate: z.number(), rounds: z.array(Round).min(1) }),
  forecast: z.object({
    preInject: z.object({ landfallH: z.number(), category: z.number() }),
    postInject: z.object({ landfallH: z.number(), category: z.number() }),
    track: z.array(TrackPoint).min(2),
  }),
  municipalities: z.array(Municipality).min(1),
  nodes: z.record(z.array(z.number()).length(2)),
  roads: z.array(Road).min(1),
  sites: z.array(Site).min(1),
  holdings: z.array(Holding),
  pledges: z.array(Pledge),
  conversions: z.object({
    commodities: z.record(z.object({ label: z.string(), perPerson72h: z.number(), palletUnits: z.number() })),
    truckPallets: z.number(), generatorRule: z.object({ capLE600: z.number(), capGT600: z.number() }),
    occupancyFactor: z.object({ cat1: z.number(), cat3plus: z.number(), vulnSwing: z.number() }),
    losses: z.object({ inZoneCompany: z.number(), inZoneNgo: z.number(), inZoneNgoSecured: z.number() }),
  }),
  injects: z.array(Inject),
  roles: z.array(Role),
  // Zones carry the JSON data from V4; optional+default so the schema loads before
  // that data lands (the engine treats an empty list as "no zones").
  zones: z.array(Zone).optional().default([]),
  assumptions: z.array(z.string()),
});

export type Scenario = z.infer<typeof ScenarioSchema>;
export type ScZone = z.infer<typeof Zone>;
export type ScColor = z.infer<typeof Color>;
export type ScCommodity = z.infer<typeof Commodity>;

// Parse + validate. Throws an Error whose message lists every bad field (test 1).
export function loadScenario(raw: unknown): Scenario {
  const r = ScenarioSchema.safeParse(raw);
  if (!r.success) {
    const lines = r.error.issues.map((i) => `  · ${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new Error(`Invalid scenario — ${r.error.issues.length} problem(s):\n${lines.join("\n")}`);
  }
  // Cross-reference checks the schema can't express.
  const s = r.data;
  const siteIds = new Set(s.sites.map((x) => x.id));
  const nodeIds = new Set(Object.keys(s.nodes));
  const problems: string[] = [];
  for (const p of s.pledges) {
    if (!siteIds.has(p.fromSiteId)) problems.push(`pledge ${p.id}: fromSiteId ${p.fromSiteId} not a site`);
    if (!siteIds.has(p.toSiteId)) problems.push(`pledge ${p.id}: toSiteId ${p.toSiteId} not a site`);
  }
  for (const h of s.holdings) if (!siteIds.has(h.siteId)) problems.push(`holding: siteId ${h.siteId} not a site`);
  for (const site of s.sites) if (!nodeIds.has(site.node)) problems.push(`site ${site.id}: node ${site.node} not in nodes`);
  for (const road of s.roads) for (const n of road.nodes) if (!nodeIds.has(n)) problems.push(`road ${road.id}: node ${n} not in nodes`);
  if (problems.length) throw new Error(`Invalid scenario — ${problems.length} reference problem(s):\n${problems.map((p) => "  · " + p).join("\n")}`);
  return s;
}
