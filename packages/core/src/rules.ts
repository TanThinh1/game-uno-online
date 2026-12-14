import type { Card, CardColor } from "@gamebai/shared-types";
import type { RoundState } from "./types.js";

/** Lá đỉnh chồng bài. Ván đang chạy luôn có ít nhất một lá. */
export function topCard(state: RoundState): Card {
  const top = state.discard[state.discard.length - 1];
  if (!top) throw new Error("Chồng bài rỗng");
  return top;
}

/** Ghế cách `from` `steps` bước theo chiều chơi hiện tại. */
export function seatAfter(state: RoundState, from: number, steps = 1): number {
  const n = state.playerCount;
  const out = state.chaos?.eliminated;
  if (!out || out.length === 0) return (((from + state.direction * steps) % n) + n) % n;
  // Hỗn loạn: bỏ qua ghế đã bị loại; mỗi bước là một người còn chơi.
  if (out.length >= n) return from;
  let seat = from;
  for (let k = 0; k < steps; k++) {
    do seat = (((seat + state.direction) % n) + n) % n;
    while (out.includes(seat));
  }
  return seat;
}

/** Các ghế còn chơi (chưa bị loại), theo thứ tự ghế. */
export function activeSeats(state: RoundState): number[] {
  const out = state.chaos?.eliminated ?? [];
  return Array.from({ length: state.playerCount }, (_, i) => i).filter((i) => !out.includes(i));
}

export function hasLasting(state: RoundState, kind: string): boolean {
  return state.chaos?.effects.some((e) => e.kind === kind) ?? false;
}

/** Luật riêng của chế độ Hỗn loạn chặn lá này (Nhật Thực, Trời Quang). */
export function chaosBlocks(state: RoundState, card: Card): boolean {
  const c = state.chaos;
  if (!c) return false;
  if (c.lock && card.type !== "wild" && card.color === c.lock.color) return true;
  if (hasLasting(state, "troiquang")) {
    if (card.type === "action") return true;
    if (card.type === "wild" && card.kind !== "doimau") return true;
  }
  return false;
}

export function isWild(card: Card): card is Extract<Card, { type: "wild" }> {
  return card.type === "wild";
}

/** Tay có lá cùng màu hiện tại không (để biết ĐM4 có phải đánh lén). */
export function hasColorInHand(
  hand: readonly Card[],
  color: CardColor | null,
  exceptId?: number,
): boolean {
  if (color === null) return false;
  return hand.some((c) => c.id !== exceptId && c.type !== "wild" && c.color === color);
}

/** Lá có hợp lệ để đánh lên lá đỉnh theo mục 4 không (chưa xét phạt đang chờ). */
export function matchesTop(state: RoundState, card: Card): boolean {
  if (chaosBlocks(state, card)) return false;
  if (card.type === "wild") return true;
  if (state.currentColor === null) return true;
  if (card.color === state.currentColor) return true;
  const top = topCard(state);
  if (card.type === "number" && top.type === "number") return card.value === top.value;
  if (card.type === "action" && top.type === "action") return card.kind === top.kind;
  return false;
}

/** Lá có được dồn lên phạt đang chờ không (luật cộng dồn, mục 10). */
export function canStackOn(state: RoundState, card: Card): boolean {
  const pending = state.pendingPenalty;
  if (!pending || !state.rules.stackTakeCards) return false;
  if (chaosBlocks(state, card)) return false;
  if (card.type === "wild") return card.kind === "doimau4";
  if (pending.kind === "doimau4") return false;
  return card.type === "action" && card.kind === "rut2";
}

/** Lá giống hệt lá đỉnh để đánh chặn (jumpIn): cùng màu và cùng số/loại, không áp dụng lá Đổi màu. */
export function isIdenticalToTop(state: RoundState, card: Card): boolean {
  const top = topCard(state);
  if (card.type === "wild" || top.type === "wild") return false;
  if (card.color !== top.color || state.currentColor !== top.color) return false;
  if (card.type === "number" && top.type === "number") return card.value === top.value;
  if (card.type === "action" && top.type === "action") return card.kind === top.kind;
  return false;
}
