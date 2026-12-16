/**
 * Kích thước dùng chung giữa bàn PixiJS và lớp nút React, để hai lớp khớp nhau trên mọi màn hình.
 * Thiết kế cho điện thoại dọc 390×844 trước, máy tính chỉ là bản rộng hơn.
 */
export interface TableMetrics {
  width: number;
  height: number;
  cardW: number;
  cardH: number;
  /** Đường giữa của bài trên tay (toạ độ y). */
  handY: number;
  /** Mép trên vùng bài trên tay, nút hành động nằm ngay trên. */
  handTop: number;
  centerY: number;
  /** Chừa chỗ dưới đáy cho dòng trạng thái "Lượt của bạn". */
  statusH: number;
  /** Số hàng bài trên tay: màn hẹp mà quá 10 lá thì xếp 2 hàng (phỏng vấn trực quan, câu 4). */
  handRows: 1 | 2;
  /** Khoảng cách dọc giữa hai hàng bài (0 khi 1 hàng). */
  rowGap: number;
  /** Hệ số phóng to ghế, chữ trên bàn: 1 trên điện thoại, to dần theo chiều cao màn máy tính. */
  ui: number;
}

/** Màn hẹp hơn mức này coi là điện thoại: tay bài quá 10 lá thì xếp 2 hàng. */
export const TWO_ROW_MAX_WIDTH = 760;

/** Lá đánh được nhô lên bao nhiêu (theo chiều cao lá) khi tới lượt mình. */
export const TURN_LIFT = 0.13;

export function tableMetrics(width: number, height: number, handCount = 0): TableMetrics {
  // Máy tính: lá to theo chiều cao màn hình (phỏng vấn trực quan, câu 9), khoảng 190 px cao ở 1080p.
  const cardW = Math.round(Math.max(52, Math.min(140, width / 6.2, height / 8.2)));
  const cardH = Math.round(cardW * 1.45);
  // Dòng trạng thái, nút và thanh giờ nằm ngay trên tay bài, đáy chỉ chừa lề nhỏ.
  const statusH = 8;
  const handRows = handCount > 10 && width < TWO_ROW_MAX_WIDTH ? 2 : 1;
  const rowGap = handRows === 2 ? Math.round(cardH * 0.5) : 0;
  const handY = height - statusH - cardH / 2 - 6;
  // Chừa chỗ để lá nhô lên khi tới lượt (phỏng vấn lượt, câu 2-3) mà không đè thanh giờ.
  const handTop = handY - rowGap - cardH / 2 - 14 - Math.round(cardH * TURN_LIFT);
  // Giữa vùng đối thủ (trên) và vùng nút (dưới).
  const ui = Math.min(1.7, Math.max(1, cardW / 66));
  // Chừa thêm chỗ cho dòng trạng thái hai dòng (câu nhắc trên tay bài) và chữ to hơn trên máy tính.
  const centerY = Math.round(Math.min(height * 0.47, handTop - 170 - cardH / 2 - 40 * (ui - 1)));
  return { width, height, cardW, cardH, handY, handTop, centerY, statusH, handRows, rowGap, ui };
}
