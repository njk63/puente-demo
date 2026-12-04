import { useStore } from "../store";

// About Puente (REVISION §C): what the platform is, how alerts work, what each actor
// shares, and the data behind the map. Professional platform copy — no real-vs-
// illustrative framing.
export function About() {
  const meta = useStore((s) => s.meta)!;
  const order = ["real", "ok", "fallback", "illustrative", "failed"];
  const sources = order.flatMap((st) => meta.sources.filter((x) => x.status === st));
  return (
    <div className="page">
      <p><a href="/">← Back to the map</a></p>
      <h1>About Puente</h1>

      <h2>What Puente is</h2>
      <p>
        One shared map for every hurricane response — a coordination platform run through national
        emergency operations centers. Participants sign a general, non-binding MOU; nothing on the
        platform binds anyone. The AI posts a source-labeled needs estimate; government and NGOs
        validate and amend it; NGOs claim needs; companies fill the needs they choose and deliver to
        the NGO that claimed them; government sees and authorizes every shipment but never takes custody.
      </p>

      <h2>How alerts work</h2>
      <p>
        NHC guidance → the SMN official forecast and warnings → CNPC sets the SIAT-CT color → state and
        municipal civil protection and their EOCs manage the response. CDEMA and CEPREDENAC host the
        regional platform for their members; Mexico hosts its own instance through CNPC.
      </p>

      <h2>What each actor shares</h2>
      <p>
        Before the season: government infrastructure, NGO vulnerability data, and company locations.
        During a response: who is where, and which needs are claimed and filled. No inventories.
      </p>

      <h2>Data sources ({meta.sources.length}) · baseline v{meta.version}</h2>
      <table>
        <thead><tr><th>Source</th><th>License</th><th>Note</th></tr></thead>
        <tbody>
          {sources.map((s) => (
            <tr key={s.id}>
              <td>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a> : s.name}<br /><span className="pill">{s.id}</span></td>
              <td>{s.license ?? "—"}</td>
              <td style={{ color: "var(--muted)" }}>{s.note ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Map layers</h2>
      <table>
        <thead><tr><th>Layer</th><th>Tier</th><th>Contents</th><th>Source</th></tr></thead>
        <tbody>
          {meta.layers.map((l) => (
            <tr key={l.id}><td>{l.name}</td><td>{l.owner_tier}</td><td style={{ color: "var(--muted)" }}>{l.contents}</td><td>{l.source_id}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
