/**
 * Các tình huống biên TH01–TH52 trong docs/spec/luat-choi.md mục 14.
 * Ghế A, B, C, D là 0, 1, 2, 3.
 */
import { describe, expect, it } from "vitest";
import { applyAction, startRound } from "./round.js";
import { getLegalActions, getPlayerView } from "./view.js";
import { createMatch, applyMatchAction } from "./match.js";
import { checkCardConservation } from "./invariants.js";
import { allZones } from "./round.js";
import { deckWithFirst, err, idOf, ok, scenario, assertConserved } from "./testing/scenario.js";
import type { RoundState } from "./types.js";

const A = 0;
const B = 1;
const C = 2;
const D = 3;

const counts = (s: RoundState) => s.hands.map((h) => h.length);

describe("Mục 2: lá đầu", () => {
  it("TH01 lá đầu Chặn, 4 người, người chia D: A mất lượt, B đi đầu", () => {
    const s = startRound({ playerCount: 4, seed: 1, dealer: D, deck: deckWithFirst("T-chan", 4) });
    expect(s.discard.at(-1)).toMatchObject({ type: "action", kind: "chan", color: "tim" });
    expect(s.current).toBe(B);
    expect(s.currentColor).toBe("tim");
  });

  it("TH02 lá đầu Đảo chiều, 4 người: chiều ngược, D đi đầu, sau D là C", () => {
    const s = startRound({ playerCount: 4, seed: 1, dealer: D, deck: deckWithFirst("C-dao", 4) });
    expect(s.direction).toBe(-1);
    expect(s.current).toBe(D);
    const any = getLegalActions(s, D).find((a) => a.type === "draw")!;
    let n = ok(s, any);
    if (n.current === D) n = ok(n, { type: "pass", seat: D });
    expect(n.current).toBe(C);
  });

  it("TH03 lá đầu Đảo chiều, 2 người, người chia B: A mất lượt, B đi đầu", () => {
    const s = startRound({ playerCount: 2, seed: 1, dealer: B, deck: deckWithFirst("C-dao", 2) });
    expect(s.current).toBe(B);
  });

  it("TH04 lá đầu Rút 2: A rút 2, mất lượt, B đi đầu", () => {
    const s = startRound({ playerCount: 4, seed: 1, dealer: D, deck: deckWithFirst("N-rut2", 4) });
    expect(counts(s)).toEqual([9, 7, 7, 7]);
    expect(s.current).toBe(B);
    expect(checkCardConservation(allZones(s))).toEqual([]);
  });

  it("TH05 lá đầu Đổi màu: A đánh lá bất kỳ không cần khớp màu", () => {
    const s = startRound({ playerCount: 4, seed: 1, dealer: D, deck: deckWithFirst("DM", 4) });
    expect(s.currentColor).toBeNull();
    expect(s.current).toBe(A);
    const plays = getLegalActions(s, A).filter((a) => a.type === "play");
    expect(plays).toHaveLength(7);
    const card = s.hands[A]!.find((c) => c.type !== "wild")!;
    const n = ok(s, { type: "play", seat: A, cardId: card.id });
    expect(n.currentColor).toBe(card.color);
  });

  it("TH06 lá đầu ĐM4: trả về, xáo, lật lại; tổng vẫn 108", () => {
    const s = startRound({ playerCount: 4, seed: 3, dealer: D, deck: deckWithFirst("DM4", 4) });
    const top = s.discard.at(-1)!;
    expect(top.type === "wild" && top.kind === "doimau4").toBe(false);
    expect(checkCardConservation(allZones(s))).toEqual([]);
  });

  it("lá đầu không bao giờ là ĐM4 với nhiều seed", () => {
    for (let seed = 0; seed < 300; seed++) {
      const s = startRound({ playerCount: 2 + (seed % 5), seed });
      const top = s.discard.at(-1)!;
      expect(top.type === "wild" && top.kind === "doimau4").toBe(false);
      expect(s.hands.every((h) => h.length === 7 || h.length === 9)).toBe(true);
    }
  });

  it("từ chối số người, người chia và luật sai giới hạn", () => {
    expect(() => startRound({ playerCount: 1, seed: 1 })).toThrow(RangeError);
    expect(() => startRound({ playerCount: 7, seed: 1 })).toThrow(RangeError);
    expect(() => startRound({ playerCount: 3, seed: 1, dealer: 3 })).toThrow(RangeError);
    expect(() => startRound({ playerCount: 3, seed: 1, rules: { turnSeconds: 5 } })).toThrow(
      RangeError,
    );
    expect(() => startRound({ playerCount: 3, seed: 1, rules: { targetScore: -1 } })).toThrow(
      RangeError,
    );
  });
});

