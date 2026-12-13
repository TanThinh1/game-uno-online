import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: { baseURL: "http://localhost:5173", trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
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
