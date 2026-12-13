import { describe, expect, it } from "vitest";
import type { ClientIntent } from "@gamebai/shared-types";
import { CATCH_WINDOW_MS, GameTable, toAction, type SeatSnapshot } from "./table.js";

/** Đồng hồ giả: chạy hẹn giờ bằng tay. */
class FakeClock {
  now = 0;
  private timers: { at: number; fn: () => void; alive: boolean }[] = [];
  setTimeout(fn: () => void, ms: number) {
    const t = { at: this.now + ms, fn, alive: true };
    this.timers.push(t);
    return { clear: () => (t.alive = false) };
  }
  advance(ms: number) {
    this.now += ms;
    for (const t of this.timers.filter((t) => t.alive && t.at <= this.now)) {
      t.alive = false;
      t.fn();
    }
  }
}

function setup(players = 2, seed = 42) {
  const clock = new FakeClock();
  const inbox = new Map<string, { type: string; payload: unknown }[]>();
  const table = new GameTable(
    "ABC234",
    clock,
    {
      send: (id, type, payload) => {
        if (!inbox.has(id)) inbox.set(id, []);
        inbox.get(id)!.push({ type, payload });
      },
    },
    { seed, now: () => clock.now },
  );
  const ids = Array.from({ length: players }, (_, i) => `s${i}`);
  ids.forEach((id, i) => table.join(id, `Người ${i}`));
  const last = (id: string, type: string) =>
    [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === type)?.payload;
  return { clock, table, ids, inbox, last };
}

describe("GameTable sảnh chờ", () => {
  it("xếp ghế theo thứ tự vào, người đầu là chủ phòng", () => {
    const { table, last } = setup(3);
    expect(table.seats.map((s) => s.seat)).toEqual([0, 1, 2]);
    expect(table.isHost("s0")).toBe(true);
    expect(last("s2", "lobby")).toMatchObject({ code: "ABC234", phase: "lobby", hostSeat: 0 });
  });

  it("chỉ chủ phòng đổi luật và bắt đầu; luật sai bị từ chối", () => {
    const { table, last } = setup(2);
    table.handle("s1", { t: "start" });
    expect(last("s1", "error")).toMatchObject({ code: "NOT_HOST" });
    table.handle("s0", { t: "setRules", rules: { turnSeconds: 5 } });
    expect(last("s0", "error")).toMatchObject({ code: "INVALID_RULES" });
    table.handle("s0", { t: "setRules", rules: { jumpIn: "có" } as never });
    expect(last("s0", "error")).toMatchObject({ code: "INVALID_RULES" });
    table.handle("s0", { t: "setRules", rules: { jumpIn: true, turnSeconds: 20 } });
    expect(table.rules).toMatchObject({ jumpIn: true, turnSeconds: 20 });
    table.handle("s1", { t: "ready", ready: true });
    expect(table.seats[1]!.ready).toBe(true);
    table.handle("s0", { t: "setBots", count: 2 });
    expect(last("s0", "error")).toMatchObject({ code: "NOT_IMPLEMENTED" });
  });

  it("cần ít nhất 2 người; đủ 6 thì từ chối; đã bắt đầu thì không vào thêm", () => {
    const one = setup(1);
    one.table.handle("s0", { t: "start" });
    expect(one.last("s0", "error")).toMatchObject({ code: "NOT_ENOUGH_PLAYERS" });
    const six = setup(6);
    expect(() => six.table.join("s6", "x")).toThrow("Phòng đã đủ người");
    const two = setup(2);
    two.table.handle("s0", { t: "start" });
    expect(() => two.table.join("s9", "x")).toThrow("Ván đã bắt đầu");
  });

  it("rời phòng ở sảnh thì xếp lại ghế và chuyển chủ phòng", () => {
    const { table } = setup(3);
    table.leave("s0");
    expect(table.seats.map((s) => [s.sessionId, s.seat])).toEqual([
      ["s1", 0],
      ["s2", 1],
    ]);
    expect(table.isHost("s1")).toBe(true);
    table.leave("không có");
  });

  it("người lạ gửi ý định: NOT_SEATED; ý định lạ: UNKNOWN_INTENT", () => {
    const { table, last } = setup(2);
    table.handle("lạ", { t: "draw" });
    expect(last("lạ", "error")).toMatchObject({ code: "NOT_SEATED" });
    expect(() => toAction(0, { t: "bay" } as unknown as ClientIntent)).toThrow("không hợp lệ");
  });
});

