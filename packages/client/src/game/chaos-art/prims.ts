/**
 * Nét vẽ cơ bản dùng chung cho biểu tượng lá và biến cố: mây, giọt, mặt trời, sét,
 * sao, gió. Mỗi hình có viền tối liền khối, thân tô chuyển màu, vệt sáng phía trên
 * trái và bóng phía dưới phải (ánh sáng chung chiếu từ trên trái).
 */
import type { Graphics } from "pixi.js";
import { FillGradient } from "pixi.js";
import { BOLT, GOLD, GOLD_LIGHT, NIGHT_INK, RAINBOW } from "./palette";

export const W = 0xffffff;

const gradCache = new Map<string, FillGradient>();

/** Chuyển màu dọc theo khung của hình (0 trên, 1 dưới). Có cache để không tạo texture mới mỗi lần vẽ. */
export function vgrad(top: number, bottom: number, mid?: number): FillGradient {
  const key = `v${top}-${bottom}-${mid ?? ""}`;
  let g = gradCache.get(key);
  if (!g) {
    const colorStops = [{ offset: 0, color: top }];
    if (mid !== undefined) colorStops.push({ offset: 0.5, color: mid });
    colorStops.push({ offset: 1, color: bottom });
    g = new FillGradient({
      type: "linear",
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      textureSpace: "local",
      colorStops,
    });
    gradCache.set(key, g);
  }
  return g;
}

/** Chuyển màu tròn từ tâm ra mép; màu dạng chuỗi rgba được để mờ dần. */
export function rgrad(stops: [number, string | number][], cx = 0.5, cy = 0.5): FillGradient {
  const key = `r${cx}-${cy}-${stops.map((s) => s.join(":")).join("|")}`;
  let g = gradCache.get(key);
  if (!g) {
    g = new FillGradient({
      type: "radial",
      center: { x: cx, y: cy },
      innerRadius: 0,
      outerCenter: { x: 0.5, y: 0.5 },
      outerRadius: 0.5,
      textureSpace: "local",
      colorStops: stops.map(([offset, color]) => ({ offset, color })),
    });
    gradCache.set(key, g);
  }
  return g;
}

export function arc(
  g: Graphics,
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  ccw = false,
) {
  g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r).arc(cx, cy, r, a0, a1, ccw);
  return g;
}

export interface Pen {
  fill: number;
  line: number;
  lw: number;
}

export function pen(s: number, fill = W, line = NIGHT_INK): Pen {
  return { fill, line, lw: Math.max(1.5, s * 0.085) };
}

type Fill = number | FillGradient;

export function done(g: Graphics, p: Pen, fill: Fill | null = p.fill) {
  if (fill !== null) g.fill(fill);
  g.stroke({ width: p.lw, color: p.line, join: "round", cap: "round" });
}

/** Vẽ path hai lần: viền dày màu tối rồi thân tô, để nhiều hình chồng nhau thành một khối liền. */
function solid(g: Graphics, p: Pen, path: (inset: number) => void, fill: Fill) {
  path(0);
  g.stroke({ width: p.lw * 2, color: p.line, join: "round", cap: "round" });
  path(0);
  g.fill(fill);
}

export function cloud(
  g: Graphics,
  cx: number,
  cy: number,
  s: number,
  p: Pen,
  top: number = W,
  bottom: number = 0xc9d3f0,
) {
  const bumps: [number, number, number][] = [
    [-0.44, 0.1, 0.3],
    [-0.12, -0.14, 0.38],
    [0.28, -0.22, 0.3],
    [0.52, 0.08, 0.26],
  ];
  const path = () => {
    for (const [x, y, r] of bumps) g.circle(cx + x * s, cy + y * s, r * s);
    g.roundRect(cx - s * 0.74, cy, s * 1.52, s * 0.38, s * 0.19);
  };
  solid(g, p, path, vgrad(top, bottom));
  // Vệt sáng trên các bướu mây.
  for (const [x, y, r] of bumps) {
    g.ellipse(cx + (x - r * 0.25) * s, cy + (y - r * 0.4) * s, r * s * 0.45, r * s * 0.22).fill({
      color: W,
      alpha: 0.55,
    });
  }
  // Bóng ở bụng mây.
  g.roundRect(cx - s * 0.6, cy + s * 0.22, s * 1.25, s * 0.12, s * 0.06).fill({
    color: NIGHT_INK,
    alpha: 0.14,
  });
}

export function bolt(g: Graphics, cx: number, cy: number, s: number, p: Pen) {
  const pts = [
    cx + s * 0.12,
    cy - s * 0.55,
    cx - s * 0.32,
    cy + s * 0.08,
    cx - s * 0.02,
    cy + s * 0.08,
    cx - s * 0.16,
    cy + s * 0.6,
    cx + s * 0.34,
    cy - s * 0.1,
    cx + s * 0.04,
    cy - s * 0.1,
  ];
  g.poly(pts);
  done(g, p, vgrad(0xfff6c8, 0xf2a33a, BOLT));
  // Cạnh sáng bên trái tia sét.
  g.moveTo(cx + s * 0.08, cy - s * 0.42)
    .lineTo(cx - s * 0.2, cy + s * 0.02)
    .stroke({ width: Math.max(1, p.lw * 0.6), color: W, alpha: 0.85, cap: "round" });
}

