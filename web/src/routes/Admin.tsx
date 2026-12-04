import { useEffect, useState } from "react";
import { useStore } from "../store";
import { sitesOnce, postAdminSite } from "../api";

// /admin — edit the baseline as a member would each season. PIN-protected;
// every save appends a new baseline version (§12.1). Edits persist in SQLite.
export function Admin() {
  const meta = useStore((s) => s.meta)!;
  const [pin, setPin] = useState("");
  const [sites, setSites] = useState<any[]>([]);
  const [sel, setSel] = useState<any | null>(null);
  const [msg, setMsg] = useState("");
  const [versions, setVersions] = useState<any[]>([]);

  useEffect(() => { sitesOnce().then((fc) => setSites(fc.features.map((f) => f.properties))); loadVersions(); }, []);
  const loadVersions = () => fetch("/api/versions").then((r) => r.json()).then(setVersions).catch(() => {});

  const pick = (id: string) => {
    const p = sites.find((s) => s.id === id);
    if (p) setSel({ ...p, lat: undefined, lon: undefined }); // lat/lon not in props; fetch from geometry
    // pull coordinates from the sites geojson geometry
    sitesOnce().then((fc) => {
      const f = fc.features.find((x) => (x.properties as any).id === id);
      if (f) setSel((cur: any) => ({ ...cur, ...p, lat: (f.geometry as any).coordinates[1], lon: (f.geometry as any).coordinates[0] }));
    });
  };

  async function save() {
    if (!sel) return;
    setMsg("");
    try {
      const patch = {
        id: sel.id, name: sel.name, owner: sel.owner, kind: sel.kind,
        lat: Number(sel.lat), lon: Number(sel.lon),
        capacity_people: sel.capacityPeople != null && sel.capacityPeople !== "" ? Number(sel.capacityPeople) : null,
        capacity_pallets: sel.capacityPallets != null && sel.capacityPallets !== "" ? Number(sel.capacityPallets) : null,
      };
      const r = await postAdminSite(pin, patch, "admin");
      setMsg(`Saved. Baseline is now v${r.version}. Reload the map to see the change.`);
      loadVersions();
    } catch (e) { setMsg("Error: " + (e as Error).message); }
  }

  return (
    <div className="page">
      <p><a href="/">← Back to the map</a></p>
      <h1>Admin · edit baseline <span className="pill">v{meta.version}</span></h1>
      <div className="notice">Members edit the baseline each season (add/move sites, update capacity, confirm at Blue).
        Every save is versioned. Enter the Control PIN (from <code>.env</code>; default <code>0000</code>).</div>

      <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
        <div style={{ minWidth: 320, flex: 1 }}>
          <h2>Edit a site</h2>
          <label>PIN <input value={pin} onChange={(e) => setPin(e.target.value)} style={{ width: 90 }} /></label>
          <p>
            <label>Site&nbsp;
              <input list="sitelist" placeholder="type a site id…" onChange={(e) => pick(e.target.value)} style={{ width: 240 }} />
            </label>
            <datalist id="sitelist">{sites.slice(0, 2000).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</datalist>
          </p>
          {sel && (
            <div className="kv" style={{ maxWidth: 420 }}>
              <span className="k">Name</span><input value={sel.name ?? ""} onChange={(e) => setSel({ ...sel, name: e.target.value })} />
              <span className="k">Owner</span><input value={sel.owner ?? ""} onChange={(e) => setSel({ ...sel, owner: e.target.value })} />
              <span className="k">Kind</span><input value={sel.kind ?? ""} onChange={(e) => setSel({ ...sel, kind: e.target.value })} />
              <span className="k">Lat</span><input value={sel.lat ?? ""} onChange={(e) => setSel({ ...sel, lat: e.target.value })} />
              <span className="k">Lon</span><input value={sel.lon ?? ""} onChange={(e) => setSel({ ...sel, lon: e.target.value })} />
              <span className="k">Capacity (people)</span><input value={sel.capacityPeople ?? ""} onChange={(e) => setSel({ ...sel, capacityPeople: e.target.value })} />
              <span className="k">Capacity (pallets)</span><input value={sel.capacityPallets ?? ""} onChange={(e) => setSel({ ...sel, capacityPallets: e.target.value })} />
            </div>
          )}
          {sel && <p><button className="btn" onClick={save}>Save (new version)</button></p>}
          {msg && <div className="notice">{msg}</div>}
        </div>

        <div style={{ minWidth: 300, flex: 1 }}>
          <h2>Version history</h2>
          <table>
            <thead><tr><th>v</th><th>When</th><th>Who</th><th>Change</th></tr></thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.id}><td>{v.id}</td><td style={{ color: "var(--muted)" }}>{String(v.created_at).slice(0, 19).replace("T", " ")}</td><td>{v.author}</td><td style={{ color: "var(--muted)" }}>{v.note}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
