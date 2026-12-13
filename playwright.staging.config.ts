import { defineConfig, devices } from "@playwright/test";

/** Kiểm tra bản đã triển khai. STAGING_URL kết thúc bằng "/", ví dụ https://x.github.io/repo/. */
export default defineConfig({
  testDir: "e2e-staging",
  timeout: 180_000,
  retries: 1,
  use: { baseURL: process.env.STAGING_URL, trace: "off", locale: "vi-VN" },
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"] } }],
});
