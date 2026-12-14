import { copyFile, readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * GitHub Pages không có rewrite cho SPA: chép index.html thành 404.html để link mời
 * <gốc>/p/MÃ vẫn mở được trang.
 */
function spaFallback(): Plugin {
  let outDir = "dist";
  return {
    name: "spa-404-fallback",
    apply: "build",
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    async closeBundle() {
      await copyFile(resolve(outDir, "index.html"), resolve(outDir, "404.html"));
    },
  };
}

/**
 * Ghi danh sách mọi tệp trong assets/ vào sw.js để service worker lưu sẵn cả những phần chỉ
 * tải khi vào bàn (PixiJS). Nếu không, mở trang lúc có mạng rồi mất mạng sẽ không vào bàn được.
 */
function swPrecache(): Plugin {
  let outDir = "dist";
  return {
    name: "sw-precache-list",
    apply: "build",
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    async closeBundle() {
      const assets = (await readdir(resolve(outDir, "assets"))).map((f) => `assets/${f}`);
      const sw = resolve(outDir, "sw.js");
      const code = await readFile(sw, "utf8");
      if (!code.includes("self.__PRECACHE__")) throw new Error("sw.js thiếu self.__PRECACHE__");
      await writeFile(sw, code.replace("self.__PRECACHE__", JSON.stringify(assets)));
    },
  };
}

export default defineConfig({
  // Trang con trên GitHub Pages cần base "/game-uno-online/"; mặc định "/".
  base: process.env.BASE_PATH ?? "/",
  plugins: [react(), spaFallback(), swPrecache()],
  server: { port: 5173, host: true },
});
