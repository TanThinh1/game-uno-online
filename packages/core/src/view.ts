import type { Card, CardColor, RuleSet } from "@gamebai/shared-types";
import { chaosRanking, chaosTitles, interruptOpen, mustPlay, type ChaosTitle } from "./chaos.js";
import { jumpInEnabled } from "./round.js";
import {
  activeSeats,
  canStackOn,
  hasColorInHand,
  hasLasting,
  isIdenticalToTop,
  matchesTop,
  topCard,
} from "./rules.js";
import type {
  ChaosLasting,
  ChaosState,
  HitReason,
  LastCardWindow,
  PlayerAction,
  RoundState,
} from "./types.js";

/** Phần Hỗn loạn của góc nhìn: giờ nổ Mây Giông được giấu. */
export interface ChaosView {
  meter: number;
  eliminated: number[];
  bomb: { holder: number; power: number } | null;
  lock: { color: CardColor; by: number; turnsLeft: number } | null;
  effects: ChaosLasting[];
  rain: { count: number; lastBy: number } | null;
  hits: { id: number; seat: number; amount: number; from: number | null; reason: HitReason }[];
  discards: { seat: number; count: number }[];
  interruptSeq: number;
  /** Mình là hồn ma và nạp được thanh lúc này. */
  ghostReady: boolean;
  lastEvent: ChaosState["lastEvent"];
  /** Trăng Rằm: bài mọi người lộ ra. */
  revealedHands: Card[][] | null;
  ranking: number[];
  titles: { title: ChaosTitle; seat: number }[];
}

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
  chaos: ChaosView | null;
}

function chaosView(state: RoundState, seat: number): ChaosView | null {
  const c = state.chaos;
  if (!c) return null;
  const over = state.phase === "roundOver";
  return {
    meter: c.meter,
    eliminated: c.eliminated.slice(),
    bomb: c.bomb ? { holder: c.bomb.holder, power: c.bomb.power } : null,
    lock: c.lock ? { ...c.lock } : null,
    effects: c.effects.map((e) => ({ ...e })),
    rain: c.rain ? { ...c.rain } : null,
    hits: c.hits.map((h) => ({
      id: h.id,
      seat: h.seat,
      amount: h.amount + h.cards.length,
      from: h.from,
      reason: h.reason,
    })),
    discards: c.discards.map((d) => ({ ...d })),
    interruptSeq: c.interruptSeq,
    ghostReady: !over && c.eliminated.includes(seat) && c.ghostCooldown[seat] === 0,
    lastEvent: c.lastEvent ? { ...c.lastEvent } : null,
    revealedHands:
      hasLasting(state, "tramram") || over
        ? state.hands.map((h) => h.map((x) => ({ ...x })))
        : null,
    ranking: over ? chaosRanking(state) : [],
    titles: over ? chaosTitles(state) : [],
  };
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
    chaos: chaosView(state, seat),
  };
}

/**
 * Hành động hợp lệ của một ghế. Lá Đổi màu trả về không kèm màu, có `needsColor: true`.
 * ĐM4 luôn có mặt để cho phép đánh lén, kèm `bluff: true` khi tay có lá cùng màu hiện tại (mục 4).
 */
export type LegalAction = PlayerAction & {
  needsColor?: boolean;
  bluff?: boolean;
  /** Hỗn loạn: cần chọn người (Phản Quang khi đang bị phạt, Gió Đưa). */
  needsTarget?: boolean;
  /** Hỗn loạn: Gió Đưa cần chọn 2 lá (thiếu thì máy chọn). */
  needsGift?: boolean;
  /** Hỗn loạn: Nhật Thực cần chọn màu bị che. */
  needsLock?: boolean;
  /** Hỗn loạn: số lá phải chọn để bỏ (discardCards). */
  pickCount?: number;
};

