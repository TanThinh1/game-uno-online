import { describe, expect, it } from "vitest";
import {
  applyAction,
  createRng,
  getLegalActions,
  getPlayerView,
  startRound,
  type RoundState,
} from "@gamebai/core";
import { botThinkDelayMs, createBot, type Bot, type BotLevel } from "./index.js";

describe("botThinkDelayMs", () => {
  it("nằm trong khoảng 0,6 đến 1,5 giây", () => {
    expect(botThinkDelayMs(() => 0)).toBe(600);
    expect(botThinkDelayMs(() => 0.999)).toBeLessThanOrEqual(1500);
  });
});

/** Cho các bot chơi một ván đến hết bằng core thật; trả về ghế thắng và số lỗi. */
function playRound(levels: BotLevel[], seed: number) {
  const rng = createRng(seed ^ 0x5bd1e995);
  const random = () => rng.next();
  const bots: Bot[] = levels.map((l) => createBot(l, random));
  let state: RoundState = startRound({ playerCount: levels.length, seed });
  let errors = 0;
  for (let step = 0; step < 3000 && state.phase === "playing"; step++) {
    // Cửa sổ bắt lỗi: bot khác có thể bắt, nếu không thì đóng như server.
    const w = state.lastCardWindow;
    if (w) {
      const catcher = w.called ? -1 : bots.findIndex((b, i) => i !== w.seat && b.wantsToCatch());
      const res = applyAction(
        state,
        catcher >= 0
          ? { type: "catchLastCard", seat: catcher, targetSeat: w.seat }
          : { type: "closeLastCardWindow" },
      );
      if (res.ok) state = res.state;
      else errors++;
      continue;
    }
    const seat = state.current;
    const action = bots[seat]!.chooseAction(
      getPlayerView(state, seat),
      getLegalActions(state, seat),
    );
    if (!action) {
      errors++;
      break;
    }
    const res = applyAction(state, action);
    if (!res.ok) {
      errors++;
      break;
    }
    state = res.state;
  }
  return { winner: state.winner, finished: state.phase === "roundOver", errors };
}

describe("bot Dễ và Thường", () => {
  it("chơi trọn 200 ván 2 đến 6 người, không gửi hành động sai", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const n = 2 + (seed % 5);
      const levels = Array.from({ length: n }, (_, i) => (i % 2 ? "de" : "thuong") as BotLevel);
      const r = playRound(levels, seed);
      expect(r.errors, `seed ${seed}`).toBe(0);
      expect(r.finished, `seed ${seed}`).toBe(true);
    }
  });

  it("mức Thường thắng mức Dễ nhiều hơn khi đấu tay đôi", () => {
    let thuong = 0;
    const games = 300;
    for (let seed = 1; seed <= games; seed++) {
      // Đổi chỗ ngồi để không lệch vì lượt đi đầu.
      const levels: BotLevel[] = seed % 2 ? ["thuong", "de"] : ["de", "thuong"];
      const r = playRound(levels, 1000 + seed);
      if (r.winner !== null && levels[r.winner] === "thuong") thuong++;
    }
    expect(thuong / games).toBeGreaterThan(0.55);
  });

  it("không đánh lén Đổi màu rút 4 và luôn chọn màu khi đánh lá Đổi màu", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const state = startRound({ playerCount: 3, seed });
      const seat = state.current;
      const legal = getLegalActions(state, seat);
      for (const level of ["de", "thuong"] as const) {
        const a = createBot(level, () => 0.5).chooseAction(getPlayerView(state, seat), legal);
        expect(a).not.toBeNull();
        if (a!.type !== "play") continue;
        const meta = legal.find((l) => l.type === "play" && l.cardId === a!.cardId)!;
        expect(meta.bluff).toBeFalsy();
        if (meta.needsColor) expect(a!.chosenColor).toBeDefined();
      }
    }
  });

  it("không làm gì khi chưa đến lượt", () => {
    const state = startRound({ playerCount: 3, seed: 7 });
    const other = (state.current + 1) % 3;
    const bot = createBot("thuong");
    expect(bot.chooseAction(getPlayerView(state, other), getLegalActions(state, other))).toBeNull();
    expect(bot.chooseAction(getPlayerView(state, other), [])).toBeNull();
  });
});
