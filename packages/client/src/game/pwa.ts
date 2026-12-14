/**
 * Đăng ký service worker (public/sw.js) để cài game lên màn hình chính và mở được khi mất
 * mạng (chơi với máy chạy ngay trên máy). Chỉ chạy ở bản build, không chạy khi `vite dev`.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch((e: unknown) => console.warn("Không đăng ký được service worker", e));
  });
}
