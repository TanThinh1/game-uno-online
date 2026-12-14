import type { Card } from "@gamebai/shared-types";
import { DECK_SIZE } from "./deck.js";

/**
 * Kiểm tra bất biến: tổng số lá ở mọi nơi luôn bằng 108 (chế độ Hỗn loạn: 160 hoặc 320) và không lá nào xuất hiện hai lần.
 * Trả về danh sách lỗi; mảng rỗng là hợp lệ.
 */
export function checkCardConservation(
  zones: readonly (readonly Card[])[],
  expected: number = DECK_SIZE,
): string[] {
  const errors: string[] = [];
  const seen = new Set<number>();
  let total = 0;
  for (const zone of zones) {
    for (const card of zone) {
      total++;
      if (seen.has(card.id)) errors.push(`Lá ${card.id} xuất hiện nhiều lần`);
      seen.add(card.id);
    }
  }
  if (total !== expected) errors.push(`Tổng số lá là ${total}, phải là ${expected}`);
  return errors;
}
