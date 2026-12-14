import { expect, test } from "@playwright/test";
import { watch } from "./diagnose";

// Người chơi lần đầu: chưa có cài đặt nào trên máy.
test.use({ storageState: { cookies: [], origins: [] } });

test("lần đầu vào bàn: hiện hướng dẫn 5 bước, xem xong không hiện lại", async ({ page }) => {
  test.setTimeout(60_000);
  const w = watch(page);
  await page.goto("/");
  await page.getByLabel("Tên của bạn").fill("Hà");
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  const tut = page.getByRole("dialog", { name: "Cách chơi" });
  await expect(tut).toBeVisible({ timeout: 20_000 });
  for (let i = 1; i < 5; i++) {
    await expect(tut.getByText(`Bước ${i}/5`)).toBeVisible();
    await tut.getByRole("button", { name: "Tiếp" }).click();
  }
  await tut.getByRole("button", { name: "Chơi thôi" }).click();
  await expect(tut).toHaveCount(0);
  await page.reload();
  await w.explain(
    expect(page.getByTestId("table").locator("canvas")).toBeVisible({ timeout: 20_000 }),
  );
  await expect(page.getByRole("dialog", { name: "Cách chơi" })).toHaveCount(0);
});

test("đổi sang tiếng Anh trong Cài đặt, giữ khi tải lại trang", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Cài đặt" }).click();
  await page
    .getByRole("dialog", { name: "Cài đặt" })
    .getByRole("combobox", { name: "Ngôn ngữ" })
    .selectOption("en");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Create room" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rainbow Shed");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