describe("Mục 4, 5: lá hợp lệ và hiệu ứng", () => {
  it("TH07 lá đỉnh T5, A đánh C5: hợp lệ, màu thành Cam", () => {
    const s = scenario({ players: 4, hands: [["C5", "T1"]], top: "T5" });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "C5") });
    expect(n.currentColor).toBe("cam");
    expect(n.current).toBe(B);
  });

  it("TH08 lá đỉnh T5, A đánh C6: ILLEGAL_CARD, trạng thái không đổi", () => {
    const s = scenario({ players: 4, hands: [["C6", "T1"]], top: "T5" });
    const before = JSON.stringify(s);
    expect(err(s, { type: "play", seat: A, cardId: idOf(s, A, "C6") })).toBe("ILLEGAL_CARD");
    expect(JSON.stringify(s)).toBe(before);
  });

  it("TH09 lá đỉnh T-Chặn, A đánh H-Chặn: hợp lệ, B mất lượt, C đi", () => {
    const s = scenario({ players: 4, hands: [["H-chan", "T1"]], top: "T-chan" });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "H-chan") });
    expect(n.current).toBe(C);
  });

  it("TH10 lá đỉnh ĐM đã chọn Ngọc, A đánh N2: hợp lệ", () => {
    const s = scenario({ players: 4, hands: [["N2", "T1"]], top: "DM", color: "ngoc" });
    expect(ok(s, { type: "play", seat: A, cardId: idOf(s, A, "N2") }).currentColor).toBe("ngoc");
  });

  it("TH11 lá đỉnh ĐM đã chọn Ngọc, A đánh T2: ILLEGAL_CARD", () => {
    const s = scenario({ players: 4, hands: [["T2", "T1"]], top: "DM", color: "ngoc" });
    expect(err(s, { type: "play", seat: A, cardId: idOf(s, A, "T2") })).toBe("ILLEGAL_CARD");
  });

  it("TH12 A đánh ĐM không kèm màu: COLOR_REQUIRED", () => {
    const s = scenario({ players: 4, hands: [["DM", "T1"]], top: "T5" });
    expect(err(s, { type: "play", seat: A, cardId: idOf(s, A, "DM") })).toBe("COLOR_REQUIRED");
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM"), chosenColor: "hong" });
    expect(n.currentColor).toBe("hong");
    expect(n.current).toBe(B);
  });

  it("TH13 màu Tím, tay A có C7 và ĐM4: ĐM4 không phải đánh lén", () => {
    const s = scenario({ players: 4, hands: [["C7", "DM4"]], top: "T7" });
    const dm4 = getLegalActions(s, A).find(
      (a) => a.type === "play" && a.cardId === idOf(s, A, "DM4"),
    );
    expect(dm4).toMatchObject({ needsColor: true });
    expect(dm4?.bluff).toBeUndefined();
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "cam" });
    expect(n.pendingPenalty?.challenge).toEqual({ by: A, bluff: false });
  });

  it("TH14 A có T3 vẫn đánh ĐM4 chọn Cam, B nghi ngờ: A rút 4, đến lượt B, màu Cam", () => {
    const s = scenario({
      players: 4,
      hands: [
        ["T3", "DM4"],
        ["N1", "N2"],
      ],
      top: "T5",
    });
    const legal = getLegalActions(s, A).find(
      (a) => a.type === "play" && a.cardId === idOf(s, A, "DM4"),
    );
    expect(legal?.bluff).toBe(true);
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "cam" });
    expect(n.current).toBe(B);
    n = ok(n, { type: "challenge", seat: B });
    expect(counts(n).slice(0, 2)).toEqual([5, 2]);
    expect(n.current).toBe(B);
    expect(n.currentColor).toBe("cam");
    expect(n.pendingPenalty).toBeNull();
  });

  it("TH15 A không có lá Tím, B nghi ngờ: B rút 6, mất lượt, C đi, màu giữ nguyên", () => {
    const s = scenario({
      players: 4,
      hands: [
        ["C3", "DM4"],
        ["N1", "N2"],
      ],
      top: "T5",
    });
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "ngoc" });
    n = ok(n, { type: "challenge", seat: B });
    expect(counts(n).slice(0, 2)).toEqual([1, 8]);
    expect(n.current).toBe(C);
    expect(n.currentColor).toBe("ngoc");
  });

  it("TH16 A đánh ĐM4, B chấp nhận: B rút 4, mất lượt, C đi", () => {
    const s = scenario({ players: 4, hands: [["C3", "DM4"], ["N1"]], top: "T5" });
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "ngoc" });
    expect(err(n, { type: "draw", seat: C })).toBe("NOT_YOUR_TURN");
    n = ok(n, { type: "acceptPenalty", seat: B });
    expect(counts(n)[B]).toBe(5);
    expect(n.current).toBe(C);
  });

  it("TH17 C (không phải người kế tiếp) nghi ngờ: NOT_YOUR_TURN", () => {
    const s = scenario({ players: 4, hands: [["C3", "DM4"]], top: "T5" });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "ngoc" });
    expect(err(n, { type: "challenge", seat: C })).toBe("NOT_YOUR_TURN");
  });

  it("đang có ĐM4 chờ: không được rút thường, bỏ lượt hay đánh lá khác", () => {
    const s = scenario({
      players: 4,
      hands: [
        ["C3", "C4", "DM4"],
        ["N5", "N1"],
      ],
      top: "T5",
    });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "ngoc" });
    expect(err(n, { type: "pass", seat: B })).toBe("PENDING_DECISION");
    expect(err(n, { type: "play", seat: B, cardId: idOf(n, B, "N5") })).toBe("ILLEGAL_CARD");
    expect(getLegalActions(n, B).map((a) => a.type)).toEqual(["acceptPenalty", "challenge"]);
    // Bấm rút khi đang bị phạt được coi là chấp nhận phạt.
    const d = ok(n, { type: "draw", seat: B });
    expect(counts(d)[B]).toBe(6);
    expect(d.current).toBe(C);
  });

  it("nghi ngờ hoặc chấp nhận khi không có phạt: NO_PENDING_PENALTY", () => {
    const s = scenario({ players: 4, hands: [["C3"]], top: "T5" });
    expect(err(s, { type: "challenge", seat: A })).toBe("NO_PENDING_PENALTY");
    expect(err(s, { type: "acceptPenalty", seat: A })).toBe("NO_PENDING_PENALTY");
  });

  it("TH25 3 người, chiều ngược, A đánh Rút 2: C rút 2, mất lượt, B đi", () => {
    const s = scenario({ players: 3, hands: [["T-rut2", "T1"]], top: "T5", direction: -1 });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T-rut2") });
    expect(counts(n)[C]).toBe(1 + 2);
    expect(n.current).toBe(B);
  });

  it("Đảo chiều với 3 người đổi chiều chơi", () => {
    const s = scenario({ players: 3, hands: [["T-dao", "T1"]], top: "T5" });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T-dao") });
    expect(n.direction).toBe(-1);
    expect(n.current).toBe(C);
  });

  it("TH23 2 người, A đánh Đảo chiều: A đi tiếp", () => {
    const s = scenario({ players: 2, hands: [["T-dao", "T1"]], top: "T5" });
    expect(ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T-dao") }).current).toBe(A);
  });

  it("TH24 2 người, A đánh Chặn: A đi tiếp", () => {
    const s = scenario({ players: 2, hands: [["T-chan", "T1"]], top: "T5" });
    expect(ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T-chan") }).current).toBe(A);
  });

  it("đánh lá không có trên tay: CARD_NOT_IN_HAND; ngoài lượt: NOT_YOUR_TURN", () => {
    const s = scenario({ players: 4, hands: [["T1"], ["T2"]], top: "T5" });
    expect(err(s, { type: "play", seat: A, cardId: 999 })).toBe("CARD_NOT_IN_HAND");
    expect(err(s, { type: "play", seat: B, cardId: idOf(s, B, "T2") })).toBe("NOT_YOUR_TURN");
    expect(err(s, { type: "draw", seat: 9 })).toBe("NOT_YOUR_TURN");
  });
});

