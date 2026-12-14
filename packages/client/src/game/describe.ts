import type { GameEvent } from "@gamebai/core";
import { cardName } from "./cards";
import { chaosEventName, colorName, lastCardCall, t } from "./i18n";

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
    case "chaosEvent":
      return t("evChaosEvent", { name: chaosEventName(e.kind) });
    case "eliminated":
      return t("evEliminated", { who: who(e.seat) });
    case "bomb":
      if (e.what === "landed") return t("evBombLanded", { who: who(e.seat) });
      if (e.what === "exploded") return t("evBombExploded", { who: who(e.seat), n: e.power });
      if (e.what === "merged") return t("evBombMerged", { n: e.power });
      return null;
    case "mirrored":
      return t("evMirrored", { who: who(e.seat), n: e.amount, target: who(e.targetSeat) });
    case "dice":
      return t("evDice", { who: who(e.seat), n: e.face });
    case "gift":
      return t("evGift", { who: who(e.seat), n: e.count, target: who(e.targetSeat) });
    case "handSwap":
      return t("evHandSwap", { who: who(e.seat), target: who(e.targetSeat) });
    case "rain":
      return t("evRain", { who: who(e.seat), n: e.count });
    case "rainBroke":
      return t("evRainBroke", { n: e.count });
    case "faded":
      return t("evFaded", { who: who(e.seat), n: e.count });
    case "locked":
      return t("evLocked", { who: who(e.seat), color: colorName(e.color) });
    case "discarded":
      return t("evDiscarded", { who: who(e.seat), n: e.count });
    case "ghost":
      return t("evGhost", { who: who(e.seat) });
    case "handsPassed":
      return t("evHandsPassed");
    case "starFlip":
      return t("evStarFlip");
    case "colorChanged":
      return t("evColorChanged", { color: colorName(e.color) });
  }
}
