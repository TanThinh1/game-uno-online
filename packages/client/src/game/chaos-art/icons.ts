/**
 * Biểu tượng nét đậm cho 8 lá mới và 15 biến cố của chế độ Hỗn loạn
 * (phỏng vấn hình ảnh, câu 5: biểu tượng đơn giản, không in tên).
 * Mọi hình vẽ quanh gốc (0, 0) và vừa trong ô vuông cạnh 2 * s.
 */
import { Container, Graphics } from "pixi.js";
import { drawDetailedCardIcon } from "./cardIcons";
import { BOLT, GOLD, GOLD_LIGHT, NIGHT_INK, RAINBOW } from "./palette";
import {
  W,
  arc,
  arrowArc,
  bolt,
  cloud,
  done,
  drop,
  miniCard,
  pen,
  rainbowArcs,
  rgrad,
  sparkle,
  star4,
  star5,
  sun,
  vgrad,
  windLines,
} from "./prims";

export { star4 };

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

/** Vẽ biểu tượng của một lá mới vào Graphics, quanh (0,0), bán kính s. */
export function drawCardIcon(g: Graphics, kind: ChaosCardKind, s: number) {
  drawDetailedCardIcon(g, kind, s);
}

/** Vẽ biểu tượng một biến cố quanh (0,0), bán kính s. */
export function drawEventIcon(g: Graphics, kind: EventKind, s: number) {
  const p = pen(s);
  switch (kind) {
    case "giomua": {
      // Gió Mùa: cả bàn chuyền tay theo chiều chơi, vòng mũi tên ôm làn gió.
      arrowArc(g, 0, 0, s * 0.78, -Math.PI * 0.95, Math.PI * 0.4, p);
      windLines(g, s * 0.05, s * 0.02, s * 0.55, p);
      sparkle(g, s * 0.62, -s * 0.62, s * 0.16);
      break;
    }
    case "nangam": // Nắng Ấm: người nhiều bài nhất bỏ 5 lá.
      sun(g, 0, 0, s * 0.46, p);
      break;
    case "caycao": {
      // Cây Cao Gió Lớn: người ít bài nhất rút 2; cây nghiêng trong gió.
      g.roundRect(-s * 0.1, s * 0.05, s * 0.2, s * 0.82, s * 0.06);
      done(g, p, vgrad(0xb07a52, 0x6e4528));
      const crown = [0, -s * 0.92, s * 0.6, s * 0.2, -s * 0.6, s * 0.2];
      g.poly(crown);
      done(g, p, vgrad(0x8ff0c4, 0x14a38b));
      g.moveTo(-s * 0.18, -s * 0.5).lineTo(-s * 0.36, -s * 0.05);
      g.stroke({ width: p.lw * 0.8, color: W, alpha: 0.7, cap: "round" });
      g.roundRect(-s * 0.7, s * 0.78, s * 1.4, s * 0.14, s * 0.07);
      done(g, { ...p, lw: p.lw * 0.7 }, vgrad(0x5fd3a0, 0x14a38b));
      windLines(g, s * 0.42, -s * 0.48, s * 0.4, p);
      break;
    }
    case "doigio": {
      // Đổi Gió: đảo chiều chơi, màu quay ngẫu nhiên; chong chóng 4 màu giữa hai mũi tên.
      arrowArc(g, 0, 0, s * 0.78, Math.PI * 1.05, Math.PI * 1.9, p);
      arrowArc(g, 0, 0, s * 0.78, Math.PI * 0.05, Math.PI * 0.9, p);
      RAINBOW.forEach((col, i) => {
        const a = (i * Math.PI) / 2;
        g.moveTo(0, 0)
          .lineTo(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42)
          .lineTo(Math.cos(a + 0.9) * s * 0.26, Math.sin(a + 0.9) * s * 0.26)
          .closePath();
        done(g, { ...p, lw: p.lw * 0.7 }, col);
      });
      g.circle(0, 0, s * 0.08);
      done(g, { ...p, lw: p.lw * 0.6 }, GOLD_LIGHT);
      break;
    }
    case "saobang": {
      // Sao Băng: mỗi người lật 1 lá; đuôi sao 4 màu.
      RAINBOW.forEach((col, i) => {
        g.moveTo(-s * 0.95 + i * s * 0.1, s * 0.62 - i * s * 0.2).lineTo(s * 0.1, -s * 0.12);
        g.stroke({ width: p.lw * (1.6 - i * 0.25), color: col, alpha: 0.85, cap: "round" });
      });
      star5(g, s * 0.3, -s * 0.32, s * 0.55, p);
      sparkle(g, -s * 0.55, -s * 0.6, s * 0.14);
      break;
    }
    case "aoanh": {
      // Ảo Ảnh: hai người đổi tay; hai lá đối xứng và mũi tên đổi chỗ.
      miniCard(g, -s * 0.38, s * 0.12, s * 1.6, -0.25, p, 0xbfe6ff);
      miniCard(g, s * 0.38, s * 0.12, s * 1.6, 0.25, p);
      arrowArc(g, 0, s * 0.1, s * 0.7, Math.PI * 1.2, Math.PI * 1.8, p);
      break;
    }
    case "bao12": {
      // Bão Cấp 12: nhân đôi phạt; mắt bão xoắn ba vòng.
      g.circle(0, 0, s * 0.95).fill(
        rgrad([
          [0, "rgba(255,226,122,0.35)"],
          [1, "rgba(255,226,122,0)"],
        ]),
      );
      for (let i = 0; i < 3; i++) {
        const r = s * (0.85 - i * 0.24);
        const st = i * 1.9;
        arc(g, 0, 0, r, st, st + Math.PI * 1.3);
        g.stroke({ width: p.lw * 2.8, color: p.line, cap: "round" });
        arc(g, 0, 0, r, st, st + Math.PI * 1.3);
        g.stroke({ width: p.lw * 1.3, color: i === 1 ? BOLT : W, cap: "round" });
      }
      g.circle(0, 0, s * 0.15);
      done(g, p, vgrad(0xfff6c8, 0xf2a33a));
      break;
    }
    case "troiquang": {
      // Trời Quang: chỉ lá số; mây tan, mặt trời ló.
      sun(g, s * 0.28, -s * 0.28, s * 0.34, p);
      cloud(g, -s * 0.22, s * 0.32, s * 0.62, p);
      break;
    }
    case "cauvongdoi":
      rainbowArcs(g, 0, s * 0.5, s * 0.95, s * 0.12);
      rainbowArcs(g, 0, s * 0.5, s * 0.42, s * 0.075, 0.9);
      cloud(g, -s * 0.72, s * 0.5, s * 0.32, p);
      cloud(g, s * 0.72, s * 0.5, s * 0.32, p);
      break;
    case "giogiat": {
      // Gió Giật: mỗi lượt 7 giây; đồng hồ bấm giờ và vệt gió.
      g.roundRect(s * 0.05, -s * 0.86, s * 0.2, s * 0.16, s * 0.04);
      done(g, { ...p, lw: p.lw * 0.7 }, GOLD_LIGHT);
      g.circle(s * 0.15, s * 0.06, s * 0.66);
      done(g, p, vgrad(W, 0xd6dcf5));
      g.circle(s * 0.15, s * 0.06, s * 0.5).stroke({
        width: Math.max(1, p.lw * 0.5),
        color: 0x9aa3d6,
      });
      arc(g, s * 0.15, s * 0.06, s * 0.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (7 / 15));
      g.lineTo(s * 0.15, s * 0.06).closePath();
      g.fill({ color: RAINBOW[3]!, alpha: 0.85 });
      g.moveTo(s * 0.15, s * 0.06).lineTo(s * 0.15, -s * 0.36);
      g.stroke({ width: p.lw * 1.2, color: NIGHT_INK, cap: "round" });
      for (const [y, l] of [
        [-0.3, 0.35],
        [0.05, 0.42],
        [0.4, 0.32],
      ] as const) {
        g.moveTo(-s * 0.98, y * s).lineTo(-s * (0.98 - l), y * s);
      }
      g.stroke({ width: p.lw * 2.6, color: p.line, cap: "round" });
      for (const [y, l] of [
        [-0.3, 0.35],
        [0.05, 0.42],
        [0.4, 0.32],
      ] as const) {
        g.moveTo(-s * 0.98, y * s).lineTo(-s * (0.98 - l), y * s);
      }
      g.stroke({ width: p.lw * 1.2, color: W, cap: "round" });
      break;
    }
    case "hanhan": {
      // Hạn Hán: cấm rút; nắng gắt trên đất nứt.
      sun(g, 0, -s * 0.36, s * 0.3, p);
      g.roundRect(-s * 0.88, s * 0.3, s * 1.76, s * 0.5, s * 0.12);
      done(g, p, vgrad(0xe8b47a, 0xa8673a));
      g.moveTo(-s * 0.52, s * 0.3)
        .lineTo(-s * 0.36, s * 0.48)
        .lineTo(-s * 0.48, s * 0.62)
        .lineTo(-s * 0.4, s * 0.8);
      g.moveTo(s * 0.18, s * 0.3)
        .lineTo(s * 0.3, s * 0.5)
        .lineTo(s * 0.14, s * 0.64);
      g.moveTo(s * 0.3, s * 0.5).lineTo(s * 0.55, s * 0.6);
      g.stroke({ width: p.lw * 0.9, color: 0x4a2a16, cap: "round", join: "round" });
      break;
    }
    case "nangmua": {
      // Nắng Mưa: màu may và màu xui; nắng bên trái, mây mưa bên phải.
      sun(g, -s * 0.32, -s * 0.3, s * 0.3, p);
      cloud(g, s * 0.2, s * 0.12, s * 0.62, p);
      drop(g, s * 0.02, s * 0.74, s * 0.16, p);
      drop(g, s * 0.42, s * 0.74, s * 0.16, p);
      break;
    }
    case "tramram": {
      // Trăng Rằm: bài lật ngửa; trăng tròn có hố, quầng sáng.
      g.circle(0, 0, s * 0.98).fill(
        rgrad([
          [0, "rgba(255,241,196,0.5)"],
          [1, "rgba(255,241,196,0)"],
        ]),
      );
      g.circle(0, 0, s * 0.72);
      done(
        g,
        p,
        rgrad(
          [
            [0, W],
            [0.7, GOLD_LIGHT],
            [1, 0xd8b45e],
          ],
          0.38,
          0.35,
        ),
      );
      for (const [x, y, r] of [
        [-0.26, -0.18, 0.16],
        [0.24, 0.24, 0.12],
        [0.3, -0.3, 0.08],
        [-0.18, 0.36, 0.07],
      ] as const) {
        g.circle(x * s, y * s, r * s).fill({ color: GOLD, alpha: 0.55 });
        g.circle(x * s - r * s * 0.25, y * s - r * s * 0.25, r * s * 0.55).fill({
          color: W,
          alpha: 0.35,
        });
      }
      break;
    }
    case "muabongmay": {
      // Mưa Bóng Mây: đánh chặn mở; mưa nhanh bất chợt dưới nắng.
      sun(g, s * 0.36, -s * 0.42, s * 0.26, p);
      cloud(g, -s * 0.12, -s * 0.06, s * 0.62, p);
      for (let i = 0; i < 4; i++) {
        g.moveTo(-s * 0.52 + i * s * 0.26, s * 0.36).lineTo(-s * 0.64 + i * s * 0.26, s * 0.82);
      }
      g.stroke({ width: p.lw * 2.4, color: p.line, cap: "round" });
      for (let i = 0; i < 4; i++) {
        g.moveTo(-s * 0.52 + i * s * 0.26, s * 0.36).lineTo(-s * 0.64 + i * s * 0.26, s * 0.82);
      }
      g.stroke({ width: p.lw * 1.1, color: 0xbfe6ff, cap: "round" });
      break;
    }
    case "tiengsam": {
      // Tiếng Sấm: hô to; tia sét giữa sóng âm hai bên.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const r = s * (0.5 + i * 0.2);
          const a0 = side < 0 ? Math.PI * 0.78 : -Math.PI * 0.22;
          arc(g, 0, 0, r, a0, a0 + Math.PI * 0.44);
          g.stroke({ width: p.lw * 1.1, color: W, cap: "round", alpha: 0.95 - i * 0.28 });
        }
      }
      bolt(g, 0, 0, s * 1.15, p);
      break;
    }
  }
}

