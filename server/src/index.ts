// Puente server (M2): serves the built web app, the processed geo files, and a
// small read API over the baseline SQLite DB, plus PIN-protected /admin edits.
// No runtime network calls (basemap tiles are fetched by the browser directly).
import express from "express";
import { createServer } from "node:http";
import { Server as IOServer } from "socket.io";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, getMeta, getSitesGeoJSON, getCountry, upsertSite, getVersions } from "./db.js";
import { GameRoom } from "./game-room.js";

const PORT = Number(process.env.PORT ?? 8080);
const CONTROL_PIN = process.env.CONTROL_PIN ?? "0000";
const app = express();
app.use(express.json({ limit: "1mb" }));

// Lightweight keep-alive (R22): the /control and /projector clients poll this every
// 5 min so the free Render instance doesn't sleep mid-session.
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// ── live game room (team-run Control, §12.5) ─────────────────────────────────
const room = new GameRoom();
app.get("/api/game", (_req, res) => res.json(room.snapshot()));
app.get("/api/game/export.jsonl", (_req, res) => { res.type("text/plain").send(room.exportJsonl()); });
app.get("/api/game/scores.csv", (_req, res) => {
  const snap = room.snapshot(); const s = snap.scores, t = snap.today;
  const pct = (v: number | null) => v == null ? "—" : v.toFixed(3);
  const num = (v: number | null) => v == null ? "—" : String(v);
  const rows = [["metric", "puente", "today"],
    ["shelter_needs_met_before_landfall", s.shelterNeedsMetBeforeLandfall.toFixed(3), t.shelterNeedsMetBeforeLandfall.toFixed(3)],
    ["trucks_stranded", String(s.trucksStranded), String(t.trucksStranded)],
    ["duplicate_deliveries", String(s.duplicateDeliveries), String(t.duplicateDeliveries)],
    ["needs_claimed_and_filled", pct(s.needsFilled), pct(t.needsFilled)],
    ["first_shelter_delivery_h", num(s.firstShelterDeliveryH), num(t.firstShelterDeliveryH)]];
  res.type("text/csv").send(rows.map((r) => r.join(",")).join("\n"));
});

// ── read API ────────────────────────────────────────────────────────────────
app.get("/api/meta", (_req, res) => res.json(getMeta()));
app.get("/api/sites.geojson", (_req, res) => res.json(getSitesGeoJSON()));
app.get("/api/country/:code", (req, res) => {
  const c = getCountry(req.params.code.toUpperCase());
  return c ? res.json(c) : res.status(404).json({ error: "country not found" });
});
app.get("/api/versions", (_req, res) => res.json(getVersions()));
// Scenario JSON for Action mode (the engine runs client-side; deterministic).
app.get("/api/scenario/:id", (req, res) => {
  const file = join(ROOT, "data", `scenario-${req.params.id}.json`);
  if (!existsSync(file)) return res.status(404).json({ error: "scenario not found" });
  res.type("json").send(readFileSync(file, "utf8"));
});
app.get("/api/reference-run", (_req, res) => {
  const file = join(ROOT, "data", "reference-run.json");
  return existsSync(file) ? res.type("json").send(readFileSync(file, "utf8")) : res.status(404).json({ error: "not generated" });
});

// ── /admin write (PIN) — versioned edit (§12.1, /admin) ──────────────────────
app.post("/api/admin/site", (req, res) => {
  if ((req.header("x-control-pin") ?? "") !== CONTROL_PIN) return res.status(401).json({ error: "bad PIN" });
  const { patch, author } = req.body ?? {};
  if (!patch?.id) return res.status(400).json({ error: "patch.id required" });
  try {
    const version = upsertSite(patch, author || "admin");
    return res.json({ ok: true, version });
  } catch (e) {
    return res.status(500).json({ error: (e as Error).message });
  }
});

// ── static: processed geo + built web app ────────────────────────────────────
app.use("/geo", express.static(join(ROOT, "data", "geo"), { maxAge: "1h" }));
const webDist = join(ROOT, "web", "dist");
if (existsSync(webDist)) {
  app.use(express.static(webDist));
  // SPA fallback for client-side routes (/admin, /about, /review/:id).
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/geo")) return next();
    res.sendFile(join(webDist, "index.html"));
  });
} else {
  app.get("/", (_req, res) => res.type("text").send("web/dist not built yet — run `npm run build` (dev: use the Vite server on 5173)."));
}

// ── Socket.IO: broadcast game state; accept PIN-gated control + act-as-role ───
const httpServer = createServer(app);
// Short ping timeouts (R58): a dropped phone's dead socket clears within ~10 s, so
// its seat and memory free quickly even if the client never sends a clean disconnect.
const io = new IOServer(httpServer, { cors: { origin: true }, pingInterval: 5000, pingTimeout: 5000 });
room.onChange = () => io.emit("state", room.snapshot());

io.on("connection", (socket) => {
  socket.emit("state", room.snapshot());

  // ── player seats (no PIN): join a role+entity, act only as that entity ───────
  socket.on("join", (msg: { entity: string; name?: string; runId?: string }, ack?: (r: any) => void) => {
    const r = room.claim(socket.id, String(msg?.entity), String(msg?.name ?? ""), msg?.runId == null ? undefined : String(msg.runId));
    ack?.(r);
  });
  socket.on("leave", (_m, ack?: (r: any) => void) => { room.releaseSocket(socket.id); ack?.({ ok: true }); });
  socket.on("looked", (_m, ack?: (r: any) => void) => { const s = room.seatOf(socket.id); if (s) { room.markLooked(s); } ack?.({ ok: true }); });
  // A seated player's action; the server checks the seat + actor (not the UI).
  socket.on("playerAct", (a: any, ack?: (r: any) => void) => {
    const r = room.playerAct(socket.id, a);
    ack?.({ ok: r.ok, reason: r.reason });
  });
  socket.on("disconnect", () => room.releaseSocket(socket.id));

  socket.on("control", (msg: { pin: string; type: string; payload?: any }, ack?: (r: any) => void) => {
    if ((msg?.pin ?? "") !== CONTROL_PIN) { ack?.({ ok: false, error: "bad PIN" }); return; }
    try {
      switch (msg.type) {
        case "play": room.play(); break;
        case "pause": room.pause(); break;
        case "setRate": room.setRate(Number(msg.payload?.rate)); break;
        case "step": room.stepHours(Number(msg.payload?.hours ?? 2)); break;
        case "jump": room.jumpToH(Number(msg.payload?.H)); break;
        case "nextRound": room.nextRound(); break;
        case "inject": room.fireInjectNow(String(msg.payload?.id)); break;
        case "freeze": room.freeze(Number(msg.payload?.hours ?? 6)); break;
        case "unfreeze": room.unfreeze(); break;
        case "reset": room.reset(); break;
        case "bots": room.botsOn = !!msg.payload?.on; room.onChange(); break;
        case "freeSeat": for (const sid of room.freeEntity(String(msg.payload?.entity))) io.to(sid).emit("kicked"); break;
        case "act": { const r = room.act(msg.payload); ack?.({ ok: r.ok, reason: r.reason }); return; }
        default: ack?.({ ok: false, error: "unknown control" }); return;
      }
      ack?.({ ok: true });
    } catch (e) { ack?.({ ok: false, error: (e as Error).message }); }
  });
});

httpServer.listen(PORT, () => console.log(`Puente server on http://localhost:${PORT} (PIN ${CONTROL_PIN === "0000" ? "default 0000" : "set"})`));
