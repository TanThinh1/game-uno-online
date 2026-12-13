import { Container, Graphics, Text } from "pixi.js";
import { COLOR_META, COLORS, type Card } from "@gamebai/shared-types";
import { cardGlyph, hexToNumber } from "./cards";

const WHITE = 0xffffff;
const INK = 0x1b1640;
const WILD_BASE = 0x221c3d;
const BACK_BASE = 0x2a2160;

/** Hình ký hiệu màu cho người mù màu (tròn, tam giác, vuông, thoi). */
function drawSymbol(g: Graphics, symbol: string, x: number, y: number, s: number, color: number) {
  if (symbol === "circle") g.circle(x, y, s);
  else if (symbol === "triangle") g.poly([x, y - s, x + s, y + s * 0.8, x - s, y + s * 0.8]);
  else if (symbol === "square") g.rect(x - s * 0.85, y - s * 0.85, s * 1.7, s * 1.7);
  else g.poly([x, y - s, x + s, y, x, y + s, x - s, y]);
  g.fill(color);
}

/**
 * Vẽ một lá bài (mặt trước, hoặc mặt sau khi card là null). Gốc toạ độ ở tâm lá
 * để xoay và phóng to quanh tâm.
 */
export function createCardSprite(card: Card | null, w: number, h: number): Container {
  const c = new Container();
  const r = Math.round(w * 0.12);
  const g = new Graphics();
  c.addChild(g);

  if (!card) {
    g.roundRect(0, 0, w, h, r).fill(BACK_BASE).stroke({ width: 2, color: WHITE });
    g.roundRect(5, 5, w - 10, h - 10, r * 0.7).stroke({ width: 1.5, color: 0x6c5ce7, alpha: 0.7 });
    COLORS.forEach((col, i) => {
      const angle = (i / 4) * Math.PI * 2 - Math.PI / 4;
      g.circle(w / 2 + Math.cos(angle) * w * 0.17, h / 2 + Math.sin(angle) * w * 0.17, w * 0.12);
      g.fill(hexToNumber(COLOR_META[col].hex));
    });
    c.pivot.set(w / 2, h / 2);
    return c;
  }

  const glyph = cardGlyph(card);
  if (card.type === "wild") {
    g.roundRect(0, 0, w, h, r).fill(WILD_BASE).stroke({ width: 2, color: WHITE });
    const R = w * 0.34;
    COLORS.forEach((col, i) => {
      const start = -Math.PI / 2 + (i * Math.PI) / 2;
      g.moveTo(w / 2, h / 2)
        .arc(w / 2, h / 2, R, start, start + Math.PI / 2)
        .closePath()
        .fill(hexToNumber(COLOR_META[col].hex));
    });
    g.circle(w / 2, h / 2, R).stroke({ width: 2, color: WHITE });
  } else {
    const color = hexToNumber(COLOR_META[card.color].hex);
    g.roundRect(0, 0, w, h, r).fill(color).stroke({ width: 2, color: WHITE });
    g.ellipse(w / 2, h / 2, w * 0.36, h * 0.33).fill(WHITE);
    drawSymbol(g, COLOR_META[card.color].symbol, w - w * 0.17, w * 0.17, w * 0.07, WHITE);
  }

  const big = new Text({
    text: glyph,
    style: {
      fontFamily: "system-ui, sans-serif",
      fontWeight: "800",
      fontSize: Math.round(h * (glyph.length > 1 ? 0.27 : 0.34)),
      fill: card.type === "wild" ? WHITE : hexToNumber(COLOR_META[card.color].hex),
      stroke: card.type === "wild" ? { color: INK, width: 4 } : undefined,
    },
  });
  big.anchor.set(0.5);
  big.position.set(w / 2, h / 2);
  c.addChild(big);

  const corner = new Text({
    text: glyph,
    style: {
      fontFamily: "system-ui, sans-serif",
      fontWeight: "800",
      fontSize: Math.round(w * 0.2),
      fill: WHITE,
    },
  });
  corner.position.set(w * 0.08, w * 0.04);
  c.addChild(corner);

  c.pivot.set(w / 2, h / 2);
  return c;
}
