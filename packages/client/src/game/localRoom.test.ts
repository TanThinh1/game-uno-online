import { describe, expect, it } from "vitest";
import type { LobbyInfo, SeatSnapshot } from "@gamebai/server/protocol";
import { LocalRoom } from "./localRoom";
import { localizeName, serverErrorText } from "./serverErrors";

describe("LocalRoom (chơi với máy không cần mạng)", () => {
  it("thêm máy, bắt đầu, nhận góc nhìn có bài trên tay; rời thì dừng hẳn", async () => {
    const room = new LocalRoom("Hà");
    const lobbies: LobbyInfo[] = [];
    let snap: SeatSnapshot | null = null;
    const errors: unknown[] = [];
    let left = false;
    room.onMessage<LobbyInfo>("lobby", (l) => lobbies.push(l));
    room.onMessage<SeatSnapshot | null>("view", (v) => (snap = v));
    room.onMessage("error", (e) => errors.push(e));
    room.onLeave(() => (left = true));

    room.send("sync");
    room.send("setBots", { count: 3, level: "de" });
    room.send("start");
    await new Promise((r) => setTimeout(r, 0));

    const last = lobbies.at(-1)!;
    expect(last.phase).toBe("playing");
    expect(last.players).toHaveLength(4);
    expect(last.players[0]!.name).toBe("Hà");
    expect(snap!.view.hand.length).toBeGreaterThan(0);
    expect(errors).toEqual([]);

    // Lỗi luật đi về kênh "error" như server thật.
    room.send("start");
    await new Promise((r) => setTimeout(r, 0));
    expect(errors).toHaveLength(1);

    await room.leave();
    expect(left).toBe(true);
    const count = lobbies.length;
    room.send("sync");
    await new Promise((r) => setTimeout(r, 0));
    expect(lobbies.length).toBe(count);
  });
});

describe("dịch lỗi và tên mặc định của server", () => {
  it("tiếng Anh dịch theo mã, tiếng Việt giữ lời nhắn chi tiết", () => {
    expect(serverErrorText("NOT_HOST", "Chỉ chủ phòng làm được việc này", "en")).toBe(
      "Only the host can do that",
    );
    expect(serverErrorText("NOT_ENOUGH_PLAYERS", "Cần ít nhất 2 người", "vi")).toBe(
      "Cần ít nhất 2 người",
    );
    expect(serverErrorText("LA_LAM", "Lỗi lạ", "en")).toBe("Lỗi lạ");
  });
  it("tên máy và tên người chơi mặc định", () => {
    expect(localizeName("Máy Mây", true, "en")).toBe("Bot Mây");
    expect(localizeName("Máy Mây", true, "vi")).toBe("Máy Mây");
    expect(localizeName("Người chơi 2", false, "en")).toBe("Player 2");
    expect(localizeName("Máy tính", false, "en")).toBe("Máy tính");
  });
});
