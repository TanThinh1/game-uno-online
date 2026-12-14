import { Ticker } from "pixi.js";

export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

/**
 * Chạy fn(p) với p từ 0 đến 1 trong ms mili giây trên Ticker.shared. Trả về
 * Promise xong khi hết giờ. alive() trả false (đối tượng đã huỷ) thì dừng sớm.
 */
export function animate(
  ms: number,
  fn: (p: number) => void,
  alive: () => boolean = () => true,
): Promise<void> {
  return new Promise((resolve) => {
    if (ms <= 0) {
      if (alive()) fn(1);
      resolve();
      return;
    }
    let t = 0;
    const tick = (tk: Ticker) => {
      if (!alive()) {
        Ticker.shared.remove(tick);
        resolve();
        return;
      }
      t += tk.deltaMS;
      const p = Math.min(1, t / ms);
      fn(p);
      if (p >= 1) {
        Ticker.shared.remove(tick);
        resolve();
      }
    };
    Ticker.shared.add(tick);
  });
}

export const wait = (ms: number) => animate(ms, () => {});

/** Gắn một hàm chạy mỗi tick cho tới khi đối tượng bị huỷ. */
export function everyTick(
  target: { destroyed: boolean; once(ev: "destroyed", fn: () => void): unknown },
  fn: (deltaMS: number, elapsedMS: number) => void,
) {
  let elapsed = 0;
  const tick = (tk: Ticker) => {
    if (target.destroyed) {
      Ticker.shared.remove(tick);
      return;
    }
    elapsed += tk.deltaMS;
    fn(tk.deltaMS, elapsed);
  };
  Ticker.shared.add(tick);
  target.once("destroyed", () => Ticker.shared.remove(tick));
}
