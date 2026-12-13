import { expect, test } from "@playwright/test";

/**
 * Kiểm tra bản staging thật sau mỗi lần triển khai: server dậy, mở trang, chơi với máy,
 * tạo phòng và người thứ hai vào bằng link mời. Chạy bằng playwright.staging.config.ts.
 */
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    localStorage.setItem(
      "bcv:caidat",
      JSON.stringify({ lang: "vi", muted: true, vibrate: false, tutorialDone: true }),
    );
  });
});

test("chơi với máy trên staging", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.getByLabel("Tên của bạn").fill("Kiểm tra");
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  await expect(page.getByTestId("table").locator("canvas")).toBeVisible({ timeout: 90_000 });
  await expect(page.locator(".status")).toContainText("Lượt", { timeout: 30_000 });
  expect(errors).toEqual([]);
});

test("link mời mở được trên máy thứ hai", async ({ browser, page }) => {
  await page.goto("./");
  await page.getByLabel("Tên của bạn").fill("Chủ");
  await page.getByRole("button", { name: "Tạo phòng mới" }).click();
  const code = (await page.getByTestId("room-code").textContent({ timeout: 90_000 }))!.trim();
  const url = page.url();
  expect(url).toContain(`/p/${code}`);

  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    localStorage.setItem("bcv:caidat", JSON.stringify({ lang: "vi", tutorialDone: true }));
  });
  const guest = await ctx.newPage();
  await guest.goto(url);
  await guest.getByLabel("Tên của bạn").fill("Khách");
  await guest.getByRole("button", { name: "Vào", exact: true }).click();
  await expect(guest.getByTestId("room-code")).toHaveText(code, { timeout: 30_000 });
  await expect(page.getByText("Khách")).toBeVisible();
});
