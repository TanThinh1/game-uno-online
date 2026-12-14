/**
 * Trang xem trước bộ hình Hỗn loạn khi phát triển: chạy `pnpm --filter @gamebai/client dev`
 * rồi mở /src/game/chaos-art/preview.html. Không nằm trong bản build.
 * ?scene=cards (mặc định) | meter | burst | storm | mirror, &light=1 để xem mức Nhẹ,
 * &art=0 để xem hình vẽ code (khi chưa có tranh).
 */
import { Application, Container, Text } from "pixi.js";
import { COLORS } from "@gamebai/shared-types";
import {
  createChaosCardSprite,
  setChaosArtStyle,
  type ChaosArtStyle,
  type ChaosCardFace,
} from "./chaosCards";
import { bombShake, chaosMeter, mirrorShield, playEventBurst } from "./chaosEffects";
import {
  CHAOS_ACTION_KINDS,
  CHAOS_WILD_KINDS,
  EVENT_KINDS,
  createEventBadge,
  type EventKind,
} from "./icons";
import { setEffectsPreference } from "./quality";
import { loadChaosArt } from "./artTextures";

const params = new URLSearchParams(location.search);
const scene = params.get("scene") ?? "cards";
if (params.get("light") === "1") setEffectsPreference("light");

const EVENT_NAMES: Record<EventKind, string> = {
  giomua: "Gió Mùa",
  nangam: "Nắng Ấm",
  caycao: "Cây Cao Gió Lớn",
  doigio: "Đổi Gió",
  saobang: "Sao Băng",
  aoanh: "Ảo Ảnh",
  bao12: "Bão Cấp 12",
  troiquang: "Trời Quang",
  cauvongdoi: "Cầu Vồng Đôi",
  giogiat: "Gió Giật",
  hanhan: "Hạn Hán",
  nangmua: "Nắng Mưa",
  tramram: "Trăng Rằm",
  muabongmay: "Mưa Bóng Mây",
  tiengsam: "Tiếng Sấm",
};

function label(text: string, x: number, y: number, size = 14) {
  const t = new Text({
    text,
    style: { fontFamily: "system-ui", fontSize: size, fill: 0xffffff, fontWeight: "700" },
  });
  t.position.set(x, y);
  return t;
}

