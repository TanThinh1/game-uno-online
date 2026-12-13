import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@gamebai/shared-types";

/** Sinh mã phòng 6 ký tự không trùng với các mã đang dùng. */
export function generateRoomCode(
  taken: ReadonlySet<string>,
  random: () => number = Math.random,
): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = "";
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)];
    }
    if (!taken.has(code)) return code;
  }
  throw new Error("Không sinh được mã phòng mới");
}
