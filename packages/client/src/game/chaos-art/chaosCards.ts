/**
 * Bộ lá "đêm huyền ảo" của chế độ Hỗn loạn (phỏng vấn hình ảnh, câu 2 đến 7):
 * - Cả bộ (kể cả lá số, lá chức năng cũ) đổi giao diện trong ván Hỗn loạn.
 * - Lá có màu: trời đêm nhuộm màu, tối dần xuống dưới, dải cực quang và sao.
 * - Lá không màu: nền đêm đen tím, cực quang pha 4 màu.
 * - 8 lá mới: khung vàng kim, 4 sao ở góc, vệt lấp lánh lướt ngang (tắt khi Nhẹ).
 * - Mặt sau: trăng lưỡi liềm ôm cầu vồng mờ.
 * Gốc toạ độ ở tâm lá như createCardSprite để thay thế trực tiếp.
 */
import { Container, FillGradient, Graphics, Text } from "pixi.js";
import { COLOR_META, type CardColor } from "@gamebai/shared-types";
import { everyTick } from "./anim";
import { drawCardIcon, isChaosCardKind, star4, type ChaosCardKind } from "./icons";
import { vgrad } from "./prims";
import {
  GOLD,
  GOLD_LIGHT,
  NIGHT_BOTTOM,
  NIGHT_INK,
  NIGHT_TOP,
  RAINBOW,
  colorHex,
  hashString,
  seeded,
  shade,
} from "./palette";
import { isLightEffects } from "./quality";

/** Lá cần vẽ. kind là chuỗi để nhận cả loại lá cũ lẫn loại mới của Hỗn loạn. */
export type ChaosCardFace =
  | { type: "number"; color: CardColor; value: number; id?: number }
  | { type: "action"; color: CardColor; kind: string; id?: number }
  | { type: "wild"; kind: string; id?: number };

const WHITE = 0xffffff;
const FONT = "'Be Vietnam Pro', system-ui, sans-serif";
/** Thời gian giữa hai lần vệt lấp lánh lướt qua lá mới. */
export const SHEEN_PERIOD_MS = 3200;
const SHEEN_SWEEP_MS = 700;

function oldGlyph(face: ChaosCardFace): string {
  if (face.type === "number") return String(face.value);
  if (face.type === "action") {
    if (face.kind === "chan") return "⊘";
    if (face.kind === "daochieu") return "⇄";
    return "+2";
  }
  return face.kind === "doimau4" ? "+4" : "✦";
}

function symbolShape(g: Graphics, symbol: string, x: number, y: number, s: number) {
  if (symbol === "circle") g.circle(x, y, s);
  else if (symbol === "triangle") g.poly([x, y - s, x + s, y + s * 0.8, x - s, y + s * 0.8]);
  else if (symbol === "square") g.rect(x - s * 0.85, y - s * 0.85, s * 1.7, s * 1.7);
  else g.poly([x, y - s, x + s, y, x, y + s, x - s, y]);
}

function stars(g: Graphics, w: number, h: number, seed: number, count: number, inset: number) {
  const rnd = seeded(seed);
  for (let i = 0; i < count; i++) {
    const x = inset + rnd() * (w - inset * 2);
    const y = inset + rnd() * (h - inset * 2);
    const r = (0.5 + rnd() * 0.9) * Math.max(0.6, w / 110);
    g.circle(x, y, r).fill({ color: WHITE, alpha: 0.35 + rnd() * 0.5 });
  }
  // Vài ngôi sao 4 cánh nổi hơn.
  for (let i = 0; i < 2; i++) {
    star4(g, inset + rnd() * (w - inset * 2), inset + rnd() * (h * 0.55), w * 0.035, WHITE);
  }
}

/** Dải cực quang: vài làn sóng mờ chồng lên nhau, không dùng bộ lọc để nhẹ máy. */
function aurora(g: Graphics, w: number, h: number, colors: number[], seed: number) {
  const rnd = seeded(seed + 7);
  const bands = colors.length;
  for (let i = 0; i < bands; i++) {
    const y0 = h * (0.3 + i * 0.07) + (rnd() - 0.5) * h * 0.04;
    const amp = h * (0.04 + rnd() * 0.03);
    const thick = h * (0.09 - i * 0.008);
    const phase = rnd() * Math.PI * 2;
    const steps = 12;
    const top: number[] = [];
    const bottom: number[] = [];
    for (let k = 0; k <= steps; k++) {
      const x = (k / steps) * w;
      const y = y0 + Math.sin(phase + (k / steps) * Math.PI * 1.6) * amp;
      top.push(x, y);
      bottom.push(x, y + thick * (0.6 + 0.4 * Math.sin(phase + k)));
    }
    const pts = [...top];
    for (let k = steps; k >= 0; k--) pts.push(bottom[k * 2]!, bottom[k * 2 + 1]!);
    g.poly(pts).fill({ color: colors[i]!, alpha: 0.2 });
    // Lõi sáng mảnh hơn ở giữa dải.
    const core = top.map((v, idx) => (idx % 2 ? v + thick * 0.25 : v));
    g.moveTo(core[0]!, core[1]!);
    for (let k = 1; k <= steps; k++) g.lineTo(core[k * 2]!, core[k * 2 + 1]!);
    g.stroke({ width: Math.max(1, thick * 0.18), color: shade(colors[i]!, 0.6), alpha: 0.35 });
  }
}

