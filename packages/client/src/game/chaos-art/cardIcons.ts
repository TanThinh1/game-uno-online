/**
 * Biểu tượng chi tiết của 8 lá mới (phỏng vấn hình ảnh câu 5: hình nét đậm, không chữ).
 * Vẽ quanh (0, 0), vừa trong ô vuông cạnh 2 * s. Ánh sáng chiếu từ trên trái.
 */
import type { Graphics } from "pixi.js";
import { GOLD, GOLD_LIGHT, NIGHT_INK, RAINBOW } from "./palette";
import {
  W,
  bolt,
  cloud,
  done,
  drop,
  miniCard,
  pen,
  rgrad,
  sparkle,
  vgrad,
  windLines,
} from "./prims";

export type CardIconKind =
  "guong" | "muabai" | "xamau" | "xucxac" | "tangqua" | "bom" | "traotay" | "khoamau";

/** Phản Quang: khiên pha lê lục giác, 6 mặt cắt sáng tối xen kẽ, viền sáng. */
function crystalShield(g: Graphics, s: number) {
  const p = pen(s);
  const outer: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    outer.push([Math.cos(a) * s * 0.82, Math.sin(a) * s * 0.95]);
  }
  g.poly(outer.flat());
  g.stroke({ width: p.lw * 2, color: p.line, join: "round" });
  const facets = [0xf2fbff, 0xbfe6ff, 0x8cc8ee, 0x6fb0e0, 0xa8dbf7, 0xdcf3ff];
  for (let i = 0; i < 6; i++) {
    const a = outer[i]!;
    const b = outer[(i + 1) % 6]!;
    g.poly([0, 0, a[0], a[1], b[0], b[1]]).fill(facets[i]!);
  }
  // Mặt giữa nhỏ hơn, sáng.
  const inner = outer.map(([x, y]) => [x * 0.5, y * 0.5 - s * 0.04]);
  g.poly(inner.flat()).fill(vgrad(W, 0xcbeaff));
  g.poly(inner.flat()).stroke({ width: Math.max(1, p.lw * 0.5), color: 0x7fb8d8, alpha: 0.8 });
  // Đường cắt nối mặt giữa với các đỉnh.
  for (let i = 0; i < 6; i++) {
    g.moveTo(inner[i]![0]!, inner[i]![1]!).lineTo(outer[i]![0], outer[i]![1]);
  }
  g.stroke({ width: Math.max(1, p.lw * 0.45), color: W, alpha: 0.7 });
  g.poly(outer.flat()).stroke({
    width: Math.max(1, p.lw * 0.6),
    color: W,
    alpha: 0.9,
    join: "round",
  });
  // Vệt loá chéo.
  g.moveTo(-s * 0.4, s * 0.05).lineTo(-s * 0.08, -s * 0.42);
  g.stroke({ width: p.lw * 1.1, color: W, alpha: 0.95, cap: "round" });
  g.moveTo(-s * 0.3, s * 0.32).lineTo(-s * 0.18, s * 0.16);
  g.stroke({ width: p.lw * 0.8, color: W, alpha: 0.8, cap: "round" });
  sparkle(g, s * 0.62, -s * 0.72, s * 0.2);
}

/** Mưa Rào: mây trắng và ba giọt mưa xếp so le, vệt rơi phía trên giọt. */
function rainCloud(g: Graphics, s: number) {
  const p = pen(s);
  const drops: [number, number][] = [
    [-0.42, 0.5],
    [0.02, 0.72],
    [0.46, 0.52],
  ];
  for (const [x, y] of drops) {
    g.moveTo(x * s + s * 0.06, (y - 0.42) * s).lineTo(x * s + s * 0.02, (y - 0.26) * s);
  }
  g.stroke({ width: p.lw * 0.9, color: 0xbfe6ff, alpha: 0.7, cap: "round" });
  cloud(g, 0, -s * 0.32, s * 0.9, p);
  for (const [x, y] of drops) drop(g, x * s, y * s, s * 0.24, p);
}

/** Phai Màu: giọt màu mờ dần từ trên xuống, đáy vỡ thành hạt bay đi. */
function fadingDrop(g: Graphics, s: number) {
  const p = pen(s);
  drop(g, -s * 0.15, -s * 0.12, s * 0.72, p, W, 0xc8d0f0);
  // Phần đáy tan: các dải ngang chuyển trong suốt.
  for (let i = 0; i < 3; i++) {
    g.rect(-s * 0.62, s * (0.22 + i * 0.12), s * 0.95, s * 0.05).fill({
      color: NIGHT_INK,
      alpha: 0.12 + i * 0.1,
    });
  }
  const dots: [number, number, number, number][] = [
    [0.52, -0.36, 0.12, RAINBOW[0]!],
    [0.72, -0.02, 0.1, RAINBOW[1]!],
    [0.6, 0.34, 0.08, RAINBOW[2]!],
    [0.84, 0.58, 0.06, RAINBOW[3]!],
    [0.4, 0.66, 0.05, W],
  ];
  for (const [x, y, r, col] of dots) {
    g.circle(x * s, y * s, r * s);
    done(g, { ...p, lw: p.lw * 0.8 }, col);
  }
  sparkle(g, -s * 0.58, -s * 0.7, s * 0.16);
}

