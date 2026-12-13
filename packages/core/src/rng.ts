/**
 * Bộ sinh số ngẫu nhiên có seed (mulberry32). Cùng seed thì cùng dãy số,
 * dùng để xáo bài lặp lại được khi kiểm thử và xem lại trận.
 */
export interface Rng {
  /** Số thực trong [0, 1). */
  next(): number;
  /** Số nguyên trong [0, max). */
  int(max: number): number;
  /** Trạng thái hiện tại, lưu lại để khôi phục ván. */
  state(): number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(max: number) {
      if (!Number.isInteger(max) || max <= 0)
        throw new RangeError(`max phải là số nguyên dương: ${max}`);
      return Math.floor(next() * max);
    },
    state: () => s,
  };
}

/** Xáo Fisher–Yates, trả về mảng mới, không đổi mảng gốc. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
