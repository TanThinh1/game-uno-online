import { expect, test, type Page } from "@playwright/test";
import { watch } from "./diagnose";

/** Lá còn trên tay (đọc từ danh sách cho trình đọc màn hình, khớp với bàn PixiJS). */
const hand = (page: Page) => page.getByTestId("hand-card");

/** Người chơi đã xem hướng dẫn, giao diện tiếng Việt (như cấu hình chung của Playwright). */
const PLAYER = { storageState: "e2e/storage.json", locale: "vi-VN" };

test("hai người chơi qua link mời, thêm máy, bắt đầu; tải lại trang vẫn giữ ghế", async ({
  browser,
}) => {
  // Hai trang cùng mở bàn rồi một trang tải lại: trên CI (không GPU, WebGL giả lập chừng 8-10
  // khung hình/giây) cả bài mất hơn 30 giây mặc định, như các test có bàn khác.
  test.setTimeout(60_000);
  const errors: string[] = [];
  const lan = await (await browser.newContext(PLAYER)).newPage();
  const minh = await (await browser.newContext(PLAYER)).newPage();
  for (const p of [lan, minh]) p.on("pageerror", (e) => errors.push(e.message));
  const w = watch(minh);

  await lan.goto("/");
  await lan.getByLabel("Tên của bạn").fill("Lan");
  await lan.getByRole("button", { name: "Tạo phòng mới" }).click();
  const code = (await lan.getByTestId("room-code").textContent())!.trim();
  expect(code).toMatch(/^[A-Z0-9]{6}$/);
  await expect(lan).toHaveURL(new RegExp(`/p/${code}$`));

  // Người thứ hai mở link mời: mã phòng điền sẵn.
  await minh.goto(`/p/${code}`);
  await expect(minh.getByLabel("Mã phòng")).toHaveValue(code);
  await minh.getByLabel("Tên của bạn").fill("Minh");
  await minh.getByRole("button", { name: "Vào", exact: true }).click();
  await expect(minh.getByText("Người chơi (2/6)")).toBeVisible();
  await minh.getByRole("button", { name: "Sẵn sàng" }).click();
  await expect(lan.getByText("Sẵn sàng", { exact: true })).toBeVisible();

  // Chủ phòng thêm 2 máy lấp chỗ rồi bắt đầu.
  await lan.getByRole("button", { name: "Thêm máy" }).click();
  await lan.getByRole("button", { name: "Thêm máy" }).click();
  await expect(minh.getByText("Người chơi (4/6)")).toBeVisible();
  await lan.getByRole("button", { name: "Bắt đầu" }).click();

  for (const p of [lan, minh]) {
    await expect(p.getByTestId("table").locator("canvas")).toBeVisible({ timeout: 20_000 });
    await expect(p.locator(".status")).toContainText(/Lượt của|Sắp tới lượt bạn/);
    await expect(hand(p).first()).toBeAttached();
  }

  // Minh tải lại trang giữa ván: vào lại đúng ghế, vẫn thấy bài của mình.
  const before = await hand(minh).allTextContents();
  await minh.reload();
  await w.explain(
    expect(minh.getByTestId("table").locator("canvas")).toBeVisible({ timeout: 20_000 }),
  );
  await expect(hand(minh).first()).toBeAttached();
  const after = await hand(minh).allTextContents();
  // Trong lúc tải lại có thể đã tới lượt Minh và bị rút thêm, nhưng bài cũ phải còn đủ.
  expect(after.length).toBeGreaterThanOrEqual(before.length - 1);
  await expect(lan.getByText("Mất kết nối")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("chơi với máy: chạm lá trên tay để đánh", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await page.getByLabel("Tên của bạn").fill("Hà");
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  // Máy CI không có GPU (WebGL giả lập), khởi tạo bàn có thể mất vài giây khi chạy song song.
  await expect(page.getByTestId("table").locator("canvas")).toBeVisible({ timeout: 20_000 });
  // Đợi đến lượt mình và có lá đánh được (rút nếu cần).
  const playable = hand(page).and(page.locator(":enabled"));
  await expect(async () => {
    const mine = (await page.locator(".status").textContent())?.startsWith("Lượt của bạn");
    if (mine && (await playable.count()) === 0) {
      const draw = page.getByRole("button", { name: "Rút", exact: true });
      const pass = page.getByRole("button", { name: "Bỏ lượt" });
      // Rút xong thì để vòng sau xem lá vừa rút có đánh được không; bấm Bỏ lượt ngay trong cùng
      // vòng sẽ bỏ mất lượt trong khi lá vừa rút đã sáng (test chập chờn trước đây).
      if (await draw.count()) await draw.click();
      else if (await pass.count()) await pass.click();
      // Bị phạt (Rút 2, Đổi màu rút 4): chấp nhận để tới lượt sau.
      const accept = page.getByRole("button", { name: /^Chấp nhận/ });
      if (await accept.count()) await accept.click();
    }
    expect(mine && (await playable.count()) > 0).toBe(true);
  }).toPass({ timeout: 60_000, intervals: [500] });
  // Theo dõi đúng lá vừa đánh: số lá trên tay có thể đổi vì phạt hay hết giờ ngay sau đó.
  const cardId = await playable.first().getAttribute("data-card-id");
  const card = page.locator(`[data-testid="hand-card"][data-card-id="${cardId}"]`);
  // Bấm đúng lá đã ghi lại (playable.first() có thể đã trỏ sang lá khác khi tay bài đổi).
  await card.dispatchEvent("click");
  // Lá Đổi màu mở hộp chọn màu sau một nhịp vẽ: đợi hộp hiện thay vì kiểm tra ngay.
  const picker = page.getByRole("dialog", { name: "Chọn màu" });
  await expect(async () => {
    if (await picker.count()) await picker.getByRole("button").first().click();
    await expect(card).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
});

test("mất mạng vẫn chơi với máy ngay trên máy", async ({ page, context }) => {
  // CI không có GPU và chạy song song: khởi tạo bàn có thể mất tới 20 giây như các test khác.
  test.setTimeout(60_000);
  const w = watch(page);
  await page.goto("/");
  await page.getByLabel("Tên của bạn").fill("Hà");
  // Người chơi đã mở game một lần khi có mạng: đợi service worker lưu xong mọi tệp rồi mới
  // ngắt mạng (nếu không, phần đồ hoạ tải sau chưa kịp về).
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r));
  });
  await context.setOffline(true);
  await page.getByRole("button", { name: "Chơi với máy" }).click();
  await w.explain(
    expect(page.getByTestId("table").locator("canvas")).toBeVisible({ timeout: 20_000 }),
  );
  await expect(page.getByText("Chơi trên máy (không cần mạng)")).toBeVisible();
  await expect(hand(page).first()).toBeAttached();
  await expect(page.locator(".status")).toContainText(/Lượt của|Sắp tới lượt bạn/);
  await context.setOffline(false);
});
