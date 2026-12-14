import { Room, type Client } from "@colyseus/core";
import { CLIENT_INTENT_TYPES, MAX_PLAYERS, type ClientIntent } from "@gamebai/shared-types";
import { captureError } from "./monitoring.js";
import { generateRoomCode } from "./roomCode.js";
import { GameTable, TableError } from "./table.js";

/** Mã phòng đang dùng trên tiến trình server này. */
const activeCodes = new Set<string>();

/** Giữ ghế chờ kết nối lại: ở sảnh ngắn, đang chơi dài (bot đánh thay sau 60 giây). */
export const RECONNECT_SECONDS_LOBBY = 30;
export const RECONNECT_SECONDS_PLAYING = 600;

export interface CreateOptions {
  name?: string;
  /** Seed cố định, chỉ dùng cho kiểm thử. */
  seed?: number;
  /** Máy đánh ngay không chờ, chỉ dùng cho kiểm thử. */
  fastBots?: boolean;
}

/**
 * Phòng chơi: mã phòng 6 ký tự chính là roomId, người khác vào bằng `joinById(mã)`.
 * Không dùng state đồng bộ của Colyseus vì mỗi người chỉ được thấy bài của mình;
 * server gửi góc nhìn riêng qua tin nhắn "view".
 */
export class BanChoiRoom extends Room {
  override maxClients = MAX_PLAYERS;
  table!: GameTable;

  override onCreate(options: CreateOptions = {}) {
    const code = generateRoomCode(activeCodes);
    activeCodes.add(code);
    this.roomId = code;
    this.setMetadata({ code });
    const testing = process.env.NODE_ENV !== "production";
    const seed = testing ? options.seed : undefined;
    const fast = testing && options.fastBots === true;
    this.table = new GameTable(
      code,
      { setTimeout: (fn, ms) => this.clock.setTimeout(fn, ms) },
      { send: (sessionId, type, payload) => this.clientById(sessionId)?.send(type, payload) },
      { seed, ...(fast ? { botDelayMs: () => 20 } : {}) },
    );

    for (const type of CLIENT_INTENT_TYPES) {
      this.onMessage(type, (client, payload: unknown) => {
        const body = typeof payload === "object" && payload !== null ? payload : {};
        try {
          this.table.handle(client.sessionId, { ...body, t: type } as ClientIntent);
        } catch (e) {
          // Lỗi luật đã được bàn gửi lại cho người chơi; tới đây là lỗi bất ngờ của server.
          captureError(e, { room: this.roomId, intent: type });
          client.send("error", { t: "error", code: "INTERNAL", message: "Máy chủ gặp lỗi" });
          return;
        }
        if (type === "start" && this.table.match) void this.lock();
      });
    }
    this.onMessage("ping", (client) => client.send("pong", { at: Date.now() }));
    // Client gửi "sync" sau khi gắn xong bộ nghe tin để nhận lại toàn bộ trạng thái.
    this.onMessage("sync", (client) => this.table.sendFullState(client.sessionId));
  }

  override onJoin(client: Client, options: { name?: string } = {}) {
    try {
      this.table.join(client.sessionId, options.name ?? "");
    } catch (e) {
      if (e instanceof TableError) throw new Error(e.message, { cause: e });
      throw e;
    }
    this.table.sendFullState(client.sessionId);
    this.broadcast("players", { count: this.clients.length }, { except: client });
  }

  /** Rớt mạng (không chủ động rời): giữ ghế để kết nối lại bằng reconnectionToken. */
  override onDrop(client: Client) {
    this.table.disconnect(client.sessionId);
    const seconds = this.table.match ? RECONNECT_SECONDS_PLAYING : RECONNECT_SECONDS_LOBBY;
    this.allowReconnection(client, seconds);
  }

  override onReconnect(client: Client) {
    this.table.reconnect(client.sessionId);
  }

  /** Rời hẳn: chủ động rời hoặc hết hạn kết nối lại. */
  override onLeave(client: Client) {
    this.table.leave(client.sessionId);
    this.broadcast("players", { count: this.clients.length });
  }

  override onDispose() {
    this.table.dispose();
    activeCodes.delete(this.roomId);
  }

  private clientById(sessionId: string) {
    return this.clients.find((c) => c.sessionId === sessionId);
  }
}
