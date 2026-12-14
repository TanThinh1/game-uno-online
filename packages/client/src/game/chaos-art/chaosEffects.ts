/**
 * Hiệu ứng chế độ Hỗn loạn (phỏng vấn hình ảnh, câu 8 đến 12):
 * - chaosMeter: Thanh Bão là vòng 12 ngôi sao quanh chồng bài, sáng dần từng ngôi.
 * - playEventBurst: biến cố nổ, bầu trời nứt như rèm sáng rồi biểu tượng hiện ra (~2 giây).
 * - bombShake: Mây Giông phồng dần, lóe chớp dày dần; explode() là sét giáng, rung, bài rơi.
 * - mirrorShield: Phản Quang, khiên pha lê bật lên đỡ đòn rồi vỡ, đòn bay sang người khác.
 * Mức Nhẹ (quality.ts) bỏ rung màn hình, chớp mạnh, lấp lánh và rút ngắn thời gian.
 */
import { Container, FillGradient, Graphics, Text } from "pixi.js";
import { animate, easeInOutSine, easeOutBack, easeOutCubic, everyTick, wait } from "./anim";
import { createChaosCardSprite } from "./chaosCards";
import {
  createEventBadge,
  drawBolt,
  drawShield,
  drawStormCloud,
  star4,
  type EventKind,
} from "./icons";
import { BOLT, GOLD, GOLD_LIGHT, NIGHT_BOTTOM, NIGHT_TOP, RAINBOW, seeded } from "./palette";
import { isLightEffects } from "./quality";

export interface Point {
  x: number;
  y: number;
}

const FONT = "'Be Vietnam Pro', system-ui, sans-serif";
export const METER_MAX = 12;

/* ------------------------------------------------------------------ */
/* Thanh Bão: vòng 12 ngôi sao                                         */
/* ------------------------------------------------------------------ */

export class ChaosMeter extends Container {
  private readonly stars: Graphics[] = [];
  private readonly glows: Graphics[] = [];
  private readonly ring = new Container();
  private value = 0;

  constructor(readonly radius: number) {
    super();
    this.label = "chaos-meter";
    this.addChild(this.ring);
    const sr = Math.max(6, radius * 0.14);
    for (let i = 0; i < METER_MAX; i++) {
      const a = -Math.PI / 2 + (i / METER_MAX) * Math.PI * 2;
      const glow = new Graphics()
        .circle(0, 0, sr * 1.6)
        .fill({ color: RAINBOW[i % 4]!, alpha: 0.5 });
      const star = new Graphics();
      star4(star, 0, 0, sr, 0xffffff);
      for (const o of [glow, star]) o.position.set(Math.cos(a) * radius, Math.sin(a) * radius);
      glow.visible = false;
      this.glows.push(glow);
      this.stars.push(star);
      this.ring.addChild(glow, star);
    }
    this.paint();
    everyTick(this, (_d, t) => {
      if (isLightEffects()) {
        this.ring.rotation = 0;
        this.ring.position.set(0, 0);
        return;
      }
      this.ring.rotation = Math.sin(t / 4000) * 0.05;
      // Gần đầy (từ 10) thì vòng rung nhẹ, báo sắp nổ.
      const near = Math.max(0, this.value - 9) / 3;
      this.ring.position.set(
        near ? Math.sin(t / 37) * near * 2 : 0,
        near ? Math.cos(t / 41) * near * 2 : 0,
      );
      this.glows.forEach((g, i) => {
        if (g.visible) g.alpha = 0.6 + 0.4 * Math.sin(t / 300 + i);
      });
    });
  }

  getValue() {
    return this.value;
  }

  /** Đặt giá trị 0..12; các sao vừa sáng bật lên lần lượt. */
  setValue(next: number) {
    const v = Math.max(0, Math.min(METER_MAX, Math.round(next)));
    const before = this.value;
    this.value = v;
    this.paint();
    if (v > before && !isLightEffects()) {
      for (let i = before; i < v; i++) {
        const star = this.stars[i]!;
        const delay = (i - before) * 90;
        void wait(delay).then(() =>
          animate(
            260,
            (p) => star.scale.set(1 + 0.8 * (1 - easeOutCubic(p))),
            () => !star.destroyed,
          ),
        );
      }
    }
  }

