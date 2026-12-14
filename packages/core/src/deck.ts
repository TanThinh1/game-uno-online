import {
  ACTION_KINDS,
  CHAOS_ACTION_KINDS,
  CHAOS_WILD_KINDS,
  COLORS,
  WILD_KINDS,
  type Card,
  type NumberValue,
} from "@gamebai/shared-types";

export const DECK_SIZE = 108;
export const HAND_SIZE = 7;

/**
 * Bộ 108 lá (đặc tả mục 1): mỗi màu một lá 0, hai lá mỗi số 1–9,
 * hai lá mỗi loại Chặn, Đảo chiều, Rút 2; cộng 4 Đổi màu và 4 Đổi màu rút 4.
 * id chạy từ 0 đến 107 theo thứ tự cố định.
 */
export function createDeck(startId = 0): Card[] {
  const cards: Card[] = [];
  let id = startId;
  for (const color of COLORS) {
    cards.push({ id: id++, type: "number", color, value: 0 });
    for (let v = 1; v <= 9; v++) {
      for (let k = 0; k < 2; k++) {
        cards.push({ id: id++, type: "number", color, value: v as NumberValue });
      }
    }
    for (const kind of ACTION_KINDS) {
      for (let k = 0; k < 2; k++) cards.push({ id: id++, type: "action", color, kind });
    }
  }
  for (const kind of WILD_KINDS) {
    for (let k = 0; k < 4; k++) cards.push({ id: id++, type: "wild", kind });
  }
  return cards;
}

/** Số lá thêm của mỗi bộ ở chế độ Hỗn loạn: 5 loại có màu × 2 × 4 màu + 3 loại không màu × 4. */
export const CHAOS_EXTRA_SIZE =
  CHAOS_ACTION_KINDS.length * 2 * COLORS.length + CHAOS_WILD_KINDS.length * 4;
export const CHAOS_DECK_SIZE = DECK_SIZE + CHAOS_EXTRA_SIZE;

/** Số bộ bài của chế độ Hỗn loạn: 2–3 người 1 bộ, 4–6 người 2 bộ. */
export function chaosDeckCount(playerCount: number): number {
  return playerCount >= 4 ? 2 : 1;
}

/** Tổng số lá của một ván theo luật (bất biến bảo toàn lá). */
export function deckSizeFor(chaos: boolean, playerCount: number): number {
  return chaos ? CHAOS_DECK_SIZE * chaosDeckCount(playerCount) : DECK_SIZE;
}

/** Bộ Hỗn loạn: mỗi bộ gồm 108 lá thường và 52 lá mới; id không trùng giữa các bộ. */
export function createChaosDeck(playerCount: number): Card[] {
  const cards: Card[] = [];
  for (let d = 0; d < chaosDeckCount(playerCount); d++) {
    const base = createDeck(d * CHAOS_DECK_SIZE);
    let id = d * CHAOS_DECK_SIZE + DECK_SIZE;
    for (const color of COLORS) {
      for (const kind of CHAOS_ACTION_KINDS) {
        for (let k = 0; k < 2; k++) base.push({ id: id++, type: "action", color, kind });
      }
    }
    for (const kind of CHAOS_WILD_KINDS) {
      for (let k = 0; k < 4; k++) base.push({ id: id++, type: "wild", kind });
    }
    cards.push(...base);
  }
  return cards;
}

/** Lá chỉ có ở chế độ Hỗn loạn. */
export function isChaosCard(card: Card): boolean {
  if (card.type === "number") return false;
  if (card.type === "action") return (CHAOS_ACTION_KINDS as readonly string[]).includes(card.kind);
  return (CHAOS_WILD_KINDS as readonly string[]).includes(card.kind);
}

/** Điểm của lá khi tính điểm cuối ván (đặc tả mục 9). */
export function cardPoints(card: Card): number {
  if (card.type === "number") return card.value;
  if (card.type === "action") return 20;
  return 50;
}
