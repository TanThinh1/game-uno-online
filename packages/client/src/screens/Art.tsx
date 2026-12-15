/**
 * Lá tranh vẽ nhỏ dùng ngoài bàn (trang chủ, hướng dẫn, nút chọn màu), để mọi màn hình
 * cùng một phong cách với bộ bài.
 */
import type { CSSProperties, ReactNode } from "react";
import { COLOR_META, type CardColor } from "@gamebai/shared-types";
import { ART_URLS } from "../game/chaos-art/artTextures";

/** Ký hiệu màu cho người mù màu, khớp hình trên ô góc lá bài. */
export const COLOR_SYMBOL: Record<string, string> = {
  circle: "●",
  triangle: "▲",
  square: "■",
  diamond: "◆",
};

/** Ảnh nền của một tranh, ví dụ "mat-sau", "nen-tim", "doimau4". */
export function artUrl(key: string): string | undefined {
  return ART_URLS[key];
}

/** Kiểu nền cho nút chọn màu: tranh nền đêm theo màu, viền cùng màu. */
export function colorButtonStyle(color: CardColor): CSSProperties {
  const url = artUrl(`nen-${color}`);
  return {
    backgroundImage: url
      ? `linear-gradient(rgb(0 0 0 / 25%), rgb(0 0 0 / 45%)), url("${url}")`
      : undefined,
    backgroundColor: COLOR_META[color].hex,
    ["--mau" as string]: COLOR_META[color].hex,
  };
}

export function MiniCard({
  art,
  color,
  small,
  children,
}: {
  art: string;
  color?: CardColor;
  small?: boolean;
  children?: ReactNode;
}) {
  const url = artUrl(art);
  // Lá chức năng có ký hiệu tranh vẽ thì hiện huy hiệu tranh thay cho chữ, như ô góc trên bàn.
  const icon = artUrl(`ky-hieu-${art}`);
  return (
    <span
      className={`mini-card${small ? " small" : ""}`}
      style={{
        backgroundImage: url ? `url("${url}")` : undefined,
        ...(color ? { ["--mau" as string]: COLOR_META[color].hex } : {}),
      }}
    >
      {icon ? <img className="mini-card-icon" src={icon} alt="" /> : children}
    </span>
  );
}
