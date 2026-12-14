/**
 * Tranh vẽ của bộ lá Hỗn loạn (phỏng vấn hình ảnh, câu 13 đến 17): tranh kỳ ảo tràn cả lá,
 * mỗi lá chức năng một tranh riêng, lá số dùng tranh nền theo màu, thêm tranh mặt sau.
 * Tranh nằm trong art/ dưới tên khớp loại lá (vd art/bom.webp, art/nen-tim.webp, art/mat-sau.webp).
 *
 * Tải bất đồng bộ: lá tạo trước khi tranh tải xong được vẽ bằng code rồi tự thay bằng tranh.
 */
import { Assets, type Texture } from "pixi.js";

const files = import.meta.glob("./art/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

/** Tên tranh (không đuôi) → đường dẫn sau khi build. */
export const ART_URLS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice("./art/".length, -".webp".length), url]),
);

const textures = new Map<string, Texture>();
let loading: Promise<void> | null = null;

export function hasArt(key: string): boolean {
  return key in ART_URLS;
}

/** Texture đã tải, hoặc null khi chưa tải xong / không có tranh. */
export function getArtTexture(key: string): Texture | null {
  return textures.get(key) ?? null;
}

/**
 * Tải toàn bộ tranh một lần. Nên gọi khi vào ván Hỗn loạn để lá đầu tiên đã có tranh.
 * Lỗi tải (mất mạng) không ném ra: lá vẫn hiện bằng hình vẽ code.
 */
export function loadChaosArt(): Promise<void> {
  loading ??= Promise.all(
    Object.entries(ART_URLS).map(async ([key, url]) => {
      try {
        textures.set(key, await Assets.load<Texture>(url));
      } catch {
        // Bỏ qua: giữ hình vẽ code cho lá này.
      }
    }),
  ).then(() => undefined);
  return loading;
}
