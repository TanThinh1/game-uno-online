import type { RuleSet } from "@gamebai/shared-types";
import { applyAction, resolveRules, startRound } from "./round.js";
import type { Action, ErrorCode, GameEvent, RoundState } from "./types.js";

/** Một trận gồm nhiều ván, đến khi có người đạt targetScore (đặc tả mục 9). */
export interface MatchState {
  playerCount: number;
  rules: RuleSet;
  seed: number;
  scores: number[];
  roundNumber: number;
  round: RoundState;
  /** Người thắng trận; null khi trận chưa xong. */
  winner: number | null;
}

export interface CreateMatchOptions {
  playerCount: number;
  seed: number;
  rules?: Partial<RuleSet>;
}

/** Seed của từng ván suy ra từ seed trận, để xem lại cả trận chỉ cần một seed. */
export function roundSeed(matchSeed: number, roundNumber: number): number {
  return (matchSeed ^ Math.imul(roundNumber, 0x9e3779b1)) >>> 0;
}

export function createMatch(options: CreateMatchOptions): MatchState {
  const rules = resolveRules(options.rules);
  return {
    playerCount: options.playerCount,
    rules,
    seed: options.seed,
    scores: Array.from({ length: options.playerCount }, () => 0),
    roundNumber: 1,
    round: startRound({
      playerCount: options.playerCount,
      seed: roundSeed(options.seed, 1),
      dealer: 0,
      rules,
    }),
    winner: null,
  };
}

export type MatchResult =
  | { ok: true; match: MatchState; events: GameEvent[] }
  | { ok: false; error: ErrorCode; message: string };

/** Áp dụng hành động vào ván hiện tại; ván xong thì cộng điểm và xét thắng trận. */
export function applyMatchAction(match: MatchState, action: Action): MatchResult {
  const res = applyAction(match.round, action);
  if (!res.ok) return res;
  const next: MatchState = { ...match, scores: match.scores.slice(), round: res.state };
  const winner = res.state.winner;
  if (res.state.phase === "roundOver" && winner !== null) {
    next.scores[winner]! += res.state.roundPoints;
    const target = match.rules.targetScore;
    if (target === 0 || next.scores[winner]! >= target) next.winner = winner;
  }
  return { ok: true, match: next, events: res.events };
}

/** Bắt đầu ván kế tiếp; người chia chuyển sang ghế kế tiếp theo chiều kim đồng hồ. */
export function startNextRound(match: MatchState): MatchState {
  if (match.round.phase !== "roundOver") throw new Error("Ván hiện tại chưa kết thúc");
  if (match.winner !== null) throw new Error("Trận đã kết thúc");
  const roundNumber = match.roundNumber + 1;
  return {
    ...match,
    roundNumber,
    round: startRound({
      playerCount: match.playerCount,
      seed: roundSeed(match.seed, roundNumber),
      dealer: (match.round.dealer + 1) % match.playerCount,
      rules: match.rules,
    }),
  };
}
