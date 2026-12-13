import { describe, expect, it } from "vitest";
import { createRng, getLegalActions, getPlayerView, startRound } from "@gamebai/core";
import { checkCardConservation } from "@gamebai/core";
import { runArena, playBotRound } from "./arena.js";
import { candidateActions, sampleWorld } from "./hard.js";
import { createBot, type BotLevel } from "./index.js";

describe("bot Khó", () => {
  it("chơi trọn ván 2 đến 6 người cùng các mức khác, không gửi hành động sai", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const n = 2 + (seed % 5);
      const order: BotLevel[] = ["kho", "de", "thuong"];
      const levels = Array.from({ length: n }, (_, i) => order[(i + seed) % 3]!);
      const r = playBotRound(levels, seed, { hard: { simulations: 120 } });
      expect(r.errors, `seed ${seed}`).toBe(0);
      expect(r.finished, `seed ${seed}`).toBe(true);
    }
  }, 60_000);

  it("thế giới đoán khớp góc nhìn: đúng số lá mỗi người, đủ 108 lá, bài mình giữ nguyên", () => {
    const rng = createRng(5);
    for (let seed = 1; seed <= 50; seed++) {
      const state = startRound({ playerCount: 2 + (seed % 5), seed });
      const seat = state.current;
      const view = getPlayerView(state, seat);
      const world = sampleWorld(view, getLegalActions(state, seat), rng);
      expect(world.hands.map((h) => h.length)).toEqual(state.hands.map((h) => h.length));
      expect(world.hands[seat]).toEqual(state.hands[seat]);
      expect(world.drawPile).toHaveLength(state.drawPile.length);
      expect(checkCardConservation([world.drawPile, world.discard, ...world.hands])).toEqual([]);
    }
  });

  it("ứng viên luôn có màu cho lá Đổi màu và không trùng nhau", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const state = startRound({ playerCount: 3, seed });
      const seat = state.current;
      const cands = candidateActions(getPlayerView(state, seat), getLegalActions(state, seat));
      const keys = cands.map((a) => JSON.stringify(a));
      expect(new Set(keys).size).toBe(keys.length);
      for (const a of cands) {
        if (a.type !== "play") continue;
        const card = state.hands[seat]!.find((c) => c.id === a.cardId)!;
        if (card.type === "wild") expect(a.chosenColor).toBeDefined();
      }
    }
  });

  it("không làm gì khi chưa đến lượt", () => {
    const state = startRound({ playerCount: 3, seed: 7 });
    const other = (state.current + 1) % 3;
    const bot = createBot("kho");
    expect(bot.chooseAction(getPlayerView(state, other), getLegalActions(state, other))).toBeNull();
  });

  it("thắng bot Dễ khi đấu tay đôi (bản rút gọn của công cụ đấu bot)", () => {
    const r = runArena("kho", "de", 80, { seed: 3, hard: { simulations: 300 } });
    expect(r.errors).toBe(0);
    expect(r.winRate).toBeGreaterThan(0.6);
  }, 60_000);
});