  private paint() {
    this.stars.forEach((s, i) => {
      const on = i < this.value;
      s.tint = on ? (this.value >= METER_MAX ? GOLD_LIGHT : RAINBOW[i % 4]!) : 0xffffff;
      s.alpha = on ? 1 : 0.3;
      s.scale.set(1);
      this.glows[i]!.visible = on;
    });
  }
}

export function chaosMeter(value: number, radius = 70): ChaosMeter {
  const m = new ChaosMeter(radius);
  m.setValue(value);
  return m;
}

/* ------------------------------------------------------------------ */
/* Rung màn hình                                                       */
/* ------------------------------------------------------------------ */

export async function screenShake(target: Container, px = 10, ms = 420) {
  if (isLightEffects()) return;
  const ox = target.x;
  const oy = target.y;
  const rnd = seeded(Date.now());
  await animate(
    ms,
    (p) => {
      const k = px * (1 - p);
      target.position.set(ox + (rnd() - 0.5) * 2 * k, oy + (rnd() - 0.5) * 2 * k);
    },
    () => !target.destroyed,
  );
  if (!target.destroyed) target.position.set(ox, oy);
}

/* ------------------------------------------------------------------ */
/* Biến cố nổ: bầu trời mở ra                                          */
/* ------------------------------------------------------------------ */

function skyHalf(w: number, h: number, seed: number): Graphics {
  const g = new Graphics();
  g.rect(0, 0, w, h).fill(
    new FillGradient({
      type: "linear",
      start: { x: 0, y: 0 },
      end: { x: 0, y: h },
      textureSpace: "global",
      colorStops: [
        { offset: 0, color: NIGHT_TOP },
        { offset: 1, color: NIGHT_BOTTOM },
      ],
    }),
  );
  const rnd = seeded(seed);
  for (let i = 0; i < 40; i++)
    g.circle(rnd() * w, rnd() * h, 0.6 + rnd() * 1.4).fill({
      color: 0xffffff,
      alpha: 0.3 + rnd() * 0.6,
    });
  return g;
}

/** Đường nứt răng cưa sáng dọc giữa màn hình. */
function crackPath(g: Graphics, x: number, h: number, seed: number, amp: number) {
  const rnd = seeded(seed);
  g.moveTo(x, 0);
  const steps = 14;
  for (let i = 1; i <= steps; i++) g.lineTo(x + (rnd() - 0.5) * amp * 2, (i / steps) * h);
}

export interface EventBurstOptions {
  /** Tên biến cố đã dịch (vd "Gió Mùa"), in dưới biểu tượng. */
  label?: string;
  /** Dòng mô tả ngắn dưới tên. */
  caption?: string;
}

/**
 * Chạy hiệu ứng biến cố nổ toàn màn hình trên layer (nên là lớp trên cùng của stage).
 * Xong thì tự dọn. Đầy đủ khoảng 2 giây, Nhẹ khoảng 1 giây.
 */
