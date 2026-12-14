/**
 * Biểu tượng nét đậm cho 8 lá mới và 15 biến cố của chế độ Hỗn loạn
 * (phỏng vấn hình ảnh, câu 5: biểu tượng đơn giản, không in tên).
 * Mọi hình vẽ quanh gốc (0, 0) và vừa trong ô vuông cạnh 2 * s.
 */
import { Container, Graphics } from "pixi.js";
import { BOLT, GOLD, GOLD_LIGHT, NIGHT_INK, RAINBOW } from "./palette";

export const CHAOS_ACTION_KINDS = ["guong", "muabai", "xamau", "xucxac", "tangqua"] as const;
export const CHAOS_WILD_KINDS = ["bom", "traotay", "khoamau"] as const;
export type ChaosActionKind = (typeof CHAOS_ACTION_KINDS)[number];
export type ChaosWildKind = (typeof CHAOS_WILD_KINDS)[number];
export type ChaosCardKind = ChaosActionKind | ChaosWildKind;

export const EVENT_KINDS = [
  "giomua",
  "nangam",
  "caycao",
  "doigio",
  "saobang",
  "aoanh",
  "bao12",
  "troiquang",
  "cauvongdoi",
  "giogiat",
  "hanhan",
  "nangmua",
  "tramram",
  "muabongmay",
  "tiengsam",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** Biến cố tức thời (6) hay kéo dài 1 vòng (9), theo tài liệu luật đã duyệt. */
export const INSTANT_EVENTS: ReadonlySet<EventKind> = new Set([
  "giomua",
  "nangam",
  "caycao",
  "doigio",
  "saobang",
  "aoanh",
]);

export function isChaosCardKind(kind: string): kind is ChaosCardKind {
  return (
    (CHAOS_ACTION_KINDS as readonly string[]).includes(kind) ||
    (CHAOS_WILD_KINDS as readonly string[]).includes(kind)
  );
}

const W = 0xffffff;

/** Cung tròn bắt đầu bằng moveTo, để không nối đường thừa từ điểm trước. */
function arc(g: Graphics, cx: number, cy: number, r: number, a0: number, a1: number, ccw = false) {
  g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r).arc(cx, cy, r, a0, a1, ccw);
  return g;
}

interface Pen {
  fill: number;
  line: number;
  lw: number;
}

function pen(s: number, fill = W, line = NIGHT_INK): Pen {
  return { fill, line, lw: Math.max(1.5, s * 0.09) };
}

function done(g: Graphics, p: Pen, fill: number | null = p.fill) {
  if (fill !== null) g.fill(fill);
  g.stroke({ width: p.lw, color: p.line, join: "round", cap: "round" });
}

function cloud(g: Graphics, cx: number, cy: number, s: number, p: Pen, fill = p.fill) {
  g.circle(cx - s * 0.42, cy + s * 0.08, s * 0.32);
  g.circle(cx + s * 0.05, cy - s * 0.12, s * 0.42);
  g.circle(cx + s * 0.48, cy + s * 0.1, s * 0.3);
  g.roundRect(cx - s * 0.74, cy + s * 0.02, s * 1.5, s * 0.4, s * 0.2);
  done(g, p, fill);
  // Vẽ lại phần thân không viền để các vòng tròn liền thành một đám mây.
  g.circle(cx - s * 0.42, cy + s * 0.08, s * 0.32 - p.lw / 2);
  g.circle(cx + s * 0.05, cy - s * 0.12, s * 0.42 - p.lw / 2);
  g.circle(cx + s * 0.48, cy + s * 0.1, s * 0.3 - p.lw / 2);
  g.roundRect(
    cx - s * 0.74 + p.lw / 2,
    cy + s * 0.02 + p.lw / 2,
    s * 1.5 - p.lw,
    s * 0.4 - p.lw,
    s * 0.2,
  );
  g.fill(fill);
}

function bolt(g: Graphics, cx: number, cy: number, s: number, p: Pen, color = BOLT) {
  g.poly([
    cx + s * 0.1,
    cy - s * 0.5,
    cx - s * 0.3,
    cy + s * 0.08,
    cx - s * 0.02,
    cy + s * 0.08,
    cx - s * 0.14,
    cy + s * 0.55,
    cx + s * 0.32,
    cy - s * 0.08,
    cx + s * 0.04,
    cy - s * 0.08,
  ]);
  done(g, p, color);
}