/** Xúc Xắc Bảy Sắc: khối lập phương nhìn nghiêng, ba mặt sáng tối, chấm 4 màu. */
function cubeDie(g: Graphics, s: number) {
  const p = pen(s);
  const a = s * 0.62;
  // Ba vectơ cơ sở của hình chiếu đẳng cự.
  const ux = { x: Math.cos(Math.PI / 6) * a, y: Math.sin(Math.PI / 6) * a };
  const vx = { x: -Math.cos(Math.PI / 6) * a, y: Math.sin(Math.PI / 6) * a };
  const up = { x: 0, y: -a };
  const o = { x: 0, y: s * 0.05 };
  const P = (i: number, j: number, k: number) => ({
    x: o.x + ux.x * i + vx.x * j + up.x * k,
    y: o.y + ux.y * i + vx.y * j + up.y * k,
  });
  const face = (pts: { x: number; y: number }[], fill: ReturnType<typeof vgrad> | number) => {
    g.poly(pts.flatMap((q) => [q.x, q.y]));
    done(g, p, fill);
  };
  // Mặt trên, mặt trái, mặt phải.
  face(
    [P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)].map((q) => ({ x: q.x, y: q.y + 0 })),
    vgrad(W, 0xeef0ff),
  );
  face([P(0, 1, 1), P(1, 1, 1), P(1, 1, 0), P(0, 1, 0)], vgrad(0xe3e6fb, 0xbfc4e8));
  face([P(1, 0, 1), P(1, 1, 1), P(1, 1, 0), P(1, 0, 0)], vgrad(0xc9cdee, 0x9ea4d6));
  const pip = (q: { x: number; y: number }, col: number, rx: number, ry: number) =>
    g.ellipse(q.x, q.y, rx, ry).fill(col);
  const r = s * 0.1;
  // Mặt trên: 4 chấm 4 màu và 1 chấm giữa.
  const top = (i: number, j: number) => P(i, j, 1);
  pip(top(0.5, 0.5), NIGHT_INK, r, r * 0.6);
  pip(top(0.22, 0.22), RAINBOW[0]!, r, r * 0.6);
  pip(top(0.78, 0.22), RAINBOW[1]!, r, r * 0.6);
  pip(top(0.78, 0.78), RAINBOW[2]!, r, r * 0.6);
  pip(top(0.22, 0.78), RAINBOW[3]!, r, r * 0.6);
  // Mặt trái: 2 chấm; mặt phải: 3 chấm.
  pip(P(0.28, 1, 0.72), RAINBOW[1]!, r * 0.75, r * 0.95);
  pip(P(0.72, 1, 0.28), RAINBOW[3]!, r * 0.75, r * 0.95);
  pip(P(1, 0.25, 0.75), RAINBOW[0]!, r * 0.7, r * 0.9);
  pip(P(1, 0.5, 0.5), RAINBOW[2]!, r * 0.7, r * 0.9);
  pip(P(1, 0.75, 0.25), RAINBOW[1]!, r * 0.7, r * 0.9);
  // Cạnh sáng trên cùng.
  const t0 = P(0, 1, 1);
  const t1 = P(0, 0, 1);
  const t2 = P(1, 0, 1);
  g.moveTo(t0.x, t0.y).lineTo(t1.x, t1.y).lineTo(t2.x, t2.y);
  g.stroke({ width: Math.max(1, p.lw * 0.5), color: W, alpha: 0.9, join: "round" });
  sparkle(g, s * 0.7, -s * 0.7, s * 0.18);
}

/** Gió Đưa: ba làn gió cuộn, đẩy một lá bài quà bay lên, vệt bay phía sau lá. */
function windGift(g: Graphics, s: number) {
  const p = pen(s);
  windLines(g, -s * 0.1, s * 0.22, s * 0.95, p);
  for (let i = 0; i < 3; i++) {
    g.moveTo(s * (0.05 + i * 0.08), -s * (0.18 + i * 0.1)).lineTo(
      s * (0.28 + i * 0.08),
      -s * (0.36 + i * 0.1),
    );
  }
  g.stroke({ width: p.lw * 0.8, color: GOLD_LIGHT, alpha: 0.6, cap: "round" });
  miniCard(g, s * 0.5, -s * 0.5, s * 1.05, 0.38, p);
  sparkle(g, -s * 0.6, -s * 0.55, s * 0.15);
}

