// Live-game client: one Socket.IO connection, the latest server snapshot in a
// zustand store, and a PIN-gated control() helper. Used by /control, /projector,
// and /log.
import { create } from "zustand";
import { io, type Socket } from "socket.io-client";

export interface GameSnap {
  runId: string;
  clock: { t: number; playing: boolean; rate: number; botsOn: boolean; frozen: boolean };
  frame: any;
  scores: any;
  today: any;
  log: { seq: number; t: number; actor: string; type: string; payload: any }[];
  logLen: number;
  needs: any[];
  zones: { id: string; name: string; shelters: string[]; ngo: string }[];
  issues: any[];
  bulletins: any[];
  shipments: any[];
  roles: { id: string; name: string; actor: string; table: string }[];
  sites: { id: string; name: string; kind: string; actor: string; role?: string; municipality?: string }[];
  rounds: any[];
  injects: { id: string; title: string; text: string; round: number }[];
  injectsFired: string[];
  requests?: any[];
  seats?: { entity: string; name: string }[];
  lastLooked?: Record<string, number>;
}

interface GameState {
  socket: Socket | null;
  snap: GameSnap | null;
  connected: boolean;
  pin: string;
  seat: string | null;                 // the entity this browser is seated as
  since: number | null;                // log position for "Since you last looked", captured before this page marks it
  setPin: (p: string) => void;
  connect: () => void;
  control: (type: string, payload?: any) => Promise<{ ok: boolean; reason?: string; error?: string }>;
  join: (entity: string, name: string) => Promise<{ ok: boolean; reason?: string }>;
  leave: () => void;
  looked: () => void;
  // A seated player's action: always as their own entity (the server re-checks).
  playerAct: (type: string, payload?: any) => Promise<{ ok: boolean; reason?: string }>;
}

const SEAT_KEY = "puente.seat", NAME_KEY = "puente.name", PIN_KEY = "puente.pin", RUN_KEY = "puente.run";
// The Control page gates every facilitator action on this PIN. It starts at the
// server default ("0000") so a fresh Control page works out of the box; a custom PIN
// the facilitator types is remembered across reloads. (An empty PIN meant every
// button — Next round, Start a new run — returned "bad PIN".)
const initialPin = (() => { try { return localStorage.getItem(PIN_KEY) ?? "0000"; } catch { return "0000"; } })();

export const useGame = create<GameState>((set, get) => ({
  socket: null, snap: null, connected: false, pin: initialPin, seat: null, since: null,
  setPin: (p) => { try { localStorage.setItem(PIN_KEY, p); } catch { /* storage unavailable */ } set({ pin: p }); },
  connect: () => {
    if (get().socket) return;
    const socket = io({ transports: ["websocket", "polling"] });
    // Seats are tied to the socket AND the run. A page re-claims its saved seat after a
    // dropped connection in the same run; after "Start a new run" (new runId) it drops
    // the seat and goes back to /join, so a forgotten tab can't keep a bot switched off.
    let rejoining = false, needRejoin = false, lookedSent = false;
    const dropSeat = (why: string) => {
      sessionStorage.removeItem(SEAT_KEY); sessionStorage.removeItem(RUN_KEY);
      set({ seat: null });
      if (location.pathname.startsWith("/role")) location.href = `/join?${why}=1`;
    };
    const rejoinSaved = (snap: GameSnap) => {
      const saved = sessionStorage.getItem(SEAT_KEY);
      if (!saved || rejoining) return;
      if (sessionStorage.getItem(RUN_KEY) !== snap.runId) { dropSeat("newrun"); return; }
      rejoining = true;
      socket.emit("join", { entity: saved, name: sessionStorage.getItem(NAME_KEY) ?? "", runId: snap.runId }, (r: any) => {
        rejoining = false;
        if (r?.ok) { set({ seat: saved }); if (!lookedSent) { lookedSent = true; socket.emit("looked"); } }
        else if (r?.reason === "new run") dropSeat("newrun");
      });
    };
    socket.on("connect", () => { set({ connected: true }); needRejoin = true; });
    socket.on("disconnect", () => set({ connected: false }));
    socket.on("kicked", () => dropSeat("freed"));
    socket.on("state", (snap: GameSnap) => {
      const saved = sessionStorage.getItem(SEAT_KEY);
      if (saved) {
        const held = Array.isArray(snap?.seats) && snap.seats.some((s) => s.entity === saved);
        if (needRejoin || !held || sessionStorage.getItem(RUN_KEY) !== snap.runId) { needRejoin = false; rejoinSaved(snap); }
        // "Since you last looked": take the previous visit's mark once, then mark this visit.
        if (!lookedSent && get().since == null && sessionStorage.getItem(RUN_KEY) === snap.runId) set({ since: snap.lastLooked?.[saved] ?? null });
      }
      set({ snap });
    });
    set({ socket });
    // R22: keep the free Render instance awake while a live surface is open.
    setInterval(() => { fetch("/api/health").catch(() => {}); }, 5 * 60 * 1000);
  },
  control: (type, payload) => new Promise((resolve) => {
    const { socket, pin } = get();
    if (!socket) return resolve({ ok: false, error: "not connected" });
    socket.emit("control", { pin, type, payload }, (r: any) => resolve(r ?? { ok: true }));
  }),
  join: (entity, name) => new Promise(async (resolve) => {
    const { socket } = get();
    if (!socket) return resolve({ ok: false, reason: "not connected" });
    // The join must name the current run; wait briefly for the first snapshot.
    for (let i = 0; i < 50 && !get().snap; i++) await new Promise((r) => setTimeout(r, 100));
    const runId = get().snap?.runId;
    if (!runId) return resolve({ ok: false, reason: "still connecting, try again" });
    socket.emit("join", { entity, name, runId }, (r: any) => {
      if (r?.ok) { sessionStorage.setItem(SEAT_KEY, entity); sessionStorage.setItem(NAME_KEY, name ?? ""); sessionStorage.setItem(RUN_KEY, runId ?? ""); set({ seat: entity }); }
      resolve(r ?? { ok: false });
    });
  }),
  leave: () => {
    const { socket } = get();
    socket?.emit("leave");
    sessionStorage.removeItem(SEAT_KEY); sessionStorage.removeItem(NAME_KEY); sessionStorage.removeItem(RUN_KEY);
    set({ seat: null });
  },
  looked: () => get().socket?.emit("looked"),
  playerAct: (type, payload) => new Promise((resolve) => {
    const { socket } = get();
    if (!socket) return resolve({ ok: false, reason: "not connected" });
    // Prefer the live seat, but fall back to the saved one: after a server-side seat
    // release the store's seat may be briefly out of sync with sessionStorage.
    const seat = get().seat ?? sessionStorage.getItem(SEAT_KEY);
    if (!seat) return resolve({ ok: false, reason: "not seated" });
    const send = (actor: string, done: (r: any) => void) => socket.emit("playerAct", { type, actor, payload }, (r: any) => done(r ?? { ok: false }));
    send(seat, (r) => {
      // The server dropped our seat (e.g. Control's "Start a new run") but this page
      // is still open — re-join the saved seat and retry the action once.
      if (r?.reason === "join a seat first") {
        socket.emit("join", { entity: seat, name: sessionStorage.getItem(NAME_KEY) ?? "", runId: sessionStorage.getItem(RUN_KEY) ?? "" }, (jr: any) => {
          if (jr?.ok) { set({ seat }); send(seat, resolve); }
          else resolve(r); // couldn't re-seat (e.g. taken by someone else) — surface the original error
        });
      } else resolve(r);
    });
  }),
}));
