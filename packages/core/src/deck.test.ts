import { describe, expect, it } from "vitest";
import { COLORS } from "@gamebai/shared-types";
import { cardPoints, createDeck, DECK_SIZE } from "./deck.js";
import { checkCardConservation } from "./invariants.js";
import { createRng, shuffle } from "./rng.js";

describe("createDeck", () => {
  const deck = createDeck();

  it("có đúng 108 lá với id duy nhất 0..107", () => {
    expect(deck).toHaveLength(DECK_SIZE);
    expect(deck.map((c) => c.id)).toEqual([...Array(DECK_SIZE).keys()]);
  });

  it("mỗi màu có 25 lá: một lá 0, hai lá mỗi số 1-9, 6 lá chức năng", () => {
    for (const color of COLORS) {
      const ofColor = deck.filter((c) => c.type !== "wild" && c.color === color);
      expect(ofColor).toHaveLength(25);
      const zeros = ofColor.filter((c) => c.type === "number" && c.value === 0);
      expect(zeros).toHaveLength(1);
      for (let v = 1; v <= 9; v++) {
        expect(ofColor.filter((c) => c.type === "number" && c.value === v)).toHaveLength(2);
      }
      expect(ofColor.filter((c) => c.type === "action")).toHaveLength(6);
    }
  });

  it("có 4 lá Đổi màu và 4 lá Đổi màu rút 4", () => {
    expect(deck.filter((c) => c.type === "wild" && c.kind === "doimau")).toHaveLength(4);
    expect(deck.filter((c) => c.type === "wild" && c.kind === "doimau4")).toHaveLength(4);
  });

  it("tổng điểm cả bộ là 1240", () => {
    expect(deck.reduce((s, c) => s + cardPoints(c), 0)).toBe(4 * 90 + 4 * 6 * 20 + 8 * 50);
  });
});

describe("rng", () => {
  it("cùng seed cho cùng dãy số", () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it("int nằm trong khoảng và từ chối max không hợp lệ", () => {
    const r = createRng(1);
    for (let i = 0; i < 1000; i++) {
      const n = r.int(7);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(7);
    }
    expect(() => r.int(0)).toThrow(RangeError);
  });

  it("shuffle giữ nguyên các lá, lặp lại được theo seed, không đổi mảng gốc", () => {
    const deck = createDeck();
    const s1 = shuffle(deck, createRng(7));
    const s2 = shuffle(deck, createRng(7));
    expect(s1).toEqual(s2);
    expect(s1).not.toEqual(deck);
    expect(deck[0]?.id).toBe(0);
    expect(checkCardConservation([s1])).toEqual([]);
  });

  it("có thể khôi phục rng từ state()", () => {
    const r = createRng(99);
    r.next();
    const resumed = createRng(r.state());
    expect(resumed.next()).toBe(r.next());
  });
});

describe("checkCardConservation", () => {
  it("báo lỗi khi thiếu lá hoặc trùng lá", () => {
    const deck = createDeck();
    expect(checkCardConservation([deck.slice(0, 100), deck.slice(100)])).toEqual([]);
    expect(checkCardConservation([deck.slice(1)])).toContain("Tổng số lá là 107, phải là 108");
    const dup = [...deck.slice(1), deck[5]!];
    expect(checkCardConservation([dup])[0]).toMatch(/xuất hiện nhiều lần/);
  });
});
