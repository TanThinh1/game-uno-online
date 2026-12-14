/**
 * Bảng màu chế độ Hỗn loạn (giao diện "đêm huyền ảo"). Bốn màu lá vẫn lấy từ
 * COLOR_META để khớp bộ nhận diện; ở đây chỉ thêm màu nền đêm và cách pha sáng tối.
 */
import { COLOR_META, COLORS, type CardColor } from "@gamebai/shared-types";

export const NIGHT_TOP = 0x1d1650;
export const NIGHT_BOTTOM = 0x07061a;
export const NIGHT_INK = 0x0b0926;
export const GOLD = 0xe8c872;
export const GOLD_LIGHT = 0xfff1c4;
export const STAR = 0xffffff;
export const BOLT = 0xffe27a;

export function colorHex(color: CardColor): number {
  return Number.parseInt(COLOR_META[color].hex.slice(1), 16);
}

export const RAINBOW: number[] = COLORS.map(colorHex);

/**
 * Pha màu: k > 0 pha về trắng, k < 0 pha về đen (k trong -1..1).
 */
export function shade(color: number, k: number): number {
  const f = (v: number) =>
    Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  const r = f((color >> 16) & 255);
  const g = f((color >> 8) & 255);
  const b = f(color & 255);
  return (r << 16) | (g << 8) | b;
}

/** Bộ sinh số giả ngẫu nhiên có seed, để sao trên lá luôn ở cùng chỗ. */
export function seeded(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
