import { CARD_KIND_NAMES, COLOR_META, type Card, type CardColor } from "@gamebai/shared-types";

/** Ký hiệu in giữa lá (ngắn, đọc được trên điện thoại). */
export function cardGlyph(card: Card): string {
  if (card.type === "number") return String(card.value);
  if (card.type === "action") {
    if (card.kind === "chan") return "⊘";
    if (card.kind === "daochieu") return "⇄";
    return "+2";
  }
  return card.kind === "doimau4" ? "+4" : "✦";
}

/** Tên đầy đủ để đọc cho trình đọc màn hình và nhật ký ván. */
export function cardName(card: Card, chosenColor?: CardColor | null): string {
  if (card.type === "wild") {
    const name = CARD_KIND_NAMES[card.kind].vi;
    return chosenColor ? `${name} (chọn ${COLOR_META[chosenColor].vi})` : name;
  }
  const color = COLOR_META[card.color].vi;
  if (card.type === "number") return `${color} ${card.value}`;
  return `${color} ${CARD_KIND_NAMES[card.kind].vi}`;
}

export function hexToNumber(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}
