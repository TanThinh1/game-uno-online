import { describe, expect, it } from "vitest";
import { translate } from "./i18n";
import { cuesForEvents } from "./sounds";

describe("translate", () => {
  it("thay tham số và đổi ngôn ngữ", () => {
    expect(translate("vi", "yourTurn", { s: 9 })).toBe("Lượt của bạn · 9 giây");
    expect(translate("en", "yourTurn", { s: 9 })).toBe("Your turn · 9s");
    expect(translate("en", "needPlayers", { min: 2, max: 6 })).toContain("2–6");
  });
});

describe("cuesForEvents", () => {
  it("phạt chính mình thì rung, thắng ván thì nhạc thắng, không lặp tiếng", () => {
    const card = { id: 1, type: "number", color: "tim", value: 3 } as const;
    const r = cuesForEvents(
      [
        { type: "played", seat: 1, card },
        { type: "played", seat: 2, card },
        { type: "drew", seat: 0, count: 2, reason: "penalty" },
        { type: "roundOver", winner: 0, points: 40 },
      ],
      0,
    );
    expect(r.sfx).toEqual(["play", "penalty", "win"]);
    expect(r.vibrate).not.toBeNull();
    expect(cuesForEvents([{ type: "roundOver", winner: 2, points: 1 }], 0).sfx).toEqual(["lose"]);
  });
});
