import { afterEach, describe, expect, it } from "vitest";
import {
  FpsWatch,
  SLOW_MS,
  getEffectsLevel,
  onEffectsLevelChange,
  resetEffectsForTest,
  setEffectsPreference,
} from "./quality";

afterEach(() => {
  setEffectsPreference("auto");
  resetEffectsForTest();
});

describe("mức hiệu ứng Hỗn loạn", () => {
  it("mặc định Tự động và Đầy đủ khi máy nhanh", () => {
    expect(getEffectsLevel()).toBe("full");
  });

  it("người chơi chọn Nhẹ thì luôn Nhẹ, báo cho người nghe", () => {
    const seen: string[] = [];
    onEffectsLevelChange((l) => seen.push(l));
    setEffectsPreference("light");
    expect(getEffectsLevel()).toBe("light");
    expect(seen).toEqual(["light"]);
  });

  it("Tự động chuyển Nhẹ khi khung hình tụt liên tục, Đầy đủ thì không", () => {
    const w = new FpsWatch();
    for (let t = 0; t < SLOW_MS + 2000; t += 40) w.sample(40); // 25 fps
    expect(getEffectsLevel()).toBe("light");
    setEffectsPreference("full");
    expect(getEffectsLevel()).toBe("full");
  });

  it("một lần giật ngắn không làm đổi mức", () => {
    const w = new FpsWatch();
    for (let i = 0; i < 20; i++) w.sample(40);
    for (let i = 0; i < 200; i++) w.sample(16);
    expect(getEffectsLevel()).toBe("full");
  });
});