/** Mây Giông: mây tối nặng, quầng sáng sau tia sét, vài vệt mưa. */
function stormCloud(g: Graphics, s: number) {
  const p = pen(s);
  g.circle(0, s * 0.38, s * 0.55).fill(
    rgrad([
      [0, "rgba(255,226,122,0.55)"],
      [1, "rgba(255,226,122,0)"],
    ]),
  );
  for (const x of [-0.5, 0.5]) {
    g.moveTo(x * s, s * 0.25).lineTo(x * s - s * 0.1, s * 0.6);
  }
  g.stroke({ width: p.lw * 0.9, color: 0x9ad7ff, alpha: 0.7, cap: "round" });
  cloud(g, 0, -s * 0.34, s * 0.95, pen(s, W, 0x15122e), 0x7a73bd, 0x2f2a5c);
  bolt(g, s * 0.02, s * 0.36, s * 0.92, p);
}

/** Lốc Xoáy: phễu gió thu nhỏ dần, đường xoắn, hai lá bài bị cuốn quanh. */
function tornado(g: Graphics, s: number) {
  const p = pen(s);
  const rings = 6;
  const pts: number[] = [];
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    const y = -s * 0.72 + t * s * 1.45;
    const rx = s * (0.82 - t * 0.68);
    const x = Math.sin(t * 2.6) * s * 0.12;
    left.push([x - rx, y]);
    right.push([x + rx, y]);
  }
  for (const q of left) pts.push(q[0], q[1]);
  for (const q of right.slice().reverse()) pts.push(q[0], q[1]);
  g.poly(pts);
  done(g, p, vgrad(W, 0xaeb8e6));
  // Đường xoắn ngang thân phễu.
  for (let i = 0; i < rings - 1; i++) {
    const t = (i + 0.5) / (rings - 1);
    const y = -s * 0.72 + t * s * 1.45;
    const rx = s * (0.82 - t * 0.68);
    const x = Math.sin(t * 2.6) * s * 0.12;
    g.moveTo(x - rx * 0.9, y - s * 0.04).quadraticCurveTo(
      x,
      y + s * 0.1,
      x + rx * 0.9,
      y - s * 0.04,
    );
  }
  g.stroke({ width: Math.max(1, p.lw * 0.7), color: 0x6c76b8, alpha: 0.8, cap: "round" });
  // Vành trên cùng.
  g.ellipse(0, -s * 0.72, s * 0.82, s * 0.13);
  done(g, { ...p, lw: p.lw * 0.8 }, vgrad(0xdfe4fa, W));
  miniCard(g, -s * 0.72, s * 0.02, s * 0.7, -0.7, p, RAINBOW[3]);
  miniCard(g, s * 0.62, s * 0.38, s * 0.6, 0.9, p, RAINBOW[2]);
}

/** Nhật Thực: vầng hào quang vàng, đĩa trăng tối che, viền sáng và chấm "nhẫn kim cương". */
function eclipse(g: Graphics, s: number) {
  const p = pen(s);
  g.circle(0, 0, s * 0.98).fill(
    rgrad([
      [0, "rgba(255,241,196,0.9)"],
      [0.6, "rgba(232,200,114,0.55)"],
      [1, "rgba(232,200,114,0)"],
    ]),
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r1 = s * 0.66;
    const r2 = s * (i % 2 ? 0.82 : 0.96);
    g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1).lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
  }
  g.stroke({ width: Math.max(1, p.lw * 0.7), color: GOLD_LIGHT, cap: "round" });
  g.circle(0, 0, s * 0.6);
  done(g, p, vgrad(W, GOLD));
  g.circle(s * 0.06, -s * 0.03, s * 0.56).fill(
    rgrad(
      [
        [0, 0x2a2456],
        [1, NIGHT_INK],
      ],
      0.6,
      0.6,
    ),
  );
  // Viền sáng mảnh phía trái và điểm loá.
  g.moveTo(-s * 0.46, -s * 0.32).arc(
    s * 0.06,
    -s * 0.03,
    s * 0.58,
    Math.PI * 1.2,
    Math.PI * 0.8,
    true,
  );
  g.stroke({ width: Math.max(1, p.lw * 0.5), color: W, alpha: 0.9 });
  sparkle(g, -s * 0.47, -s * 0.34, s * 0.2);
}

export function drawDetailedCardIcon(g: Graphics, kind: CardIconKind, s: number) {
  switch (kind) {
    case "guong":
      return crystalShield(g, s);
    case "muabai":
      return rainCloud(g, s);
    case "xamau":
      return fadingDrop(g, s);
    case "xucxac":
      return cubeDie(g, s);
    case "tangqua":
      return windGift(g, s);
    case "bom":
      return stormCloud(g, s);
    case "traotay":
      return tornado(g, s);
    case "khoamau":
      return eclipse(g, s);
  }
}