function bodyGradient(top: number, bottom: number, h: number): FillGradient {
  return new FillGradient({
    type: "linear",
    start: { x: 0, y: 0 },
    end: { x: 0, y: h },
    textureSpace: "global",
    colorStops: [
      { offset: 0, color: top },
      { offset: 1, color: bottom },
    ],
  });
}

function goldFrame(g: Graphics, w: number, h: number, r: number) {
  const lw = Math.max(2, w * 0.035);
  g.roundRect(lw / 2, lw / 2, w - lw, h - lw, r).stroke({ width: lw, color: GOLD });
  g.roundRect(lw * 2.2, lw * 2.2, w - lw * 4.4, h - lw * 4.4, r * 0.7).stroke({
    width: Math.max(1, lw * 0.4),
    color: GOLD,
    alpha: 0.55,
  });
  // 4 sao nằm ngay trên góc khung, không đè lên chỉ số ở góc.
  const k = lw * 0.5 + r * 0.3;
  for (const [x, y] of [
    [k, k],
    [w - k, k],
    [k, h - k],
    [w - k, h - k],
  ] as const) {
    g.circle(x, y, w * 0.045).fill(shade(GOLD, -0.55));
    star4(g, x, y, w * 0.065, GOLD_LIGHT);
  }
}

/** Vệt sáng chéo lướt qua lá, chỉ ở mức hiệu ứng Đầy đủ. */
function addSheen(c: Container, w: number, h: number, r: number, offsetMs: number) {
  const mask = new Graphics().roundRect(0, 0, w, h, r).fill(WHITE);
  const sheen = new Graphics();
  const bw = w * 0.28;
  sheen
    .poly([-bw, 0, 0, 0, -bw + h * 0.4, h, -bw * 2 + h * 0.4, h])
    .fill({ color: WHITE, alpha: 0.28 });
  sheen
    .poly([-bw * 0.35, 0, -bw * 0.15, 0, -bw * 0.15 + h * 0.4, h, -bw * 0.35 + h * 0.4, h])
    .fill({
      color: WHITE,
      alpha: 0.45,
    });
  sheen.mask = mask;
  sheen.visible = false;
  sheen.label = "chaos-sheen";
  c.addChild(mask, sheen);
  everyTick(c, (_d, elapsed) => {
    if (isLightEffects()) {
      sheen.visible = false;
      return;
    }
    const t = (elapsed + offsetMs) % SHEEN_PERIOD_MS;
    if (t > SHEEN_SWEEP_MS) {
      sheen.visible = false;
      return;
    }
    sheen.visible = true;
    sheen.x = -h * 0.4 + (t / SHEEN_SWEEP_MS) * (w + h * 0.4 + bw * 2);
  });
}

function seedOf(face: ChaosCardFace | null, extra: string): number {
  const key = face
    ? `${face.type}-${"color" in face ? face.color : "w"}-${"value" in face ? face.value : face.kind}-${face.id ?? 0}`
    : "back";
  return hashString(key + extra);
}

