import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["packages/core/src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/index.ts", "**/types.ts", "**/testing/**"],
      // Luồng 2: gói core phải đạt độ phủ từ 90% (cổng 2 trong kế hoạch).
      thresholds: { statements: 90, branches: 90, functions: 90, lines: 90 },
    },
  },
});
