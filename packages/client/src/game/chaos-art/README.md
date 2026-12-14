# Hình ảnh chế độ Hỗn loạn

Bộ hình và hiệu ứng "đêm huyền ảo" của chế độ Hỗn loạn. Lá bài dùng tranh vẽ kỳ ảo trong `art/`
(18 tranh: `nen-<màu>` cho lá số, một tranh cho mỗi lá chức năng theo tên loại, `mat-sau`); khung màu,
số và chỉ số góc do code phủ lên. Hiệu ứng vẽ bằng PixiJS.

Tranh hiện là bản nhỏ 171x256 (tạm). Thay ảnh gốc: xuất PNG từ Figma, đổi sang WebP
khoảng 360x540, giữ đúng tên file, không cần sửa code.
Câu trả lời phỏng vấn thiết kế: `/mnt/project-files/la-bai/phong-van-hinh-anh.md` (thư mục dự án).
Xem trước: `pnpm --filter @gamebai/client dev`, mở `/src/game/chaos-art/preview.html`
(`?scene=cards|meter|burst|storm|mirror`, thêm `&light=1` để xem mức Nhẹ).

Thư mục này chỉ chứa hình; phần gắn vào bàn chơi do luồng code Hỗn loạn làm.

## Cách dùng

| Hàm                                                 | Dùng khi                                                                                           |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `loadChaosArt()`                                    | Gọi khi vào ván Hỗn loạn để tải trước tranh. Lá tạo trước đó tự đổi sang tranh khi tải xong.       |
| `createChaosCardSprite(card \| null, w, h)`         | Thay `createCardSprite` trong ván Hỗn loạn: vẽ mọi lá (cũ và mới) và mặt sau. Gốc ở tâm lá.        |
| `drawChaosCard(kind, color \| null, w, h)`          | Vẽ một lá theo loại; `color = null` cho lá không màu (`bom`, `traotay`, `khoamau`).                |
| `chaosMeter(value, radius)` → `ChaosMeter`          | Thanh Bão: vòng 12 sao quanh chồng bài. Cập nhật bằng `meter.setValue(v)`.                         |
| `playEventBurst(layer, w, h, eventKind, { label })` | Biến cố nổ toàn màn hình (bầu trời mở ra, ~2 giây). Trả Promise khi xong.                          |
| `bombShake(intensity, size)` → `StormCloud`         | Mây Giông cạnh ảnh người giữ. `setIntensity(0..1)`; `explode({ layer, target, cards, shake })`     |
| `mirrorShield(layer, from, to, { count })`          | Phản Quang: khiên pha lê vỡ, đòn bay từ người dội sang người bị dội.                               |
| `createEventBadge(eventKind, radius)`               | Biểu tượng biến cố có nền tròn, cho dải luật tạm đang có hiệu lực.                                 |
| `setEffectsPreference("auto" \| "full" \| "light")` | Công tắc Hiệu ứng trong Cài đặt. `FpsWatch.sample(deltaMS)` gọi mỗi tick để Tự động biết máy chậm. |

Hoạt ảnh chạy trên `Ticker.shared` và tự dừng khi đối tượng bị huỷ.
