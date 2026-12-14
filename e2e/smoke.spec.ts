import { expect, test } from "@playwright/test";
import { Client } from "@colyseus/sdk";

test("trang chủ hiện tên game, ô nhập tên và các nút vào phòng", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bài Cầu Vồng");
  await expect(page.getByRole("button", { name: "Tạo phòng mới" })).toBeDisabled();
  await page.getByLabel("Tên của bạn").fill("Lan");
  await expect(page.getByRole("button", { name: "Tạo phòng mới" })).toBeEnabled();
  expect(errors).toEqual([]);
});

test("hai người vào cùng một phòng trên server", async () => {
  const a = new Client("ws://localhost:2567");
  const b = new Client("ws://localhost:2567");
  const roomA = await a.create("ban_choi", { name: "A" });
  const got = new Promise<number>((resolve) =>
    roomA.onMessage("players", (m: { count: number }) => resolve(m.count)),
  );
  const roomB = await b.joinById(roomA.roomId, { name: "B" });
  expect(await got).toBe(2);
  await roomB.leave();
  await roomA.leave();
});

test("không tràn ngang trên trang chủ (màn 360 px trở lên)", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("PWA: có manifest, mở lại được trang khi mất mạng", async ({ page, context, browserName }) => {
  // WebKit của Playwright báo "internal error" khi tải lại trang lúc giả lập mất mạng có
  // service worker (lỗi của công cụ giả lập, Safari thật vẫn dùng bộ nhớ của service worker).
  test.skip(browserName === "webkit", "Playwright WebKit không tải lại được khi giả lập mất mạng");
  await page.goto("/");
  const manifest = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect((await page.request.get(manifest!)).ok()).toBe(true);
  // Đợi service worker cài xong và nắm quyền trang.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByLabel("Tên của bạn")).toBeVisible();
  await context.setOffline(false);
});
