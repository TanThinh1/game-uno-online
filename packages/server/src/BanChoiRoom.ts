import { Room, type Client } from "@colyseus/core";
import { CLIENT_INTENT_TYPES, MAX_PLAYERS, type ClientIntent } from "@gamebai/shared-types";
import { generateRoomCode } from "./roomCode.js";
import { GameTable, TableError } from "./table.js";

/** Mã phòng đang dùng trên tiến trình server này. */
const activeCodes = new Set<string>();

export interface CreateOptions {
  name?: string;
  /** Seed cố định, chỉ dùng cho kiểm thử. */
  seed?: number;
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
    const seed = process.env.NODE_ENV !== "production" ? options.seed : undefined;
    this.table = new GameTable(
      code,
      { setTimeout: (fn, ms) => this.clock.setTimeout(fn, ms) },
      { send: (sessionId, type, payload) => this.clientById(sessionId)?.send(type, payload) },
      { seed },
    );

    for (const type of CLIENT_INTENT_TYPES) {
      this.onMessage(type, (client, payload: unknown) => {
        const body = typeof payload === "object" && payload !== null ? payload : {};
        this.table.handle(client.sessionId, { ...body, t: type } as ClientIntent);
        if (type === "start" && this.table.match) void this.lock();
      });
    }
    this.onMessage("ping", (client) => client.send("pong", { at: Date.now() }));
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
