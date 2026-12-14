import { expect, test } from "@playwright/test";

test("Hỗn loạn với máy: có thanh Bão, máy tự đánh, không lỗi", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByLabel("Tên của bạn").fill("Hà");
  await page.getByTestId("play-chaos").click();
  await expect(page.getByTestId("table").locator("canvas")).toBeVisible({ timeout: 20_000 });
  const strip = page.getByTestId("chaos-strip");
  await expect(strip).toBeVisible();
  await expect(strip.getByRole("meter")).toHaveAttribute("aria-valuemax", "12");
  // 1 người và 5 máy: bàn chạy (nhật ký ván có chữ) dù mình không làm gì.
  await expect(page.getByTestId("log")).not.toHaveText("", { timeout: 30_000 });
  expect(errors).toEqual([]);
});