function drop(g: Graphics, cx: number, cy: number, s: number, p: Pen, fill = p.fill) {
  g.moveTo(cx, cy - s)
    .bezierCurveTo(
      cx + s * 0.2,
      cy - s * 0.5,
      cx + s * 0.62,
      cy - s * 0.1,
      cx + s * 0.62,
      cy + s * 0.35,
    )
    .arc(cx, cy + s * 0.35, s * 0.62, 0, Math.PI)
    .bezierCurveTo(cx - s * 0.62, cy - s * 0.1, cx - s * 0.2, cy - s * 0.5, cx, cy - s)
    .closePath();
  done(g, p, fill);
}

function sun(g: Graphics, cx: number, cy: number, r: number, p: Pen, rays = 8) {
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    g.moveTo(cx + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 1.3).lineTo(
      cx + Math.cos(a) * r * 1.75,
      cy + Math.sin(a) * r * 1.75,
    );
  }
  g.stroke({ width: p.lw * 1.4, color: GOLD_LIGHT, cap: "round" });
  g.circle(cx, cy, r);
  done(g, p, GOLD_LIGHT);
}

export function star4(g: Graphics, cx: number, cy: number, r: number, color: number) {
  const k = r * 0.28;
  g.poly([
    cx,
    cy - r,
    cx + k,
    cy - k,
    cx + r,
    cy,
    cx + k,
    cy + k,
    cx,
    cy + r,
    cx - k,
    cy + k,
    cx - r,
    cy,
    cx - k,
    cy - k,
  ]);
  g.fill(color);
}

function star5(g: Graphics, cx: number, cy: number, r: number, p: Pen, fill = GOLD_LIGHT) {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.poly(pts);
  done(g, p, fill);
}

function windLines(g: Graphics, cx: number, cy: number, s: number, p: Pen) {
  const lines: [number, number, number][] = [
    [-0.35, 1.1, 0.25],
    [0.0, 0.8, 0.2],
    [0.35, 1.0, 0.22],
  ];
  for (const [dy, len, curl] of lines) {
    const y = cy + dy * s;
    const x0 = cx - s * 0.75;
    const x1 = x0 + len * s;
    g.moveTo(x0, y)
      .lineTo(x1, y)
      .arc(x1, y - curl * s, curl * s, Math.PI / 2, -Math.PI * 0.9, true);
  }
  g.stroke({ width: p.lw * 2.6, color: p.line, cap: "round", join: "round" });
  for (const [dy, len, curl] of lines) {
    const y = cy + dy * s;
    const x0 = cx - s * 0.75;
    const x1 = x0 + len * s;
    g.moveTo(x0, y)
      .lineTo(x1, y)
      .arc(x1, y - curl * s, curl * s, Math.PI / 2, -Math.PI * 0.9, true);
  }
  g.stroke({ width: p.lw * 1.2, color: p.fill, cap: "round", join: "round" });
}

function arrowArc(
  g: Graphics,
  cx: number,
  cy: number,
  r: number,
  from: number,
  to: number,
  p: Pen,
) {
  arc(g, cx, cy, r, from, to);
  g.stroke({ width: p.lw * 2.6, color: p.line, cap: "round" });
  arc(g, cx, cy, r, from, to);
  g.stroke({ width: p.lw * 1.3, color: p.fill, cap: "round" });
  const ax = cx + Math.cos(to) * r;
  const ay = cy + Math.sin(to) * r;
  const tangent = to + Math.PI / 2;
  const h = r * 0.4;
  g.poly([
    ax + Math.cos(tangent) * h,
    ay + Math.sin(tangent) * h,
    ax + Math.cos(to) * h * 0.7,
    ay + Math.sin(to) * h * 0.7,
    ax - Math.cos(to) * h * 0.7,
    ay - Math.sin(to) * h * 0.7,
  ]);
  done(g, p);
}

function rainbowArcs(g: Graphics, cx: number, cy: number, r: number, width: number, alpha = 1) {
  RAINBOW.forEach((col, i) => {
    arc(g, cx, cy, r - i * width, Math.PI, Math.PI * 2);
    g.stroke({ width: width * 0.9, color: col, alpha, cap: "round" });
  });
}