export function drop(
  g: Graphics,
  cx: number,
  cy: number,
  s: number,
  p: Pen,
  top: number = 0xeaf8ff,
  bottom: number = 0x5fb6f0,
) {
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
  done(g, p, vgrad(top, bottom));
  g.ellipse(cx - s * 0.26, cy + s * 0.2, s * 0.12, s * 0.22).fill({ color: W, alpha: 0.75 });
}

export function sun(g: Graphics, cx: number, cy: number, r: number, p: Pen, rays = 10) {
  // Tia hình nêm, dài ngắn xen kẽ.
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 - Math.PI / 2;
    const r1 = r * 1.22;
    const r2 = r * (i % 2 ? 1.6 : 1.85);
    const half = (Math.PI / rays) * 0.42;
    g.poly([
      cx + Math.cos(a - half) * r1,
      cy + Math.sin(a - half) * r1,
      cx + Math.cos(a) * r2,
      cy + Math.sin(a) * r2,
      cx + Math.cos(a + half) * r1,
      cy + Math.sin(a + half) * r1,
    ]);
    done(g, { ...p, lw: p.lw * 0.8 }, vgrad(GOLD_LIGHT, GOLD));
  }
  g.circle(cx, cy, r);
  done(
    g,
    p,
    rgrad(
      [
        [0, W],
        [0.55, GOLD_LIGHT],
        [1, 0xf2b84a],
      ],
      0.38,
      0.35,
    ),
  );
  g.ellipse(cx - r * 0.35, cy - r * 0.38, r * 0.28, r * 0.16).fill({ color: W, alpha: 0.7 });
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

/** Sao lấp lánh có quầng, dùng trang trí. */
export function sparkle(g: Graphics, cx: number, cy: number, r: number, color: number = W) {
  g.circle(cx, cy, r * 0.7).fill({ color, alpha: 0.18 });
  star4(g, cx, cy, r, color);
}

export function star5(g: Graphics, cx: number, cy: number, r: number, p: Pen) {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.poly(pts);
  done(g, p, vgrad(W, GOLD, GOLD_LIGHT));
}

/** Ba làn gió cuộn đầu, độ dài khác nhau. */
export function windLines(g: Graphics, cx: number, cy: number, s: number, p: Pen) {
  const lines: [number, number, number][] = [
    [-0.35, 1.1, 0.25],
    [0.0, 0.8, 0.2],
    [0.35, 1.0, 0.22],
  ];
  const path = () => {
    for (const [dy, len, curl] of lines) {
      const y = cy + dy * s;
      const x0 = cx - s * 0.75;
      const x1 = x0 + len * s;
      g.moveTo(x0, y)
        .lineTo(x1, y)
        .arc(x1, y - curl * s, curl * s, Math.PI / 2, -Math.PI * 0.9, true);
    }
  };
  path();
  g.stroke({ width: p.lw * 2.8, color: p.line, cap: "round", join: "round" });
  path();
  g.stroke({ width: p.lw * 1.3, color: p.fill, cap: "round", join: "round" });
}

export function arrowArc(
  g: Graphics,
  cx: number,
  cy: number,
  r: number,
  from: number,
  to: number,
  p: Pen,
) {
  arc(g, cx, cy, r, from, to);
  g.stroke({ width: p.lw * 2.8, color: p.line, cap: "round" });
  arc(g, cx, cy, r, from, to);
  g.stroke({ width: p.lw * 1.3, color: p.fill, cap: "round" });
  const ax = cx + Math.cos(to) * r;
  const ay = cy + Math.sin(to) * r;
  const tangent = to + Math.PI / 2;
  const h = r * 0.42;
  g.poly([
    ax + Math.cos(tangent) * h,
    ay + Math.sin(tangent) * h,
    ax + Math.cos(to) * h * 0.72,
    ay + Math.sin(to) * h * 0.72,
    ax - Math.cos(to) * h * 0.72,
    ay - Math.sin(to) * h * 0.72,
  ]);
  done(g, p);
}

export function rainbowArcs(
  g: Graphics,
  cx: number,
  cy: number,
  r: number,
  width: number,
  alpha = 1,
) {
  arc(g, cx, cy, r - width * 1.5, Math.PI, Math.PI * 2);
  g.stroke({ width: width * 4.6, color: NIGHT_INK, alpha, cap: "round" });
  RAINBOW.forEach((col, i) => {
    arc(g, cx, cy, r - i * width, Math.PI, Math.PI * 2);
    g.stroke({ width: width * 0.95, color: col, alpha, cap: "round" });
  });
  arc(g, cx, cy, r + width * 0.25, Math.PI * 1.1, Math.PI * 1.45);
  g.stroke({ width: Math.max(1, width * 0.25), color: W, alpha: 0.6 * alpha, cap: "round" });
}

/** Lá bài nhỏ (dùng trong biểu tượng Gió Đưa, Lốc Xoáy, Ảo Ảnh). */
export function miniCard(
  g: Graphics,
  cx: number,
  cy: number,
  s: number,
  rot: number,
  p: Pen,
  face = GOLD_LIGHT,
) {
  const hw = s * 0.22;
  const hh = s * 0.32;
  const c = Math.cos(rot);
  const si = Math.sin(rot);
  const pt = (x: number, y: number) => [cx + x * c - y * si, cy + x * si + y * c] as const;
  const corners = [pt(-hw, -hh), pt(hw, -hh), pt(hw, hh), pt(-hw, hh)];
  g.poly(corners.flat());
  done(g, p, vgrad(W, face));
  const [sx, sy] = pt(0, 0);
  star4(g, sx, sy, s * 0.11, GOLD);
}