describe("Mục 3: rút và bỏ lượt", () => {
  it("TH18 A có lá hợp lệ vẫn rút; rút được T9 hợp lệ: được đánh T9 hoặc bỏ lượt", () => {
    const s = scenario({ players: 4, hands: [["T1", "C3"]], top: "T5", drawTop: ["T9"] });
    const n = ok(s, { type: "draw", seat: A });
    expect(n.current).toBe(A);
    const t9 = idOf(n, A, "T9");
    expect(n.drawnCardId).toBe(t9);
    expect(getLegalActions(n, A)).toEqual([
      { type: "play", seat: A, cardId: t9 },
      { type: "pass", seat: A },
    ]);
    expect(ok(n, { type: "play", seat: A, cardId: t9 }).current).toBe(B);
    expect(ok(n, { type: "pass", seat: A }).current).toBe(B);
    expect(err(n, { type: "draw", seat: A })).toBe("ALREADY_DRAWN");
  });

  it("TH19 sau khi rút lá hợp lệ, đánh lá hợp lệ khác: ONLY_DRAWN_CARD", () => {
    const s = scenario({ players: 4, hands: [["T1", "C3"]], top: "T5", drawTop: ["T9"] });
    const n = ok(s, { type: "draw", seat: A });
    expect(err(n, { type: "play", seat: A, cardId: idOf(n, A, "T1") })).toBe("ONLY_DRAWN_CARD");
  });

  it("TH20 rút được lá không hợp lệ: lượt chuyển ngay sang B", () => {
    const s = scenario({ players: 4, hands: [["T1"]], top: "T5", drawTop: ["C6"] });
    const n = ok(s, { type: "draw", seat: A });
    expect(n.current).toBe(B);
    expect(n.hasDrawn).toBe(false);
  });

  it("TH21 playAfterDraw tắt, rút được lá hợp lệ: lượt chuyển ngay sang B", () => {
    const s = scenario({
      players: 4,
      hands: [["T1"]],
      top: "T5",
      drawTop: ["T9"],
      rules: { playAfterDraw: false },
    });
    expect(ok(s, { type: "draw", seat: A }).current).toBe(B);
  });

  it("TH22 bỏ lượt khi chưa rút: MUST_DRAW_FIRST", () => {
    const s = scenario({ players: 4, hands: [["T1"]], top: "T5" });
    expect(err(s, { type: "pass", seat: A })).toBe("MUST_DRAW_FIRST");
  });
});

