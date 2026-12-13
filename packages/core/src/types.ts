import type { Card, CardColor, RuleSet } from "@gamebai/shared-types";

/** Mã lỗi của applyAction (đặc tả mục 12). */
export const ERROR_CODES = [
  "NOT_YOUR_TURN",
  "CARD_NOT_IN_HAND",
  "ILLEGAL_CARD",
  "COLOR_REQUIRED",
  "MUST_DRAW_FIRST",
  "ONLY_DRAWN_CARD",
  "ALREADY_DRAWN",
  "NO_PENDING_PENALTY",
  "PENDING_DECISION",
  "CANNOT_CATCH",
  "INVALID_TARGET",
  "RULE_DISABLED",
  "ROUND_OVER",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Hành động của người chơi. `seat` là ghế gửi hành động (server điền, client không tự khai). */
export type PlayerAction =
  | { type: "play"; seat: number; cardId: number; chosenColor?: CardColor }
  | { type: "draw"; seat: number }
  | { type: "pass"; seat: number }
  | { type: "callLastCard"; seat: number }
  | { type: "catchLastCard"; seat: number; targetSeat: number }
  | { type: "challenge"; seat: number }
  | { type: "acceptPenalty"; seat: number }
  | { type: "swapWith"; seat: number; targetSeat: number }
  | { type: "jumpIn"; seat: number; cardId: number; chosenColor?: CardColor };

/** Hành động hệ thống do server gửi theo đồng hồ. */
export type SystemAction =
  /** Hết giờ lượt của người đang có lượt (đặc tả mục 11). */
  | { type: "timeout" }
  /** Hết 3 giây của cửa sổ bắt lỗi "Một lá!" (đặc tả mục 7). */
  | { type: "closeLastCardWindow" };

export type Action = PlayerAction | SystemAction;

/** Phạt đang chờ người có lượt xử lý: ĐM4 (nghi ngờ hoặc chấp nhận) hoặc phạt cộng dồn. */
export interface PendingPenalty {
  /** Tổng số lá phải rút nếu chấp nhận. */
  amount: number;
  /** Lá gây phạt gần nhất; khi là doimau4 thì chỉ được dồn tiếp bằng ĐM4. */
  kind: "rut2" | "doimau4";
  /** Có khi phạt là một lá ĐM4 đơn lẻ, được nghi ngờ. `bluff` là kết quả kiểm tra tay lúc đánh. */
  challenge: { by: number; bluff: boolean } | null;
}

export interface LastCardWindow {
  seat: number;
  called: boolean;
}

/** Trạng thái một ván. Thuần dữ liệu (JSON được), không chứa hàm. */
export interface RoundState {
  rules: RuleSet;
  playerCount: number;
  dealer: number;
  /** Bộ rút; lá trên cùng là phần tử cuối. */
  drawPile: Card[];
  /** Chồng bài đã đánh; lá đỉnh là phần tử cuối. */
  discard: Card[];
  hands: Card[][];
  current: number;
  direction: 1 | -1;
  /** Màu hiện tại. null khi lá đầu là Đổi màu và chưa ai đổi (mọi lá đều hợp lệ). */
  currentColor: CardColor | null;
  phase: "playing" | "roundOver";
  /** Trạng thái RNG của ván, dùng khi xáo lại bộ rút. */
  rngState: number;
  /** Lá vừa rút được phép đánh ngay (playAfterDraw). */
  drawnCardId: number | null;
  /** Đã rút trong lượt này (để cho phép bỏ lượt). */
  hasDrawn: boolean;
  pendingPenalty: PendingPenalty | null;
  /** Người vừa đánh lá 7 đang phải chọn người đổi bài. */
  pendingSwap: number | null;
  /** Ghế đã hô "Một lá!" trước khi đánh lá thứ hai từ cuối. */
  preCalled: number | null;
  lastCardWindow: LastCardWindow | null;
  /** Số lần hết giờ liên tiếp của mỗi ghế (server dùng để cho bot đánh thay). */
  timeouts: number[];
  /** Ghế đánh lá đỉnh hiện tại (null với lá lật đầu ván). */
  lastPlayedBy: number | null;
  winner: number | null;
  /** Điểm người thắng nhận được ở ván này. */
  roundPoints: number;
}

/** Sự kiện công khai sau mỗi hành động, để server phát và ghi nhật ký. Không lộ lá trên tay. */
export type GameEvent =
  | { type: "played"; seat: number; card: Card; chosenColor?: CardColor; jumpIn?: boolean }
  | { type: "drew"; seat: number; count: number; reason: DrawReason }
  | { type: "passed"; seat: number }
  | { type: "skipped"; seat: number }
  | { type: "reversed"; direction: 1 | -1 }
  | { type: "reshuffled"; count: number }
  | { type: "called"; seat: number }
  | { type: "caught"; seat: number; targetSeat: number }
  | { type: "challenged"; seat: number; targetSeat: number; success: boolean }
  | { type: "swapped"; seat: number; targetSeat: number }
  | { type: "rotated"; direction: 1 | -1 }
  | { type: "timedOut"; seat: number }
  | { type: "windowClosed"; seat: number }
  | { type: "roundOver"; winner: number; points: number };

export type DrawReason = "draw" | "penalty" | "challenge" | "caught" | "timeout" | "start";

export type ActionResult =
  | { ok: true; state: RoundState; events: GameEvent[] }
  | { ok: false; error: ErrorCode; message: string };
