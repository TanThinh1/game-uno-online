import { useSettings } from "./settings";
import { Client } from "@colyseus/sdk";
import type { GameEvent } from "@gamebai/core";
import type { LobbyInfo, SeatSnapshot } from "@gamebai/server/protocol";
import { ROOM_NAME, type ClientIntent } from "@gamebai/shared-types";
import { buzz, playSfx } from "./audio";
import { describeEvent } from "./describe";
import { LocalRoom } from "./localRoom";
import { localizeLobby, serverErrorText } from "./serverErrors";
import { track } from "./telemetry";
import { t } from "./i18n";
import { cuesForEvents } from "./sounds";
import { appPath } from "./paths";
import { serverHttpUrl, serverUrl } from "./serverUrl";

export { serverUrl };
import { toast, useGame, type RoomLike } from "./store";

const SESSION_KEY = "bcv:phien";
const NAME_KEY = "bcv:ten";

/**
 * Gọi /__healthcheck để đánh thức server. Bản staging chạy gói miễn phí, server ngủ khi không
 * ai chơi và cần khoảng một phút để dậy. Trả về true khi server trả lời.
 */
export type ServerState = "checking" | "waking" | "ready" | "down";
let serverState: ServerState = "checking";
export const getServerState = () => serverState;

export async function wakeServer(timeoutMs = 300_000): Promise<boolean> {
  const url = `${serverHttpUrl()}/__healthcheck`;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        serverState = "ready";
        return true;
      }
    } catch {
      // Server chưa dậy hoặc mạng chập chờn: thử lại.
    }
    serverState = "waking";
    await new Promise((r) => setTimeout(r, 2000));
  }
  serverState = "down";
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

/** Lỗi khi vào phòng, đổi sang chữ dễ hiểu theo ngôn ngữ đang chọn. */
function messageOf(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  if (/not found|no rooms found|locked|đã bắt đầu/i.test(text)) return t("errNoRoom");
  if (/đủ người|full/i.test(text)) return serverErrorText("ROOM_FULL", text);
  if (/fetch|network|ECONNREFUSED|websocket/i.test(text)) return t("errNetwork");
  return text;
}

