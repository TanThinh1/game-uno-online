import type { GameEvent } from "@gamebai/core";
import { cardName } from "./cards";
import { lastCardCall, t } from "./i18n";

/** Câu mô tả sự kiện cho nhật ký ván và trình đọc màn hình (theo ngôn ngữ đang chọn). */
export function describeEvent(e: GameEvent, names: string[], me: number): string | null {
  const who = (seat: number) =>
    seat === me ? t("you") : (names[seat] ?? t("seat", { n: seat + 1 }));
  switch (e.type) {
    case "played":
      return (
        t("evPlayed", { who: who(e.seat), card: cardName(e.card, e.chosenColor) }) +
        (e.jumpIn ? t("evJumpIn") : "")
      );
    case "drew": {
      const p = { who: who(e.seat), n: e.count };
      if (e.reason === "start") return t("evDrewStart", p);
      if (e.reason === "caught") return t("evDrewCaught", p);
      if (e.reason === "challenge") return t("evDrewChallenge", p);
      if (e.reason === "penalty") return t("evDrewPenalty", p);
      return t("evDrew", p);
    }
    case "passed":
      return t("evPassed", { who: who(e.seat) });
    case "skipped":
      return t("evSkipped", { who: who(e.seat) });
    case "reversed":
      return t("evReversed");
    case "reshuffled":
      return t("evReshuffled");
    case "called":
      return t("evCalled", { who: who(e.seat), call: lastCardCall() });
    case "caught":
      return t("evCaught", { who: who(e.seat), target: who(e.targetSeat) });
    case "challenged":
      return e.success
        ? t("evChallengeOk", { who: who(e.seat), target: who(e.targetSeat) })
        : t("evChallengeFail", { who: who(e.seat) });
    case "swapped":
      return t("evSwapped", { who: who(e.seat), target: who(e.targetSeat) });
    case "rotated":
      return t("evRotated");
    case "timedOut":
      return t("evTimedOut", { who: who(e.seat) });
    case "windowClosed":
      return null;
    case "roundOver":
      return t("evRoundOver", { who: who(e.winner), n: e.points });
  }
}
