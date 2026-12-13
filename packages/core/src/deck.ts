import {
  ACTION_KINDS,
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
export function createDeck(): Card[] {
  const cards: Card[] = [];
  let id = 0;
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

/** Điểm của lá khi tính điểm cuối ván (đặc tả mục 9). */
export function cardPoints(card: Card): number {
  if (card.type === "number") return card.value;
  if (card.type === "action") return 20;
  return 50;
}