/** Biểu tượng biến cố có nền tròn, dùng cho dải luật tạm và thẻ biến cố. */
export function createEventBadge(kind: EventKind, radius: number): Container {
  const c = new Container();
  const bg = new Graphics();
  const ring = INSTANT_EVENTS.has(kind) ? GOLD : 0x9ad7ff;
  const lw = Math.max(1.5, radius * 0.08);
  bg.circle(0, 0, radius).fill(
    rgrad(
      [
        [0, 0x2e2575],
        [1, 0x0d0a2a],
      ],
      0.4,
      0.3,
    ),
  );
  bg.circle(0, 0, radius).stroke({ width: lw, color: ring });
  bg.circle(0, 0, radius - lw * 1.6).stroke({
    width: Math.max(1, lw * 0.35),
    color: ring,
    alpha: 0.5,
  });
  // 8 chấm sao trên vành trong.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    star4(bg, Math.cos(a) * (radius - lw * 1.6), Math.sin(a) * (radius - lw * 1.6), lw * 0.9, ring);
  }
  const icon = new Graphics();
  drawEventIcon(icon, kind, radius * 0.6);
  c.addChild(bg, icon);
  c.label = `chaos-event-${kind}`;
  return c;
}

/** Đám mây giông (không có sét) cho Mây Giông lơ lửng cạnh ảnh người giữ. */
export function drawStormCloud(g: Graphics, s: number) {
  cloud(g, 0, 0, s, pen(s, W, 0x15122e), 0x7a73bd, 0x2f2a5c);
}

/** Tia sét đơn, dùng khi Mây Giông lóe chớp. */
export function drawBolt(g: Graphics, s: number) {
  bolt(g, 0, 0, s, pen(s));
}

/** Khiên pha lê lục giác của Phản Quang. */
export function drawShield(g: Graphics, s: number) {
  drawCardIcon(g, "guong", s);
}