describe('Mục 7: hô "Một lá!"', () => {
  const twoCards = () => scenario({ players: 4, hands: [["T3", "T4"], ["N1"], ["N2"]], top: "T5" });

  it("TH26 A còn 1 lá và hô trước khi B hành động: không phạt, bắt lỗi bị từ chối", () => {
    let n = ok(twoCards(), { type: "play", seat: A, cardId: idOf(twoCards(), A, "T3") });
    expect(n.lastCardWindow).toEqual({ seat: A, called: false });
    expect(getLegalActions(n, A).map((a) => a.type)).toContain("callLastCard");
    n = ok(n, { type: "callLastCard", seat: A });
    expect(n.lastCardWindow?.called).toBe(true);
    expect(err(n, { type: "catchLastCard", seat: B, targetSeat: A })).toBe("CANNOT_CATCH");
  });

  it("hô trước khi đánh lá thứ hai từ cuối cũng được tính", () => {
    const s = twoCards();
    expect(getLegalActions(s, A).map((a) => a.type)).toContain("callLastCard");
    let n = ok(s, { type: "callLastCard", seat: A });
    expect(n.preCalled).toBe(A);
    n = ok(n, { type: "play", seat: A, cardId: idOf(s, A, "T3") });
    expect(n.lastCardWindow).toEqual({ seat: A, called: true });
  });

  it("TH27 A không hô, C bắt lỗi trước khi B hành động: A rút 2", () => {
    const s = twoCards();
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T3") });
    expect(getLegalActions(n, C)).toContainEqual({ type: "catchLastCard", seat: C, targetSeat: A });
    n = ok(n, { type: "catchLastCard", seat: C, targetSeat: A });
    expect(counts(n)[A]).toBe(3);
    expect(n.lastCardWindow).toBeNull();
  });

  it("TH28 B đã rút xong rồi C mới bắt: CANNOT_CATCH", () => {
    const s = twoCards();
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T3") });
    n = ok(n, { type: "draw", seat: B });
    expect(err(n, { type: "catchLastCard", seat: C, targetSeat: A })).toBe("CANNOT_CATCH");
    expect(counts(n)[A]).toBe(1);
  });

  it("TH29 B và C cùng bắt: chỉ phạt một lần", () => {
    const s = twoCards();
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T3") });
    n = ok(n, { type: "catchLastCard", seat: B, targetSeat: A });
    expect(err(n, { type: "catchLastCard", seat: C, targetSeat: A })).toBe("CANNOT_CATCH");
    expect(counts(n)[A]).toBe(3);
  });

  it("hết 3 giây: cửa sổ bắt lỗi đóng", () => {
    const s = twoCards();
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T3") });
    n = ok(n, { type: "closeLastCardWindow" });
    expect(n.lastCardWindow).toBeNull();
    expect(err(n, { type: "catchLastCard", seat: C, targetSeat: A })).toBe("CANNOT_CATCH");
    expect(ok(n, { type: "closeLastCardWindow" })).toEqual(n);
  });

  it("TH30 A có 5 lá bấm hô: không có tác dụng, không phạt", () => {
    const s = scenario({ players: 4, hands: [["T1", "T2", "T3", "T4", "T6"]], top: "T5" });
    const res = applyAction(s, { type: "callLastCard", seat: A });
    expect(res.ok && res.events).toEqual([]);
    expect(res.ok && res.state).toEqual(s);
    expect(getLegalActions(s, A).map((a) => a.type)).not.toContain("callLastCard");
  });

  it("tự bắt lỗi mình: CANNOT_CATCH", () => {
    const s = twoCards();
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T3") });
    expect(err(n, { type: "catchLastCard", seat: A, targetSeat: A })).toBe("CANNOT_CATCH");
  });
});