/** Vẽ biểu tượng của một lá mới vào Graphics, quanh (0,0), bán kính s. */
export function drawCardIcon(g: Graphics, kind: ChaosCardKind, s: number) {
  const p = pen(s);
  switch (kind) {
    case "guong": {
      // Phản Quang: khiên pha lê lục giác với vệt sáng chéo.
      const pts: number[] = [];
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 3;
        pts.push(Math.cos(a) * s * 0.85, Math.sin(a) * s * 0.95);
      }
      g.poly(pts);
      done(g, p, 0xdff6ff);
      g.poly(pts.map((v) => v * 0.62));
      g.stroke({ width: p.lw * 0.8, color: 0x7fb8d8 });
      g.moveTo(-s * 0.45, s * 0.1).lineTo(s * 0.05, -s * 0.5);
      g.moveTo(-s * 0.3, s * 0.42).lineTo(s * 0.4, -s * 0.38);
      g.stroke({ width: p.lw * 1.2, color: W, cap: "round" });
      break;
    }
    case "muabai": {
      // Mưa Rào: mây và ba giọt mưa.
      cloud(g, 0, -s * 0.3, s * 0.85, p);
      drop(g, -s * 0.45, s * 0.55, s * 0.22, p, 0xbfe6ff);
      drop(g, 0, s * 0.7, s * 0.22, p, 0xbfe6ff);
      drop(g, s * 0.45, s * 0.55, s * 0.22, p, 0xbfe6ff);
      break;
    }
    case "xamau": {
      // Phai Màu: giọt màu tan thành chấm nhỏ.
      drop(g, -s * 0.18, -s * 0.05, s * 0.7, p);
      const dots: [number, number, number][] = [
        [0.55, -0.45, 0.12],
        [0.72, -0.1, 0.09],
        [0.62, 0.3, 0.07],
        [0.82, 0.55, 0.05],
      ];
      for (const [x, y, r] of dots) {
        g.circle(x * s, y * s, r * s);
        done(g, p);
      }
      g.circle(-s * 0.38, s * 0.3, s * 0.16).fill({ color: NIGHT_INK, alpha: 0.25 });
      break;
    }
    case "xucxac": {
      // Xúc Xắc Bảy Sắc: xúc xắc nghiêng, chấm 4 màu và một chấm giữa.
      const c = new Graphics();
      c.roundRect(-s * 0.68, -s * 0.68, s * 1.36, s * 1.36, s * 0.26);
      done(c, p);
      const pip = s * 0.14;
      const off = s * 0.36;
      [
        [-off, -off],
        [off, -off],
        [-off, off],
        [off, off],
      ].forEach(([x, y], i) => c.circle(x!, y!, pip).fill(RAINBOW[i]!));
      c.circle(0, 0, pip).fill(NIGHT_INK);
      c.rotation = -0.2;
      g.addChild(c);
      break;
    }
    case "tangqua": {
      // Gió Đưa: lá bài nhỏ bay theo làn gió.
      const card = new Graphics();
      card.roundRect(-s * 0.22, -s * 0.32, s * 0.44, s * 0.64, s * 0.08);
      done(card, p, GOLD_LIGHT);
      star4(card, 0, 0, s * 0.14, GOLD);
      card.position.set(s * 0.5, -s * 0.48);
      card.rotation = 0.35;
      windLines(g, -s * 0.05, s * 0.15, s, p);
      g.addChild(card);
      break;
    }
    case "bom": {
      // Mây Giông: mây tối và tia sét.
      cloud(g, 0, -s * 0.32, s * 0.9, pen(s, 0x3a3560, NIGHT_INK), 0x4a4478);
      bolt(g, 0, s * 0.42, s * 0.95, p);
      break;
    }
    case "traotay": {
      // Lốc Xoáy: các vòng elip thu nhỏ dần xuống dưới.
      const rings = 5;
      for (let i = 0; i < rings; i++) {
        const t = i / (rings - 1);
        const y = -s * 0.7 + t * s * 1.35;
        const rx = s * (0.85 - t * 0.68);
        const x = Math.sin(t * 2.4) * s * 0.12;
        g.ellipse(x, y, rx, s * 0.14);
        g.stroke({ width: p.lw * 2.6, color: p.line });
        g.ellipse(x, y, rx, s * 0.14);
        g.stroke({ width: p.lw * 1.2, color: W });
      }
      break;
    }
    case "khoamau": {
      // Nhật Thực: vầng sáng vàng bị đĩa tối che.
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r1 = s * 0.72;
        const r2 = s * (i % 2 ? 0.88 : 0.98);
        g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1).lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      }
      g.stroke({ width: p.lw * 1.1, color: GOLD_LIGHT, cap: "round" });
      g.circle(0, 0, s * 0.62);
      done(g, p, GOLD_LIGHT);
      g.circle(s * 0.1, -s * 0.06, s * 0.55).fill(NIGHT_INK);
      break;
    }
  }
}

