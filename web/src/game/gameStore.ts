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
  setPin: (p: string) => void;
  connect: () => void;
  control: (type: string, payload?: any) => Promise<{ ok: boolean; reason?: string; error?: string }>;
  join: (entity: string, name: string) => Promise<{ ok: boolean; reason?: string }>;
  leave: () => void;
  looked: () => void;
  // A seated player's action: always as their own entity (the server re-checks).
  playerAct: (type: string, payload?: any) => Promise<{ ok: boolean; reason?: string }>;
}

const SEAT_KEY = "puente.seat", NAME_KEY = "puente.name", PIN_KEY = "puente.pin";
// The Control page gates every facilitator action on this PIN. It starts at the
// server default ("0000") so a fresh Control page works out of the box; a custom PIN
// the facilitator types is remembered across reloads. (An empty PIN meant every
// button — Next round, Start a new run — returned "bad PIN".)
const initialPin = (() => { try { return localStorage.getItem(PIN_KEY) ?? "0000"; } catch { return "0000"; } })();

export const useGame = create<GameState>((set, get) => ({
  socket: null, snap: null, connected: false, pin: initialPin, seat: null,
  setPin: (p) => { try { localStorage.setItem(PIN_KEY, p); } catch { /* storage unavailable */ } set({ pin: p }); },
  connect: () => {
    if (get().socket) return;
    const socket = io({ transports: ["websocket", "polling"] });
    // Re-claim the saved seat (server ties seats to the socket, so a fresh socket —
    // or a server-side seat release like Control's "Start a new run" — must re-join).
    // MERGE-PLAN "Joining". Guarded so overlapping state updates don't join-storm.
    let rejoining = false;
    const rejoinSaved = () => {
      const saved = sessionStorage.getItem(SEAT_KEY);
      if (!saved || rejoining) return;
      rejoining = true;
      socket.emit("join", { entity: saved, name: sessionStorage.getItem(NAME_KEY) ?? "" }, (r: any) => { rejoining = false; if (r?.ok) set({ seat: saved }); });
    };
    socket.on("connect", () => { set({ connected: true }); rejoinSaved(); });
    socket.on("disconnect", () => set({ connected: false }));
    socket.on("state", (snap: GameSnap) => {
      // If the server dropped our seat (new run, or a sweep freed it) while this page
      // stayed open, silently re-claim it so the next click isn't "join a seat first".
      const saved = sessionStorage.getItem(SEAT_KEY);
      if (saved && Array.isArray(snap?.seats) && !snap.seats.some((s) => s.entity === saved)) rejoinSaved();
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
  join: (entity, name) => new Promise((resolve) => {
    const { socket } = get();
    if (!socket) return resolve({ ok: false, reason: "not connected" });
    socket.emit("join", { entity, name }, (r: any) => {
      if (r?.ok) { sessionStorage.setItem(SEAT_KEY, entity); sessionStorage.setItem(NAME_KEY, name ?? ""); set({ seat: entity }); }
      resolve(r ?? { ok: false });
    });
  }),
  leave: () => {
    const { socket } = get();
    socket?.emit("leave");
    sessionStorage.removeItem(SEAT_KEY); sessionStorage.removeItem(NAME_KEY);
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
        socket.emit("join", { entity: seat, name: sessionStorage.getItem(NAME_KEY) ?? "" }, (jr: any) => {
          if (jr?.ok) { set({ seat }); send(seat, resolve); }
          else resolve(r); // couldn't re-seat (e.g. taken by someone else) — surface the original error
        });
      } else resolve(r);
    });
  }),
}));
