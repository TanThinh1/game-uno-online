import { describe, expect, it } from "vitest";
import { botThinkDelayMs } from "./index.js";

describe("botThinkDelayMs", () => {
  it("nằm trong 600 đến 1500 ms", () => {
    expect(botThinkDelayMs(() => 0)).toBe(600);
    expect(botThinkDelayMs(() => 0.999999)).toBe(1500);
  });
});
