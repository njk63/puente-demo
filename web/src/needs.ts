// Shared display helpers for the needs list — used by the role Needs module and the
// Control Needs panel so the two read identically (REVISION §B). Pure functions of a
// need record plus the snapshot's name lookups.

export function zoneNameOf(snap: any, zoneId: string): string {
  return (snap?.zones ?? []).find((z: any) => z.id === zoneId)?.name ?? "";
}
// Short zone label for the "Shelter (zone)" column.
export function zoneShort(snap: any, zoneId: string): string {
  const name = zoneNameOf(snap, zoneId);
  return name.replace(/\s*\(.*\)\s*$/, "");
}

// Source: "AI estimate", "EOC", or the NGO's name; "· amended by …" when amended.
export function needSourceLabel(n: any, roleName: (id: string) => string): string {
  const base = n.source === "AI" ? "AI estimate" : n.source === "G1" ? "EOC" : roleName(n.source);
  const amended = (n.amendedBy ?? []).filter((a: string) => a !== n.source);
  return amended.length ? `${base} · amended by ${amended.map(roleName).join(", ")}` : base;
}

// Review: "Validated", "Not yet reviewed", "Awaiting EOC", or blank for an AI estimate.
export function needReviewLabel(n: any): string {
  if (n.review === "validated") return "Validated";
  if (n.review === "not_reviewed") return "Not yet reviewed";
  if (n.review === "awaiting_eoc") return "Awaiting EOC";
  return "";
}

// Status: "Open", "Claimed by …", "Filled", "Delivered to shelter".
export function needStatusLabel(n: any, roleName: (id: string) => string): string {
  if (n.status === "open") return "Open";
  if (n.status === "awaiting_eoc") return "Awaiting EOC";
  if (n.status === "claimed") return `Claimed by ${roleName(n.claimedBy)}`;
  if (n.status === "filled") return n.deliveredT != null ? "Delivered to shelter" : "Filled";
  return n.status;
}

// Supplier column: the filling company, the block reason, or "Waiting…".
export function needSupplierLabel(n: any, roleName: (id: string) => string): string {
  if (n.offeredBy) return roleName(n.offeredBy);
  if (n.blockedReason) return n.blockedReason;
  if (n.status === "claimed") return "Waiting for a supplier";
  return "—";
}

// Need number from the "ND12" id (shown to people as "#12"); 0 if unparseable.
export const needNumber = (n: any): number => Number(String(n?.id ?? "").replace(/^ND/, "")) || 0;

// Newest first: most recently posted at the top (postedT desc), ties broken by need
// number desc — so a just-posted need always lands on the first row. Returns a copy.
export function sortNeedsNewest<T>(needs: T[]): T[] {
  return needs.slice().sort((a: any, b: any) => (b.postedT ?? 0) - (a.postedT ?? 0) || needNumber(b) - needNumber(a));
}

export const needQtyPeople = (n: any) => `${n.qty}${n.people ? ` (~${n.people})` : ""}`;
export const confidenceLabel = (n: any) => (n.review === "ai_estimate" || n.source === "AI" ? (n.confidence ?? "") : (n.confidence ?? "Reported"));
