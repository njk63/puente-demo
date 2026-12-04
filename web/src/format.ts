// One shared formatter for game time (R12). Game-time advances in fractional
// steps (rate/60 per tick), so hMinus carries floating-point noise; every place
// that shows game time rounds to whole hours through here. "H-7", "H0", "H+2".
export function fmtH(hMinus: number): string {
  const h = Math.round(hMinus);
  return "H" + (h > 0 ? "+" : "") + h;
}

// Plain-language event copy (ticker, The List) for the coordination platform. The
// ledger stores typed records with ids/codes; the room-facing surfaces turn those
// into words: who, the need number, item, quantity with unit, site name.

// Commodity labels mirror data/scenario-delta26.json `conversions.commodities[].label`
// — the one source of commodity names, so no screen mixes e.g. "tarps" with "Relief
// supplies". makeFmtCtx() also reads the live snapshot's labels where available.

// Commodity codes → words with their unit, singular or plural by quantity.
const ITEM_WORDS: Record<string, [one: string, many: string]> = {
  WAT: ["pallet of water", "pallets of water"],
  FOD: ["pallet of food rations", "pallets of food rations"],
  HYG: ["pallet of hygiene kits", "pallets of hygiene kits"],
  NFI: ["pallet of mats/blankets/tarps", "pallets of mats/blankets/tarps"],
  GEN: ["generator", "generators"],
  SAW: ["chainsaw", "chainsaws"],
};
function itemWords(commodity: string, qty: number): string {
  const e = ITEM_WORDS[commodity];
  if (!e) return commodity;
  return Math.abs(qty) === 1 ? e[0] : e[1];
}
export const qtyItem = (commodity: string, qty: number) => `${qty} ${itemWords(commodity, qty)}`;

// Commodity in words for operator pickers (no codes). Mirrors the scenario labels.
const COMMODITY_LABEL: Record<string, string> = {
  WAT: "Water", FOD: "Food rations", HYG: "Hygiene kits", NFI: "Mats/blankets/tarps", GEN: "Generators", SAW: "Chainsaws",
};
export const commodityLabel = (c: string) => COMMODITY_LABEL[c] ?? c;

// Issue types in words — only the three the platform still raises.
const ISSUE_LABEL: Record<string, string> = {
  blocked_road: "Blocked road", uncovered_need: "Uncovered need", duplicate: "Duplicate",
};
export const issueLabel = (t: string) => ISSUE_LABEL[t] ?? t;

// Stage names in sentence case, and a transform for engine strings that leaked the
// enum (e.g. a bulletin "Signal is now ORANGE").
const STAGE_TITLE: Record<string, string> = { BLUE: "Blue", GREEN: "Green", YELLOW: "Yellow", ORANGE: "Orange", RED: "Red", AFTER: "After" };
export const stageTitle = (c: string) => STAGE_TITLE[c] ?? c;
export const titleStages = (s: string) => (s || "").replace(/\b(BLUE|GREEN|YELLOW|ORANGE|RED|AFTER)\b/g, (m) => STAGE_TITLE[m] ?? m);

// Commodity as a lowercase noun for mid-sentence use ("the water shipment"). Mirrors
// the scenario labels, lowercased.
const COMMODITY_NOUN: Record<string, string> = { WAT: "water", FOD: "food rations", HYG: "hygiene kits", NFI: "mats/blankets/tarps", GEN: "generators", SAW: "chainsaw" };
export const commodityNoun = (c: string) => COMMODITY_NOUN[c] ?? String(c).toLowerCase();

// A need shown to people as "#1", "#2" (ids are "ND1", "ND2" …).
export const needNo = (id: string) => "#" + String(id ?? "").replace(/^ND/, "");

// Issue detail in words, shown after the issue-type chip. Shipment issues name the
// commodity and destination; anything else falls back to the engine text.
export function issueText(issue: any, ctx: FmtCtx): string {
  const sh = issue.shipmentId ? ctx.shipment(issue.shipmentId) : null;
  if (sh) return `on the ${commodityNoun(sh.commodity)} shipment to ${ctx.siteName(sh.to)}`;
  return titleStages(issue.text);
}