async function main() {
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: "#07061a",
    antialias: true,
    resolution: Math.min(devicePixelRatio, 2),
    autoDensity: true,
  });
  document.body.appendChild(app.canvas);
  if (params.get("art") !== "0") await loadChaosArt();
  const root = new Container();
  app.stage.addChild(root);
  const W = 84;
  const H = 126;
  const gap = 14;

  if (scene === "cards") {
    let y = 30;
    root.addChild(label("Lá thường trong ván Hỗn loạn", 16, y - 24));
    const old: ChaosCardFace[] = [
      { type: "number", color: "tim", value: 7 },
      { type: "number", color: "cam", value: 0 },
      { type: "action", color: "ngoc", kind: "chan" },
      { type: "action", color: "hong", kind: "daochieu" },
      { type: "action", color: "tim", kind: "rut2" },
      { type: "wild", kind: "doimau" },
      { type: "wild", kind: "doimau4" },
      null as unknown as ChaosCardFace,
    ];
    old.forEach((f, i) => {
      const s = createChaosCardSprite(f ?? null, W, H);
      s.position.set(16 + W / 2 + i * (W + gap), y + H / 2);
      root.addChild(s);
    });
    y += H + 46;
    root.addChild(label("8 lá mới (có màu x 4 màu, không màu)", 16, y - 24));
    CHAOS_ACTION_KINDS.forEach((kind, row) => {
      COLORS.forEach((color, i) => {
        const s = createChaosCardSprite({ type: "action", color, kind }, W, H);
        s.position.set(
          16 + W / 2 + (i + (row % 2) * 4) * (W + gap),
          y + Math.floor(row / 2) * (H + gap) + H / 2,
        );
        root.addChild(s);
      });
    });
    y += 3 * (H + gap) - (H + gap) + 0;
    CHAOS_WILD_KINDS.forEach((kind, i) => {
      const s = createChaosCardSprite({ type: "wild", kind }, W, H);
      s.position.set(16 + W / 2 + (4 + i) * (W + gap), y + H / 2);
      root.addChild(s);
    });
    y += H + 46;
    root.addChild(label("15 biến cố (viền vàng: tức thời, viền xanh: 1 vòng)", 16, y - 24));
    EVENT_KINDS.forEach((k, i) => {
      const b = createEventBadge(k, 30);
      const col = i % 8;
      const row = Math.floor(i / 8);
      b.position.set(16 + 46 + col * 98, y + 34 + row * 96);
      root.addChild(b);
      const t = label(EVENT_NAMES[k], 0, 0, 11);
      t.anchor.set(0.5, 0);
      t.position.set(b.x, b.y + 36);
      root.addChild(t);
    });
  }

  if (scene === "compare") {
    // ?scene=compare&key=decor&values=rich,medium,minimal&labels=A...,B...,C...
    const key = (params.get("key") ?? "decor") as keyof ChaosArtStyle;
    const values = (params.get("values") ?? "rich,medium,minimal").split(",");
    const labels = (params.get("labels") ?? values.join("|")).split("|");
    const hand: (ChaosCardFace | null)[] = [
      { type: "number", color: "tim", value: 7 },
      { type: "action", color: "cam", kind: "guong" },
      { type: "number", color: "ngoc", value: 3 },
      { type: "action", color: "hong", kind: "xucxac" },
      { type: "wild", kind: "bom" },
      { type: "action", color: "ngoc", kind: "chan" },
      { type: "wild", kind: "doimau4" },
    ];
    const big: ChaosCardFace[] = [
      { type: "number", color: "cam", value: 5 },
      { type: "action", color: "tim", kind: "muabai" },
      { type: "wild", kind: "khoamau" },
    ];
    values.forEach((v, row) => {
      setChaosArtStyle({ [key]: v } as Partial<ChaosArtStyle>);
      const y = 40 + row * 250;
      root.addChild(label(labels[row] ?? v, 16, y - 30, 18));
      // Bên trái: lá to; bên phải: tay bài cỡ thật trên điện thoại (63 x 91).
      big.forEach((f, i) => {
        const s = createChaosCardSprite(f, 126, 183);
        s.position.set(16 + 63 + i * 136, y + 92);
        root.addChild(s);
      });
      hand.forEach((f, i) => {
        const s = createChaosCardSprite(f, 63, 91);
        const t = i - (hand.length - 1) / 2;
        s.position.set(640 + t * 40, y + 120 + Math.abs(t) * 4);
        s.rotation = t * 0.07;
        root.addChild(s);
      });
      root.addChild(label("cỡ thật trên điện thoại", 555, y + 185, 12));
    });
  }

  if (scene === "meter") {
    const values = [0, 3, 7, 10, 12];
    values.forEach((v, i) => {
      const m = chaosMeter(v, 56);
      m.position.set(90 + i * 150, 120);
      root.addChild(m, label(`${v}/12`, m.x - 16, 200));
    });
    const live = chaosMeter(0, 80);
    live.position.set(400, 360);
    root.addChild(live);
    let v = 0;
    setInterval(() => live.setValue((v = (v + 2) % 14)), 900);
  }

  if (scene === "burst") {
    const kind = (params.get("event") as EventKind) ?? "bao12";
    const run = () =>
      playEventBurst(app.stage, app.screen.width, app.screen.height, kind, {
        label: EVENT_NAMES[kind],
        caption: "Phạt nhân đôi trong 1 vòng",
      });
    const freeze = params.get("t");
    void run();
    if (!freeze) setInterval(run, 2600);
  }

  if (scene === "storm") {
    [0, 0.5, 1].forEach((v, i) => {
      const c = bombShake(v, 32);
      c.position.set(120 + i * 180, 120);
      root.addChild(c, label(`mức ${v}`, c.x - 22, 180));
    });
    const boom = () => {
      const c = bombShake(0.9, 32);
      c.position.set(400, 300);
      root.addChild(c);
      setTimeout(
        () => void c.explode({ layer: root, target: { x: 400, y: 470 }, cards: 10, shake: root }),
        900,
      );
    };
    boom();
    setInterval(boom, 3200);
  }

  if (scene === "mirror") {
    const run = () =>
      mirrorShield(root, { x: 200, y: 300 }, { x: 560, y: 300 }, { count: 6, size: 36 });
    void run();
    setInterval(run, 1800);
  }

  const bar = document.getElementById("bar")!;
  for (const s of ["cards", "meter", "burst", "storm", "mirror"]) {
    const b = document.createElement("button");
    b.textContent = s;
    b.onclick = () => {
      params.set("scene", s);
      location.search = params.toString();
    };
    bar.appendChild(b);
  }
}

void main();
