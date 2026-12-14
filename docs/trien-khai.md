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

## Beta kín (luồng 5)

Beta chạy trên staging (GitHub Pages + Render Free), chưa có tên miền riêng. Server Free ngủ sau
15 phút không ai chơi và mất 1 đến 3 phút để dậy; trong lúc đó trang chủ báo "Máy chủ đang khởi
động" và nút **Chơi với máy** chạy ván ngay trên trình duyệt (cùng logic bàn của server, file
`packages/client/src/game/localRoom.ts`). Mất mạng cũng vậy.

**Cài lên màn hình chính (PWA).** `public/manifest.webmanifest` và `public/sw.js`. Service worker
lưu khung trang và tệp JS/CSS, nên mở lại được khi mất mạng. Đổi chiến lược lưu thì tăng `CACHE`
trong `sw.js` để xoá bộ nhớ cũ.

**Bắt lỗi và số liệu.** Không có khoá thì tắt hẳn, thư viện không được tải.

| Ở đâu                                                           | Biến                | Lấy từ                                                                     |
| --------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------- |
| GitHub → Settings → Secrets and variables → Actions → Variables | `SENTRY_DSN_CLIENT` | Sentry → dự án Browser JavaScript → Client Keys (DSN)                      |
| như trên                                                        | `POSTHOG_KEY`       | PostHog → Project settings → Project API key (`phc_...`)                   |
| như trên                                                        | `FEEDBACK_URL`      | Tuỳ chọn: link biểu mẫu góp ý (Google Forms), dùng khi không bật PostHog   |
| Render → bai-cau-vong-staging → Environment                     | `SENTRY_DSN`        | Sentry → dự án Node.js → DSN                                               |
| như trên                                                        | `POSTHOG_HOST`      | Tuỳ chọn (server chuyển tiếp tới đây), mặc định `https://eu.i.posthog.com` |

DSN Sentry trình duyệt và khoá PostHog đã đặt sẵn làm mặc định trong `deploy-client.yml` (chúng
công khai, nằm trong file JS); biến repo chỉ để ghi đè. Trình duyệt gửi báo lỗi và số liệu qua
server game (`/t/s`, `/t/p/...`, file `packages/server/src/relay.ts`) vì trình chặn quảng cáo chặn
thẳng `*.sentry.io` và `*.posthog.com`. Sentry org `bai-cau-vong` (EU), dự án `javascript` và `node`;
PostHog EU, dự án 398790.

Đặt biến xong, chạy lại workflow "Triển khai client staging" (Actions → Run workflow).

- Thử Sentry: mở `https://tanthinh1.github.io/game-uno-online/?thu-loi`, lỗi "Lỗi thử Sentry" hiện trong Sentry sau vài giây.
- Sự kiện PostHog: `first_open` (người mới), `$pageview`, `match_started`, `round_finished`,
  `match_finished` (kèm số người, số máy, `offline`), `feedback` (nội dung góp ý). Tỉ lệ quay lại
  ngày 1 và ngày 7: PostHog → Retention, sự kiện bắt đầu `first_open`, sự kiện quay lại `$pageview`.
- Không ghi màn hình, không tự bắt thao tác, không gửi tên người chơi.