/** Mặt sau: trời đêm, trăng lưỡi liềm ôm cầu vồng mờ (câu 7). */
function drawBack(c: Container, w: number, h: number, r: number) {
  const g = new Graphics();
  c.addChild(g);
  g.roundRect(0, 0, w, h, r).fill(bodyGradient(NIGHT_TOP, NIGHT_BOTTOM, h));
  stars(g, w, h, 99, Math.round(w / 5), w * 0.08);
  const cx = w / 2;
  const cy = h / 2;
  // Quầng sáng mờ sau trăng.
  g.circle(cx, cy, w * 0.4).fill({ color: 0x6c4ce0, alpha: 0.18 });
  // Trăng lưỡi liềm lớn: đĩa vàng nhạt bị một đĩa màu đêm khoét bên phải.
  const moonR = w * 0.32;
  const mx = cx - w * 0.04;
  g.circle(mx, cy, moonR).fill(GOLD_LIGHT);
  const cutX = mx + moonR * 0.42;
  const cutY = cy - moonR * 0.12;
  const cutR = moonR * 0.84;
  g.circle(cutX, cutY, cutR).fill(shade(NIGHT_TOP, -0.2));
  // Cầu vồng nhỏ nằm trong lòng trăng.
  const rr = cutR * 0.78;
  const band = w * 0.04;
  RAINBOW.forEach((col, i) => {
    const R = rr - i * band;
    const a0 = Math.PI * 1.02;
    g.moveTo(cutX + Math.cos(a0) * R, cutY + cutR * 0.35 + Math.sin(a0) * R);
    g.arc(cutX, cutY + cutR * 0.35, R, a0, Math.PI * 1.98);
    g.stroke({ width: band * 0.85, color: col, alpha: 0.75, cap: "round" });
  });
  star4(g, cx + w * 0.3, cy - h * 0.25, w * 0.05, GOLD_LIGHT);
  star4(g, cx - w * 0.28, cy + h * 0.27, w * 0.04, GOLD_LIGHT);
  g.roundRect(1, 1, w - 2, h - 2, r).stroke({
    width: Math.max(2, w * 0.03),
    color: GOLD,
    alpha: 0.85,
  });
  g.roundRect(w * 0.07, w * 0.07, w - w * 0.14, h - w * 0.14, r * 0.7).stroke({
    width: 1,
    color: GOLD,
    alpha: 0.4,
  });
}

/**
 * Vẽ một lá Hỗn loạn (mặt trước, hoặc mặt sau khi face là null).
 * Thay được cho createCardSprite trong ván Hỗn loạn: cùng kích thước, gốc ở tâm.
 */
