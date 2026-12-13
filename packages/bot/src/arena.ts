import {
  applyAction,
  createRng,
  getLegalActions,
  getPlayerView,
  startRound,
  type RoundState,
} from "@gamebai/core";
import type { Bot, BotLevel } from "./basic.js";
import type { HardBotOptions } from "./hard.js";
import { createBot } from "./index.js";

/** Đồng hồ ms (performance có ở cả Node và trình duyệt, nhưng gói này không nạp kiểu DOM). */
const now = (): number =>
  (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now();

export interface ArenaGame {
  winner: number | null;
  finished: boolean;
  errors: number;
}

/**
 * Cho các bot chơi một ván đến hết bằng core thật, xử lý cửa sổ bắt lỗi như server.
 * `levels[i]` là mức của ghế i. `onDecision` nhận thời gian (ms) của mỗi quyết định.
 */
export function playBotRound(
  levels: readonly BotLevel[],
  seed: number,
  options: { hard?: HardBotOptions; onDecision?: (level: BotLevel, ms: number) => void } = {},
): ArenaGame {
  const rng = createRng(seed ^ 0x5bd1e995);
  const random = () => rng.next();
  const bots: Bot[] = levels.map((l) => createBot(l, random, options.hard));
  let state: RoundState = startRound({ playerCount: levels.length, seed });
  let errors = 0;
  for (let step = 0; step < 3000 && state.phase === "playing"; step++) {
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
    const t0 = now();
    const action = bots[seat]!.chooseAction(
      getPlayerView(state, seat),
      getLegalActions(state, seat),
    );
    options.onDecision?.(levels[seat]!, now() - t0);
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

export interface ArenaReport {
  games: number;
  /** Tỉ lệ thắng của ghế 0 (mức levels[0]), đổi ghế xen kẽ để công bằng. */
  winRate: number;
  errors: number;
  unfinished: number;
  decisionMs: { level: BotLevel; avg: number; p95: number; max: number }[];
}

/** Đấu `games` ván giữa hai mức (2 người), đổi ai đi trước mỗi ván. */
export function runArena(
  a: BotLevel,
  b: BotLevel,
  games: number,
  options: { seed?: number; hard?: HardBotOptions } = {},
): ArenaReport {
  let wins = 0;
  let errors = 0;
  let unfinished = 0;
  const times = new Map<BotLevel, number[]>();
  for (let g = 0; g < games; g++) {
    const flip = g % 2 === 1;
    const levels: BotLevel[] = flip ? [b, a] : [a, b];
    const res = playBotRound(levels, (options.seed ?? 1) * 100_003 + g, {
      hard: options.hard,
      onDecision: (level, ms) => {
        if (!times.has(level)) times.set(level, []);
        times.get(level)!.push(ms);
      },
    });
    errors += res.errors;
    if (!res.finished) unfinished++;
    if (res.winner === (flip ? 1 : 0)) wins++;
  }
  const decisionMs = [...times].map(([level, list]) => {
    const sorted = list.slice().sort((x, y) => x - y);
    return {
      level,
      avg: list.reduce((s, x) => s + x, 0) / Math.max(1, list.length),
      p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
      max: sorted[sorted.length - 1] ?? 0,
    };
  });
  return { games, winRate: wins / games, errors, unfinished, decisionMs };
}
