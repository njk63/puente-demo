// Puente — shared types. Section numbers (§) reference the spec in docs/spec/.
// §12.3 holds the runtime/game types; the baseline-table types below back the
// SQLite schema built by scripts/build-baseline.ts (M1).

// ── Core enums (§12.3) ──────────────────────────────────────────────────────
export type Color = "BLUE" | "GREEN" | "YELLOW" | "ORANGE" | "RED" | "AFTER";
export type Commodity = "WAT" | "FOD" | "HYG" | "NFI" | "GEN" | "SAW";
export type ActorType = "GOV" | "NGO" | "COMPANY" | "CONTROL";
export type RoleId =
  | "G1" | "G2" | "G3" | "G4"
  | "N1" | "N2" | "N3" | "N4"
  | "P1" | "P2" | "P3" | "P4"
  | "L1" | "L2";

export type GameTime = number; // hours relative to scenario start (H-76 = 0)

// Verification badges (§8.5b) and access tiers (§10.0a).
export type Verification =
  | "ESTIMATED" | "CONFIRMED" | "CORROBORATED" | "AI_DRAFT"
  | "DISPUTED" | "STALE" | "UNVERIFIED" | "AUTO_ADOPTED";
export type Tier = "PUBLIC" | "MEMBER" | "EOC" | "OWNER_ONLY";

// ── Baseline tables (§6.0, §12.1) ───────────────────────────────────────────
// Readiness tier per country (§6.0).
export type ReadinessTier = "Ready" | "Add a business seat" | "Exception lane";
// Regional support body that proposes to the national EOC (§8.5d). Belize belongs
// to both CDEMA and CEPREDENAC, so the combined value is allowed (§6.0).
export type RegionalBody = "CDEMA" | "CEPREDENAC" | "CDEMA+CEPREDENAC" | null;

export interface Country {
  code: string;            // ISO-3166 alpha-3 (e.g. "MEX")
  name: string;
  eocAgency: string;       // EOC / civil-protection agency name
  eocCity: string;
  eocLat: number;          // capital or known EOC site, marked "approx."
  eocLon: number;
  foreignAidDesk: string | null;
  convener: string | null; // business convener per country
  leadReceiver: string;    // lead NGO receiver
  backupReceiver: string | null;
  businessSeatToday: string; // free text from the team's Country Readiness table
  tier: ReadinessTier;
  regionalBody: RegionalBody;
  earlyActionChf: number | null;    // early-action money locked in (CHF)
  earlyActionSource: string | null;
  population: number | null;
  sourceId: string;        // → sources.id
  asOf: string;            // ISO date
}

// admin-1 (state/department/parish) and admin-2 (municipality) areas.
export interface AdminArea {
  id: string;              // stable id, e.g. "MEX-GRO" or geoBoundaries shapeID
  countryCode: string;
  level: 1 | 2;
  name: string;
  parentId: string | null; // admin-1 id for an admin-2 area
  population: number | null;
  popSource: string | null;
  vulnerability: number | null; // 0..1 (INFORM-derived or illustrative)
  geometryRef: string | null;   // "file.geojson#featureId" in data/geo/
  sourceId: string;
}

export type SiteKind =
  | "shelter" | "warehouse" | "store" | "dc" | "plant"
  | "staging" | "hospital" | "cell" | "collection" | "eoc" | "hub" | "port" | "airport" | "office";

export interface Site {
  id: string;
  name: string;
  owner: string;           // owning org name
  actor: ActorType;
  kind: SiteKind;
  lat: number;
  lon: number;
  municipality: string;
  countryCode: string;
  capacityPallets?: number | null;
  capacityPeople?: number | null;
  inImpactZone?: boolean;
  real: boolean;           // true = REAL/FETCH, false = ILLUSTRATIVE
  sourceTag: string;       // short human label shown in popups
  sourceId: string;        // → sources.id
  asOf: string;
}

export interface Holding {
  siteId: string;
  commodity: Commodity;
  rangeLow: number;
  rangeHigh: number;
  confirmed: number;
  confirmedAt?: GameTime | null;
  sourceId: string;
}

export interface PledgeBaseline {
  id: string;
  company: RoleId;
  commodity: Commodity;
  qty: number;
  fromSiteId: string;
  releaseColor: Color;
  receiver: RoleId;
  toSiteId: string;
  status: "filed" | "held" | "released" | "recalled" | "cancelled";
  sourceId: string;
}

export interface Road {
  id: string;
  name: string;
  nodes: string[];         // ordered site/place ids
  hours: number | null;
  status: "open" | "limited" | "closed";
  geometryRef: string | null;
  sourceId: string;
}

// The layer registry shown in the map legend and on /about (§6.0).
export interface LayerRow {
  id: string;
  name: string;
  contents: string;
  ownerTier: Tier;
  sourceId: string;
  asOf: string;
}

// Provenance for every fetch/seed, shown on /about and in popups (§6.0 rules).
export type SourceStatus = "ok" | "fallback" | "failed" | "illustrative" | "real";
export interface Source {
  id: string;
  name: string;
  url: string | null;
  fetchedAt: string;       // ISO datetime
  license: string | null;
  note: string | null;
  status: SourceStatus;
}

// Every /admin edit writes a new baseline version (§12.1).
export interface BaselineVersion {
  id: number;
  createdAt: string;
  author: string;
  note: string;
  parentVersion: number | null;
}
