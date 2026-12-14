import { GameTable } from "@gamebai/server/table";
import type { RoomLike } from "./store";

const ME = "toi";

/**
 * Bàn chơi với máy chạy ngay trong trình duyệt, dùng đúng logic bàn của server (GameTable).
 * Dùng khi máy chủ đang ngủ, đang khởi động hoặc máy mất mạng: người chơi không phải chờ.
 */
export class LocalRoom implements RoomLike {
  readonly roomId = "MAY";
  readonly reconnectionToken = "";
  readonly local = true;
  private readonly handlers = new Map<string, ((payload: unknown) => void)[]>();
  private readonly leaveHandlers: (() => void)[] = [];
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly table: GameTable;
  private closed = false;

  constructor(name: string) {
    this.table = new GameTable(
      this.roomId,
      {
        setTimeout: (fn, ms) => {
          const id = setTimeout(() => {
            this.timers.delete(id);
            if (!this.closed) fn();
          }, ms);
          this.timers.add(id);
          return { clear: () => (clearTimeout(id), this.timers.delete(id)) };
        },
      },
      // Gửi trễ một nhịp như qua mạng, để bộ nghe tin luôn được gắn trước.
      { send: (_id, type, payload) => queueMicrotask(() => this.emit(type, payload)) },
    );
    this.table.join(ME, name);
  }

  send(type: string, payload: unknown = {}) {
    if (this.closed) return;
    if (type === "sync") {
      this.table.sendFullState(ME);
      return;
    }
    if (type === "ping") return;
    const body = typeof payload === "object" && payload !== null ? payload : {};
    this.table.handle(ME, { ...body, t: type } as Parameters<GameTable["handle"]>[1]);
  }

  onMessage<T>(type: string, cb: (payload: T) => void) {
    const list = this.handlers.get(type) ?? [];
    list.push(cb as (payload: unknown) => void);
    this.handlers.set(type, list);
  }

  onDrop() {}
  onReconnect() {}

  onLeave(cb: () => void) {
    this.leaveHandlers.push(cb);
  }

  leave() {
    if (!this.closed) {
      this.closed = true;
      for (const id of this.timers) clearTimeout(id);
      this.timers.clear();
      this.table.dispose();
      this.leaveHandlers.forEach((cb) => cb());
    }
    return Promise.resolve(0);
  }

  private emit(type: string, payload: unknown) {
    if (this.closed) return;
    this.handlers.get(type)?.forEach((cb) => cb(payload));
  }
}
