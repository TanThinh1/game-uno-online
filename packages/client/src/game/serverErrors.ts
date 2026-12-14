import type { LobbyInfo } from "@gamebai/server/protocol";
import { useSettings, type Lang } from "./settings";

/**
 * Lỗi server gửi kèm mã (TableError, lỗi luật của core). Server viết lời nhắn tiếng Việt;
 * client dịch theo mã để người chơi chọn tiếng Anh vẫn hiểu.
 */
const SERVER_ERRORS: Record<string, { vi: string; en: string }> = {
  GAME_STARTED: { vi: "Ván đã bắt đầu", en: "The game has already started" },
  ROOM_FULL: { vi: "Phòng đã đủ người", en: "The room is full" },
  INVALID_BOTS: { vi: "Số máy không hợp lệ", en: "Invalid number of bots" },
  NOT_SEATED: { vi: "Bạn chưa có ghế trong phòng", en: "You don't have a seat in this room" },
  INVALID_RULES: { vi: "Luật không hợp lệ", en: "Invalid rules" },
  NOT_HOST: { vi: "Chỉ chủ phòng làm được việc này", en: "Only the host can do that" },
  NOT_ENOUGH_PLAYERS: { vi: "Chưa đủ người để bắt đầu", en: "Not enough players to start" },
  NOT_STARTED: { vi: "Ván chưa bắt đầu", en: "The game hasn't started" },
  UNKNOWN_INTENT: { vi: "Thao tác không hợp lệ", en: "Invalid action" },
  NOT_YOUR_TURN: { vi: "Chưa tới lượt bạn", en: "It's not your turn" },
  CARD_NOT_IN_HAND: { vi: "Lá này không có trên tay bạn", en: "That card isn't in your hand" },
  ILLEGAL_CARD: { vi: "Lá này không đánh được lúc này", en: "You can't play that card now" },
  COLOR_REQUIRED: { vi: "Hãy chọn màu", en: "Pick a colour" },
  MUST_DRAW_FIRST: { vi: "Bạn phải rút bài trước", en: "You have to draw first" },
  ONLY_DRAWN_CARD: { vi: "Chỉ được đánh lá vừa rút", en: "You can only play the card you drew" },
  ALREADY_DRAWN: { vi: "Bạn đã rút bài rồi", en: "You've already drawn" },
  NO_PENDING_PENALTY: { vi: "Không có lượt phạt nào", en: "There's no penalty to take" },
  PENDING_DECISION: { vi: "Đang chờ một lựa chọn", en: "Waiting for a decision" },
  CANNOT_CATCH: { vi: "Không bắt lỗi được lúc này", en: "Nobody to catch right now" },
  INVALID_TARGET: { vi: "Chọn sai người", en: "Invalid player" },
  RULE_DISABLED: { vi: "Luật này đang tắt", en: "That rule is turned off" },
  ROUND_OVER: { vi: "Ván đã kết thúc", en: "The round is over" },
  INTERNAL: { vi: "Máy chủ gặp lỗi", en: "Server error" },
};

export function serverErrorText(
  code: string | undefined,
  message: string,
  lang: Lang = useSettings.getState().lang,
) {
  const known = code ? SERVER_ERRORS[code] : undefined;
  if (!known) return message;
  // Tiếng Việt: giữ lời nhắn của server vì nó có chi tiết (ví dụ "Cần ít nhất 2 người").
  return lang === "vi" ? message || known.vi : known.en;
}

/** Tên mặc định server đặt bằng tiếng Việt: "Máy Mây", "Người chơi 2". */
export function localizeName(name: string, isBot: boolean, lang: Lang) {
  if (lang === "vi") return name;
  if (isBot) return name.replace(/^Máy\s+/, "Bot ");
  return name.replace(/^Người chơi (\d+)$/, "Player $1");
}

export function localizeLobby(
  lobby: LobbyInfo,
  lang: Lang = useSettings.getState().lang,
): LobbyInfo {
  if (lang === "vi") return lobby;
  return {
    ...lobby,
    players: lobby.players.map((p) => ({ ...p, name: localizeName(p.name, p.bot !== null, lang) })),
  };
}
