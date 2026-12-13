# Bài Cầu Vồng (tên làm việc)

Game bài đổi màu, đổi số chơi online trên trình duyệt, chạy tốt trên điện thoại. Cơ chế quen thuộc
của dòng game "shedding" (đánh bài cùng màu hoặc cùng số, lá chức năng, hô khi còn 1 lá) với tên,
màu và hình ảnh riêng.

## Chạy thử trong 5 phút

Cần Node 22 trở lên và pnpm 10 (`corepack enable` là có pnpm).

```bash
pnpm i
pnpm dev
```

- Giao diện: <http://localhost:5173>
- Server Colyseus: `ws://localhost:2567`, kiểm tra sống tại <http://localhost:2567/__healthcheck>

Sao chép `.env.example` thành `.env` nếu cần đổi cổng.

## Cấu trúc

| Gói                      | Nội dung                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------- |
| `packages/shared-types`  | Tên thương hiệu, màu, kiểu lá bài, RuleSet, giao thức client ↔ server                   |
| `packages/core`          | Logic game thuần TypeScript: bộ bài, RNG có seed, bất biến (luồng 2 thêm `applyAction`) |
| `packages/bot`           | Giao diện bot và độ trễ giả lập (luồng 3 thêm các mức bot)                              |
| `packages/server`        | Server Colyseus, phòng `ban_choi`, mã phòng 6 ký tự                                     |
| `packages/client`        | React + Vite + PixiJS, Zustand                                                          |
| `e2e`                    | Kiểm thử đầu cuối Playwright (máy tính và điện thoại)                                   |
| `docs/spec/luat-choi.md` | Đặc tả luật chơi, 52 tình huống biên                                                    |
| `docs/brand`             | Tên, bảng màu, tên lá, logo tạm                                                         |

## Lệnh

| Lệnh                                         | Việc                                  |
| -------------------------------------------- | ------------------------------------- |
| `pnpm dev`                                   | Chạy server và client                 |
| `pnpm test`                                  | Kiểm thử đơn vị (Vitest)              |
| `pnpm test:coverage`                         | Kiểm thử kèm độ phủ của `core`        |
| `pnpm test:e2e`                              | Kiểm thử đầu cuối (tự bật `pnpm dev`) |
| `pnpm lint`, `pnpm typecheck`, `pnpm format` | Kiểm tra mã                           |
| `pnpm build`                                 | Build mọi gói                         |

## Quy ước làm việc

- `main` luôn chạy được. Mỗi thay đổi đi qua pull request, CI xanh và một người review mới merge.
- Tên nhánh: `feat/...`, `fix/...`, `docs/...`, `chore/...`.
- Husky chạy format, lint, typecheck và test trước mỗi commit.
- Luật chơi thay đổi thì sửa `docs/spec/luat-choi.md` trong cùng pull request.
- Không dùng chữ "UNO", logo hay bộ màu của Mattel ở bất kỳ chỗ nào người chơi nhìn thấy.

## Môi trường

| Môi trường | Client                           | Server                 | Ghi chú            |
| ---------- | -------------------------------- | ---------------------- | ------------------ |
| dev        | `localhost:5173`                 | `localhost:2567`       | Máy lập trình viên |
| staging    | Cloudflare Pages (bản xem trước) | Fly.io app `*-staging` | Dựng ở luồng 4     |
| production | Tên miền thật                    | Fly.io                 | Dựng ở luồng 5     |

Biến môi trường xem `.env.example`. Không commit file `.env`.
