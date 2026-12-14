import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  // Mặc định: tiếng Việt, đã xem hướng dẫn, tắt tiếng (test lần đầu tự xoá trạng thái này).
  use: {
    baseURL: "http://localhost:5173",
    trace: "off",
    screenshot: "only-on-failure",
    locale: "vi-VN",
    storageState: "e2e/storage.json",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    // Màn hình nhỏ nhất trong ma trận thiết bị (Android đời cũ, 360 px).
    { name: "small-360", use: { ...devices["Galaxy S8"] } },
    // Safari iPhone và Firefox: chỉ chạy khi bật E2E_ALL_BROWSERS (job riêng trên CI).
    ...(process.env.E2E_ALL_BROWSERS
      ? [
          { name: "iphone-safari", use: { ...devices["iPhone 13"] } },
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
        ]
      : []),
  ],
  // Server và client chạy riêng, đợi cả hai sẵn sàng (server kiểm tra qua /__healthcheck).
  webServer: [
    {
      command: "pnpm --filter @gamebai/server start",
      url: "http://localhost:2567/__healthcheck",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      // Chạy bản build (giống khi triển khai), tránh Vite dev tối ưu lại thư viện giữa chừng.
      command:
        "pnpm --filter @gamebai/client build && pnpm --filter @gamebai/client preview --port 5173 --strictPort",
      url: "http://localhost:5173",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