export interface FmtCtx {
  roleName: (id: string) => string;
  siteName: (id: string) => string;
  shipment: (id: string) => any;
  inject: (id: string) => any;
  commodityLabel: (code: string) => string;
}

// Build the lookups from a live game snapshot once per render.
export function makeFmtCtx(snap: any): FmtCtx {
  const roles = new Map<string, any>((snap.roles ?? []).map((r: any) => [r.id, r]));
  const sites = new Map<string, any>((snap.sites ?? []).map((s: any) => [s.id, s]));
  const shipments = new Map<string, any>((snap.shipments ?? []).map((s: any) => [s.id, s]));
  const injects = new Map<string, any>((snap.injects ?? []).map((i: any) => [i.id, i]));
  const SPECIAL: Record<string, string> = { ENGINE: "System", CONTROL: "Control", BOT: "Auto", AI: "AI" };
  return {
    roleName: (id) => SPECIAL[id] ?? roles.get(id)?.name?.replace(/\s*\(.*\)\s*$/, "") ?? id,
    // Readable site name with no middle-dot joins: a shelter reads "the X shelter";
    // every other site drops the " · " separators.
    siteName: (id) => {
      const s = sites.get(id); if (!s) return id;
      const name: string = s.name ?? id;
      if (s.kind === "shelter") return `the ${name.replace(/^Shelter\s*·\s*/, "")} shelter`;
      return name.replace(/\s*·\s*/g, " ");
    },
    shipment: (id) => shipments.get(id),
    inject: (id) => injects.get(id),
    // The scenario's commodity label from the live snapshot, falling back to the
    // mirrored constant — one source everywhere (no "tarps" vs "Relief supplies").
    commodityLabel: (code) => (snap.commodities?.[code]?.label as string) ?? commodityLabel(code),
  };
}

const ACTION_WORD: Record<string, string> = {
  DISPATCH: "dispatch", OVERRIDE_COLOR: "override", DELIVER_NEED: "delivery", OFFER_FILL: "fill", CLAIM_NEED: "claim", RECORD: "record",
};

