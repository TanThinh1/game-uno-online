import { expect, test } from "@playwright/test";
import { watch } from "./diagnose";

// Người chơi lần đầu: chưa có cài đặt nào trên máy.
test.use({ storageState: { cookies: [], origins: [] } });

test("lần đầu vào bàn: hướng dẫn ngay trên bàn, ván tập không tính giờ", async ({ page }) => {
  // Đợi hẳn 17 giây (quá 15 giây của một lượt) để chắc không bị máy đánh thay.
  test.setTimeout(120_000);
  const w = watch(page);
  await page.goto("/");
  await page.getByLabel("Tên của bạn").fill("Hà");
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  await w.explain(
    expect(page.getByTestId("table").locator("canvas")).toBeVisible({ timeout: 20_000 }),
  );
  // Không còn hộp hướng dẫn che bàn: lời nhắc nằm cạnh tay bài.
  await expect(page.getByRole("dialog", { name: "Cách chơi" })).toHaveCount(0);
  const coach = page.getByRole("note");
  await expect(coach).toBeVisible({ timeout: 20_000 });
  // Tới lượt mình: không có đồng hồ, đợi bao lâu cũng không bị máy đánh thay.
  await expect(page.getByText("Lượt của bạn · ván tập, không tính giờ")).toBeVisible({
    timeout: 30_000,
  });
  const cards = await page.getByTestId("hand-card").count();
  await page.waitForTimeout(17_000);
  await expect(page.getByTestId("hand-card")).toHaveCount(cards);
  await expect(page.getByText("Lượt của bạn · ván tập, không tính giờ")).toBeVisible();
  // Bấm "Đã hiểu" thì lời nhắc đó ẩn đi.
  const tip = await coach.locator("p").textContent();
  await coach.getByRole("button", { name: "Đã hiểu" }).dispatchEvent("click");
  await expect(page.getByRole("note").filter({ hasText: tip ?? "" })).toHaveCount(0);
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
