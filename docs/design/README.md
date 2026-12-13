# Thiết kế (luồng 2)

## Bộ lá bài trên Figma

File: [Bài Cầu Vồng - Wireframe và bộ lá bài](https://www.figma.com/design/SejBhSuD8PmyH8soqzFPCF), trang "Lá bài".

- Biến màu (collection "Bài Cầu Vồng"): `mau/tim`, `mau/cam`, `mau/ngoc`, `mau/hong`, `mau/khong-mau`,
  `nen/la`, `nen/ban`; mã CSS gợi ý `var(--mau-tim)`... Giá trị lấy từ `shared-types/src/brand.ts`.
- Component set **Lá màu**: Màu (Tím, Cam, Ngọc, Hồng) × Loại (Số, Chặn, Đảo chiều, Rút 2) = 16
  biến thể; thuộc tính chữ **Số** cho lá số 0–9. Góc phải có hình ký hiệu cho người mù màu
  (tròn, tam giác, vuông, thoi).
- Component set **Lá đổi màu**: Đổi màu, Đổi màu rút 4.
- Component **Mặt sau**.

Còn thiếu: bảng xem thử đủ 108 lá và kiểm tra hình ảnh, vì tài khoản Figma gói Starter đã hết lượt
gọi công cụ từ Claude. Làm tiếp khi có lượt, hoặc chỉnh tay trong Figma.

## Wireframe điện thoại (390×844)

SVG trong `wireframe/`, ảnh tổng quan `wireframe/tong-quan.png`. Chữ đỏ là ghi chú hành vi.

1. `01-trang-chu.svg`: nhập tên, tạo phòng, vào bằng mã.
2. `02-sanh-cho.svg`: mã phòng, chia sẻ link, danh sách ghế, luật mở rộng, bắt đầu.
3. `03-ban-choi.svg`: đối thủ (số lá, đồng hồ lượt, đã hô), bộ rút, lá đỉnh, màu hiện tại, chiều chơi,
   nút Rút / Một lá! / Bỏ lượt, bài trên tay.
4. `04-chon-mau-nghi-ngo.svg`: hộp chọn màu; hộp chấp nhận hoặc nghi ngờ Đổi màu rút 4.
5. `05-ket-thuc-van.svg`: người thắng, điểm cộng, bảng điểm, ván tiếp theo.

![Tổng quan wireframe](wireframe/tong-quan.png)
