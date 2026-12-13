import type { Card, CardColor } from "@gamebai/shared-types";
import { colorName, kindName, t } from "./i18n";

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
    const name = kindName(card.kind);
    return chosenColor ? t("chosenColor", { name, color: colorName(chosenColor) }) : name;
  }
  const color = colorName(card.color);
  if (card.type === "number") return `${color} ${card.value}`;
  return `${color} ${kindName(card.kind)}`;
}

export function hexToNumber(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}