function attach(room: RoomLike) {
  useGame.setState({
    room,
    status: "room",
    reconnecting: false,
    lobby: null,
    snap: null,
    log: [],
    pendingEvents: [],
  });
  if (!room.local) {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ token: room.reconnectionToken, code: room.roomId }),
    );
    history.replaceState(null, "", appPath(`p/${room.roomId}`));
  }

  room.onMessage("lobby", (lobby: LobbyInfo) => {
    const prev = useGame.getState().lobby;
    if (prev && prev.phase !== lobby.phase) trackPhase(lobby, room.local === true);
    useGame.setState({ lobby: localizeLobby(lobby) });
  });
  room.onMessage("view", (snap: SeatSnapshot | null) => {
    const current = useGame.getState().snap;
    if (snap && current && snap.version < current.version) return;
    const isMyTurn = (x: SeatSnapshot | null) =>
      !!x && x.view.phase === "playing" && x.view.current === x.view.seat;
    if (isMyTurn(snap) && !isMyTurn(current)) {
      playSfx("turn");
      buzz([70, 50, 70]);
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
  room.onMessage("error", (e: { code?: string; message: string }) =>
    toast(serverErrorText(e.code, e.message), "error"),
  );
  room.onMessage("players", () => {});
  room.onMessage("pong", () => {});
  room.onDrop(() => {
    if (!unloading) useGame.setState({ reconnecting: true });
  });
  room.onReconnect(() => {
    useGame.setState({ reconnecting: false });
    room.send("sync", {});
  });
  room.onLeave(() => {
    if (unloading || useGame.getState().room !== room) return;
    sessionStorage.removeItem(SESSION_KEY);
    useGame.setState({ room: null, status: "home", lobby: null, snap: null, reconnecting: false });
    history.replaceState(null, "", appPath());
  });
  // Gắn xong bộ nghe tin thì xin lại toàn bộ trạng thái.
  room.send("sync", {});
}

/** Ghi số liệu khi trận bắt đầu, hết ván, hết trận. */
function trackPhase(lobby: LobbyInfo, offline: boolean) {
  const humans = lobby.players.filter((p) => p.bot === null).length;
  const props = { humans, bots: lobby.players.length - humans, offline };
  if (lobby.phase === "playing" && lobby.roundNumber <= 1) track("match_started", props);
  if (lobby.phase === "roundOver" || lobby.phase === "matchOver")
    track("round_finished", { ...props, round: lobby.roundNumber });
  if (lobby.phase === "matchOver") track("match_finished", props);
}

async function connect(open: () => Promise<RoomLike>, quiet = false) {
  useGame.setState({ status: "connecting" });
  try {
    attach(await open());
    return true;
  } catch (e) {
    useGame.setState({ status: "home" });
    if (!quiet) toast(messageOf(e), "error");
    return false;
  }
}

/** Chờ lần kiểm tra máy chủ đầu tiên (mở trang xong bấm ngay) tối đa `ms`. */
async function serverReadySoon(ms: number) {
  const deadline = Date.now() + ms;
  while (serverState !== "ready" && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
  }
  return serverState === "ready";
}

export function createRoom(name: string) {
  localStorage.setItem(NAME_KEY, name);
  return connect(() => getClient().create(ROOM_NAME, { name }));
}

export function joinRoom(code: string, name: string) {
  localStorage.setItem(NAME_KEY, name);
  return connect(() => getClient().joinById(code.trim().toUpperCase(), { name }));
}

/**
 * Chơi ngay với 3 máy mức Thường. Máy chủ chưa sẵn sàng (đang ngủ, đang khởi động) hoặc mất
 * mạng thì chơi ngay trên máy này, không phải chờ.
 */
export async function playWithBots(name: string, chaos = false) {
  useGame.setState({ status: "connecting" });
  if (!navigator.onLine || !(await serverReadySoon(2500))) {
    playOffline(name, chaos);
    return;
  }
  localStorage.setItem(NAME_KEY, name);
  // Không vào được máy chủ (vừa ngủ lại, mạng chập chờn): chơi trên máy luôn.
  if (!(await connect(() => getClient().create(ROOM_NAME, { name }), true))) {
    playOffline(name, chaos);
    return;
  }
  startWithBots(chaos);
}

/** Hỗn loạn chơi với 5 máy cho bàn đông, vui; chế độ thường 3 máy. */
function startWithBots(chaos: boolean) {
  if (chaos) send({ t: "setRules", rules: { chaos: true } });
  // Người mới (chưa xong hướng dẫn): ván đầu không tính giờ, hướng dẫn hiện ngay trên bàn.
  if (!useSettings.getState().tutorialDone) send({ t: "setPractice", on: true });
  send({ t: "setBots", count: chaos ? 5 : 3, level: "thuong" });
  send({ t: "start" });
}

export function playOffline(name: string, chaos = false) {
  localStorage.setItem(NAME_KEY, name);
  attach(new LocalRoom(name));
  startWithBots(chaos);
}

let resuming: Promise<boolean> | null = null;

/**
 * Đang rời trang (tải lại, đóng tab). Firefox đóng WebSocket và chạy onclose ngay lúc rời trang;
 * thư viện Colyseus coi đó là rớt mạng, thử nối lại, thất bại rồi báo "đã rời phòng". Nếu lúc đó
 * xoá phiên đã lưu thì sau khi tải lại không vào lại được ghế cũ: đây là lỗi Firefox của luồng 4.
 */
let unloading = false;
if (typeof window !== "undefined") {
  // Firefox đóng WebSocket ngay từ lúc bắt đầu rời trang, trước cả pagehide.
  window.addEventListener("beforeunload", () => (unloading = true));
  window.addEventListener("pagehide", () => (unloading = true));
  window.addEventListener("pageshow", () => (unloading = false));
}

/**
 * Tải lại trang giữa ván: dùng token đã lưu để vào lại đúng ghế.
 * Chỉ chạy một lần (React StrictMode gọi effect hai lần), thử lại vài lần vì server
 * có thể chưa kịp ghi nhận kết nối cũ đã đứt.
 */
export function resumeSavedSession(): Promise<boolean> {
  resuming ??= (async () => {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    console.info("[bcv] vào lại bàn cũ sau khi tải lại trang");
    const { token } = JSON.parse(raw) as { token: string };
    useGame.setState({ status: "connecting" });
    // Server có thể chưa kịp ghi nhận kết nối cũ đã đứt: thử lại tới khoảng 14 giây.
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        attach(await getClient().reconnect(token));
        return true;
      } catch (e) {
        console.info(`[bcv] vào lại lần ${attempt + 1} lỗi:`, e instanceof Error ? e.message : e);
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
  if (!room?.local) sessionStorage.removeItem(SESSION_KEY);
  useGame.setState({ room: null, status: "home", lobby: null, snap: null });
  history.replaceState(null, "", appPath());
  await room?.leave();
}