describe("Mục 9: kết thúc ván và điểm", () => {
  it("TH31 lá cuối Rút 2: B rút 2 rồi ván kết thúc; 2 lá tính điểm", () => {
    const s = scenario({
      players: 2,
      hands: [["T-rut2"], ["N1"]],
      top: "T5",
      drawTop: ["C9", "H8"],
    });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T-rut2") });
    expect(n.phase).toBe("roundOver");
    expect(n.winner).toBe(A);
    expect(n.roundPoints).toBe(1 + 9 + 8);
  });

  it("TH32 lá cuối ĐM4 bị nghi ngờ đúng: A rút 4, ván tiếp tục, lượt B", () => {
    // Không xảy ra tự nhiên (đánh lén cần còn lá cùng màu trên tay), nên dựng trạng thái trực tiếp.
    const s = scenario({ players: 3, hands: [[], ["N1"], ["N2"]], top: "DM4", color: "cam" });
    s.pendingPenalty = { amount: 4, kind: "doimau4", challenge: { by: A, bluff: true } };
    s.current = B;
    s.lastPlayedBy = A;
    const n = ok(s, { type: "challenge", seat: B });
    expect(n.phase).toBe("playing");
    expect(counts(n)[A]).toBe(4);
    expect(n.current).toBe(B);
  });

  it("TH33 lá cuối ĐM4 hợp lệ, B nghi ngờ: B rút 6, A thắng, 6 lá tính điểm", () => {
    const s = scenario({
      players: 2,
      hands: [["DM4"], []],
      top: "T5",
      drawTop: ["C1", "C2", "C3", "C4", "C5", "C6"],
    });
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "tim" });
    expect(n.phase).toBe("playing");
    n = ok(n, { type: "challenge", seat: B });
    expect(n.phase).toBe("roundOver");
    expect(n.winner).toBe(A);
    expect(n.roundPoints).toBe(21);
  });

  it("TH37 tay còn lại B T5, ĐM; C C-Chặn: A được 75 điểm", () => {
    const s = scenario({ players: 3, hands: [["T6"], ["T5", "DM"], ["C-chan"]], top: "T4" });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T6") });
    expect(n.roundPoints).toBe(75);
    const events = applyAction(s, { type: "play", seat: A, cardId: idOf(s, A, "T6") });
    expect(events.ok && events.events.at(-1)).toEqual({ type: "roundOver", winner: A, points: 75 });
  });

  it("TH38 A đạt 510 sau ván, targetScore 500: A thắng trận", () => {
    const m = createMatch({ playerCount: 3, seed: 1 });
    m.scores = [450, 100, 0];
    m.round = scenario({
      players: 3,
      hands: [["T6"], ["H-chan", "H-dao", "H-rut2"], ["T0"]],
      top: "T4",
    });
    const res = applyMatchAction(m, { type: "play", seat: A, cardId: idOf(m.round, A, "T6") });
    expect(res.ok && res.match.scores).toEqual([510, 100, 0]);
    expect(res.ok && res.match.winner).toBe(A);
  });

  it("TH50 hành động sau khi ván kết thúc: ROUND_OVER", () => {
    const s = scenario({ players: 2, hands: [["T6"], ["N1"]], top: "T4" });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T6") });
    expect(err(n, { type: "draw", seat: B })).toBe("ROUND_OVER");
    expect(err(n, { type: "timeout" })).toBe("ROUND_OVER");
    expect(getLegalActions(n, B)).toEqual([]);
  });
});

