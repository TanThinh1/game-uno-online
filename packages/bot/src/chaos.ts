import type { LegalAction, PlayerAction, PlayerView } from "@gamebai/core";
import { COLORS } from "@gamebai/shared-types";
import type { Bot } from "./basic.js";

/**
 * Bot chế độ Hỗn loạn: chỉ một loại, chơi ngẫu nhiên trong các hành động hợp lệ (kể cả dội
 * Phản Quang, chọn người, chọn lá bỏ). Hồn ma do bot không nạp thanh Bão.
 */
export function createChaosBot(random: () => number = Math.random): Bot {
  const int = (n: number) => Math.floor(random() * n);
  return {
    level: "thuong",
    wantsToCatch: () => random() < 0.5,
    chooseAction(view: PlayerView, legal: readonly LegalAction[]): PlayerAction | null {
      const options = legal.filter((a) => a.type !== "ghostCharge" && a.type !== "catchLastCard");
      // Hô "Một lá!" gần như luôn nhớ, để bàn không toàn bắt lỗi.
      const call = options.find((a) => a.type === "callLastCard");
      if (call && random() < 0.85) return call;
      const real = options.filter((a) => a.type !== "callLastCard");
      if (real.length === 0) return null;
      return fill(view, real[int(real.length)]!, int);
    },
  };
}

/** Điền ngẫu nhiên các lựa chọn còn thiếu (màu, người nhận, lá bỏ) từ góc nhìn của bot. */
export function fill(
  view: PlayerView,
  legal: LegalAction,
  int: (n: number) => number,
): PlayerAction {
  const { needsColor, bluff, needsTarget, needsGift, needsLock, pickCount, ...rest } = legal;
  void bluff;
  void needsGift;
  const action = rest as PlayerAction;
  if (action.type === "discardCards") {
    const hand = view.hand.slice();
    const ids: number[] = [];
    for (let i = 0; i < (pickCount ?? 0) && hand.length; i++) {
      ids.push(hand.splice(int(hand.length), 1)[0]!.id);
    }
    return { ...action, cardIds: ids };
  }
  if (action.type !== "play" && action.type !== "jumpIn") return action;
  const out = { ...action };
  const locked = view.chaos?.lock?.color;
  const colors = COLORS.filter((c) => c !== locked);
  if (needsColor) out.chosenColor = colors[int(colors.length)]!;
  if (needsTarget || needsLock) {
    const out2 = view.chaos?.eliminated ?? [];
    const others = view.players
      .map((p) => p.seat)
      .filter((p) => p !== view.seat && !out2.includes(p));
    out.extra = {
      ...(needsTarget && others.length ? { targetSeat: others[int(others.length)]! } : {}),
      ...(needsLock ? { lockColor: COLORS[int(COLORS.length)]! } : {}),
    };
  }
  return out;
}
