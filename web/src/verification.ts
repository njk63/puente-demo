// One verification-badge vocabulary, used everywhere a badge appears (the ledger
// /log, The List rows, and map/site popups). Keep this the single source; do not
// introduce ad-hoc labels. Coordination platform: AI estimates and validation
// replace the pact's receipt/corroboration badges.
export type VerifLevel =
  | "Estimated" | "Confirmed" | "Disputed" | "AI estimate" | "Validated" | "Reported";

export const VERIF_CLASS: Record<VerifLevel, string> = {
  Estimated: "status-fallback",
  Confirmed: "status-ok",
  Disputed: "status-failed",
  "AI estimate": "status-illustrative",
  Validated: "status-real",
  Reported: "status-fallback",
};

// Map a ledger event to its verification level (list + log badges).
export function levelForEvent(e: { type: string; payload?: any }): VerifLevel {
  const p = e.payload || {};
  switch (e.type) {
    case "NEED_POSTED": return p.source === "AI" ? "AI estimate" : "Reported";
    case "NEED_POSTED_NO_REVIEW": return "Reported";
    case "NEED_VALIDATED": case "APPROVE_NEEDS": return "Validated";
    case "NEED_CLAIMED": case "NEED_OFFERED": case "NEED_FILLED": case "NEED_DELIVERED":
    case "NEED_AMENDED": case "NEED_RECOMMENDED": case "CLAIM_UPDATED": case "BULLETIN":
      return "Confirmed";
    case "NEED_REOPENED": case "CLAIM_RELEASED": return "Estimated";
    case "DISPATCH": case "ARRIVED": return "Confirmed";
    case "STRANDED": case "REJECTED": return "Disputed";
    case "ISSUE": return p.type === "blocked_road" ? "Disputed" : "Confirmed";
    case "ZONE_LOSS": case "LANDFALL": case "COLOR": return "Confirmed";
    case "INJECT": case "FREEZE": case "UNFREEZE": return "Confirmed";
    case "OVERRIDE_COLOR": case "ISSUE_WAIVER": case "ROUTING_DECISION": case "SECURE_WAREHOUSE": return "Confirmed";
    case "RECORD": return "Confirmed";
    default: return "Confirmed";
  }
}