export async function playEventBurst(
  layer: Container,
  width: number,
  height: number,
  kind: EventKind,
  opts: EventBurstOptions = {},
): Promise<void> {
  const light = isLightEffects();
  const root = new Container();
  root.label = `chaos-burst-${kind}`;
  layer.addChild(root);
  const alive = () => !root.destroyed;
  const cx = width / 2;
  const cy = height / 2;

  const dim = new Graphics().rect(0, 0, width, height).fill({ color: 0x000000, alpha: 1 });
  dim.alpha = 0;
  root.addChild(dim);

  const badgeR = Math.min(width, height) * 0.16;
  const badge = createEventBadge(kind, badgeR);
  badge.position.set(cx, cy - badgeR * 0.25);
  badge.scale.set(0);

  const texts = new Container();
  if (opts.label) {
    const t = new Text({
      text: opts.label,
      style: {
        fontFamily: FONT,
        fontWeight: "800",
        fontSize: Math.round(badgeR * 0.42),
        fill: 0xffffff,
        stroke: { color: 0x07061a, width: 5, join: "round" },
        letterSpacing: 1,
      },
    });
    t.anchor.set(0.5, 0);
    t.position.set(cx, cy + badgeR * 0.95);
    texts.addChild(t);
  }
  if (opts.caption) {
    const t = new Text({
      text: opts.caption,
      style: {
        fontFamily: FONT,
        fontSize: Math.round(badgeR * 0.22),
        fill: GOLD_LIGHT,
        wordWrap: true,
        wordWrapWidth: width * 0.8,
        align: "center",
      },
    });
    t.anchor.set(0.5, 0);
    t.position.set(cx, cy + badgeR * 1.55);
    texts.addChild(t);
  }
  if (texts.children.length) {
    const b = texts.getLocalBounds();
    const pad = badgeR * 0.18;
    const back = new Graphics()
      .roundRect(b.x - pad * 2, b.y - pad, b.width + pad * 4, b.height + pad * 2, pad * 2)
      .fill({ color: 0x07061a, alpha: 0.72 })
      .stroke({ width: 2, color: GOLD, alpha: 0.8 });
    texts.addChildAt(back, 0);
  }
  texts.alpha = 0;

  if (light) {
    root.addChild(badge, texts);
    await animate(
      200,
      (p) => {
        dim.alpha = 0.55 * p;
        badge.scale.set(p);
        texts.alpha = p;
      },
      alive,
    );
    await wait(550);
    await animate(200, (p) => (root.alpha = 1 - p), alive);
    root.destroy({ children: true });
    return;
  }

  const seed = Date.now() % 100000;
  const left = skyHalf(cx, height, seed);
  const right = skyHalf(width - cx, height, seed + 1);
  right.x = cx;
  const lightBehind = new Graphics();
  lightBehind.rect(0, 0, width, height).fill(
    new FillGradient({
      type: "radial",
      center: { x: 0.5, y: 0.5 },
      innerRadius: 0,
      outerCenter: { x: 0.5, y: 0.5 },
      outerRadius: 0.5,
      textureSpace: "local",
      colorStops: [
        { offset: 0, color: 0xffffff },
        { offset: 0.35, color: GOLD_LIGHT },
        { offset: 1, color: 0x6c4ce0 },
      ],
    }),
  );
  lightBehind.alpha = 0;
  const crack = new Graphics();
  root.addChild(lightBehind, left, right, crack, badge, texts);
  left.alpha = 0;
  right.alpha = 0;

  // 1. Màn hình tối lại, bầu trời phủ kín (250 ms).
  await animate(
    250,
    (p) => {
      dim.alpha = 0.6 * p;
      left.alpha = right.alpha = p;
    },
    alive,
  );
  // 2. Vết nứt sáng chạy dọc từ trên xuống (250 ms).
  await animate(
    250,
    (p) => {
      crack.clear();
      crackPath(crack, cx, height * p, seed, width * 0.02);
      crack.stroke({ width: 8, color: GOLD_LIGHT, alpha: 0.5 });
      crackPath(crack, cx, height * p, seed, width * 0.02);
      crack.stroke({ width: 3, color: 0xffffff });
    },
    alive,
  );
  // 3. Rèm trời mở sang hai bên, ánh sáng tràn ra, biểu tượng trồi lên (450 ms).
  const gap = width * 0.3;
  await animate(
    450,
    (p) => {
      const e = easeOutCubic(p);
      left.x = -gap * e;
      right.x = cx + gap * e;
      crack.alpha = 1 - e;
      lightBehind.alpha = e;
      badge.scale.set(easeOutBack(p));
      badge.rotation = (1 - e) * -0.5;
    },
    alive,
  );
  await animate(200, (p) => (texts.alpha = p), alive);
  // 4. Giữ để đọc (600 ms), biểu tượng thở nhẹ.
  await animate(600, (p) => badge.scale.set(1 + Math.sin(p * Math.PI) * 0.05), alive);
  // 5. Rèm khép, mọi thứ mờ đi (300 ms).
  await animate(
    300,
    (p) => {
      const e = easeInOutSine(p);
      left.x = -gap * (1 - e);
      right.x = cx + gap * (1 - e);
      root.alpha = 1 - e;
    },
    alive,
  );
  root.destroy({ children: true });
}

