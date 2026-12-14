/** Luật chế độ Hỗn loạn theo tài liệu thiết kế đã duyệt (14/12/2026). */
import type { Card, CardColor } from "@gamebai/shared-types";
import { describe, expect, it } from "vitest";
import { chaosRanking, chaosTitles, fireEvent, initialChaosState } from "./chaos.js";
import { CHAOS_DECK_SIZE, createChaosDeck, deckSizeFor } from "./deck.js";
import { checkCardConservation } from "./invariants.js";
import { allZones, applyAction, resolveRules, startRound } from "./round.js";
import type { Action, GameEvent, RoundState } from "./types.js";
import { getLegalActions, getPlayerView } from "./view.js";

const COLOR_CODE: Record<string, CardColor> = { T: "tim", C: "cam", N: "ngoc", H: "hong" };
const KIND_CODE: Record<string, string> = {
  chan: "chan",
  dao: "daochieu",
  rut2: "rut2",
  guong: "guong",
  mua: "muabai",
  xa: "xamau",
  xx: "xucxac",
  tang: "tangqua",
};
const WILD_CODE: Record<string, string> = {
  DM: "doimau",
  DM4: "doimau4",
  BOM: "bom",
  TRAO: "traotay",
  KHOA: "khoamau",
};

function matches(card: Card, code: string): boolean {
  if (WILD_CODE[code]) return card.type === "wild" && card.kind === WILD_CODE[code];
  const color = COLOR_CODE[code[0]!];
  if (!color || card.type === "wild" || card.color !== color) return false;
  const rest = code.slice(1);
  if (/^\d$/.test(rest)) return card.type === "number" && card.value === Number(rest);
  const kind = KIND_CODE[rest.slice(1)];
  if (!kind) throw new Error(`Mã lá không hợp lệ: ${code}`);
  return card.type === "action" && card.kind === kind;
}

interface Setup {
  hands: string[][];
  top: string;
  current?: number;
  color?: CardColor;
  /** Lá trên cùng bộ rút (rút trước), phần còn lại xếp bên dưới. */
  drawTop?: string[];
}

/** Dựng ván Hỗn loạn với bài định sẵn; phần lá còn lại nằm trong bộ rút. */
function setup(o: Setup): RoundState {
  const players = o.hands.length;
  const left = createChaosDeck(players);
  const take = (code: string) => {
    const i = left.findIndex((c) => matches(c, code));
    if (i < 0) throw new Error(`Hết lá ${code}`);
    return left.splice(i, 1)[0]!;
  };
  const hands = o.hands.map((h) => h.map(take));
  const top = take(o.top);
  const drawTop = (o.drawTop ?? []).map(take).reverse();
  const s: RoundState = {
    rules: resolveRules({ chaos: true }),
    playerCount: players,
    dealer: players - 1,
    drawPile: [...left, ...drawTop],
    discard: [top],
    hands,
    current: o.current ?? 0,
    direction: 1,
    currentColor: o.color ?? (top.type === "wild" ? null : top.color),
    phase: "playing",
    rngState: 4242,
    drawnCardId: null,
    hasDrawn: false,
    pendingPenalty: null,
    pendingSwap: null,
    preCalled: null,
    lastCardWindow: null,
    timeouts: Array.from({ length: players }, () => 0),
    lastPlayedBy: null,
    winner: null,
    roundPoints: 0,
    chaos: initialChaosState(players),
  };
  return s;
}

function id(s: RoundState, seat: number, code: string): number {
  const card = s.hands[seat]!.find((c) => matches(c, code));
  if (!card) throw new Error(`Ghế ${seat} không có ${code}`);
  return card.id;
}

function run(s: RoundState, action: Action): { s: RoundState; events: GameEvent[] } {
  const res = applyAction(s, action);
  if (!res.ok) throw new Error(`${action.type} lỗi ${res.error}: ${res.message}`);
  expect(checkCardConservation(allZones(res.state), deckSizeFor(true, s.playerCount))).toEqual([]);
  return { s: res.state, events: res.events };
}

function fails(s: RoundState, action: Action): string {
  const res = applyAction(s, action);
  if (res.ok) throw new Error(`Mong lỗi nhưng ${action.type} thành công`);
  return res.error;
}

