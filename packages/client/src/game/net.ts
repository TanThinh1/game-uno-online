import { Client, type Room } from "@colyseus/sdk";
import type { GameEvent } from "@gamebai/core";
import type { LobbyInfo, SeatSnapshot } from "@gamebai/server/protocol";
import { ROOM_NAME, type ClientIntent } from "@gamebai/shared-types";
import { buzz, playSfx } from "./audio";
import { describeEvent } from "./describe";
import { t } from "./i18n";
import { cuesForEvents } from "./sounds";
import { appPath } from "./paths";
import { toast, useGame } from "./store";

const SESSION_KEY = "bcv:phien";
const NAME_KEY = "bcv:ten";

/** Địa chỉ server: biến môi trường khi triển khai, mặc định cùng máy cổng 2567. */
export function serverUrl(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return fromEnv;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.hostname}:2567`;
}

/**
 * Gọi /__healthcheck để đánh thức server. Bản staging chạy gói miễn phí, server ngủ khi không
 * ai chơi và cần khoảng một phút để dậy. Trả về true khi server trả lời.
 */
export async function wakeServer(timeoutMs = 120_000): Promise<boolean> {
  const url = `${serverUrl().replace(/^ws/, "http").replace(/\/$/, "")}/__healthcheck`;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) return true;
    } catch {
      // Server chưa dậy hoặc mạng chập chờn: thử lại.
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}

export function savedName(): string {
  return localStorage.getItem(NAME_KEY) ?? "";
}

let client: Client | null = null;
function getClient() {
  client ??= new Client(serverUrl());
  return client;
}

/** Lỗi server (tiếng Việt) để hiện cho người chơi. */
function messageOf(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  if (/not found|no rooms found|locked/i.test(text)) return t("errNoRoom");
  if (/fetch|network|ECONNREFUSED|websocket/i.test(text)) return t("errNetwork");
  return text;
}

function attach(room: Room) {
  useGame.setState({
    room,
    status: "room",
    reconnecting: false,
    lobby: null,
    snap: null,
    log: [],
    pendingEvents: [],
  });
  sessionStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ token: room.reconnectionToken, code: room.roomId }),
  );
  history.replaceState(null, "", appPath(`p/${room.roomId}`));

  room.onMessage("lobby", (lobby: LobbyInfo) => useGame.setState({ lobby }));
  room.onMessage("view", (snap: SeatSnapshot | null) => {
    const current = useGame.getState().snap;
    if (snap && current && snap.version < current.version) return;
    const isMyTurn = (x: SeatSnapshot | null) =>
      !!x && x.view.phase === "playing" && x.view.current === x.view.seat;
    if (isMyTurn(snap) && !isMyTurn(current)) {
      playSfx("turn");
      buzz(30);
    }
    useGame.setState({ snap, clockSkew: snap ? Date.now() - snap.serverNow : 0 });
  });
  room.onMessage("events", (events: GameEvent[]) => {
    const { lobby, snap } = useGame.getState();
    const names = lobby?.players.map((p) => p.name) ?? [];
    const cues = cuesForEvents(events, snap?.view.seat ?? -1);
    cues.sfx.forEach((name, i) => setTimeout(() => playSfx(name), i * 90));
    if (cues.vibrate) buzz(cues.vibrate);
    const lines = events
      .map((e) => describeEvent(e, names, snap?.view.seat ?? -1))
      .filter((l): l is string => !!l);
    useGame.setState((s) => ({
      pendingEvents: [...s.pendingEvents, ...events],
      log: [...s.log, ...lines].slice(-30),
    }));
  });
  room.onMessage("error", (e: { message: string }) => toast(e.message, "error"));
  room.onMessage("players", () => {});
  room.onMessage("pong", () => {});
  room.onDrop(() => useGame.setState({ reconnecting: true }));
  room.onReconnect(() => {
    useGame.setState({ reconnecting: false });
    room.send("sync", {});
  });
  room.onLeave(() => {
    if (useGame.getState().room !== room) return;
    sessionStorage.removeItem(SESSION_KEY);
    useGame.setState({ room: null, status: "home", lobby: null, snap: null, reconnecting: false });
    history.replaceState(null, "", appPath());
  });
  // Gắn xong bộ nghe tin thì xin lại toàn bộ trạng thái.
  room.send("sync", {});
}

async function connect(open: () => Promise<Room>) {
  useGame.setState({ status: "connecting" });
  try {
    attach(await open());
    return true;
  } catch (e) {
    useGame.setState({ status: "home" });
    toast(messageOf(e), "error");
    return false;
  }
}

export function createRoom(name: string) {
  localStorage.setItem(NAME_KEY, name);
  return connect(() => getClient().create(ROOM_NAME, { name }));
}

export function joinRoom(code: string, name: string) {
  localStorage.setItem(NAME_KEY, name);
  return connect(() => getClient().joinById(code.trim().toUpperCase(), { name }));
}

/** Chơi ngay với 3 máy mức Thường. */
export async function playWithBots(name: string) {
  if (!(await createRoom(name))) return;
  send({ t: "setBots", count: 3, level: "thuong" });
  send({ t: "start" });
}

let resuming: Promise<boolean> | null = null;

/**
 * Tải lại trang giữa ván: dùng token đã lưu để vào lại đúng ghế.
 * Chỉ chạy một lần (React StrictMode gọi effect hai lần), thử lại vài lần vì server
 * có thể chưa kịp ghi nhận kết nối cũ đã đứt.
 */
export function resumeSavedSession(): Promise<boolean> {
  resuming ??= (async () => {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    const { token } = JSON.parse(raw) as { token: string };
    useGame.setState({ status: "connecting" });
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        attach(await getClient().reconnect(token));
        return true;
      } catch {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
    sessionStorage.removeItem(SESSION_KEY);
    useGame.setState({ status: "home" });
    toast(t("errResume"), "error");
    return false;
  })();
  return resuming;
}

export function send(intent: ClientIntent) {
  const room = useGame.getState().room;
  if (!room) return;
  const { t, ...payload } = intent;
  room.send(t, payload);
}

export async function leaveRoom() {
  const room = useGame.getState().room;
  sessionStorage.removeItem(SESSION_KEY);
  useGame.setState({ room: null, status: "home", lobby: null, snap: null });
  history.replaceState(null, "", appPath());
  await room?.leave();
}