export function createChaosCardSprite(face: ChaosCardFace | null, w: number, h: number): Container {
  const c = new Container();
  c.label = face
    ? `chaos-card-${face.type}-${"kind" in face ? face.kind : face.value}`
    : "chaos-card-back";
  const r = Math.round(w * 0.12);

  if (!face) {
    drawBack(c, w, h, r);
    c.pivot.set(w / 2, h / 2);
    return c;
  }

  const isNew = face.type !== "number" && isChaosCardKind(face.kind);
  const g = new Graphics();
  c.addChild(g);
  const seed = seedOf(face, "");

  if (face.type === "wild") {
    g.roundRect(0, 0, w, h, r).fill(bodyGradient(0x1a1338, 0x050414, h));
    aurora(g, w, h, RAINBOW, seed);
    stars(g, w, h, seed, Math.round(w / 6), w * 0.08);
  } else {
    const col = colorHex(face.color);
    g.roundRect(0, 0, w, h, r).fill(bodyGradient(shade(col, -0.1), shade(col, -0.78), h));
    aurora(g, w, h, [shade(col, 0.55), shade(col, 0.3)], seed);
    stars(g, w, h, seed, Math.round(w / 8), w * 0.08);
  }

  if (isNew) {
    goldFrame(g, w, h, r);
  } else {
    g.roundRect(1, 1, w - 2, h - 2, r).stroke({
      width: Math.max(2, w * 0.022),
      color: WHITE,
      alpha: 0.85,
    });
  }

  const accent = face.type === "wild" ? WHITE : shade(colorHex(face.color), 0.55);
  const dark = face.type === "wild" ? NIGHT_INK : shade(colorHex(face.color), -0.65);
  const glyph = isNew ? null : oldGlyph(face);

  // Vòng phép ở giữa: hai vòng mảnh, 12 vạch như mặt chòm sao, 4 sao ở bốn hướng.
  const ring = new Graphics();
  const R = w * 0.33;
  const cy = h / 2;
  ring.circle(w / 2, cy, R).stroke({ width: Math.max(1, w * 0.012), color: WHITE, alpha: 0.45 });
  ring
    .circle(w / 2, cy, R * 0.86)
    .stroke({ width: Math.max(1, w * 0.008), color: accent, alpha: 0.4 });
  for (let i = 0; i < 12; i++) {
    const a2 = (i / 12) * Math.PI * 2;
    const r1 = R * (i % 3 === 0 ? 0.8 : 0.88);
    ring
      .moveTo(w / 2 + Math.cos(a2) * r1, cy + Math.sin(a2) * r1)
      .lineTo(w / 2 + Math.cos(a2) * R, cy + Math.sin(a2) * R);
  }
  ring.stroke({ width: Math.max(1, w * 0.01), color: WHITE, alpha: 0.5 });
  for (let i = 0; i < 4; i++) {
    const a2 = (i * Math.PI) / 2 - Math.PI / 2;
    star4(ring, w / 2 + Math.cos(a2) * R, cy + Math.sin(a2) * R, w * 0.035, WHITE);
  }
  ring.circle(w / 2, cy, R * 0.8).fill({ color: accent, alpha: isNew ? 0.16 : 0.1 });
  c.addChild(ring);

  if (isNew) {
    const icon = new Graphics();
    drawCardIcon(icon, face.kind as ChaosCardKind, w * 0.3);
    icon.position.set(w / 2, cy);
    c.addChild(icon);
  } else if (glyph) {
    const isSymbol = glyph === "⊘" || glyph === "⇄" || glyph === "✦";
    const size = Math.round(h * (isSymbol ? 0.27 : glyph.length > 1 ? 0.26 : 0.33));
    const style = {
      fontFamily: FONT,
      fontWeight: "800" as const,
      fontSize: size,
    };
    // Bóng đổ chữ lệch xuống dưới phải.
    const shadow = new Text({
      text: glyph,
      style: {
        ...style,
        fill: dark,
        stroke: { color: dark, width: Math.max(3, w * 0.04), join: "round" },
      },
    });
    shadow.anchor.set(0.5);
    shadow.alpha = 0.6;
    shadow.position.set(w / 2 + w * 0.025, cy + w * 0.03);
    const big = new Text({
      text: glyph,
      style: {
        ...style,
        fill: vgrad(WHITE, shade(accent, 0.35)),
        stroke: { color: dark, width: Math.max(3, w * 0.035), join: "round" },
      },
    });
    big.anchor.set(0.5);
    big.position.set(w / 2, cy);
    c.addChild(shadow, big);
  }

  // Góc chuẩn như bài tây: chỉ số và ký hiệu màu ở góc trái trên, lặp lại xoay ngược ở góc phải dưới.
  const cornerX = isNew ? w * 0.2 : w * 0.16;
  const cornerY = isNew ? w * 0.12 : w * 0.07;
  for (const flip of [false, true]) {
    const corner = new Container();
    const idxSize = w * (glyph && glyph.length > 1 ? 0.17 : 0.19);
    const idxFont = glyph === "⊘" ? idxSize * 0.78 : idxSize;
    if (glyph) {
      const t = new Text({
        text: glyph,
        style: {
          fontFamily: FONT,
          fontWeight: "800",
          fontSize: Math.round(idxFont),
          fill: WHITE,
          stroke: { color: dark, width: Math.max(2, w * 0.02), join: "round" },
        },
      });
      t.anchor.set(0.5, 0);
      corner.addChild(t);
    } else {
      const mini = new Graphics();
      drawCardIcon(mini, (face as { kind: string }).kind as ChaosCardKind, idxSize * 0.5);
      mini.position.set(0, idxSize * 0.5);
      corner.addChild(mini);
    }
    const mark = new Graphics();
    const my = glyph ? idxFont * 1.42 : idxSize * 1.28;
    const ms = w * 0.055;
    if (face.type === "wild") {
      RAINBOW.forEach((col, i) => {
        mark
          .circle((i % 2 ? 1 : -1) * ms * 0.55, my + (i < 2 ? -1 : 1) * ms * 0.55, ms * 0.45)
          .fill(col);
      });
    } else {
      symbolShape(mark, COLOR_META[face.color].symbol, 0, my, ms);
      mark.fill(WHITE).stroke({ width: Math.max(1, w * 0.012), color: dark });
    }
    corner.addChild(mark);
    corner.position.set(cornerX, cornerY);
    if (flip) {
      corner.rotation = Math.PI;
      corner.position.set(w - cornerX, h - cornerY);
    }
    c.addChild(corner);
  }

  if (isNew) addSheen(c, w, h, r, seed % SHEEN_PERIOD_MS);
  c.pivot.set(w / 2, h / 2);
  return c;
}

/**
 * Vẽ lá mới của Hỗn loạn theo loại. color là null với lá không màu
 * (bom, traotay, khoamau). Loại lá cũ cũng nhận được (vd "chan", "doimau4").
 */
export function drawChaosCard(
  kind: string,
  color: CardColor | null,
  w: number,
  h: number,
): Container {
  const face: ChaosCardFace =
    color === null ? { type: "wild", kind } : { type: "action", color, kind };
  return createChaosCardSprite(face, w, h);
}
