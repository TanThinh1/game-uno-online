import type { GameEvent } from "@gamebai/core";
import { BRAND } from "@gamebai/shared-types";
import { cardName } from "./cards";

/** Câu mô tả sự kiện cho nhật ký ván và trình đọc màn hình. */
export function describeEvent(e: GameEvent, names: string[], me: number): string | null {
  const who = (seat: number) => (seat === me ? "Bạn" : (names[seat] ?? `Ghế ${seat + 1}`));
  switch (e.type) {
    case "played":
      return `${who(e.seat)} đánh ${cardName(e.card, e.chosenColor)}${e.jumpIn ? " (đánh chặn)" : ""}`;
    case "drew":
      if (e.reason === "start") return `${who(e.seat)} rút ${e.count} lá đầu ván`;
      if (e.reason === "caught") return `${who(e.seat)} quên hô, rút ${e.count} lá`;
      if (e.reason === "challenge") return `${who(e.seat)} rút ${e.count} lá vì nghi ngờ`;
      if (e.reason === "penalty") return `${who(e.seat)} bị phạt rút ${e.count} lá`;
      return `${who(e.seat)} rút ${e.count} lá`;
    case "passed":
      return `${who(e.seat)} bỏ lượt`;
    case "skipped":
      return `${who(e.seat)} mất lượt`;
    case "reversed":
      return "Đảo chiều chơi";
    case "reshuffled":
      return "Xáo lại bộ rút";
    case "called":
      return `${who(e.seat)} hô "${BRAND.lastCardCall.vi}"`;
    case "caught":
      return `${who(e.seat)} bắt lỗi ${who(e.targetSeat)}`;
    case "challenged":
      return e.success
        ? `${who(e.seat)} nghi ngờ đúng: ${who(e.targetSeat)} đánh lén`
        : `${who(e.seat)} nghi ngờ sai`;
    case "swapped":
      return `${who(e.seat)} đổi bài với ${who(e.targetSeat)}`;
    case "rotated":
      return "Mọi người chuyền bài theo chiều chơi";
    case "timedOut":
      return `${who(e.seat)} hết giờ`;
    case "windowClosed":
      return null;
    case "roundOver":
      return `${who(e.winner)} thắng ván, +${e.points} điểm`;
  }
}