/* ------------------------------------------------------------------ */
/* Mây Giông                                                           */
/* ------------------------------------------------------------------ */

export interface StormExplodeOptions {
  /** Lớp vẽ sét và bài rơi (toạ độ cùng hệ với cloud.parent). */
  layer: Container;
  /** Điểm sét đánh xuống (ảnh đại diện người giữ). */
  target: Point;
  /** Số lá rơi vào tay (sức nổ, mặc định 5). */
  cards?: number;
  /** Container rung khi nổ, thường là bàn chơi. */
  shake?: Container;
  cardW?: number;
  cardH?: number;
}

export class StormCloud extends Container {
  private readonly body = new Graphics();
  private readonly flash = new Graphics();
  private intensity = 0;
  private nextFlash = 600;

  constructor(readonly size: number) {
    super();
    this.label = "chaos-storm-cloud";
    drawStormCloud(this.body, size);
    drawBolt(this.flash, size * 0.6);
    this.flash.position.set(0, size * 0.55);
    this.flash.visible = false;
    this.addChild(this.flash, this.body);
    everyTick(this, (d, t) => this.tick(d, t));
  }

  /** Mức nguy hiểm 0..1: mây phồng dần, rung và lóe chớp dày dần. */
  setIntensity(v: number) {
    this.intensity = Math.max(0, Math.min(1, v));
  }

  getIntensity() {
    return this.intensity;
  }

  private tick(deltaMS: number, t: number) {
    const i = this.intensity;
    const light = isLightEffects();
    const base = 0.8 + 0.5 * i;
    const breathe = light ? 0 : Math.sin(t / (500 - 300 * i)) * 0.04 * (0.5 + i);
    this.body.scale.set(base + breathe);
    this.body.position.set(
      light ? 0 : Math.sin(t / 29) * i * this.size * 0.06,
      light ? 0 : Math.cos(t / 31) * i * this.size * 0.04,
    );
    this.nextFlash -= deltaMS;
    if (this.nextFlash <= 0) {
      // Chớp: 1 lần mỗi ~2 giây khi mới, dày tới ~4 lần mỗi giây lúc nguy hiểm nhất.
      this.nextFlash = 2000 - 1750 * i + Math.random() * 300;
      this.flash.visible = true;
      this.flash.scale.set(base);
      this.body.tint = light ? 0xd0d0ff : 0xffffff;
      this.body.alpha = 1;
      setTimeout(
        () => {
          if (this.destroyed) return;
          this.flash.visible = false;
          this.body.tint = 0xffffff;
        },
        light ? 90 : 120,
      );
    }
  }

