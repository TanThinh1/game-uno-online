import type { Card, CardColor, ChaosEventKind, RuleSet } from "@gamebai/shared-types";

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
  "MUST_PLAY",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Hành động của người chơi. `seat` là ghế gửi hành động (server điền, client không tự khai). */
export type PlayerAction =
  | { type: "play"; seat: number; cardId: number; chosenColor?: CardColor; extra?: PlayExtra }
  | { type: "draw"; seat: number }
  | { type: "pass"; seat: number }
  | { type: "callLastCard"; seat: number }
  | { type: "catchLastCard"; seat: number; targetSeat: number }
  | { type: "challenge"; seat: number }
  | { type: "acceptPenalty"; seat: number }
  | { type: "swapWith"; seat: number; targetSeat: number }
  | { type: "jumpIn"; seat: number; cardId: number; chosenColor?: CardColor; extra?: PlayExtra }
  /** Hỗn loạn: dội Phản Quang khi đang bị đòn ngoài lượt (cửa sổ phản ứng). */
  | { type: "mirror"; seat: number; hitId: number; cardId: number; targetSeat: number }
  /** Hỗn loạn: chịu đòn ngoài lượt, không dội. */
  | { type: "acceptHit"; seat: number; hitId: number }
  /** Hỗn loạn: chọn lá phải bỏ (Xúc Xắc mặt 1, Nắng Ấm, Nắng Mưa, Tiếng Sấm). */
  | { type: "discardCards"; seat: number; cardIds: number[] }
  /** Hỗn loạn: hồn ma nạp thanh Bão (+1, một lần mỗi vòng). */
  | { type: "ghostCharge"; seat: number };

/** Lựa chọn kèm theo khi đánh lá Hỗn loạn. */
export interface PlayExtra {
  /** Phản Quang (đang bị phạt) và Gió Đưa: người nhận. */
  targetSeat?: number;
  /** Gió Đưa: 2 lá đưa đi. Thiếu thì máy chọn ngẫu nhiên. */
  giftCardIds?: number[];
  /** Nhật Thực: màu bị che. */
  lockColor?: CardColor;
  /** Cầu Vồng Đôi: các lá cùng số đánh kèm, theo thứ tự; lá cuối quyết định màu. */
  extraCardIds?: number[];
}

/** Hành động hệ thống do server gửi theo đồng hồ. */
export type SystemAction =
  /** Hết giờ lượt của người đang có lượt (đặc tả mục 11). */
  | { type: "timeout" }
  /** Hết 3 giây của cửa sổ bắt lỗi "Một lá!" (đặc tả mục 7). */
  | { type: "closeLastCardWindow" }
  /** Hỗn loạn: hết giờ cửa sổ phản ứng; đòn còn lại bị chịu, lá phải bỏ do máy chọn. */
  | { type: "closeInterrupt" };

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
  /** Trạng thái riêng của chế độ Hỗn loạn; null ở chế độ thường. */
  chaos: ChaosState | null;
}

/** Một đòn bắt rút đang chờ người bị đòn phản ứng (dội Phản Quang hoặc chịu). */
export interface ChaosHit {
  id: number;
  seat: number;
  /** Số lá phải rút. */
  amount: number;
  /** Lá được tặng (Gió Đưa) thay cho rút từ bộ rút. */
  cards: Card[];
  from: number | null;
  reason: HitReason;
}

export type HitReason = "mirror" | "rain" | "bomb" | "dice" | "gift" | "event" | "sun";

export interface ChaosLasting {
  kind: ChaosEventKind;
  /** Số lượt còn lại (1 vòng = số người còn chơi lúc nổ). */
  turnsLeft: number;
  /** Nắng Mưa: màu nắng và màu mưa. */
  sunny?: CardColor;
  rainy?: CardColor;
}

export interface ChaosStats {
  mirrors: number[];
  bombHits: number[];
  ghostCharges: number[];
  storms: number[];
  drawn: number[];
  maxHand: number[];
}

export interface ChaosState {
  /** Thanh Bão, 0–11; chạm 12 thì nổ biến cố. */
  meter: number;
  /** Ghế bị loại, theo thứ tự bị loại. */
  eliminated: number[];
  /** Mây Giông; `turnsLeft` là bí mật (không gửi cho người chơi). */
  bomb: { holder: number; turnsLeft: number; power: number } | null;
  /** Nhật Thực: màu bị che đến khi lượt quay lại người đánh. */
  lock: { color: CardColor; by: number; turnsLeft: number } | null;
  effects: ChaosLasting[];
  /** Mưa Rào đang dồn, chờ người kế nối hoặc gãy chuỗi. */
  rain: { count: number; lastBy: number } | null;
  /** Cửa sổ phản ứng: đòn chờ dội và lá chờ bỏ. Có cửa sổ thì bàn dừng chờ. */
  hits: ChaosHit[];
  discards: { seat: number; count: number }[];
  /** Tăng mỗi khi cửa sổ phản ứng đổi, để server đặt lại đồng hồ 3 giây. */
  interruptSeq: number;
  nextHitId: number;
  /** Số lượt hồn ma phải chờ trước khi nạp thanh lần nữa. */
  ghostCooldown: number[];
  /** Ghế vừa làm thanh chạm 12 (để ghi danh hiệu Người gọi bão). */
  stormBy: number | null;
  /** Biến cố gần nhất và số thứ tự để client chiếu hiệu ứng một lần. */
  lastEvent: { kind: ChaosEventKind; seq: number } | null;
  stats: ChaosStats;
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
  | { type: "roundOver"; winner: number; points: number }
  | { type: "chaosEvent"; kind: ChaosEventKind; seat: number | null }
  | { type: "eliminated"; seat: number }
  | { type: "bomb"; seat: number; what: "landed" | "moved" | "exploded" | "merged"; power: number }
  | { type: "mirrored"; seat: number; targetSeat: number; amount: number }
  | { type: "dice"; seat: number; face: number }
  | { type: "gift"; seat: number; targetSeat: number; count: number }
  | { type: "handSwap"; seat: number; targetSeat: number }
  | { type: "rain"; seat: number; count: number }
  | { type: "rainBroke"; seat: number; count: number }
  | { type: "faded"; seat: number; count: number }
  | { type: "locked"; seat: number; color: CardColor }
  | { type: "discarded"; seat: number; count: number }
  | { type: "ghost"; seat: number; meter: number }
  | { type: "handsPassed"; direction: 1 | -1 }
  | { type: "starFlip"; flips: { seat: number; card: Card }[] }
  | { type: "colorChanged"; color: CardColor };

export type DrawReason =
  "draw" | "penalty" | "challenge" | "caught" | "timeout" | "start" | "chaos";

export type ActionResult =
  | { ok: true; state: RoundState; events: GameEvent[] }
  | { ok: false; error: ErrorCode; message: string };
