import type { Card, CardColor, RuleSet } from "@gamebai/shared-types";
import { canStackOn, hasColorInHand, isIdenticalToTop, matchesTop, topCard } from "./rules.js";
import type { LastCardWindow, PlayerAction, RoundState } from "./types.js";

/** Góc nhìn của một ghế: chỉ thấy bài của mình, người khác chỉ có số lá (bất biến mục 13). */
export interface PlayerView {
  seat: number;
  hand: Card[];
  players: { seat: number; handCount: number }[];
  topCard: Card;
  /**
   * Các lá đang nằm trên chồng bài đã đánh (thông tin công khai, ai cũng đã thấy). Lá đỉnh là
   * phần tử cuối. Bot Khó dùng để đếm lá.
   */
  discard: Card[];
  currentColor: CardColor | null;
  current: number;
  direction: 1 | -1;
  dealer: number;
  drawPileCount: number;
  phase: RoundState["phase"];
  rules: RuleSet;
  /** Phạt đang chờ người có lượt; không lộ người đánh ĐM4 có đánh lén hay không. */
  pendingPenalty: { amount: number; kind: "rut2" | "doimau4"; challengeable: boolean } | null;
  pendingSwap: number | null;
  /** Lá vừa rút được đánh ngay; chỉ có trong góc nhìn của chính người rút. */
  drawnCardId: number | null;
  hasDrawn: boolean;
  lastCardWindow: LastCardWindow | null;
  lastPlayedBy: number | null;
  winner: number | null;
  roundPoints: number;
}

export function getPlayerView(state: RoundState, seat: number): PlayerView {
  const mine = state.current === seat;
  return {
    seat,
    hand: state.hands[seat]!.map((c) => ({ ...c })),
    players: state.hands.map((h, i) => ({ seat: i, handCount: h.length })),
    topCard: { ...topCard(state) },
    discard: state.discard.map((c) => ({ ...c })),
    currentColor: state.currentColor,
    current: state.current,
    direction: state.direction,
    dealer: state.dealer,
    drawPileCount: state.drawPile.length,
    phase: state.phase,
    rules: { ...state.rules },
    pendingPenalty: state.pendingPenalty
      ? {
          amount: state.pendingPenalty.amount,
          kind: state.pendingPenalty.kind,
          challengeable: state.pendingPenalty.challenge !== null,
        }
      : null,
    pendingSwap: state.pendingSwap,
    drawnCardId: mine ? state.drawnCardId : null,
    hasDrawn: mine && state.hasDrawn,
    lastCardWindow: state.lastCardWindow ? { ...state.lastCardWindow } : null,
    lastPlayedBy: state.lastPlayedBy,
    winner: state.winner,
    roundPoints: state.roundPoints,
  };
}

/**
 * Hành động hợp lệ của một ghế. Lá Đổi màu trả về không kèm màu, có `needsColor: true`.
 * ĐM4 luôn có mặt để cho phép đánh lén, kèm `bluff: true` khi tay có lá cùng màu hiện tại (mục 4).
 */
export type LegalAction = PlayerAction & { needsColor?: boolean; bluff?: boolean };

export function getLegalActions(state: RoundState, seat: number): LegalAction[] {
  if (state.phase !== "playing") return [];
  const out: LegalAction[] = [];
  const hand = state.hands[seat] ?? [];

  const w = state.lastCardWindow;
  if (w && !w.called && w.seat !== seat) {
    out.push({ type: "catchLastCard", seat, targetSeat: w.seat });
  }
  if (
    (w && w.seat === seat && !w.called) ||
    (state.current === seat &&
      hand.length === 2 &&
      state.pendingPenalty === null &&
      state.pendingSwap === null &&
      state.preCalled !== seat)
  ) {
    out.push({ type: "callLastCard", seat });
  }

  const playOf = (card: Card, type: "play" | "jumpIn" = "play"): LegalAction => {
    if (card.type !== "wild") return { type, seat, cardId: card.id };
    const bluff =
      card.kind === "doimau4" &&
      state.pendingPenalty === null &&
      hasColorInHand(hand, state.currentColor, card.id);
    return { type, seat, cardId: card.id, needsColor: true, ...(bluff ? { bluff } : {}) };
  };

  if (state.current !== seat) {
    if (state.rules.jumpIn && state.pendingPenalty === null && state.pendingSwap === null) {
      for (const card of hand) {
        if (isIdenticalToTop(state, card)) out.push(playOf(card, "jumpIn"));
      }
    }
    return out;
  }

  if (state.pendingPenalty) {
    out.push({ type: "acceptPenalty", seat });
    if (state.pendingPenalty.challenge) out.push({ type: "challenge", seat });
    for (const card of hand) if (canStackOn(state, card)) out.push(playOf(card));
    return out;
  }
  if (state.pendingSwap === seat) {
    for (let t = 0; t < state.playerCount; t++) {
      if (t !== seat) out.push({ type: "swapWith", seat, targetSeat: t });
    }
    return out;
  }
  if (state.drawnCardId !== null) {
    const drawn = hand.find((c) => c.id === state.drawnCardId);
    if (drawn) out.push(playOf(drawn));
    out.push({ type: "pass", seat });
    return out;
  }
  for (const card of hand) if (matchesTop(state, card)) out.push(playOf(card));
  if (state.hasDrawn) out.push({ type: "pass", seat });
  else out.push({ type: "draw", seat });
  return out;
}