describe("Mục 8: hết bộ rút", () => {
  it("TH34 bộ rút hết khi B phải rút 2: xáo chồng bài trừ lá đỉnh, B rút đủ 2", () => {
    const s = scenario({ players: 4, hands: [["T-rut2", "T1"]], top: "T5", restTo: "discard" });
    expect(s.drawPile).toHaveLength(0);
    const res = applyAction(s, { type: "play", seat: A, cardId: idOf(s, A, "T-rut2") });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.events.map((e) => e.type)).toContain("reshuffled");
    expect(counts(res.state)[B]).toBe(1 + 2);
    expect(res.state.discard).toHaveLength(1);
    assertConserved(res.state);
  });

  it("TH35 bộ rút hết, chồng bài chỉ còn lá đỉnh, A phải rút 4: rút 0 lá, không treo", () => {
    const s = scenario({
      players: 4,
      hands: [["T1"], ["T2"]],
      top: "DM4",
      color: "cam",
      restTo: C,
    });
    s.pendingPenalty = { amount: 4, kind: "doimau4", challenge: { by: D, bluff: false } };
    const n = ok(s, { type: "acceptPenalty", seat: A });
    expect(counts(n)[A]).toBe(1);
    expect(n.current).toBe(B);
    // Rút thường khi không còn lá: lượt kết thúc như đã rút.
    const m = ok(n, { type: "draw", seat: B });
    expect(counts(m)[B]).toBe(1);
    expect(m.current).toBe(C);
  });

  it("TH36 lá Đổi màu quay về bộ rút mất màu đã chọn", () => {
    const s = scenario({
      players: 3,
      hands: [["DM", "T1"], ["C5", "T2"], ["N1"]],
      top: "T5",
      restTo: "discard",
    });
    const dm = idOf(s, A, "DM");
    let n = ok(s, { type: "play", seat: A, cardId: dm, chosenColor: "cam" });
    n = ok(n, { type: "play", seat: B, cardId: idOf(n, B, "C5") });
    n = ok(n, { type: "draw", seat: C });
    const back = [...n.drawPile, ...n.hands[C]!].find((c) => c.id === dm);
    expect(back).toEqual({ id: dm, type: "wild", kind: "doimau" });
    expect(n.currentColor).toBe("cam");
  });
});

describe("Mục 11: hết giờ", () => {
  it("TH39 hết giờ, A chưa làm gì: rút 1 rồi bỏ lượt, không tự đánh", () => {
    const s = scenario({ players: 4, hands: [["C1"]], top: "T5", drawTop: ["T9"] });
    const n = ok(s, { type: "timeout" });
    expect(counts(n)[A]).toBe(2);
    expect(n.current).toBe(B);
    expect(n.timeouts[A]).toBe(1);
  });

  it("hết giờ sau khi đã rút: bỏ lượt; đếm hết giờ liên tiếp, reset khi tự đánh", () => {
    const s = scenario({ players: 2, hands: [["C1"], ["N1"]], top: "T5", drawTop: ["T9"] });
    let n = ok(s, { type: "draw", seat: A });
    n = ok(n, { type: "timeout" });
    expect(n.current).toBe(B);
    expect(counts(n)[A]).toBe(2);
    n = ok(n, { type: "timeout" }); // B
    n = ok(n, { type: "timeout" }); // A lần 2
    expect(n.timeouts[A]).toBe(2);
    n = ok(n, { type: "timeout" }); // B
    n = ok(n, { type: "draw", seat: A });
    expect(n.timeouts[A]).toBe(0);
  });

  it("TH40 hết giờ khi B đang phải quyết định ĐM4: B chấp nhận, rút 4, mất lượt", () => {
    const s = scenario({ players: 4, hands: [["C3", "DM4"], ["N1"]], top: "T5" });
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "ngoc" });
    n = ok(n, { type: "timeout" });
    expect(counts(n)[B]).toBe(5);
    expect(n.current).toBe(C);
  });

  it("hết giờ chọn người đổi bài: đổi với người ít bài nhất, hoà thì ghế gần nhất", () => {
    const s = scenario({
      players: 4,
      hands: [["T7", "T1", "T2"], ["N1", "N2", "N3"], ["N4"], ["N5"]],
      top: "T5",
      rules: { sevenSwapZeroRotate: true },
    });
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T7") });
    n = ok(n, { type: "timeout" });
    expect(counts(n)).toEqual([1, 3, 2, 1]);
    expect(n.current).toBe(B);
  });
});

