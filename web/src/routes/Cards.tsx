import { CARDS } from "../data/cards";

const TABLE_COLOR: Record<string, string> = { Government: "#E2E8F0", NGO: "#22D3EE", Private: "#F472B6", Logistics: "#F59E0B" };
const ROOM = new URLSearchParams(location.search).get("room") || "DELTA26";

// Printable role cards: one per page, black on white, color chip for table. Real
// actor briefs under a non-binding MOU (REVISION §C).
export function Cards() {
  return (
    <div className="cards-page">
      <div className="cards-toolbar no-print">
        <a href="/control">← Control</a> · <button className="btn" onClick={() => window.print()}>Print</button>
        <span style={{ color: "#555", marginLeft: 10 }}>One card per page. Room code: <b>{ROOM}</b>.</span>
      </div>
      {CARDS.map((c) => (
        <div className="role-card" key={c.id}>
          <div className="rc-head">
            <span className="rc-table" style={{ background: TABLE_COLOR[c.table] ?? "#ccc" }}>{c.table}</span>
            <h2>{c.id} · {c.name}</h2>
          </div>
          <p className="rc-line"><b>You are:</b> {c.youAre}</p>
          <p className="rc-line"><b>Your goals:</b></p>
          <ul>{c.judged.map((j, i) => <li key={i}>{j}</li>)}</ul>
          <p className="rc-line"><b>What you bring:</b> {c.hold}</p>
          <p className="rc-line"><b>Your constraints:</b> {c.constraint}</p>
          <p className="rc-line"><b>Under your MOU:</b> {c.signed}</p>
          <p className="rc-line"><b>Watch for:</b> {c.pressure}</p>
          <p className="rc-join">Join: /play?room={ROOM}&role={c.id}</p>
        </div>
      ))}
    </div>
  );
}
