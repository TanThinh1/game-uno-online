import { copyFile } from "node:fs/promises";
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

export default defineConfig({
  // Trang con trên GitHub Pages cần base "/game-uno-online/"; mặc định "/".
  base: process.env.BASE_PATH ?? "/",
  plugins: [react(), spaFallback()],
  server: { port: 5173, host: true },
});