describe("Hỗn loạn: bộ bài và luật", () => {
  it("mỗi bộ 160 lá; 2–3 người 1 bộ, 4–6 người 2 bộ; id không trùng", () => {
    expect(CHAOS_DECK_SIZE).toBe(160);
    expect(createChaosDeck(3)).toHaveLength(160);
    const two = createChaosDeck(4);
    expect(two).toHaveLength(320);
    expect(new Set(two.map((c) => c.id)).size).toBe(320);
    const kinds = createChaosDeck(2).filter((c) => c.type !== "number" && c.kind === "guong");
    expect(kinds).toHaveLength(8);
    const bombs = createChaosDeck(2).filter((c) => c.type === "wild" && c.kind === "bom");
    expect(bombs).toHaveLength(4);
  });

  it("chỉ bật Cộng dồn, 1 ván; lá lật đầu không phải lá mới", () => {
    const r = resolveRules({ chaos: true, jumpIn: true, sevenSwapZeroRotate: true });
    expect(r).toMatchObject({ stackTakeCards: true, jumpIn: false, sevenSwapZeroRotate: false });
    expect(r.targetScore).toBe(0);
    for (let seed = 0; seed < 50; seed++) {
      const s = startRound({ playerCount: 4, seed, rules: { chaos: true } });
      const first = s.discard[0]!;
      expect(first.type === "wild" && first.kind !== "doimau").toBe(false);
      expect(first.type === "action" && !["chan", "daochieu", "rut2"].includes(first.kind)).toBe(
        false,
      );
      expect(s.hands.every((h) => h.length >= 7)).toBe(true);
      expect(checkCardConservation(allZones(s), 320)).toEqual([]);
    }
  });
});

describe("Phản Quang", () => {
  it("đang bị Rút 2 thì dội cả phạt sang người chọn, màu nào cũng được", () => {
    let s = setup({
      hands: [
        ["T-rut2", "T1"],
        ["C-guong", "C3", "C4"],
        ["N5", "N6"],
      ],
      top: "T9",
    });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-rut2") }).s;
    expect(s.current).toBe(1);
    expect(s.pendingPenalty?.amount).toBe(2);
    expect(getLegalActions(s, 1).some((a) => a.type === "play" && a.needsTarget)).toBe(true);
    expect(
      fails(s, { type: "play", seat: 1, cardId: id(s, 1, "C-guong"), extra: { targetSeat: 1 } }),
    ).toBe("INVALID_TARGET");
    const r = run(s, {
      type: "play",
      seat: 1,
      cardId: id(s, 1, "C-guong"),
      extra: { targetSeat: 2 },
    });
    s = r.s;
    expect(s.hands[2]).toHaveLength(4);
    expect(s.currentColor).toBe("cam");
    expect(s.current).toBe(2);
    expect(r.events.some((e) => e.type === "mirrored" && e.targetSeat === 2)).toBe(true);
    expect(s.chaos!.stats.mirrors[1]).toBe(1);
  });

  it("đòn ngoài lượt: người cầm Phản Quang được dội, bàn dừng chờ; dội qua dội lại", () => {
    // Mưa Rào của ghế 0; ghế 1 gãy chuỗi; ghế 2 cầm Phản Quang.
    let s = setup({
      hands: [
        ["T-mua", "T1"],
        ["C3", "C4"],
        ["N-guong", "N7"],
        ["H-guong", "H8"],
      ],
      top: "T9",
    });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-mua") }).s;
    expect(s.chaos!.rain).toEqual({ count: 1, lastBy: 0 });
    expect(fails(s, { type: "play", seat: 1, cardId: id(s, 1, "C3") })).toBe("ILLEGAL_CARD");
    s = run(s, { type: "acceptPenalty", seat: 1 }).s;
    // Ghế 1 không có Phản Quang nên rút ngay, vẫn giữ lượt; ghế 2, 3 chờ phản ứng.
    expect(s.hands[1]).toHaveLength(3);
    expect(s.current).toBe(1);
    expect(s.chaos!.hits.map((h) => h.seat)).toEqual([2, 3]);
    expect(fails(s, { type: "draw", seat: 1 })).toBe("PENDING_DECISION");
    const hit2 = s.chaos!.hits[0]!.id;
    s = run(s, {
      type: "mirror",
      seat: 2,
      hitId: hit2,
      cardId: id(s, 2, "N-guong"),
      targetSeat: 3,
    }).s;
    // Ghế 3 giờ có 2 đòn, vẫn cầm Phản Quang.
    const forThree = s.chaos!.hits.filter((h) => h.seat === 3);
    expect(forThree).toHaveLength(2);
    s = run(s, {
      type: "mirror",
      seat: 3,
      hitId: forThree[0]!.id,
      cardId: id(s, 3, "H-guong"),
      targetSeat: 0,
    }).s;
    // Ghế 0 không còn Phản Quang: rút ngay.
    expect(s.hands[0]).toHaveLength(2);
    s = run(s, { type: "closeInterrupt" }).s;
    expect(s.hands[3]).toHaveLength(2);
    expect(s.chaos!.hits).toHaveLength(0);
    run(s, { type: "draw", seat: 1 });
  });

  it("không bị phạt thì Phản Quang là lá màu thường", () => {
    let s = setup({ hands: [["T-guong", "T1"], ["C3"], ["N5"]], top: "T9" });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-guong") }).s;
    expect(s.current).toBe(1);
    expect(s.pendingPenalty).toBeNull();
  });
});

