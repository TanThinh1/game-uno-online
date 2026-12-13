import type { BotLevel } from "@gamebai/bot";
import type { LegalAction, PlayerView } from "@gamebai/core";
import type { RuleSet } from "@gamebai/shared-types";

/**
 * Kiểu dữ liệu server gửi xuống client (tin "lobby" và "view").
 * Client import kiểu từ "@gamebai/server/protocol", không kéo mã server theo.
 */
export interface SeatInfo {
  seat: number;
  sessionId: string;
  name: string;
  ready: boolean;
  connected: boolean;
  /** Ghế của máy (bot lấp chỗ trống); null với người thật. */
  bot: BotLevel | null;
  /** Người thật đang được bot Thường đánh thay (mất kết nối lâu hoặc hết giờ nhiều lần). */
  autoplay: boolean;
}

export type TablePhase = "lobby" | "playing" | "roundOver" | "matchOver";

/** Thông tin sảnh và bảng điểm, giống nhau cho mọi người trong phòng. */
export interface LobbyInfo {
  code: string;
  phase: TablePhase;
  hostSeat: number;
  players: Omit<SeatInfo, "sessionId">[];
  rules: RuleSet;
  scores: number[];
  roundNumber: number;
  matchWinner: number | null;
  /** Ghế của người nhận tin (-1 nếu không có ghế). */
  yourSeat: number;
}

/** Gói gửi riêng từng người khi ván đang chạy. */
export interface SeatSnapshot {
  view: PlayerView;
  legal: LegalAction[];
  /** Thời điểm (ms, đồng hồ server) hết giờ lượt hiện tại. */
  turnDeadline: number;
  /** Giờ server lúc gửi, để client tính thời gian còn lại dù đồng hồ máy lệch. */
  serverNow: number;
  /** Tăng sau mỗi thay đổi; client bỏ qua góc nhìn cũ hơn bản đang có. */
  version: number;
}