/** Vẽ biểu tượng một biến cố quanh (0,0), bán kính s. */
export function drawEventIcon(g: Graphics, kind: EventKind, s: number) {
  const p = pen(s);
  switch (kind) {
    case "giomua": // Gió Mùa: cả bàn chuyền tay theo chiều chơi.
      arrowArc(g, 0, 0, s * 0.7, -Math.PI * 0.9, Math.PI * 0.35, p);
      windLines(g, 0, 0, s * 0.55, p);
      break;
    case "nangam": // Nắng Ấm: người nhiều bài nhất bỏ 5 lá.
      sun(g, 0, 0, s * 0.42, p);
      break;
    case "caycao": {
      // Cây Cao Gió Lớn: người ít bài nhất rút 2.
      g.rect(-s * 0.1, s * 0.1, s * 0.2, s * 0.75);
      done(g, p, 0x8a5a3c);
      g.poly([0, -s * 0.9, s * 0.55, s * 0.25, -s * 0.55, s * 0.25]);
      done(g, p, 0x5fd3a0);
      windLines(g, s * 0.35, -s * 0.45, s * 0.38, p);
      break;
    }
    case "doigio": // Đổi Gió: đảo chiều chơi, màu quay ngẫu nhiên.
      arrowArc(g, 0, 0, s * 0.68, Math.PI * 1.05, Math.PI * 1.9, p);
      arrowArc(g, 0, 0, s * 0.68, Math.PI * 0.05, Math.PI * 0.9, p);
      g.circle(0, 0, s * 0.18);
      done(g, p, GOLD_LIGHT);
      break;
    case "saobang": {
      // Sao Băng: mỗi người lật 1 lá, xổ số.
      for (let i = 0; i < 3; i++) {
        g.moveTo(-s * 0.9 + i * s * 0.12, s * 0.55 - i * s * 0.28).lineTo(s * 0.05, -s * 0.1);
      }
      g.stroke({ width: p.lw * 1.4, color: GOLD_LIGHT, alpha: 0.8, cap: "round" });
      star5(g, s * 0.3, -s * 0.3, s * 0.5, p);
      break;
    }
    case "aoanh": {
      // Ảo Ảnh: hai người đổi tay, hai lá đối xứng và mũi tên chéo.
      const a = new Graphics();
      a.roundRect(-s * 0.25, -s * 0.36, s * 0.5, s * 0.72, s * 0.08);
      done(a, p);
      a.position.set(-s * 0.4, 0);
      a.rotation = -0.25;
      const b = new Graphics();
      b.roundRect(-s * 0.25, -s * 0.36, s * 0.5, s * 0.72, s * 0.08);
      done(b, p, GOLD_LIGHT);
      b.position.set(s * 0.4, 0);
      b.rotation = 0.25;
      g.addChild(a, b);
      arrowArc(g, 0, s * 0.2, s * 0.55, Math.PI * 1.15, Math.PI * 1.85, p);
      break;
    }
    case "bao12": {
      // Bão Cấp 12: nhân đôi phạt, xoáy bão.
      for (let i = 0; i < 3; i++) {
        const r = s * (0.85 - i * 0.25);
        const st = i * 1.9;
        arc(g, 0, 0, r, st, st + Math.PI * 1.25);
        g.stroke({ width: p.lw * 2.6, color: p.line, cap: "round" });
        arc(g, 0, 0, r, st, st + Math.PI * 1.25);
        g.stroke({ width: p.lw * 1.2, color: i === 1 ? BOLT : W, cap: "round" });
      }
      g.circle(0, 0, s * 0.14);
      done(g, p, BOLT);
      break;
    }
    case "troiquang": {
      // Trời Quang: chỉ lá số, mặt trời nhỏ cạnh mây tan.
      cloud(g, -s * 0.25, s * 0.3, s * 0.55, p);
      sun(g, s * 0.3, -s * 0.3, s * 0.3, p);
      break;
    }
    case "cauvongdoi":
      rainbowArcs(g, 0, s * 0.45, s * 0.95, s * 0.12);
      rainbowArcs(g, 0, s * 0.45, s * 0.45, s * 0.08, 0.85);
      break;
    case "giogiat": {
      // Gió Giật: mỗi lượt 7 giây, đồng hồ và gió.
      g.circle(s * 0.15, 0, s * 0.62);
      done(g, p);
      g.moveTo(s * 0.15, 0)
        .lineTo(s * 0.15, -s * 0.4)
        .moveTo(s * 0.15, 0)
        .lineTo(s * 0.45, s * 0.12);
      g.stroke({ width: p.lw * 1.3, color: NIGHT_INK, cap: "round" });
      g.moveTo(-s * 0.95, -s * 0.3).lineTo(-s * 0.6, -s * 0.3);
      g.moveTo(-s * 0.95, 0).lineTo(-s * 0.55, 0);
      g.moveTo(-s * 0.95, s * 0.3).lineTo(-s * 0.6, s * 0.3);
      g.stroke({ width: p.lw * 1.3, color: W, cap: "round" });
      break;
    }
    case "hanhan": {
      // Hạn Hán: cấm rút, mặt trời trên đất nứt.
      sun(g, 0, -s * 0.35, s * 0.3, p);
      g.roundRect(-s * 0.85, s * 0.3, s * 1.7, s * 0.45, s * 0.1);
      done(g, p, 0xd9a066);
      g.moveTo(-s * 0.5, s * 0.3)
        .lineTo(-s * 0.35, s * 0.5)
        .lineTo(-s * 0.45, s * 0.75);
      g.moveTo(s * 0.2, s * 0.3)
        .lineTo(s * 0.3, s * 0.52)
        .lineTo(s * 0.15, s * 0.75);
      g.stroke({ width: p.lw, color: NIGHT_INK, cap: "round" });
      break;
    }
    case "nangmua": {
      // Nắng Mưa: màu may và màu xui.
      sun(g, -s * 0.3, -s * 0.3, s * 0.3, p);
      cloud(g, s * 0.2, s * 0.15, s * 0.6, p);
      drop(g, s * 0.05, s * 0.75, s * 0.15, p, 0xbfe6ff);
      drop(g, s * 0.45, s * 0.75, s * 0.15, p, 0xbfe6ff);
      break;
    }
    case "tramram": {
      // Trăng Rằm: bài lật ngửa, trăng tròn sáng rõ mọi thứ.
      g.circle(0, 0, s * 0.75);
      done(g, p, GOLD_LIGHT);
      g.circle(-s * 0.25, -s * 0.15, s * 0.15).fill({ color: GOLD, alpha: 0.7 });
      g.circle(s * 0.22, s * 0.25, s * 0.1).fill({ color: GOLD, alpha: 0.7 });
      g.circle(s * 0.3, -s * 0.3, s * 0.07).fill({ color: GOLD, alpha: 0.7 });
      break;
    }
    case "muabongmay": {
      // Mưa Bóng Mây: đánh chặn mở, mưa nhanh bất chợt dưới nắng.
      sun(g, s * 0.35, -s * 0.4, s * 0.25, p);
      cloud(g, -s * 0.1, -s * 0.05, s * 0.6, p);
      for (let i = 0; i < 3; i++) {
        g.moveTo(-s * 0.45 + i * s * 0.3, s * 0.4).lineTo(-s * 0.55 + i * s * 0.3, s * 0.8);
      }
      g.stroke({ width: p.lw * 1.4, color: 0xbfe6ff, cap: "round" });
      break;
    }
    case "tiengsam": {
      // Tiếng Sấm: hô to, tia sét và sóng âm.
      bolt(g, 0, 0, s * 1.1, p);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const r = s * (0.6 + i * 0.25);
          arc(
            g,
            0,
            0,
            r,
            side < 0 ? Math.PI * 0.8 : -Math.PI * 0.2,
            side < 0 ? Math.PI * 1.2 : Math.PI * 0.2,
          );
          g.stroke({ width: p.lw * 1.1, color: W, cap: "round", alpha: 0.9 - i * 0.3 });
        }
      }
      break;
    }
  }
}