describe("Mục 10: luật mở rộng", () => {
  it("TH41 cộng dồn: A Rút 2, B Rút 2, C không có: C rút 4, mất lượt, D đi", () => {
    const s = scenario({
      players: 4,
      hands: [["T-rut2", "T1", "T2"], ["C-rut2", "C1"], ["N1"]],
      top: "T5",
      rules: { stackTakeCards: true },
    });
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T-rut2") });
    expect(n.pendingPenalty).toEqual({ amount: 2, kind: "rut2", challenge: null });
    expect(getLegalActions(n, B).map((a) => a.type)).toEqual(["acceptPenalty", "play"]);
    n = ok(n, { type: "play", seat: B, cardId: idOf(n, B, "C-rut2") });
    expect(n.pendingPenalty?.amount).toBe(4);
    n = ok(n, { type: "acceptPenalty", seat: C });
    expect(counts(n)[C]).toBe(5);
    expect(n.current).toBe(D);
  });

  it("cộng dồn ĐM4 lên Rút 2: không giới hạn màu, không được nghi ngờ", () => {
    const s = scenario({
      players: 3,
      hands: [["T-rut2", "T1"], ["DM4", "T2"], ["N1"]],
      top: "T5",
      rules: { stackTakeCards: true },
    });
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T-rut2") });
    n = ok(n, { type: "play", seat: B, cardId: idOf(n, B, "DM4"), chosenColor: "hong" });
    expect(n.pendingPenalty).toEqual({ amount: 6, kind: "doimau4", challenge: null });
    expect(err(n, { type: "challenge", seat: C })).toBe("NO_PENDING_PENALTY");
  });

  it("TH42 cộng dồn: A đánh ĐM4, B đánh Rút 2: ILLEGAL_CARD", () => {
    const s = scenario({
      players: 4,
      hands: [
        ["DM4", "T1"],
        ["T-rut2", "C1"],
      ],
      top: "T5",
      rules: { stackTakeCards: true },
    });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "tim" });
    expect(err(n, { type: "play", seat: B, cardId: idOf(n, B, "T-rut2") })).toBe("ILLEGAL_CARD");
  });

  it("TH43 cộng dồn tắt: B đã tự rút 2 và mất lượt ngay khi A đánh Rút 2", () => {
    const s = scenario({ players: 4, hands: [["T-rut2", "T1"], ["C-rut2"]], top: "T5" });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T-rut2") });
    expect(counts(n)[B]).toBe(3);
    expect(n.current).toBe(C);
    expect(err(n, { type: "play", seat: B, cardId: idOf(n, B, "C-rut2") })).toBe("NOT_YOUR_TURN");
  });

  it("TH44 7 đổi bài: A (3 lá) đánh T7 đổi với C (6 lá)", () => {
    const s = scenario({
      players: 4,
      hands: [["T7", "T1", "T2"], ["N1"], ["C1", "C2", "C3", "C4", "C5", "C6"], ["N2"]],
      top: "T5",
      rules: { sevenSwapZeroRotate: true },
    });
    const cOld = s.hands[C]!.map((c) => c.id);
    let n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T7") });
    expect(n.pendingSwap).toBe(A);
    expect(n.current).toBe(A);
    expect(err(n, { type: "draw", seat: A })).toBe("PENDING_DECISION");
    expect(err(n, { type: "swapWith", seat: A, targetSeat: A })).toBe("INVALID_TARGET");
    expect(getLegalActions(n, A).map((a) => a.type)).toEqual(["swapWith", "swapWith", "swapWith"]);
    n = ok(n, { type: "swapWith", seat: A, targetSeat: C });
    expect(n.hands[A]!.map((c) => c.id)).toEqual(cOld);
    expect(counts(n)[C]).toBe(2);
    expect(n.lastCardWindow).toBeNull();
    expect(n.current).toBe(B);
    expect(err(n, { type: "swapWith", seat: B, targetSeat: C })).toBe("INVALID_TARGET");
  });

  it("TH45 0 xoay bài, chiều thuận: A sang B, B sang C, C sang D, D sang A", () => {
    const s = scenario({
      players: 4,
      hands: [["N0", "T1"], ["T2"], ["T3", "C3"], ["T4", "C4", "H4"]],
      top: "N5",
      rules: { sevenSwapZeroRotate: true },
    });
    const ids = s.hands.map((h) => h.map((c) => c.id));
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "N0") });
    expect(n.hands[B]!.map((c) => c.id)).toEqual(ids[A]!.slice(1));
    expect(n.hands[C]!.map((c) => c.id)).toEqual(ids[B]);
    expect(n.hands[D]!.map((c) => c.id)).toEqual(ids[C]);
    expect(n.hands[A]!.map((c) => c.id)).toEqual(ids[D]);
    expect(n.lastCardWindow).toBeNull();
  });

  it("TH46 lá cuối là T7: ván kết thúc ngay, không đổi bài", () => {
    const s = scenario({
      players: 3,
      hands: [["T7"], ["N1"], ["N2"]],
      top: "T5",
      rules: { sevenSwapZeroRotate: true },
    });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "T7") });
    expect(n.phase).toBe("roundOver");
    expect(n.pendingSwap).toBeNull();
  });

  it("TH47 luật 7-0 tắt, A gửi swapWith: RULE_DISABLED", () => {
    const s = scenario({ players: 4, hands: [["T1"]], top: "T5" });
    expect(err(s, { type: "swapWith", seat: A, targetSeat: B })).toBe("RULE_DISABLED");
  });

  it("TH48 đánh chặn: lá đỉnh H4, lượt B, D đánh chặn H4; lượt sau là người sau D", () => {
    const s = scenario({
      players: 4,
      hands: [["N1"], ["N2"], ["N3"], ["H4", "N4"]],
      top: "H4",
      current: B,
      rules: { jumpIn: true },
    });
    expect(getLegalActions(s, D)).toEqual([{ type: "jumpIn", seat: D, cardId: idOf(s, D, "H4") }]);
    const res = applyAction(s, { type: "jumpIn", seat: D, cardId: idOf(s, D, "H4") });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.current).toBe(A);
    expect(res.events[0]).toEqual({ type: "skipped", seat: B });
    expect(res.events[1]).toMatchObject({ type: "played", seat: D, jumpIn: true });
  });

  it("TH49 đánh chặn bằng ĐM: ILLEGAL_CARD; lá không giống hệt cũng bị từ chối", () => {
    const s = scenario({
      players: 4,
      hands: [["N1"], ["N2"], ["N3"], ["DM", "C4"]],
      top: "H4",
      current: B,
      rules: { jumpIn: true },
    });
    expect(err(s, { type: "jumpIn", seat: D, cardId: idOf(s, D, "DM"), chosenColor: "tim" })).toBe(
      "ILLEGAL_CARD",
    );
    expect(err(s, { type: "jumpIn", seat: D, cardId: idOf(s, D, "C4") })).toBe("ILLEGAL_CARD");
  });

  it("đánh chặn khi luật tắt: RULE_DISABLED; người có lượt đánh chặn coi như đánh thường", () => {
    const off = scenario({ players: 4, hands: [["H4"]], top: "H4" });
    expect(err(off, { type: "jumpIn", seat: A, cardId: idOf(off, A, "H4") })).toBe("RULE_DISABLED");
    const on = scenario({ players: 4, hands: [["H4", "N1"]], top: "H4", rules: { jumpIn: true } });
    expect(ok(on, { type: "jumpIn", seat: A, cardId: idOf(on, A, "H4") }).current).toBe(B);
  });

  it("đánh chặn khi đang có phạt chờ: PENDING_DECISION", () => {
    const s = scenario({
      players: 4,
      hands: [["DM4", "T1"], ["N1"], ["N2"], ["H4"]],
      top: "H4",
      rules: { jumpIn: true },
    });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "hong" });
    expect(err(n, { type: "jumpIn", seat: D, cardId: idOf(n, D, "H4") })).toBe("PENDING_DECISION");
  });
});

