# Chế độ Hỗn loạn

Tài liệu thiết kế đã duyệt: https://claude.ai/artifact/2ervZ8R2M1QCtvTx3eKouV

## Mã nguồn

- `packages/core/src/chaos.ts`: luật Hỗn loạn (lá mới, Phản Quang và cửa sổ phản ứng, Mưa Rào,
  Mây Giông, thanh Bão, 15 biến cố, loại người, xếp hạng, danh hiệu). Chỉ chạy khi `rules.chaos`.
- `packages/core/src/internal.ts`: rút bài, chuyển lượt (nhịp của Mây Giông, Nhật Thực, biến cố),
  đòn bắt rút (`addHit`), loại người.
- `packages/bot/src/chaos.ts`: bot Hỗn loạn chơi ngẫu nhiên hợp lệ.
- `packages/server/src/table.ts`: cửa sổ phản ứng 3 giây (8 giây khi phải chọn lá bỏ), Gió Giật
  7 giây, cộng 5 giây khi lượt phải chọn; máy phản ứng trong cửa sổ.
- `packages/client/src/screens/ChaosPanel.tsx`: thanh Bão, biến cố, dội, chọn lá, hồn ma, kết quả.
  Hình lá đang là ký hiệu tạm (`cards.ts`); hình và hiệu ứng riêng do luồng thiết kế làm trong
  `packages/client/src/game/chaos-art/`.

## Mô phỏng nhiều ván

`CHAOS_SIM=10000 pnpm --filter @gamebai/core exec vitest run src/chaos.sim.test.ts`
(CI chạy 60 ván).