/** Biểu tượng biến cố có nền tròn, dùng cho dải luật tạm và thẻ biến cố. */
export function createEventBadge(kind: EventKind, radius: number): Container {
  const c = new Container();
  const bg = new Graphics();
  bg.circle(0, 0, radius)
    .fill(0x1d1650)
    .stroke({
      width: Math.max(1.5, radius * 0.08),
      color: INSTANT_EVENTS.has(kind) ? GOLD : 0x9ad7ff,
    });
  const icon = new Graphics();
  drawEventIcon(icon, kind, radius * 0.62);
  c.addChild(bg, icon);
  c.label = `chaos-event-${kind}`;
  return c;
}

/** Đám mây giông (không có sét) cho Mây Giông lơ lửng cạnh ảnh người giữ. */
export function drawStormCloud(g: Graphics, s: number) {
  cloud(g, 0, 0, s, pen(s, 0x2a2550, 0x1a1636), 0x5d5799);
  g.ellipse(-s * 0.05, -s * 0.28, s * 0.32, s * 0.12).fill({ color: 0xffffff, alpha: 0.18 });
}

/** Tia sét đơn, dùng khi Mây Giông lóe chớp. */
export function drawBolt(g: Graphics, s: number) {
  bolt(g, 0, 0, s, pen(s));
}

/** Khiên pha lê lục giác của Phản Quang. */
export function drawShield(g: Graphics, s: number) {
  drawCardIcon(g, "guong", s);
}