describe("Mục 13: bất biến", () => {
  it("TH52 góc nhìn của B khi A còn 3 lá: chỉ thấy số lá", () => {
    const s = scenario({ players: 4, hands: [["T1", "T2", "T3"], ["N1"]], top: "T5" });
    const view = getPlayerView(s, B);
    expect(view.players[A]).toEqual({ seat: A, handCount: 3 });
    expect(view.hand.map((c) => c.id)).toEqual([idOf(s, B, "N1")]);
    const json = JSON.stringify(view);
    expect(json).not.toContain("hands");
    expect(json).not.toContain('drawPile"');
    for (const c of s.hands[A]!) expect(view.hand.some((h) => h.id === c.id)).toBe(false);
  });

  it("góc nhìn không lộ người đánh ĐM4 có đánh lén hay không", () => {
    const s = scenario({ players: 4, hands: [["T3", "DM4"], ["N1"]], top: "T5" });
    const n = ok(s, { type: "play", seat: A, cardId: idOf(s, A, "DM4"), chosenColor: "cam" });
    const view = getPlayerView(n, B);
    expect(view.pendingPenalty).toEqual({ amount: 4, kind: "doimau4", challengeable: true });
    expect(JSON.stringify(view)).not.toContain("bluff");
  });

  it("lá vừa rút chỉ hiện trong góc nhìn của người rút", () => {
    const s = scenario({ players: 2, hands: [["T1"], ["N1"]], top: "T5", drawTop: ["T9"] });
    const n = ok(s, { type: "draw", seat: A });
    expect(getPlayerView(n, A).drawnCardId).toBe(idOf(n, A, "T9"));
    expect(getPlayerView(n, B).drawnCardId).toBeNull();
    expect(getPlayerView(n, B).hasDrawn).toBe(false);
  });
});
