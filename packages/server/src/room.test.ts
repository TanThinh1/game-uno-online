/**
 * Kiểm thử tích hợp qua mạng thật: 2 client tạo và vào phòng bằng mã, chơi trọn 1 ván.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { Client, type Room } from "@colyseus/sdk";
import { ROOM_CODE_ALPHABET, ROOM_NAME } from "@gamebai/shared-types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BanChoiRoom } from "./BanChoiRoom.js";
import type { LobbyInfo, SeatSnapshot } from "./table.js";

let gameServer: Server;
let url = "";

beforeAll(async () => {
  const httpServer = createServer();
  gameServer = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
    greet: false,
  });
  gameServer.define(ROOM_NAME, BanChoiRoom);
  await gameServer.listen(0);
  url = `ws://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await gameServer.gracefullyShutdown(false);
});

/**
 * Người chơi tự động: đến lượt thì hô nếu được, đánh lá hợp lệ đầu tiên, không có thì rút/bỏ lượt.
 * Mỗi hành động thành công sinh đúng một góc nhìn mới, nên trả lời mỗi góc nhìn một lần là đủ.
 */
function autoPlay(room: Room) {
  let lobby: LobbyInfo | null = null;
  const errors: string[] = [];
  room.onMessage("lobby", (m: LobbyInfo) => (lobby = m));
  room.onMessage("events", () => {});
  room.onMessage("players", () => {});
  room.onMessage("error", (e: { code: string }) => errors.push(e.code));
  room.onMessage("view", (snap: SeatSnapshot | null) => {
    if (!snap || snap.view.current !== snap.view.seat || snap.view.phase !== "playing") return;
    const legal = snap.legal;
    // Mỗi góc nhìn chỉ gửi một hành động: hô trước, góc nhìn sau mới đánh.
    if (legal.some((a) => a.type === "callLastCard")) return room.send("callLastCard", {});
    const move =
      legal.find((a) => a.type === "play") ??
      legal.find((a) => a.type === "acceptPenalty") ??
      legal.find((a) => a.type === "swapWith") ??
      legal.find((a) => a.type === "draw") ??
      legal.find((a) => a.type === "pass");
    if (!move) return;
    const payload: Record<string, unknown> = { ...move };
    for (const key of ["type", "seat", "needsColor", "bluff"]) delete payload[key];
    if (move.needsColor) payload.chosenColor = "ngoc";
    room.send(move.type, payload);
  });
  return { lobby: () => lobby as LobbyInfo | null, errors };
}

function waitFor(cond: () => boolean, ms = 15_000) {
  return new Promise<void>((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (cond()) return resolve();
      if (Date.now() - started > ms) return reject(new Error("Hết thời gian chờ"));
      setTimeout(tick, 20);
    };
    tick();
  });
}

describe("phòng ban_choi", () => {
  it("mã phòng 6 ký tự là roomId; người thứ hai vào bằng mã", async () => {
    const host = await new Client(url).create(ROOM_NAME, { name: "Chủ" });
    expect(host.roomId).toMatch(new RegExp(`^[${ROOM_CODE_ALPHABET}]{6}$`));
    const guest = await new Client(url).joinById(host.roomId, { name: "Khách" });
    const a = autoPlay(host);
    autoPlay(guest);
    await waitFor(() => a.lobby()?.players.length === 2);
    expect(a.lobby()!.players.map((p) => p.name)).toEqual(["Chủ", "Khách"]);
    await guest.leave();
    await host.leave();
  });

  it("2 người chơi trọn 1 ván qua mạng", async () => {
    const host = await new Client(url).create(ROOM_NAME, { name: "A", seed: 11 });
    const guest = await new Client(url).joinById(host.roomId, { name: "B" });
    const a = autoPlay(host);
    const b = autoPlay(guest);
    await waitFor(() => a.lobby()?.players.length === 2);
    host.send("setRules", { rules: { targetScore: 0 } });
    host.send("start", {});
    await waitFor(() => a.lobby()?.phase === "matchOver" && b.lobby()?.phase === "matchOver");
    const final = a.lobby()!;
    expect(final.matchWinner).not.toBeNull();
    expect(final.scores[final.matchWinner!]).toBeGreaterThan(0);
    expect(a.errors).toEqual([]);
    expect(b.errors).toEqual([]);
    // Phòng đã khoá khi bắt đầu: người mới không vào được.
    await expect(new Client(url).joinById(host.roomId)).rejects.toThrow();
    await guest.leave();
    await host.leave();
  }, 30_000);

  it("2 người và 2 máy chơi trọn 1 ván qua mạng", async () => {
    const host = await new Client(url).create(ROOM_NAME, { name: "A", seed: 21, fastBots: true });
    const guest = await new Client(url).joinById(host.roomId, { name: "B" });
    const a = autoPlay(host);
    const b = autoPlay(guest);
    await waitFor(() => a.lobby()?.players.length === 2);
    host.send("setRules", { rules: { targetScore: 0 } });
    host.send("setBots", { count: 2 });
    await waitFor(() => a.lobby()?.players.length === 4);
    expect(a.lobby()!.players.map((p) => p.bot)).toEqual([null, null, "thuong", "thuong"]);
    host.send("start", {});
    await waitFor(() => a.lobby()?.phase === "matchOver", 60_000);
    expect(a.errors).toEqual([]);
    expect(b.errors).toEqual([]);
    await guest.leave();
    await host.leave();
  }, 70_000);

  it("rớt mạng giữa ván: giữ ghế, kết nối lại bằng token thì nhận lại bài của mình", async () => {
    const host = await new Client(url).create(ROOM_NAME, { name: "A", seed: 5 });
    const guestClient = new Client(url);
    const guest = await guestClient.joinById(host.roomId, { name: "B" });
    guest.reconnection.enabled = false;
    const a = autoPlay(host);
    let guestView: SeatSnapshot | null = null;
    guest.onMessage("view", (v: SeatSnapshot) => (guestView = v));
    guest.onMessage("lobby", () => {});
    guest.onMessage("events", () => {});
    guest.onMessage("players", () => {});
    await waitFor(() => a.lobby()?.players.length === 2);
    host.send("start", {});
    await waitFor(() => guestView !== null);
    const token = guest.reconnectionToken;
    const hand = (guestView as SeatSnapshot | null)!.view.hand.length;
    await guest.leave(false);
    await waitFor(() => a.lobby()?.players[1]?.connected === false);

    const back = await new Client(url).reconnect(token);
    let view: SeatSnapshot | null = null;
    back.onMessage("view", (v: SeatSnapshot) => (view = v));
    back.onMessage("lobby", () => {});
    back.onMessage("events", () => {});
    back.onMessage("players", () => {});
    back.send("sync", {});
    await waitFor(() => view !== null);
    expect(view!.view.seat).toBe(1);
    expect(view!.view.hand.length).toBeGreaterThanOrEqual(hand - 1);
    await waitFor(() => a.lobby()?.players[1]?.connected === true);
    await back.leave();
    await waitFor(() => a.lobby()?.players[1]?.autoplay === true);
    await host.leave();
  }, 30_000);
});
