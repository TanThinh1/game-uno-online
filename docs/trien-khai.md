# Triển khai

## Staging (luồng 4)

| Phần   | Nơi chạy             | Địa chỉ                                        | Cập nhật                                              |
| ------ | -------------------- | ---------------------------------------------- | ----------------------------------------------------- |
| Client | GitHub Pages         | <https://tanthinh1.github.io/game-uno-online/> | Workflow `deploy-client.yml` mỗi commit lên `main`    |
| Server | Render, gói miễn phí | `wss://bai-cau-vong-staging.onrender.com`      | Render tự build mỗi commit lên `main` (`render.yaml`) |

Server gói miễn phí ngủ sau 15 phút không có ai kết nối. Trang chủ gọi `/__healthcheck` ngay khi
mở để đánh thức và hiện "Máy chủ đang khởi động" khi phải chờ; lần đầu mất khoảng một phút.

### Dựng lần đầu (làm một lần, cần chủ repo)

1. GitHub Pages: Settings → Pages → Build and deployment → Source: **GitHub Actions**. Sau đó chạy
   lại workflow "Triển khai client staging" (Actions → Run workflow) nếu lần chạy đầu bị lỗi.
2. Render: đăng nhập <https://render.com> bằng GitHub → New → Blueprint → chọn repo
   `game-uno-online` → Apply. Render đọc `render.yaml`, tạo dịch vụ `bai-cau-vong-staging`.
3. Nếu Render đặt địa chỉ khác `bai-cau-vong-staging.onrender.com` (tên đã có người dùng), thêm
   biến repo `STAGING_SERVER_URL` = `wss://<địa chỉ Render>` ở Settings → Secrets and variables →
   Actions → Variables (thêm cả `STAGING_SERVER_HTTP` = `https://<địa chỉ Render>` cho bước kiểm tra), rồi chạy lại workflow client.

### Kiểm tra nhanh

- `https://bai-cau-vong-staging.onrender.com/__healthcheck` trả về 200.
- Mở trang client, "Chơi với máy" chơi được; "Tạo phòng mới", mở link mời trên máy khác vào được.

## Production (luồng 5)

Tên miền thật, Cloudflare Pages hoặc giữ GitHub Pages với tên miền riêng, server trả phí không ngủ
(Fly.io hoặc Render gói Starter), giám sát và số liệu.

## Kiểm tra tự động sau triển khai

Workflow client có job `smoke`: đánh thức server Render (chờ tối đa 5 phút), rồi chạy
`e2e-staging/` bằng `playwright.staging.config.ts` trên giả lập Pixel 7: chơi với máy, tạo phòng,
người thứ hai vào bằng link mời. Chạy tay: `STAGING_URL=https://tanthinh1.github.io/game-uno-online/ pnpm exec playwright test -c playwright.staging.config.ts`.
