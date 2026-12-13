import type { LegalAction, PlayerAction, PlayerView } from "@gamebai/core";
import { COLORS, type Card, type CardColor } from "@gamebai/shared-types";

/**
 * Bot chơi bài. Mức Dễ và Thường dùng luật kinh nghiệm ở file này; mức Khó (hard.ts) dùng
 * mô phỏng Monte Carlo với chính bot Thường làm người chơi giả lập.
 * Bot chỉ nhận góc nhìn của chính nó (PlayerView), không bao giờ thấy bài người khác,
 * và chỉ chọn trong danh sách hành động hợp lệ do core trả về.
 */
export type BotLevel = "de" | "thuong" | "kho";

export const BOT_LEVEL_NAMES: Record<BotLevel, string> = {
  de: "Dễ",
  thuong: "Thường",
  kho: "Khó",
};

export interface Bot {
  readonly level: BotLevel;
  /** Hành động bot chọn cho lượt này, hoặc null nếu không có gì để làm. */
  chooseAction(view: PlayerView, legal: readonly LegalAction[]): PlayerAction | null;
  /** Có bắt lỗi người quên hô "Một lá!" không (gọi một lần cho mỗi cửa sổ bắt lỗi). */
  wantsToCatch(): boolean;
}

/** Độ trễ giả lập để bot giống người (0,6 đến 1,5 giây). */
export function botThinkDelayMs(random: () => number = Math.random): number {
  return Math.round(600 + random() * 900);
}

/** Xác suất theo mức (đặc tả mục 15: bot bắt lỗi với xác suất theo mức khó). */
export const PROFILE = {
  de: { forgetCall: 0.3, catchChance: 0.25, challengeChance: 0, playDrawn: 0.5 },
  thuong: { forgetCall: 0, catchChance: 0.6, challengeChance: 0.25, playDrawn: 1 },
  kho: { forgetCall: 0, catchChance: 0.9, challengeChance: 0.35, playDrawn: 1 },
} as const;

/** Bot luật kinh nghiệm (Dễ, Thường; "kho" ở đây chỉ là hồ sơ xác suất, dùng làm nền cho bot Khó). */
export function createBasicBot(level: BotLevel, random: () => number = Math.random): Bot {
  const p = PROFILE[level];
  return {
    level,
    wantsToCatch: () => random() < p.catchChance,
    chooseAction(view, legal) {
      if (legal.length === 0) return null;
      const seat = view.seat;
      const find = <T extends LegalAction["type"]>(type: T) =>
        legal.find((a): a is Extract<LegalAction, { type: T }> => a.type === type);

      const plays = legal.filter(
        (a): a is Extract<LegalAction, { type: "play" }> => a.type === "play" && !a.bluff,
      );

      // Chỉ hành động trong lượt của mình (bắt lỗi do server hỏi riêng qua wantsToCatch).
      if (view.current !== seat || view.phase !== "playing") return null;

      if (view.pendingPenalty) {
        const stack = pickPlay(level, view, plays, random);
        if (stack) return stack;
        const challenge = find("challenge");
        if (challenge && random() < p.challengeChance) return strip(challenge);
        return strip(find("acceptPenalty") ?? legal[0]!);
      }

      if (view.pendingSwap === seat) {
        const swaps = legal.filter(
          (a): a is Extract<LegalAction, { type: "swapWith" }> => a.type === "swapWith",
        );
        if (swaps.length) {
          const target =
            level === "de"
              ? swaps[Math.floor(random() * swaps.length)]!
              : swaps.reduce((best, a) =>
                  handCount(view, a.targetSeat) < handCount(view, best.targetSeat) ? a : best,
                );
          return strip(target);
        }
      }

      // Hô trước khi đánh lá áp chót (mức Dễ đôi khi quên).
      const call = find("callLastCard");
      if (call && view.hand.length === 2 && random() >= p.forgetCall) return strip(call);

      if (view.drawnCardId !== null) {
        const drawn = plays.find((a) => a.cardId === view.drawnCardId);
        if (drawn && random() < p.playDrawn) return withColor(level, view, drawn, random);
        return strip(find("pass") ?? legal[0]!);
      }

      const play = pickPlay(level, view, plays, random);
      if (play) return play;
      const fallback = find("draw") ?? find("pass");
      return fallback ? strip(fallback) : null;
    },
  };
}

function handCount(view: PlayerView, seat: number) {
  return view.players[seat]?.handCount ?? Infinity;
}

/** Bỏ các cờ gợi ý (needsColor, bluff) để còn lại hành động gửi được cho core. */
export function strip(a: LegalAction): PlayerAction {
  const rest: Partial<LegalAction> = { ...a };
  delete rest.needsColor;
  delete rest.bluff;
  return rest as PlayerAction;
}

function pickPlay(
  level: BotLevel,
  view: PlayerView,
  plays: Extract<LegalAction, { type: "play" }>[],
  random: () => number,
): PlayerAction | null {
  if (plays.length === 0) return null;
  if (level === "de") {
    return withColor(level, view, plays[Math.floor(random() * plays.length)]!, random);
  }
  const byId = new Map(view.hand.map((c) => [c.id, c]));
  const next = (view.seat + view.direction + view.players.length) % view.players.length;
  const nextIsClose = handCount(view, next) <= 2;
  const colorCount = countColors(view.hand);
  let best = plays[0]!;
  let bestScore = -Infinity;
  for (const a of plays) {
    const card = byId.get(a.cardId);
    if (!card) continue;
    const score = scoreCard(card, nextIsClose, colorCount) + random() * 0.5;
    if (score > bestScore) {
      best = a;
      bestScore = score;
    }
  }
  return withColor(level, view, best, random);
}

/**
 * Điểm ưu tiên của mức Thường: giữ lá Đổi màu cho lúc kẹt, đánh lá thuộc màu mình có nhiều,
 * dồn lá chức năng khi người kế sắp hết bài.
 */
function scoreCard(card: Card, nextIsClose: boolean, colorCount: Record<CardColor, number>) {
  if (card.type === "wild") {
    if (nextIsClose) return card.kind === "doimau4" ? 9 : 2;
    return card.kind === "doimau4" ? -6 : -4;
  }
  let score = colorCount[card.color];
  if (card.type === "action") score += nextIsClose ? 8 : 1.5;
  else score += card.value / 10;
  return score;
}

export function countColors(hand: readonly Card[], exceptId?: number) {
  const count = { tim: 0, cam: 0, ngoc: 0, hong: 0 } as Record<CardColor, number>;
  for (const c of hand) if (c.type !== "wild" && c.id !== exceptId) count[c.color]++;
  return count;
}

function withColor(
  level: BotLevel,
  view: PlayerView,
  a: Extract<LegalAction, { type: "play" }>,
  random: () => number,
): PlayerAction {
  const action = strip(a) as Extract<PlayerAction, { type: "play" }>;
  if (!a.needsColor) return action;
  if (level === "de") {
    return { ...action, chosenColor: COLORS[Math.floor(random() * COLORS.length)]! };
  }
  const count = countColors(view.hand, a.cardId);
  const max = Math.max(...COLORS.map((c) => count[c]));
  const top = COLORS.filter((c) => count[c] === max);
  return { ...action, chosenColor: top[Math.floor(random() * top.length)]! };
}
