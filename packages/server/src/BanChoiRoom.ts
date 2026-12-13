import { Room, type Client } from "@colyseus/core";
import { MAX_PLAYERS } from "@gamebai/shared-types";

/**
 * Phòng khung cho luồng 1: chỉ nhận người vào và đếm số người.
 * Luồng 2 thay bằng phòng chạy gói core (server là nguồn sự thật duy nhất).
 */
export class BanChoiRoom extends Room {
  override maxClients = MAX_PLAYERS;

  override onCreate(options: { code?: string }) {
    this.setMetadata({ code: options.code ?? null });
    this.onMessage("ping", (client) => client.send("pong", { at: Date.now() }));
  }

  override onJoin(client: Client) {
    this.broadcast("players", { count: this.clients.length }, { except: client });
  }

  override onLeave() {
    this.broadcast("players", { count: this.clients.length });
  }
}
