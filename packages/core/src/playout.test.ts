/**
 * Kiểm thử thuộc tính: chơi ngẫu nhiên nhiều ván bằng hành động hợp lệ, kiểm tra bất biến mục 13,
 * và TH51 (cùng seed, cùng chuỗi hành động thì cùng trạng thái).
 */
import { COLORS, type CardColor, type RuleSet } from "@gamebai/shared-types";
import { describe, expect, it } from "vitest";
import { checkCardConservation } from "./invariants.js";
import { applyMatchAction, createMatch, startNextRound, type MatchState } from "./match.js";
import { createRng, type Rng } from "./rng.js";
import { allZones, applyAction, startRound } from "./round.js";
import type { Action, RoundState } from "./types.js";
import { getLegalActions, getPlayerView } from "./view.js";

/** Chọn một hành động ngẫu nhiên trong các hành động hợp lệ của mọi ghế (cả bắt lỗi, đánh chặn). */
function randomAction(s: RoundState, rng: Rng): Action {
  const roll = rng.next();
  if (roll < 0.03) return { type: "timeout" };
  if (roll < 0.06) return { type: "closeLastCardWindow" };
  const legal = Array.from({ length: s.playerCount }, (_, seat) => getLegalActions(s, seat)).flat();
  const pick = legal[rng.int(legal.length)]!;
  const { needsColor, bluff, ...action } = pick;
  void bluff;
  if (needsColor && (action.type === "play" || action.type === "jumpIn")) {
    return { ...action, chosenColor: COLORS[rng.int(4)] as CardColor };
  }
  return action;
}

function playRound(start: RoundState, seed: number, maxSteps = 3000) {
  const rng = createRng(seed);
  let s = start;
  const actions: Action[] = [];
  for (let step = 0; step < maxSteps && s.phase === "playing"; step++) {
    const action = randomAction(s, rng);
    const res = applyAction(s, action);
    expect(res.ok, `${JSON.stringify(action)} lỗi ${!res.ok && res.error}`).toBe(true);
    if (!res.ok) break;
    s = res.state;
    actions.push(action);
    expect(checkCardConservation(allZones(s))).toEqual([]);
    expect(s.current).toBeGreaterThanOrEqual(0);
    expect(s.current).toBeLessThan(s.playerCount);
    for (let seat = 0; seat < s.playerCount; seat++) {
      const view = getPlayerView(s, seat);
      expect(view.players.reduce((n, p) => n + p.handCount, 0)).toBe(
        s.hands.reduce((n, h) => n + h.length, 0),
      );
    }
  }
  return { state: s, actions };
}

const ruleVariants: Partial<RuleSet>[] = [
  {},
  { stackTakeCards: true },
  { sevenSwapZeroRotate: true },
  { jumpIn: true },
  { playAfterDraw: false },
  { stackTakeCards: true, sevenSwapZeroRotate: true, jumpIn: true },
];

describe("chơi ngẫu nhiên", () => {
  it("giữ bất biến 108 lá, đúng một người có lượt, mọi hành động hợp lệ đều được nhận", () => {
    let finished = 0;
    for (let i = 0; i < 120; i++) {
      const rules = ruleVariants[i % ruleVariants.length]!;
      const start = startRound({ playerCount: 2 + (i % 5), seed: i * 7919, rules });
      const { state } = playRound(start, i);
      if (state.phase === "roundOver") {
        finished++;
        expect(state.hands[state.winner!]).toHaveLength(0);
      }
    }
    expect(finished).toBeGreaterThan(80);
  }, 60_000);

  it("TH51 hai lần chạy cùng seed và cùng chuỗi hành động: trạng thái cuối giống hệt", () => {
    const start = startRound({ playerCount: 4, seed: 2026, rules: { jumpIn: true } });
    const first = playRound(start, 99);
    let replay = startRound({ playerCount: 4, seed: 2026, rules: { jumpIn: true } });
    for (const action of first.actions) {
      const res = applyAction(replay, action);
      if (!res.ok) throw new Error(res.error);
      replay = res.state;
    }
    expect(replay).toEqual(first.state);
    expect(playRound(start, 99).state).toEqual(first.state);
  }, 30_000);
});

describe("trận nhiều ván", () => {
  function playMatch(m: MatchState, seed: number) {
    const rng = createRng(seed);
    let match = m;
    for (let rounds = 0; rounds < 50 && match.winner === null; rounds++) {
      if (match.round.phase === "roundOver") match = startNextRound(match);
      while (match.round.phase === "playing") {
        const res = applyMatchAction(match, randomAction(match.round, rng));
        if (!res.ok) throw new Error(res.error);
        match = res.match;
      }
    }
    return match;
  }

  it("cộng điểm người thắng ván, đổi người chia mỗi ván, dừng khi đạt targetScore", () => {
    const m = playMatch(createMatch({ playerCount: 3, seed: 5, rules: { targetScore: 200 } }), 5);
    expect(m.winner).not.toBeNull();
    expect(m.scores[m.winner!]).toBeGreaterThanOrEqual(200);
    expect(m.round.dealer).toBe((m.roundNumber - 1) % 3);
    expect(() => startNextRound(m)).toThrow("Trận đã kết thúc");
  });

  it("targetScore 0 là chơi 1 ván", () => {
    const m = playMatch(createMatch({ playerCount: 2, seed: 8, rules: { targetScore: 0 } }), 8);
    expect(m.roundNumber).toBe(1);
    expect(m.winner).toBe(m.round.winner);
  });

  it("không bắt đầu ván mới khi ván hiện tại chưa xong; lỗi được trả về", () => {
    const m = createMatch({ playerCount: 2, seed: 1 });
    expect(() => startNextRound(m)).toThrow("chưa kết thúc");
    const res = applyMatchAction(m, { type: "pass", seat: m.round.current });
    expect(res).toMatchObject({ ok: false, error: "MUST_DRAW_FIRST" });
  });
});
