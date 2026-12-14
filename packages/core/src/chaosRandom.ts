import { COLORS, type CardColor } from "@gamebai/shared-types";
import type { Rng } from "./rng.js";
import { activeSeats } from "./rules.js";
import type { PlayerAction, RoundState } from "./types.js";
import type { LegalAction } from "./view.js";

/**
 * Điền ngẫu nhiên mọi lựa chọn còn thiếu của một hành động hợp lệ (màu, người nhận, lá bỏ).
 * Dùng cho bot Hỗn loạn (chơi ngẫu nhiên hợp lệ) và kiểm thử mô phỏng.
 */
export function fillRandomChoices(state: RoundState, legal: LegalAction, rng: Rng): PlayerAction {
  const { needsColor, bluff, needsTarget, needsGift, needsLock, pickCount, ...rest } = legal;
  void bluff;
  void needsGift;
  const action = rest as PlayerAction;
  const color = () => COLORS[rng.int(COLORS.length)] as CardColor;
  if (action.type === "discardCards") {
    const hand = state.hands[action.seat]!.slice();
    const ids: number[] = [];
    for (let i = 0; i < (pickCount ?? 0) && hand.length; i++) {
      ids.push(hand.splice(rng.int(hand.length), 1)[0]!.id);
    }
    return { ...action, cardIds: ids };
  }
  if (action.type === "play" || action.type === "jumpIn") {
    const out = { ...action };
    if (needsColor) {
      const locked = state.chaos?.lock?.color;
      const options = COLORS.filter((c) => c !== locked);
      out.chosenColor = options[rng.int(options.length)]!;
    }
    if (needsTarget || needsLock) {
      const others = activeSeats(state).filter((p) => p !== action.seat);
      out.extra = {
        ...(needsTarget && others.length ? { targetSeat: others[rng.int(others.length)]! } : {}),
        ...(needsLock ? { lockColor: color() } : {}),
      };
    }
    return out;
  }
  return action;
}
