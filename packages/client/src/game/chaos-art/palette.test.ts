import { describe, expect, it } from "vitest";
import { hashString, seeded, shade } from "./palette";

describe("bảng màu Hỗn loạn", () => {
  it("shade pha về trắng và đen", () => {
    expect(shade(0x808080, 1)).toBe(0xffffff);
    expect(shade(0x808080, -1)).toBe(0x000000);
    expect(shade(0x6c4ce0, 0)).toBe(0x6c4ce0);
  });

  it("seeded cho cùng dãy với cùng seed (sao trên lá không nhảy chỗ)", () => {
    const a = seeded(hashString("tim-7"));
    const b = seeded(hashString("tim-7"));
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    for (const x of xs) expect(x).toBeGreaterThanOrEqual(0);
    for (const x of xs) expect(x).toBeLessThan(1);
  });
});