// Turn one ledger event into a plain-language sentence for the room.
export function fmtEvent(e: any, ctx: FmtCtx): string {
  const p = e.payload || {};
  const who = ctx.roleName(e.actor);
  switch (e.type) {
    case "NEED_POSTED": {
      const where = ctx.siteName(p.shelterId);
      const item = `${needNo(p.needId)} ${commodityNoun(p.commodity)}`;
      const ppl = p.people ? ` ~${p.people} people` : "";
      if (p.source === "AI") return `AI estimate: ${item}${ppl} at ${where}${p.note ? ` (${p.note})` : ""}`;
      return `${ctx.roleName(p.source ?? e.actor)} posted ${item}${ppl} at ${where}`;
    }
    case "NEED_POSTED_NO_REVIEW": return `${needNo(p.needId)} posted without EOC review`;
    case "NEED_CLAIMED": return `${ctx.roleName(p.by ?? e.actor)} claimed ${needNo(p.needId)}`;
    case "NEED_OFFERED": return `${ctx.roleName(p.by ?? e.actor)} will fill ${needNo(p.needId)}`;
    case "NEED_FILLED": return `${needNo(p.needId)} ${commodityNoun(p.commodity)} filled for ${ctx.siteName(p.shelterId)}`;
    case "NEED_DELIVERED": return `${needNo(p.needId)} delivered to the shelter`;
    case "NEED_REOPENED": return `${needNo(p.needId)} reopened — no update in time`;
    case "NEED_AMENDED": return `${who} amended ${needNo(p.needId)} to ${p.to}`;
    case "NEED_VALIDATED": return `EOC validated ${needNo(p.needId)}`;
    case "NEED_RECOMMENDED": return `EOC recommended ${needNo(p.needId)} to ${ctx.roleName(p.to)}`;
    case "RECOMMENDATION_DECLINED": return `${who} declined the recommendation for ${needNo(p.needId)}`;
    case "CLAIM_UPDATED": return `${who} updated ${needNo(p.needId)}`;
    case "CLAIM_RELEASED": return `${who} released ${needNo(p.needId)}`;
    case "BULLETIN": return `${who}: ${p.text}`;
    case "DISPATCH":
      return `${who} moved ${qtyItem(p.commodity, p.qty)} to ${ctx.siteName(p.to ?? p.toSiteId)}`;
    case "ARRIVED": {
      const sh = ctx.shipment(p.shipmentId);
      const words = sh ? qtyItem(sh.commodity, sh.qty) : "a shipment";
      return `${words} arrived at ${sh ? ctx.siteName(sh.to) : "destination"}${p.byH0 ? " (before landfall)" : ""}`;
    }
    case "REJECTED":
      return `${who} ${ACTION_WORD[p.action] ?? "action"} held — ${p.reason}`;
    case "STRANDED": {
      const sh = ctx.shipment(p.shipmentId);
      return `${sh ? qtyItem(sh.commodity, sh.qty) : "A truck"} stranded — ${p.reason}`;
    }
    case "HELD": {
      const sh = ctx.shipment(p.shipmentId);
      return `${sh ? qtyItem(sh.commodity, sh.qty) : "A truck"} held — ${p.reason}`;
    }
    case "ISSUE": return `Issue — ${titleStages(p.text)}`;
    case "COLOR": return `Alert color is now ${stageTitle(p.color)}`;
    case "OVERRIDE_COLOR": return `EOC set the alert color to ${stageTitle(p.color)}`;
    case "HOLD_COLOR": return `EOC held the alert at ${stageTitle(p.color)}`;
    case "RELEASE_HOLD": return `EOC released the alert hold`;
    case "INJECT": return ctx.inject(p.id)?.title ?? String(p.id);
    case "ZONE_LOSS": return `Storm losses at ${ctx.siteName(p.site)}`;
    case "LANDFALL": return "Landfall";
    case "FREEZE": return "Comms outage — platform frozen";
    case "UNFREEZE": return "Comms restored";
    case "APPROVE_NEEDS": return `${who} validated the AI needs estimate`;
    case "ISSUE_WAIVER": return "Zone-entry waiver issued";
    case "SECURE_WAREHOUSE": {
      const site = ctx.siteName(p.siteId);
      const whoWords = new Set(who.toLowerCase().split(/\s+/));
      const rest = site.split(/\s+/).filter((w) => !whoWords.has(w.toLowerCase())).join(" ").trim();
      return rest && rest !== site ? `${who} secured its ${rest} warehouse` : `${who} secured ${site}`;
    }
    case "ROUTING_DECISION": return `Routing order — ${p.decision}`;
    case "REQUEST": return `${who} requested ${String(p.type ?? "").replace("_", " ")}${p.to ? ` from ${ctx.roleName(p.to)}` : ""}`;
    case "REQUEST_ANSWER": return `${who} ${p.status} a request`;
    case "REQUEST_AUTOADOPT": return `A request auto-adopted at its deadline`;
    case "RECORD": return `${who}: ${p.record}${p.detail ? ` (${p.detail})` : ""}`;
    default: return `${who} — ${String(e.type).toLowerCase().replace(/_/g, " ")}`;
  }
}

// A short kind chip for The List's first column.
export function eventKind(type: string): string {
  switch (type) {
    case "NEED_POSTED": case "NEED_POSTED_NO_REVIEW": return "Need";
    case "NEED_CLAIMED": return "Claim";
    case "NEED_OFFERED": return "Fill";
    case "NEED_FILLED": return "Filled";
    case "NEED_DELIVERED": return "Delivered";
    case "DISPATCH": return "Move";
    case "ARRIVED": return "Delivery";
    case "BULLETIN": return "Relay";
    case "INJECT": return "Alert";
    case "COLOR": case "OVERRIDE_COLOR": return "Alert color";
    case "APPROVE_NEEDS": case "NEED_VALIDATED": return "Validate";
    default: return type.charAt(0) + type.slice(1).toLowerCase().replace(/_/g, " ");
  }
}
