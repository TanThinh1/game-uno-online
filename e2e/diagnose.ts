import type { Page } from "@playwright/test";

/**
 * Ghi lại log trình duyệt của một trang. Khi kiểm thử lỗi, `explain` in log và chữ đang hiện
 * trên trang ra log CI (artifact không phải lúc nào cũng tải về được), để biết trang kẹt ở đâu.
 */
export function watch(page: Page) {
  const logs: string[] = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
  page.on("requestfailed", (r) =>
    logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`),
  );
  return {
    logs,
    async explain<T>(step: Promise<T>): Promise<T> {
      try {
        return await step;
      } catch (e) {
        const body = await page
          .locator("body")
          .innerText({ timeout: 2000 })
          .catch(() => "(không đọc được trang)");
        console.log(`--- Trang ${page.url()} ---\n${body}\n--- Log ---\n${logs.join("\n")}`);
        throw e;
      }
    },
  };
}