  /** Nổ: sét giáng xuống người giữ, màn hình rung, lá bài rơi vào tay. Xong thì mây tự huỷ. */
  async explode(opts: StormExplodeOptions): Promise<void> {
    const { layer, target } = opts;
    const light = isLightEffects();
    const n = Math.max(1, opts.cards ?? 5);
    const cardW = opts.cardW ?? 28;
    const cardH = opts.cardH ?? cardW * 1.5;
    const from = { x: this.x, y: this.y + this.size * 0.4 };
    const fx = new Container();
    fx.label = "chaos-storm-explode";
    layer.addChild(fx);
    const alive = () => !fx.destroyed;

    // Sét giáng: đường gấp khúc từ mây tới người giữ, nháy 2 lần.
    const strike = new Graphics();
    const glowR = this.size * 1.8;
    const glowFlash = new Graphics().circle(target.x, target.y, glowR).fill(
      new FillGradient({
        type: "radial",
        center: { x: 0.5, y: 0.5 },
        innerRadius: 0,
        outerCenter: { x: 0.5, y: 0.5 },
        outerRadius: 0.5,
        textureSpace: "local",
        colorStops: [
          { offset: 0, color: "rgba(255,255,255,0.95)" },
          { offset: 0.35, color: "rgba(255,226,122,0.6)" },
          { offset: 1, color: "rgba(255,226,122,0)" },
        ],
      }),
    );
    fx.addChild(glowFlash, strike);
    const rnd = seeded(Math.round(target.x * 31 + target.y));
    const drawStrike = () => {
      strike.clear();
      const steps = 7;
      const pts: Point[] = [from];
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        pts.push({
          x: from.x + (target.x - from.x) * t + (rnd() - 0.5) * this.size * 0.7,
          y: from.y + (target.y - from.y) * t,
        });
      }
      pts.push(target);
      for (const [w, c, a] of [
        [10, BOLT, 0.45],
        [3.5, 0xffffff, 1],
      ] as const) {
        strike.moveTo(pts[0]!.x, pts[0]!.y);
        for (const p of pts.slice(1)) strike.lineTo(p.x, p.y);
        strike.stroke({ width: w, color: c, alpha: a, join: "round", cap: "round" });
      }
    };
    drawStrike();
    if (opts.shake) void screenShake(opts.shake, light ? 0 : 12, 450);
    const flashes = light ? 1 : 2;
    for (let k = 0; k < flashes; k++) {
      strike.alpha = 1;
      glowFlash.alpha = light ? 0.4 : 1;
      await wait(90);
      strike.alpha = 0.2;
      glowFlash.alpha = 0.3;
      await wait(60);
      drawStrike();
    }
    void animate(
      250,
      (p) => (this.alpha = 1 - p),
      () => !this.destroyed,
    );
    await animate(
      200,
      (p) => {
        strike.alpha = 1 - p;
        glowFlash.alpha = 0.3 * (1 - p);
      },
      alive,
    );

    // Bài rơi như mưa vào tay người giữ.
    const fall: Promise<void>[] = [];
    const shown = Math.min(n, light ? 4 : 10);
    for (let i = 0; i < shown; i++) {
      const card = createChaosCardSprite(null, cardW, cardH);
      const sx = target.x + (rnd() - 0.5) * this.size * 3;
      const sy = target.y - this.size * 3 - rnd() * this.size;
      card.position.set(sx, sy);
      card.rotation = (rnd() - 0.5) * 1.2;
      card.alpha = 0;
      fx.addChild(card);
      const rot = card.rotation;
      fall.push(
        wait(i * (light ? 40 : 70)).then(() =>
          animate(
            light ? 260 : 420,
            (p) => {
              const e = easeOutCubic(p);
              card.alpha = Math.min(1, p * 3) * (1 - Math.max(0, p - 0.8) * 5);
              card.position.set(sx + (target.x - sx) * e, sy + (target.y - sy) * e);
              card.rotation = rot * (1 - e);
              card.scale.set(1 - 0.4 * e);
            },
            alive,
          ),
        ),
      );
    }
    if (n > 1) {
      const label = new Text({
        text: `+${n}`,
        style: {
          fontFamily: FONT,
          fontWeight: "800",
          fontSize: Math.round(this.size * 0.9),
          fill: BOLT,
          stroke: { color: 0x07061a, width: 5, join: "round" },
        },
      });
      label.anchor.set(0.5);
      label.position.set(target.x, target.y - this.size * 1.2);
      fx.addChild(label);
      fall.push(
        animate(
          900,
          (p) => {
            label.scale.set(0.6 + easeOutBack(Math.min(1, p * 2.5)) * 0.4);
            label.alpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
            label.y = target.y - this.size * 1.2 - p * this.size * 0.5;
          },
          alive,
        ),
      );
    }
    await Promise.all(fall);
    fx.destroy({ children: true });
    if (!this.destroyed) this.destroy({ children: true });
  }
}

/** Tạo Mây Giông với mức nguy hiểm intensity (0..1); gọi setIntensity để cập nhật. */
export function bombShake(intensity: number, size = 28): StormCloud {
  const c = new StormCloud(size);
  c.setIntensity(intensity);
  return c;
}

/* ------------------------------------------------------------------ */
/* Phản Quang: khiên pha lê vỡ                                         */
/* ------------------------------------------------------------------ */

