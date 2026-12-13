import type { CardColor } from "./brand.js";
import type { RuleSet } from "./cards.js";

/**
 * Giao thức client ↔ server. Client chỉ gửi ý định; server chạy core để kiểm tra rồi áp dụng.
 * Server chỉ gửi xuống góc nhìn riêng của từng người (không có bài người khác).
 */
export type ClientIntent =
  | { t: "ready"; ready: boolean }
  | { t: "setRules"; rules: Partial<RuleSet> }
  | { t: "setBots"; count: number; level?: "de" | "thuong" | "kho" }
  | { t: "resume" }
  | { t: "start" }
  | { t: "play"; cardId: number; chosenColor?: CardColor }
  | { t: "draw" }
  | { t: "pass" }
  | { t: "callLastCard" }
  | { t: "catchLastCard"; targetSeat: number }
  | { t: "challenge" }
  | { t: "acceptPenalty" }
  | { t: "swapWith"; targetSeat: number }
  | { t: "jumpIn"; cardId: number; chosenColor?: CardColor }
  | { t: "emote"; emoteId: string };

/** Mọi loại ý định, để server đăng ký onMessage cho từng loại. */
export const CLIENT_INTENT_TYPES = [
  "ready",
  "setRules",
  "setBots",
  "resume",
  "start",
  "play",
  "draw",
  "pass",
  "callLastCard",
  "catchLastCard",
  "challenge",
  "acceptPenalty",
  "swapWith",
  "jumpIn",
  "emote",
] as const satisfies readonly ClientIntent["t"][];

export type ClientIntentType = ClientIntent["t"];

export type ServerEvent =
  { t: "error"; code: string; message: string } | { t: "emote"; seat: number; emoteId: string };

/**
 * Tên tin nhắn server gửi xuống (payload chi tiết ở packages/server/src/table.ts):
 * - "lobby": thông tin sảnh, bảng điểm (giống nhau cho mọi người)
 * - "view": góc nhìn riêng + hành động hợp lệ + hạn giờ lượt
 * - "events": các sự kiện công khai vừa xảy ra
 * - "error": hành động bị từ chối { code, message }
 */
export const SERVER_MESSAGE_TYPES = ["lobby", "view", "events", "error"] as const;
export type ServerMessageType = (typeof SERVER_MESSAGE_TYPES)[number];

export const ROOM_NAME = "ban_choi" as const;
export const ROOM_CODE_LENGTH = 6;
/** Bỏ ký tự dễ nhầm (0/O, 1/I/L). */
export const ROOM_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