describe("GameTable ván chơi", () => {
  it("mỗi người nhận góc nhìn riêng; hành động sai trả lỗi cho người gửi", () => {
    const { table, ids, last } = setup(2);
    table.handle("s0", { t: "start" });
    const snaps = ids.map((id) => last(id, "view") as SeatSnapshot);
    expect(snaps[0]!.view.seat).toBe(0);
    expect(snaps[1]!.view.hand.map((c) => c.id)).not.toEqual(snaps[0]!.view.hand.map((c) => c.id));
    const current = snaps[0]!.view.current;
    const other = ids[1 - current]!;
    table.handle(other, { t: "draw" });
    expect(last(other, "error")).toMatchObject({ code: "NOT_YOUR_TURN" });
    expect(last(ids[0]!, "lobby")).toMatchObject({ phase: "playing", roundNumber: 1 });
  });

  it("hết giờ lượt: server tự rút 1 rồi bỏ lượt", () => {
    const { table, clock, last, ids } = setup(2);
    table.handle("s0", { t: "setRules", rules: { turnSeconds: 10 } });
    table.handle("s0", { t: "start" });
    const before = (last("s0", "view") as SeatSnapshot).view;
    const seat = before.current;
    clock.advance(10_000);
    const after = (last(ids[0]!, "view") as SeatSnapshot).view;
    expect(after.players[seat]!.handCount).toBe(before.players[seat]!.handCount + 1);
    expect(after.current).toBe(1 - seat);
    expect(table.match!.round.timeouts[seat]).toBe(1);
  });

  it("đang chơi mà rời phòng thì giữ ghế, đánh dấu mất kết nối", () => {
    const { table } = setup(2);
    table.handle("s0", { t: "start" });
    table.leave("s1");
    expect(table.seats[1]).toMatchObject({ connected: false, seat: 1 });
    expect(() => table.start()).toThrow("Ván đang chạy");
  });

  it("chơi trọn trận 1 ván giữa 2 người, có hô và cửa sổ bắt lỗi", () => {
    const { table, clock, ids, last } = setup(2, 7);
    table.handle("s0", { t: "setRules", rules: { targetScore: 0 } });
    table.handle("s0", { t: "start" });
    let calls = 0;
    for (let step = 0; step < 2000 && table.phase === "playing"; step++) {
      const id = ids[table.match!.round.current]!;
      const { legal } = last(id, "view") as SeatSnapshot;
      const call = legal.find((a) => a.type === "callLastCard");
      if (call) {
        table.handle(id, { t: "callLastCard" });
        calls++;
      }
      const move =
        legal.find((a) => a.type === "play") ??
        legal.find((a) => a.type === "acceptPenalty") ??
        legal.find((a) => a.type === "swapWith") ??
        legal.find((a) => a.type === "draw") ??
        legal.find((a) => a.type === "pass")!;
      const intent = {
        ...move,
        t: move.type,
        ...(move.needsColor ? { chosenColor: "tim" } : {}),
      } as unknown as ClientIntent;
      table.handle(id, intent);
      clock.advance(CATCH_WINDOW_MS);
    }
    expect(table.phase).toBe("matchOver");
    const lobby = last("s1", "lobby") as { matchWinner: number; scores: number[] };
    expect(lobby.matchWinner).not.toBeNull();
    expect(lobby.scores[lobby.matchWinner]).toBe(table.match!.round.roundPoints);
    expect(calls).toBeGreaterThan(0);
    table.handle("s0", { t: "start" });
    expect(last("s0", "error")).toMatchObject({ code: "MATCH_OVER" });
    table.dispose();
  });

  it("ván xong (trận chưa xong): chủ phòng bắt đầu ván kế, người chia đổi", () => {
    const { table, last } = setup(2, 3);
    table.handle("s0", { t: "start" });
    // Dựng nhanh: ghế đang có lượt chỉ còn một lá Đổi màu rồi đánh.
    const round = table.match!.round;
    const seat = round.current;
    const playable = round.drawPile.findIndex((c) => c.type === "wild" && c.kind === "doimau");
    round.drawPile.push(...round.hands[seat]!);
    round.hands[seat] = [round.drawPile.splice(playable, 1)[0]!];
    table.handle(`s${seat}`, {
      t: "play",
      cardId: round.hands[seat]![0]!.id,
      chosenColor: "cam",
    });
    expect(table.phase).toBe("roundOver");
    table.handle("s0", { t: "start" });
    expect(table.phase).toBe("playing");
    expect(table.match!.round.dealer).toBe(1);
    expect(last("s1", "lobby")).toMatchObject({ roundNumber: 2 });
  });
});
