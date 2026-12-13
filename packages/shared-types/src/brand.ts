/**
 * Mọi tên hiển thị của thương hiệu nằm ở đây, để đổi tên game chỉ cần sửa một chỗ.
 * Tên đang là tên làm việc, chờ chốt sau khi tra trùng nhãn hiệu (xem docs/brand/README.md).
 */
export const BRAND = {
  gameName: "Bài Cầu Vồng",
  gameNameEn: "Rainbow Shed",
  lastCardCall: { vi: "Một lá!", en: "Last one!" },
} as const;

export const COLORS = ["tim", "cam", "ngoc", "hong"] as const;
export type CardColor = (typeof COLORS)[number];

/** Màu, mã hex và hình ký hiệu cho người mù màu. */
export const COLOR_META: Record<
  CardColor,
  { vi: string; en: string; hex: string; symbol: string }
> = {
  tim: { vi: "Tím", en: "Violet", hex: "#6C4CE0", symbol: "circle" },
  cam: { vi: "Cam", en: "Amber", hex: "#F29A2E", symbol: "triangle" },
  ngoc: { vi: "Ngọc", en: "Jade", hex: "#14A38B", symbol: "square" },
  hong: { vi: "Hồng", en: "Rose", hex: "#E0457B", symbol: "diamond" },
};

export const ACTION_KINDS = ["chan", "daochieu", "rut2"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export const WILD_KINDS = ["doimau", "doimau4"] as const;
export type WildKind = (typeof WILD_KINDS)[number];

export const CARD_KIND_NAMES: Record<ActionKind | WildKind, { vi: string; en: string }> = {
  chan: { vi: "Chặn", en: "Block" },
  daochieu: { vi: "Đảo chiều", en: "Turnaround" },
  rut2: { vi: "Rút 2", en: "Take Two" },
  doimau: { vi: "Đổi màu", en: "Recolor" },
  doimau4: { vi: "Đổi màu rút 4", en: "Recolor Take Four" },
};
