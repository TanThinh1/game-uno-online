import {
  CHAOS_ACTION_KINDS,
  CHAOS_WILD_KINDS,
  type AnyActionKind,
  type AnyWildKind,
  type Card,
  type CardColor,
  type ChaosActionKind,
  type ChaosWildKind,
} from "@gamebai/shared-types";
import { colorName, kindName, t } from "./i18n";

/** Ký hiệu in giữa lá (ngắn, đọc được trên điện thoại). */
export function cardGlyph(card: Card): string {
  if (card.type === "number") return String(card.value);
  if (card.type !== "action") return WILD_GLYPHS[card.kind];
  return ACTION_GLYPHS[card.kind];
}

/** Ký hiệu tạm cho lá; luồng thiết kế sẽ thay hình riêng cho lá Hỗn loạn. */
const ACTION_GLYPHS: Record<AnyActionKind, string> = {
  chan: "⊘",
  daochieu: "⇄",
  rut2: "+2",
  guong: "◐",
  muabai: "☂",
  xamau: "≋",
  xucxac: "⚄",
  tangqua: "➶",
};

const WILD_GLYPHS: Record<AnyWildKind, string> = {
  doimau: "✦",
  doimau4: "+4",
  bom: "☁",
  traotay: "↻",
  khoamau: "◑",
};

/** Lá chỉ có ở chế độ Hỗn loạn (có mô tả chạm giữ). */
export function chaosKindOf(card: Card): ChaosActionKind | ChaosWildKind | null {
  if (card.type === "number") return null;
  const kind = card.kind as string;
  return (CHAOS_ACTION_KINDS as readonly string[]).includes(kind) ||
    (CHAOS_WILD_KINDS as readonly string[]).includes(kind)
    ? (kind as ChaosActionKind | ChaosWildKind)
    : null;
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
