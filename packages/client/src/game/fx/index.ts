/**
 * Tranh vẽ cho cảnh bàn và hiệu ứng (cùng phong cách kỳ ảo với lá bài, người dùng duyệt 15/12):
 * - ban-doc / ban-ngang: nền bàn (sân khấu mây viền vàng dưới cầu vồng) cho màn dọc / ngang.
 * - no-sang: chùm sáng nổ sau chữ lớn. hao-quang: vòng hào quang quanh người đang đánh.
 * - sao-choi: sao chổi chỉ lượt và vệt lá bay.
 * Ba tranh hiệu ứng đã đổi nền đen thành trong suốt (alpha theo độ sáng), dùng blend thường.
 */
import { Assets, type Texture } from "pixi.js";

const files = import.meta.glob("./*.webp", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export type FxKey = "ban-doc" | "ban-ngang" | "no-sang" | "hao-quang" | "sao-choi";

export const FX_URLS = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(2, -".webp".length), url]),
) as Record<FxKey, string>;

const textures = new Map<string, Texture>();
let loading: Promise<void> | null = null;

/** Tải mọi tranh một lần; lỗi tải bỏ qua (bàn vẫn chơi được, chỉ thiếu tranh). */
export function loadFx(): Promise<void> {
  loading ??= Promise.all(
    Object.entries(FX_URLS).map(async ([key, url]) => {
      try {
        textures.set(key, await Assets.load<Texture>(url));
      } catch {
        // Bỏ qua.
      }
    }),
  ).then(() => undefined);
  return loading;
}

export function getFx(key: FxKey): Texture | null {
  return textures.get(key) ?? null;
}