export function getLegalActions(state: RoundState, seat: number): LegalAction[] {
  if (state.phase !== "playing") return [];
  if (state.chaos) return chaosLegalActions(state, seat);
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

function isGuong(card: Card): boolean {
  return card.type === "action" && card.kind === "guong";
}

/** Hành động hợp lệ ở chế độ Hỗn loạn (kể cả cửa sổ phản ứng và hồn ma). */
function chaosLegalActions(state: RoundState, seat: number): LegalAction[] {
  const c = state.chaos!;
  const out: LegalAction[] = [];
  if (c.eliminated.includes(seat)) {
    if (c.ghostCooldown[seat] === 0) out.push({ type: "ghostCharge", seat });
    return out;
  }
  const hand = state.hands[seat] ?? [];
  const others = activeSeats(state).filter((p) => p !== seat);

  const w = state.lastCardWindow;
  if (w && !w.called && w.seat !== seat)
    out.push({ type: "catchLastCard", seat, targetSeat: w.seat });
  if (
    (w && w.seat === seat && !w.called) ||
    (state.current === seat &&
      hand.length === 2 &&
      state.pendingPenalty === null &&
      state.preCalled !== seat)
  ) {
    out.push({ type: "callLastCard", seat });
  }

  for (const hit of c.hits.filter((h) => h.seat === seat)) {
    out.push({ type: "acceptHit", seat, hitId: hit.id });
    for (const card of hand.filter(isGuong)) {
      for (const t of others) {
        out.push({ type: "mirror", seat, hitId: hit.id, cardId: card.id, targetSeat: t });
      }
    }
  }
  const d = c.discards.find((x) => x.seat === seat);
  if (d) {
    const count = Math.max(0, Math.min(d.count, hand.length - 1));
    out.push({ type: "discardCards", seat, cardIds: [], pickCount: count });
  }
  if (interruptOpen(state)) return out;

  const playOf = (card: Card, type: "play" | "jumpIn" = "play"): LegalAction => {
    const base = { type, seat, cardId: card.id } as LegalAction;
    if (card.type === "action" && card.kind === "tangqua") {
      return { ...base, needsTarget: true, needsGift: true };
    }
    if (card.type !== "wild") return base;
    if (card.kind === "khoamau") return { ...base, needsLock: true };
    if (card.kind !== "doimau" && card.kind !== "doimau4") return base;
    const bluff =
      card.kind === "doimau4" &&
      state.pendingPenalty === null &&
      hasColorInHand(hand, state.currentColor, card.id);
    return { ...base, needsColor: true, ...(bluff ? { bluff } : {}) };
  };

  if (state.current !== seat) {
    if (jumpInEnabled(state) && state.pendingPenalty === null && !c.rain) {
      for (const card of hand) {
        if (isIdenticalToTop(state, card) && matchesTop(state, card))
          out.push(playOf(card, "jumpIn"));
      }
    }
    return out;
  }

  if (state.pendingPenalty) {
    out.push({ type: "acceptPenalty", seat });
    if (state.pendingPenalty.challenge) out.push({ type: "challenge", seat });
    for (const card of hand) {
      if (isGuong(card)) out.push({ type: "play", seat, cardId: card.id, needsTarget: true });
      else if (canStackOn(state, card)) out.push(playOf(card));
    }
    return out;
  }
  if (c.rain) {
    out.push({ type: "acceptPenalty", seat });
    for (const card of hand) {
      if (card.type === "action" && card.kind === "muabai") out.push(playOf(card));
    }
    return out;
  }
  const forced = mustPlay(state, seat);
  if (state.drawnCardId !== null) {
    const drawn = hand.find((x) => x.id === state.drawnCardId);
    if (drawn && matchesTop(state, drawn)) out.push(playOf(drawn));
    if (!forced) out.push({ type: "pass", seat });
    return out;
  }
  for (const card of hand) if (matchesTop(state, card)) out.push(playOf(card));
  if (!forced) {
    if (state.hasDrawn) out.push({ type: "pass", seat });
    else out.push({ type: "draw", seat });
  }
  return out;
}
