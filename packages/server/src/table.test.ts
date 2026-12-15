import { describe, expect, it } from "vitest";
import { createRng } from "@gamebai/core";
import type { ClientIntent } from "@gamebai/shared-types";
import {
  CATCH_WINDOW_MS,
  GameTable,
  TAKEOVER_AFTER_DISCONNECT_MS,
  toAction,
  type LobbyInfo,
  type SeatSnapshot,
} from "./table.js";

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
  const rng = createRng(seed + 1);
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
    { seed, now: () => clock.now, random: () => rng.next() },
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

  it("đang chơi mà rời hẳn thì giữ ghế, bot đánh thay ngay", () => {
    const { table } = setup(2);
    table.handle("s0", { t: "start" });
    table.leave("s1");
    expect(table.seats[1]).toMatchObject({ connected: false, seat: 1, autoplay: true });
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
    // Trận xong: chủ phòng bắt đầu trận mới, điểm về 0.
    table.handle("s0", { t: "start" });
    expect(table.phase).toBe("playing");
    expect(table.match!.scores).toEqual([0, 0]);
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

/** Chạy đồng hồ đến khi ván xong hoặc hết số bước. */
function runUntil(clock: FakeClock, done: () => boolean, maxMs = 3_600_000) {
  for (let t = 0; t < maxMs && !done(); t += 100) clock.advance(100);
}

describe("GameTable máy (bot)", () => {
  it("chủ phòng thêm, bớt máy ở sảnh; máy luôn sẵn sàng và ngồi sau người thật", () => {
    const { table, last } = setup(2);
    table.handle("s1", { t: "setBots", count: 2 });
    expect(last("s1", "error")).toMatchObject({ code: "NOT_HOST" });
    table.handle("s0", { t: "setBots", count: 5 });
    expect(last("s0", "error")).toMatchObject({ code: "INVALID_BOTS" });
    table.handle("s0", { t: "setBots", count: 3, level: "de" });
    const lobby = last("s0", "lobby") as LobbyInfo;
    expect(lobby.players.map((p) => p.bot)).toEqual([null, null, "de", "de", "de"]);
    expect(lobby.players.slice(2).every((p) => p.ready)).toBe(true);
    table.handle("s0", { t: "setBots", count: 1 });
    expect(table.seats.map((s) => s.bot)).toEqual([null, null, "thuong"]);
  });

  it("người mới vào phòng đầy máy thì được nhường chỗ, ngồi trước máy", () => {
    const { table } = setup(1);
    table.handle("s0", { t: "setBots", count: 5 });
    expect(table.join("s1", "Minh")).toBe(1);
    expect(table.seats.map((s) => s.bot ?? s.sessionId)).toEqual([
      "s0",
      "s1",
      "thuong",
      "thuong",
      "thuong",
      "thuong",
    ]);
  });

  it("1 người và 3 máy: máy tự đánh, trận 1 ván chơi đến hết", () => {
    const { table, clock, last, inbox } = setup(1, 5);
    table.handle("s0", { t: "setRules", rules: { targetScore: 0 } });
    table.handle("s0", { t: "setBots", count: 3 });
    table.handle("s0", { t: "start" });
    runUntil(clock, () => table.phase !== "playing");
    expect(table.phase).toBe("matchOver");
    // Người thật hết giờ 3 lượt nên được máy đánh thay, không kẹt bàn.
    expect((last("s0", "lobby") as LobbyInfo).matchWinner).not.toBeNull();
    // Máy không có kết nối nên không được gửi tin.
    expect([...inbox.keys()].filter((k) => k.startsWith("bot:"))).toEqual([]);
    table.dispose();
  });

  it("hết giờ 3 lượt liên tiếp: bot đánh thay; gửi bất kỳ ý định nào thì lấy lại quyền", () => {
    const { table, clock } = setup(2, 9);
    table.handle("s0", { t: "setRules", rules: { turnSeconds: 10 } });
    table.handle("s0", { t: "start" });
    runUntil(clock, () => table.seats.every((s) => s.autoplay), 200_000);
    expect(table.seats.every((s) => s.autoplay)).toBe(true);
    table.handle("s1", { t: "resume" });
    expect(table.seats[1]!.autoplay).toBe(false);
  });

  it("mất kết nối: giữ ghế; quá 60 giây thì bot đánh thay; kết nối lại thì trả quyền", () => {
    const { table, clock, last, inbox } = setup(3, 4);
    table.handle("s0", { t: "setRules", rules: { turnSeconds: 60 } });
    table.handle("s0", { t: "start" });
    table.disconnect("s2");
    expect(table.seats[2]).toMatchObject({ connected: false, autoplay: false });
    clock.advance(TAKEOVER_AFTER_DISCONNECT_MS - 1);
    expect(table.seats[2]!.autoplay).toBe(false);
    clock.advance(1);
    expect(table.seats[2]!.autoplay).toBe(true);
    inbox.set("s2", []);
    table.reconnect("s2");
    expect(table.seats[2]).toMatchObject({ connected: true, autoplay: false });
    expect(last("s2", "view")).toBeTruthy();
    expect(last("s2", "lobby")).toBeTruthy();
    // Kết nối lại trước 60 giây thì không bị đánh thay.
    table.disconnect("s1");
    clock.advance(30_000);
    table.reconnect("s1");
    clock.advance(60_000);
    expect(table.seats[1]!.autoplay).toBe(false);
    table.disconnect("lạ");
    table.reconnect("lạ");
  });

  it("chủ phòng mất kết nối: người khác bắt đầu ván kế được; rời hẳn thì chuyển chủ phòng", () => {
    const { table, last } = setup(3, 3);
    table.handle("s0", { t: "start" });
    const round = table.match!.round;
    const seat = round.current;
    const wild = round.drawPile.findIndex((c) => c.type === "wild" && c.kind === "doimau");
    round.drawPile.push(...round.hands[seat]!);
    round.hands[seat] = [round.drawPile.splice(wild, 1)[0]!];
    table.handle(`s${seat}`, { t: "play", cardId: round.hands[seat]![0]!.id, chosenColor: "cam" });
    expect(table.phase).toBe("roundOver");
    table.handle("s1", { t: "start" });
    expect(last("s1", "error")).toMatchObject({ code: "NOT_HOST" });
    table.disconnect("s0");
    table.handle("s1", { t: "start" });
    expect(table.phase).toBe("playing");
    table.leave("s0");
    expect(table.isHost("s1")).toBe(true);
    expect(table.seats[0]!.autoplay).toBe(true);
  });

  it("máy bắt lỗi người quên hô trong cửa sổ 3 giây", () => {
    let caught = 0;
    for (let seed = 1; seed <= 30 && caught === 0; seed++) {
      const { table, clock, inbox } = setup(1, seed);
      table.handle("s0", { t: "setRules", rules: { targetScore: 0 } });
      table.handle("s0", { t: "setBots", count: 2, level: "de" });
      table.handle("s0", { t: "start" });
      runUntil(clock, () => table.phase !== "playing");
      for (const m of inbox.get("s0") ?? []) {
        if (m.type === "events")
          caught += (m.payload as { type: string }[]).filter((e) => e.type === "caught").length;
      }
    }
    expect(caught).toBeGreaterThan(0);
  });
});

describe("GameTable ván tập (người mới)", () => {
  it("ván 1 không tính giờ lượt của người thật; máy vẫn đánh; bắt đầu rồi thì không đổi", () => {
    const { table, clock, last } = setup(1, 7);
    table.handle("s0", { t: "setBots", count: 1 });
    table.handle("s0", { t: "setPractice", on: true });
    table.handle("s0", { t: "start" });
    runUntil(clock, () => table.match!.round.current === 0);
    const snap = last("s0", "view") as SeatSnapshot;
    expect(snap.turnDeadline).toBe(0);
    const hand = snap.view.players[0]!.handCount;
    clock.advance(120_000);
    const after = last("s0", "view") as SeatSnapshot;
    expect(table.match!.round.current).toBe(0);
    expect(after.view.players[0]!.handCount).toBe(hand);
    expect(table.match!.round.timeouts[0] ?? 0).toBe(0);
    table.handle("s0", { t: "setPractice", on: false });
    expect(last("s0", "error")).toMatchObject({ code: "GAME_STARTED" });
    table.dispose();
  });
});

describe("GameTable chế độ Hỗn loạn", () => {
  it("bật Hỗn loạn ép luật; tắt thì trả về mặc định", () => {
    const { table } = setup(2);
    table.handle("s0", { t: "setRules", rules: { chaos: true } });
    expect(table.rules).toMatchObject({ chaos: true, stackTakeCards: true, targetScore: 0 });
    table.handle("s0", { t: "setRules", rules: { chaos: false } });
    expect(table.rules).toMatchObject({ chaos: false, stackTakeCards: false, targetScore: 500 });
  });

  it("1 người và 5 máy Hỗn loạn: máy tự đánh, phản ứng, ván chơi đến hết", () => {
    for (const seed of [7, 8, 9]) {
      const { table, clock, last } = setup(1, seed);
      table.handle("s0", { t: "setRules", rules: { chaos: true } });
      table.setBots(5, "thuong");
      table.handle("s0", { t: "start" });
      for (let i = 0; i < 20_000 && table.match?.round.phase === "playing"; i++) clock.advance(500);
      expect(table.match?.round.phase).toBe("roundOver");
      const snap = last("s0", "view") as SeatSnapshot;
      expect(snap.view.chaos?.ranking).toHaveLength(6);
    }
  });

  it("cửa sổ phản ứng: bàn dừng chờ, hết 3 giây thì tự chịu đòn", () => {
    const { table, clock } = setup(2, 3);
    table.handle("s0", { t: "setRules", rules: { chaos: true } });
    table.handle("s1", { t: "ready", ready: true });
    table.handle("s0", { t: "start" });
    const round = table.match!.round;
    round.chaos!.hits.push({ id: 99, seat: 1, amount: 2, cards: [], from: 0, reason: "dice" });
    round.chaos!.interruptSeq++;
    const before = round.hands[1]!.length;
    // Một hành động bất kỳ để server thấy cửa sổ đang mở.
    table.handle("s0", { t: "callLastCard" });
    clock.advance(2900);
    expect(table.match!.round.chaos!.hits).toHaveLength(1);
    clock.advance(200);
    expect(table.match!.round.chaos!.hits).toHaveLength(0);
    expect(table.match!.round.hands[1]!.length).toBe(before + 2);
  });

  it("ý định Hỗn loạn: chỉ giữ trường đúng kiểu", () => {
    expect(
      toAction(1, {
        t: "play",
        cardId: 3,
        extra: { targetSeat: 2, giftCardIds: "x" as never, lockColor: "tim" },
      }),
    ).toEqual({
      type: "play",
      seat: 1,
      cardId: 3,
      chosenColor: undefined,
      extra: { targetSeat: 2, lockColor: "tim" },
    });
    expect(toAction(0, { t: "discardCards", cardIds: [1, "a" as never, 2] })).toEqual({
      type: "discardCards",
      seat: 0,
      cardIds: [1, 2],
    });
    expect(toAction(2, { t: "ghostCharge" })).toEqual({ type: "ghostCharge", seat: 2 });
  });
});
