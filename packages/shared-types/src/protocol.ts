import type { CardColor } from "./brand.js";
import type { RuleSet } from "./cards.js";

/**
 * Giao thức client ↔ server. Client chỉ gửi ý định; server chạy core để kiểm tra rồi áp dụng.
 * Server chỉ gửi xuống góc nhìn riêng của từng người (không có bài người khác).
 */
export type ClientIntent =
  | { t: "ready"; ready: boolean }
  | { t: "setRules"; rules: Partial<RuleSet> }
  | { t: "setBots"; count: number }
  | { t: "start" }
  | { t: "play"; cardId: number; chosenColor?: CardColor }
  | { t: "draw" }
  | { t: "pass" }
  | { t: "callLastCard" }
  | { t: "catchLastCard"; targetSeat: number }
  | { t: "challenge" }
  | { t: "acceptPenalty" }
  | { t: "swapWith"; targetSeat: number }
  | { t: "emote"; emoteId: string };

export type ClientIntentType = ClientIntent["t"];

export type ServerEvent =
  { t: "error"; code: string; message: string } | { t: "emote"; seat: number; emoteId: string };

export const ROOM_NAME = "ban_choi" as const;
export const ROOM_CODE_LENGTH = 6;
/** Bỏ ký tự dễ nhầm (0/O, 1/I/L). */
export const ROOM_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