describe("Mưa Rào", () => {
  it("nối chuỗi màu nào cũng được; gãy thì cả bàn trừ người nối cuối rút hết", () => {
    let s = setup({
      hands: [
        ["T-mua", "T1"],
        ["C-mua", "C3"],
        ["N5", "N6"],
      ],
      top: "T9",
    });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-mua") }).s;
    s = run(s, { type: "play", seat: 1, cardId: id(s, 1, "C-mua") }).s;
    expect(s.chaos!.rain).toEqual({ count: 2, lastBy: 1 });
    s = run(s, { type: "draw", seat: 2 }).s;
    expect(s.hands[0]).toHaveLength(3);
    expect(s.hands[1]).toHaveLength(1);
    expect(s.hands[2]).toHaveLength(4);
    expect(s.current).toBe(2);
    expect(s.chaos!.rain).toBeNull();
  });
});

describe("Phai Màu", () => {
  it("bỏ hết lá cùng màu, chạy hiệu ứng, không về đích được", () => {
    let s = setup({
      hands: [
        ["T-xa", "T-chan", "T3", "C4"],
        ["C5", "C6"],
        ["N5", "N6"],
      ],
      top: "T9",
    });
    const r = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-xa") });
    s = r.s;
    expect(s.hands[0]!.map((c) => c.type !== "wild" && c.color)).toEqual(["cam"]);
    // Chặn trong số lá bỏ vẫn có hiệu lực: ghế 1 mất lượt.
    expect(s.current).toBe(2);
    expect(r.events.some((e) => e.type === "faded" && e.count === 2)).toBe(true);
    expect(s.discard[s.discard.length - 1]!.type === "action").toBe(true);
  });

  it("tay toàn một màu thì giữ lại 1 lá", () => {
    let s = setup({ hands: [["T-xa", "T2", "T3"], ["C5"], ["N5"]], top: "T9" });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-xa") }).s;
    expect(s.hands[0]).toHaveLength(1);
    expect(s.phase).toBe("playing");
  });
});

