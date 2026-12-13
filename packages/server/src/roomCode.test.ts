import { describe, expect, it } from "vitest";
import { ROOM_CODE_ALPHABET } from "@gamebai/shared-types";
import { generateRoomCode } from "./roomCode.js";

describe("generateRoomCode", () => {
  it("sinh mã 6 ký tự trong bảng chữ cho phép", () => {
    const code = generateRoomCode(new Set());
    expect(code).toMatch(new RegExp(`^[${ROOM_CODE_ALPHABET}]{6}$`));
  });

  it("tránh mã đã dùng", () => {
    let calls = 0;
    // Lần đầu toàn ký tự đầu tiên ("222222"), sau đó ký tự thứ hai.
    const rnd = () => (calls++ < 6 ? 0 : 1 / ROOM_CODE_ALPHABET.length);
    expect(generateRoomCode(new Set(["222222"]), rnd)).toBe("333333");
  });
});
