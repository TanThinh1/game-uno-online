/**
 * Đường dẫn gốc của trang. Ở máy và Cloudflare Pages là "/", trên GitHub Pages là
 * "/game-uno-online/" (đặt qua biến BASE_PATH lúc build).
 */
export const BASE = import.meta.env.BASE_URL.endsWith("/")
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

/** Đường dẫn trong trang, ví dụ appPath("p/ABC234") → "/game-uno-online/p/ABC234". */
export function appPath(rest = ""): string {
  return `${BASE}${rest.replace(/^\//, "")}`;
}

/** Mã phòng trong link mời dạng <gốc>/p/ABC234. */
export function codeFromPath(pathname: string): string {
  const rest = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname.slice(1);
  const m = rest.match(/^p\/([A-Za-z0-9]+)/);
  return m ? m[1]!.toUpperCase() : "";
}