describe("Gió Đưa, Lốc Xoáy, Nhật Thực, Mây Giông", () => {
  it("Gió Đưa đưa 2 lá chọn cho người chọn, luôn giữ 1 lá", () => {
    let s = setup({ hands: [["T-tang", "T2", "C3", "N4"], ["C5"], ["N5"]], top: "T9" });
    const gifts = [id(s, 0, "T2"), id(s, 0, "C3")];
    s = run(s, {
      type: "play",
      seat: 0,
      cardId: id(s, 0, "T-tang"),
      extra: { targetSeat: 2, giftCardIds: gifts },
    }).s;
    expect(s.hands[0]).toHaveLength(1);
    expect(s.hands[2]!.map((c) => c.id).sort()).toEqual([...gifts, s.hands[2]![0]!.id].sort());
  });

  it("Lốc Xoáy là lá cuối thì về đích, không đổi tay", () => {
    let s = setup({ hands: [["TRAO"], ["C5", "C6"], ["N5"]], top: "T9" });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "TRAO") }).s;
    expect(s.phase).toBe("roundOver");
    expect(s.winner).toBe(0);
  });

  it("Lốc Xoáy đổi tay với người ngẫu nhiên; màu quay ngẫu nhiên", () => {
    let s = setup({
      hands: [
        ["TRAO", "T1"],
        ["C5", "C6", "C7"],
        ["N5", "N6", "N7"],
      ],
      top: "T9",
    });
    const r = run(s, { type: "play", seat: 0, cardId: id(s, 0, "TRAO") });
    s = r.s;
    expect(s.hands[0]).toHaveLength(3);
    expect(s.currentColor).not.toBeNull();
  });

  it("Nhật Thực che màu đến khi lượt quay lại; màu hiện tại là một trong 3 màu khác", () => {
    let s = setup({
      hands: [
        ["KHOA", "T1"],
        ["C5", "T6"],
        ["N5", "T7"],
      ],
      top: "T9",
    });
    expect(fails(s, { type: "play", seat: 0, cardId: id(s, 0, "KHOA") })).toBe("COLOR_REQUIRED");
    s = run(s, {
      type: "play",
      seat: 0,
      cardId: id(s, 0, "KHOA"),
      extra: { lockColor: "tim" },
    }).s;
    expect(s.currentColor).not.toBe("tim");
    expect(s.chaos!.lock?.color).toBe("tim");
    expect(
      getLegalActions(s, 1).some((a) => a.type === "play" && a.cardId === id(s, 1, "T6")),
    ).toBe(false);
  });

  it("Mây Giông trôi theo lượt, nổ thì người giữ rút 5 (giờ nổ bị giấu)", () => {
    let s = setup({
      hands: [
        ["BOM", "T1", "T2"],
        ["C5", "C6", "C7"],
        ["N5", "N6", "N7"],
      ],
      top: "T9",
    });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "BOM") }).s;
    expect(s.chaos!.bomb?.power).toBe(5);
    expect(getPlayerView(s, 1).chaos!.bomb).not.toHaveProperty("turnsLeft");
    let exploded = false;
    for (let i = 0; i < 8 && !exploded; i++) {
      const r = run(s, { type: "timeout" });
      s = r.s.chaos!.hits.length ? run(r.s, { type: "closeInterrupt" }).s : r.s;
      exploded = r.events.some((e) => e.type === "bomb" && e.what === "exploded");
    }
    expect(exploded).toBe(true);
    expect(s.chaos!.stats.bombHits.reduce((a, b) => a + b, 0)).toBe(1);
  });
});

describe("Loại người", () => {
  it("có từ 30 lá sau lần bị phạt thì bị loại; bài chia đều cho người còn lại", () => {
    const big = Array.from(
      { length: 28 },
      (_, i) => ["T1", "T2", "T3", "T4", "C1", "C2", "C3"][i % 7]!,
    );
    let s = setup({ hands: [["T-rut2", "T5"], big, ["N5", "N6"], ["H5", "H6"]], top: "T9" });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-rut2") }).s;
    const r = run(s, { type: "acceptPenalty", seat: 1 });
    s = r.s;
    expect(s.chaos!.eliminated).toEqual([1]);
    expect(s.hands[1]).toHaveLength(0);
    expect(s.hands[2]!.length + s.hands[3]!.length + s.hands[0]!.length).toBe(1 + 4 + 30);
    expect(s.current).toBe(2);
    // Hồn ma nạp thanh 1 lần mỗi vòng.
    s = run(s, { type: "ghostCharge", seat: 1 }).s;
    expect(s.chaos!.meter).toBeGreaterThanOrEqual(1);
    expect(fails(s, { type: "ghostCharge", seat: 1 })).toBe("INVALID_TARGET");
    expect(fails(s, { type: "draw", seat: 1 })).toBe("NOT_YOUR_TURN");
  });

  it("còn một người thì người đó thắng; xếp hạng người bị loại sau cùng", () => {
    const big = [..."CNH"].flatMap((c) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => `${c}${v}`));
    big.push("C-dao");
    let s = setup({ hands: [["T-rut2", "T5", "T6"], big], top: "T9" });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-rut2") }).s;
    s = run(s, { type: "acceptPenalty", seat: 1 }).s;
    expect(s.phase).toBe("roundOver");
    expect(s.winner).toBe(0);
    expect(chaosRanking(s)).toEqual([0, 1]);
    expect(chaosTitles(s).some((t) => t.title === "tayNhatRac" && t.seat === 1)).toBe(true);
  });
});

