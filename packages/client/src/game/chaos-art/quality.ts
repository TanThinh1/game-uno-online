/**
 * Mức hiệu ứng của chế độ Hỗn loạn (phỏng vấn hình ảnh, câu 12):
 * - Người chơi chọn Tự động, Đầy đủ hoặc Nhẹ.
 * - Tự động: Nhẹ khi điện thoại bật "giảm chuyển động" hoặc khung hình tụt lâu.
 * Mức Nhẹ bỏ vệt lấp lánh, rung màn hình, chớp sáng mạnh và rút ngắn hoạt ảnh.
 */
export type EffectsPreference = "auto" | "full" | "light";
export type EffectsLevel = "full" | "light";

const STORAGE_KEY = "baicauvong.chaosEffects";
/** Dưới ngưỡng này liên tục trong SLOW_MS thì Tự động chuyển sang Nhẹ. */
export const SLOW_FPS = 45;
export const SLOW_MS = 3000;

type Listener = (level: EffectsLevel) => void;

let preference: EffectsPreference = readStoredPreference();
let slowDevice = false;
const listeners = new Set<Listener>();

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readStoredPreference(): EffectsPreference {
  const v = storage()?.getItem(STORAGE_KEY);
  return v === "full" || v === "light" ? v : "auto";
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function getEffectsPreference(): EffectsPreference {
  return preference;
}

export function setEffectsPreference(next: EffectsPreference) {
  const before = getEffectsLevel();
  preference = next;
  const s = storage();
  if (next === "auto") s?.removeItem(STORAGE_KEY);
  else s?.setItem(STORAGE_KEY, next);
  if (getEffectsLevel() !== before) notify();
}

export function getEffectsLevel(): EffectsLevel {
  if (preference !== "auto") return preference;
  return slowDevice || prefersReducedMotion() ? "light" : "full";
}

export function isLightEffects(): boolean {
  return getEffectsLevel() === "light";
}

export function onEffectsLevelChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  const level = getEffectsLevel();
  for (const fn of listeners) fn(level);
}

/**
 * Theo dõi khung hình. Gọi sample(deltaMS) mỗi tick; khi trung bình dưới SLOW_FPS
 * liên tục SLOW_MS thì đánh dấu máy chậm (chỉ đổi mức khi người chơi để Tự động).
 * Không tự quay lại Đầy đủ trong cùng phiên để hình không nhấp nháy qua lại.
 */
export class FpsWatch {
  private slowFor = 0;
  private avg = 16.7;

  sample(deltaMS: number) {
    if (slowDevice || deltaMS <= 0 || deltaMS > 1000) return;
    this.avg = this.avg * 0.9 + deltaMS * 0.1;
    if (1000 / this.avg < SLOW_FPS) this.slowFor += deltaMS;
    else this.slowFor = 0;
    if (this.slowFor >= SLOW_MS) {
      const before = getEffectsLevel();
      slowDevice = true;
      if (getEffectsLevel() !== before) notify();
    }
  }
}

/** Chỉ dùng trong kiểm thử. */
export function resetEffectsForTest() {
  preference = readStoredPreference();
  slowDevice = false;
  listeners.clear();
}
