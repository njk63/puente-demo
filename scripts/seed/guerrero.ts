// Guerrero drill-down sites (§6.3), the deepest level of the baseline. Shelters
// are ILLUSTRATIVE facilities (neighborhoods/towns REAL); company DCs and NGO
// sites are illustrative locations; Home Depot Acapulco stores are REAL. Holdings
// (§6.6) and pledges (§6.7) are loaded by the scenario in M3 — sites only here.
import type { ActorType, SiteKind } from "@one-list/shared";

export interface GuerreroSite {
  id: string;
  name: string;
  owner: string;
  actor: ActorType;
  kind: SiteKind;
  lat: number;
  lon: number;
  municipality: string;
  capacityPallets?: number;
  capacityPeople?: number;
  inImpactZone?: boolean;
  real: boolean;
  sourceTag: string;
}

const T = (extra: string) => `Delta-26 seed §6.3 — ${extra}`;

export const GUERRERO_SITES: GuerreroSite[] = [
  // Shelters — illustrative facilities; neighborhoods/towns are real.
  { id: "ACA-01", name: "Shelter · Ciudad Renacimiento", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 16.905, lon: -99.835, municipality: "Acapulco de Juárez", capacityPeople: 1200, inImpactZone: true, real: false, sourceTag: T("illustrative shelter; neighborhood real") },
  { id: "ACA-02", name: "Shelter · La Sabana", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 16.910, lon: -99.790, municipality: "Acapulco de Juárez", capacityPeople: 900, inImpactZone: true, real: false, sourceTag: T("illustrative shelter; neighborhood real") },
  { id: "ACA-03", name: "Shelter · Emiliano Zapata", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 16.895, lon: -99.815, municipality: "Acapulco de Juárez", capacityPeople: 1100, inImpactZone: true, real: false, sourceTag: T("illustrative shelter; neighborhood real") },
  { id: "ACA-04", name: "Shelter · Llano Largo", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 16.810, lon: -99.800, municipality: "Acapulco de Juárez", capacityPeople: 600, inImpactZone: true, real: false, sourceTag: T("illustrative shelter; neighborhood real") },
  { id: "ACA-05", name: "Shelter · Pie de la Cuesta", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 16.890, lon: -99.990, municipality: "Acapulco de Juárez", capacityPeople: 500, inImpactZone: true, real: false, sourceTag: T("illustrative shelter; neighborhood real") },
  { id: "ACA-06", name: "Shelter · Centro", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 16.855, lon: -99.905, municipality: "Acapulco de Juárez", capacityPeople: 800, inImpactZone: true, real: false, sourceTag: T("illustrative shelter; neighborhood real") },
  { id: "COY-01", name: "Shelter · Coyuca de Benítez (town)", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 17.008, lon: -100.087, municipality: "Coyuca de Benítez", capacityPeople: 700, inImpactZone: true, real: false, sourceTag: T("illustrative shelter; town real") },
  { id: "COY-02", name: "Shelter · Barra de Coyuca", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 16.950, lon: -100.060, municipality: "Coyuca de Benítez", capacityPeople: 400, inImpactZone: true, real: false, sourceTag: T("illustrative shelter; town real") },
  { id: "SMA-01", name: "Shelter · San Marcos", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 16.796, lon: -99.387, municipality: "San Marcos", capacityPeople: 500, real: false, sourceTag: T("illustrative shelter; town real") },
  { id: "BJZ-01", name: "Shelter · San Jerónimo de Juárez", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 17.140, lon: -100.470, municipality: "Benito Juárez (San Jerónimo)", capacityPeople: 400, real: false, sourceTag: T("illustrative shelter; town real") },
  { id: "TEC-01", name: "Shelter · Técpan de Galeana", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 17.220, lon: -100.630, municipality: "Técpan de Galeana", capacityPeople: 500, real: false, sourceTag: T("illustrative shelter; town real") },
  { id: "JRE-01", name: "Shelter · Tierra Colorada", owner: "Guerrero Civil Protection", actor: "GOV", kind: "shelter", lat: 17.162, lon: -99.528, municipality: "Juan R. Escudero (Tierra Colorada)", capacityPeople: 300, real: false, sourceTag: T("illustrative shelter; town real") },

  // Priority power sites (generator demand set in M3).
  { id: "HOS-ACA", name: "Acapulco general hospital", owner: "Guerrero Health Secretariat", actor: "GOV", kind: "hospital", lat: 16.860, lon: -99.880, municipality: "Acapulco de Juárez", inImpactZone: true, real: false, sourceTag: T("illustrative priority power site — 3 generators") },
  { id: "HOS-COY", name: "Coyuca clinic", owner: "Guerrero Health Secretariat", actor: "GOV", kind: "hospital", lat: 17.008, lon: -100.087, municipality: "Coyuca de Benítez", inImpactZone: true, real: false, sourceTag: T("illustrative priority power site — 1 generator") },
  { id: "CELL-ACA", name: "Cell sites · Acapulco cluster", owner: "Telecom operator (unnamed)", actor: "GOV", kind: "cell", lat: 16.863, lon: -99.870, municipality: "Acapulco de Juárez", inImpactZone: true, real: false, sourceTag: T("illustrative priority power site — 30 sites") },

  // Company sites.
  { id: "HD-ACA-1", name: "Home Depot · Av. Cuauhtémoc, Acapulco", owner: "Home Depot Mexico", actor: "COMPANY", kind: "store", lat: 16.865, lon: -99.885, municipality: "Acapulco de Juárez", inImpactZone: true, real: true, sourceTag: T("REAL store — Av. Cuauhtémoc 1303, Hornos Insurgentes") },
  { id: "HD-ACA-2", name: "Home Depot · Acapulco Diamante", owner: "Home Depot Mexico", actor: "COMPANY", kind: "store", lat: 16.790, lon: -99.800, municipality: "Acapulco de Juárez", inImpactZone: true, real: true, sourceTag: T("REAL store — Diamante, Las Palmas plaza") },
  { id: "HD-MEX-DC", name: "Home Depot · Distribution center (Mexico City area)", owner: "Home Depot Mexico", actor: "COMPANY", kind: "dc", lat: 19.60, lon: -99.20, municipality: "Mexico City area", real: false, sourceTag: T("illustrative DC location") },
  { id: "WM-ACA", name: "Walmart · Acapulco (aggregate)", owner: "Walmart de México", actor: "COMPANY", kind: "store", lat: 16.870, lon: -99.870, municipality: "Acapulco de Juárez", inImpactZone: true, real: false, sourceTag: T("illustrative aggregate pin") },
  { id: "WM-MEX-DC", name: "Walmart · Distribution center (Mexico City area)", owner: "Walmart de México", actor: "COMPANY", kind: "dc", lat: 19.65, lon: -99.18, municipality: "Mexico City area", real: false, sourceTag: T("illustrative DC location") },
  { id: "KOF-ACA", name: "Coca-Cola FEMSA · Plant, Acapulco", owner: "Coca-Cola FEMSA", actor: "COMPANY", kind: "plant", lat: 16.900, lon: -99.850, municipality: "Acapulco de Juárez", inImpactZone: true, real: false, sourceTag: T("REAL presence; pin illustrative") },
  { id: "KOF-MEX-DC", name: "Coca-Cola FEMSA · Distribution center (Mexico City area)", owner: "Coca-Cola FEMSA", actor: "COMPANY", kind: "dc", lat: 19.55, lon: -99.10, municipality: "Mexico City area", real: false, sourceTag: T("illustrative DC location") },
  { id: "CAR-MEX", name: "National Carrier · Hub, Mexico City", owner: "National Carrier", actor: "COMPANY", kind: "hub", lat: 19.43, lon: -99.07, municipality: "Ciudad de México", real: false, sourceTag: T("illustrative carrier hub") },
  { id: "CAR-CHI", name: "National Carrier · Yard, Chilpancingo", owner: "National Carrier", actor: "COMPANY", kind: "staging", lat: 17.540, lon: -99.490, municipality: "Chilpancingo de los Bravo", real: false, sourceTag: T("illustrative carrier yard") },

  // NGO and staging sites.
  { id: "CRM-CHI", name: "Cruz Roja Mexicana · Staging warehouse, Chilpancingo", owner: "Cruz Roja Mexicana", actor: "NGO", kind: "warehouse", lat: 17.545, lon: -99.500, municipality: "Chilpancingo de los Bravo", capacityPallets: 400, inImpactZone: false, real: false, sourceTag: T("illustrative location; lead receiver") },
  { id: "CRM-ACA", name: "Cruz Roja Mexicana · Warehouse, Acapulco", owner: "Cruz Roja Mexicana", actor: "NGO", kind: "warehouse", lat: 16.860, lon: -99.870, municipality: "Acapulco de Juárez", capacityPallets: 150, inImpactZone: true, real: false, sourceTag: T("illustrative location") },
  { id: "BAMX-ACA", name: "Red BAMX · Food bank, Acapulco", owner: "Red BAMX", actor: "NGO", kind: "warehouse", lat: 16.870, lon: -99.860, municipality: "Acapulco de Juárez", capacityPallets: 120, inImpactZone: true, real: false, sourceTag: T("illustrative location; dry goods only; partner receiver") },
  { id: "CAR-ACA", name: "Cáritas Acapulco · Parish network hub", owner: "Cáritas Acapulco", actor: "NGO", kind: "collection", lat: 16.855, lon: -99.890, municipality: "Acapulco de Juárez", capacityPallets: 40, inImpactZone: true, real: false, sourceTag: T("illustrative location; partner receiver") },
  { id: "STG-JRE", name: "Company staging · Tierra Colorada", owner: "Private sector (shared)", actor: "COMPANY", kind: "staging", lat: 17.162, lon: -99.528, municipality: "Juan R. Escudero (Tierra Colorada)", capacityPallets: 300, inImpactZone: false, real: false, sourceTag: T("shared staging; edge of TS-force zone") },
  { id: "SED-CC", name: "SEDENA · Army collection center, Acapulco", owner: "SEDENA", actor: "GOV", kind: "collection", lat: 16.858, lon: -99.878, municipality: "Acapulco de Juárez", capacityPallets: 1000, inImpactZone: true, real: false, sourceTag: T("illustrative; used after inject 4") },
];