describe("Thanh Bão và biến cố", () => {
  it("lá mới +2, lá chức năng +1, rút +1 mỗi lá (tối đa 3)", () => {
    let s = setup({
      hands: [
        ["T-guong", "T1"],
        ["C-chan", "T3"],
        ["N5", "N6"],
      ],
      top: "T9",
    });
    s = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-guong") }).s;
    expect(s.chaos!.meter).toBe(2);
    s = run(s, { type: "draw", seat: 1 }).s;
    expect(s.chaos!.meter).toBe(3);
  });

  it("đầy 12 thì nổ biến cố ngẫu nhiên và thanh về 0", () => {
    let s = setup({
      hands: [
        ["T-guong", "T1"],
        ["C-chan", "T3"],
        ["N5", "N6"],
      ],
      top: "T9",
    });
    s.chaos!.meter = 11;
    const r = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-guong") });
    s = r.s;
    expect(r.events.some((e) => e.type === "chaosEvent" && e.seat === 0)).toBe(true);
    expect(s.chaos!.meter).toBe(0);
    expect(s.chaos!.lastEvent?.seq).toBe(1);
    expect(s.chaos!.stats.storms[0]).toBe(1);
  });

  it("Gió Mùa chuyền bài theo chiều chơi; Cây Cao Gió Lớn phạt người ít bài nhất", () => {
    const s = setup({ hands: [["T1"], ["C5", "C6"], ["N5", "N6", "N7"]], top: "T9" });
    const before = s.hands.map((h) => h.length);
    const events: GameEvent[] = [];
    fireEvent(s, "giomua", events);
    expect(s.hands.map((h) => h.length)).toEqual([before[2], before[0], before[1]]);
    fireEvent(s, "caycao", events);
    expect(s.hands[1]).toHaveLength(3);
  });

  it("Bão Cấp 12: Rút 2 thành rút 4; Trời Quang chỉ cho lá số và Đổi màu thường", () => {
    let s = setup({
      hands: [
        ["T-rut2", "T1", "DM"],
        ["C5", "C6"],
        ["N5", "N6"],
      ],
      top: "T9",
    });
    fireEvent(s, "bao12", []);
    const r = run(s, { type: "play", seat: 0, cardId: id(s, 0, "T-rut2") });
    expect(r.s.pendingPenalty?.amount).toBe(4);
    s = setup({ hands: [["T-chan", "T1", "DM", "BOM"], ["C5"], ["N5"]], top: "T9" });
    fireEvent(s, "troiquang", []);
    const plays = getLegalActions(s, 0)
      .filter((a) => a.type === "play")
      .map((a) => "cardId" in a && a.cardId);
    expect(plays.sort()).toEqual([id(s, 0, "T1"), id(s, 0, "DM")].sort());
  });

  it("Hạn Hán: có lá đánh được thì không được rút", () => {
    const s = setup({ hands: [["T1", "C2"], ["C5"], ["N5"]], top: "T9" });
    fireEvent(s, "hanhan", []);
    expect(fails(s, { type: "draw", seat: 0 })).toBe("MUST_PLAY");
  });

  it("Cầu Vồng Đôi: đánh nhiều lá cùng số, lá cuối quyết định màu", () => {
    let s = setup({ hands: [["T5", "C5", "N5", "H1"], ["C6"], ["N6"]], top: "T9" });
    fireEvent(s, "cauvongdoi", []);
    s = run(s, {
      type: "play",
      seat: 0,
      cardId: id(s, 0, "T5"),
      extra: { extraCardIds: [id(s, 0, "C5"), id(s, 0, "N5")] },
    }).s;
    expect(s.hands[0]).toHaveLength(1);
    expect(s.currentColor).toBe("ngoc");
  });

  it("Trăng Rằm lộ bài mọi người; Nắng Ấm cho người nhiều bài nhất bỏ 5 lá", () => {
    let s = setup({
      hands: [["T1", "T2", "T3", "T4", "T5", "T6", "T7"], ["C5"], ["N5"]],
      top: "T9",
    });
    fireEvent(s, "tramram", []);
    expect(getPlayerView(s, 1).chaos!.revealedHands![0]).toHaveLength(7);
    fireEvent(s, "nangam", []);
    const legal = getLegalActions(s, 0).find((a) => a.type === "discardCards");
    expect(legal?.pickCount).toBe(5);
    s = run(s, {
      type: "discardCards",
      seat: 0,
      cardIds: s.hands[0]!.slice(0, 5).map((c) => c.id),
    }).s;
    expect(s.hands[0]).toHaveLength(2);
  });
});
