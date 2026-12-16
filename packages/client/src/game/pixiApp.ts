import { Application, loadTextures } from "pixi.js";

// Tải tranh bằng luồng phụ (worker) làm Safari báo lỗi "blob:… due to access control checks"
// khi trang tải lại giữa lúc đang tải tranh. Tranh nhỏ nên giải mã ở luồng chính cũng đủ nhanh.
if (loadTextures.config) {
  loadTextures.config.preferWorkers = false;
  // Safari đọc ảnh qua fetch().blob() cũng báo cùng lỗi blob khi tải lại trang: dùng thẻ <img>.
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/^((?!chrome|android|crios|fxios).)*safari/i.test(ua)) {
    loadTextures.config.preferCreateImageBitmap = false;
  }
}

let appPromise: Promise<Application> | null = null;

/**
 * Một ứng dụng PixiJS cho cả trang, dùng lại mỗi khi vào bàn. Tạo rồi huỷ liên tục
 * (React StrictMode gắn component hai lần) làm hai lần khởi tạo WebGL chạy chồng nhau
 * và đôi khi bàn không hiện.
 */
export function getPixiApp(): Promise<Application> {
  appPromise ??= (async () => {
    const app = new Application();
    await app.init({
      // WebGL chạy rộng nhất trên điện thoại; tránh thử WebGPU trước làm chậm lúc mở bàn.
      preference: "webgl",
      background: "#1B1640",
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    return app;
  })().catch((e: unknown) => {
    // Lỗi tải (ví dụ mất mạng giữa chừng): lần vào bàn sau thử lại thay vì kẹt lỗi cũ.
    appPromise = null;
    throw e;
  });
  return appPromise;
}