export interface MirrorOptions {
  /** Số lá phạt đang bị dội, in trên quả cầu đòn. */
  count?: number;
  size?: number;
}

/**
 * Khiên pha lê bật lên ở at (người dội), đỡ đòn, vỡ thành mảnh; đòn bay sang to
 * (người bị dội). Khoảng 1,1 giây ở mức Đầy đủ.
 */
export async function mirrorShield(
  layer: Container,
  at: Point,
  to: Point,
  opts: MirrorOptions = {},
) {
  const light = isLightEffects();
  const size = opts.size ?? 30;
  const fx = new Container();
  fx.label = "chaos-mirror";
  layer.addChild(fx);
  const alive = () => !fx.destroyed;

  const shield = new Graphics();
  drawShield(shield, size);
  shield.position.set(at.x, at.y);
  shield.scale.set(0);
  const ring = new Graphics().circle(0, 0, size * 1.15).stroke({ width: 3, color: 0x9ad7ff });
  ring.position.set(at.x, at.y);
  ring.alpha = 0;
  fx.addChild(ring, shield);

  // Khiên bật lên.
  await animate(light ? 120 : 220, (p) => shield.scale.set(easeOutBack(p)), alive);
  // Đòn đập vào: vòng sáng lan ra.
  await animate(
    light ? 100 : 180,
    (p) => {
      ring.alpha = 1 - p;
      ring.scale.set(1 + p * 0.6);
    },
    alive,
  );

  // Khiên vỡ thành mảnh.
  const shards: Promise<void>[] = [];
  if (!light) {
    const rnd = seeded(Math.round(at.x * 13 + at.y * 7));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rnd() * 0.4;
      const s = new Graphics();
      const r = size * (0.25 + rnd() * 0.2);
      s.poly([0, -r, r * 0.6, r * 0.4, -r * 0.5, r * 0.5])
        .fill({ color: 0xdff6ff, alpha: 0.9 })
        .stroke({ width: 1, color: 0x7fb8d8 });
      s.position.set(at.x, at.y);
      fx.addChild(s);
      const dist = size * (1.4 + rnd());
      const spin = (rnd() - 0.5) * 6;
      shards.push(
        animate(
          420,
          (p) => {
            const e = easeOutCubic(p);
            s.position.set(
              at.x + Math.cos(a) * dist * e,
              at.y + Math.sin(a) * dist * e + p * p * size * 0.8,
            );
            s.rotation = spin * e;
            s.alpha = 1 - p;
          },
          alive,
        ),
      );
    }
  }
  shield.visible = false;

  // Đòn bay sang người bị dội, kèm số lá phạt.
  const orb = new Container();
  const og = new Graphics();
  og.circle(0, 0, size * 0.55).fill({ color: GOLD, alpha: 0.35 });
  og.circle(0, 0, size * 0.38).fill(GOLD_LIGHT);
  orb.addChild(og);
  if (opts.count) {
    const t = new Text({
      text: `+${opts.count}`,
      style: {
        fontFamily: FONT,
        fontWeight: "800",
        fontSize: Math.round(size * 0.42),
        fill: 0x07061a,
      },
    });
    t.anchor.set(0.5);
    orb.addChild(t);
  }
  orb.position.set(at.x, at.y);
  fx.addChild(orb);
  const mid = { x: (at.x + to.x) / 2, y: Math.min(at.y, to.y) - size * 2 };
  shards.push(
    animate(
      light ? 300 : 520,
      (p) => {
        const e = easeInOutSine(p);
        const x = (1 - e) ** 2 * at.x + 2 * (1 - e) * e * mid.x + e * e * to.x;
        const y = (1 - e) ** 2 * at.y + 2 * (1 - e) * e * mid.y + e * e * to.y;
        orb.position.set(x, y);
        orb.scale.set(1 + Math.sin(p * Math.PI) * 0.25);
      },
      alive,
    ),
  );
  await Promise.all(shards);
  await animate(150, (p) => (orb.alpha = 1 - p), alive);
  fx.destroy({ children: true });
}
