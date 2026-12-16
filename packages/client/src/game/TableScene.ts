import {
  Container,
  Graphics,
  Sprite,
  Text,
  type Application,
  type TextStyleOptions,
} from "pixi.js";
import type { GameEvent, LegalAction } from "@gamebai/core";
import type { LobbyInfo, SeatSnapshot } from "@gamebai/server/protocol";
import { COLOR_META } from "@gamebai/shared-types";
import { colorName as colorLabel, lastCardCall, t } from "./i18n";
import type { createCardSprite } from "./cardSprite";
import {
  FpsWatch,
  bombShake,
  chaosMeter,
  createChaosCardSprite,
  loadChaosArt,
  mirrorShield,
  playEventBurst,
} from "./chaos-art";
import { chaosEventHelp, chaosEventName } from "./i18n";
import { hexToNumber } from "./cards";
import { TURN_LIFT, tableMetrics, type TableMetrics } from "./layout";
import { getFx, loadFx } from "./fx";

export interface SceneCallbacks {
  /** Người chơi chạm lần hai vào lá đang chọn: muốn đánh lá này. */
  onPlayCard(cardId: number): void;
  /** Chạm giữ một lá trên tay (xem mô tả lá Hỗn loạn). */
  onLongPressCard?(cardId: number): void;
  /** Chạm vào bộ rút giữa bàn (khi đang được rút). */
  onDraw?(): void;
}

const LONG_PRESS_MS = 500;

interface Point {
  x: number;
  y: number;
}

interface Tween {
  obj: Container;
  from: Point & { rotation: number; scale: number; alpha: number };
  to: Point & { rotation: number; scale: number; alpha: number };
  delay: number;
  duration: number;
  elapsed: number;
  onDone?: () => void;
}

const BG = 0x1b1640;
const FELT = 0x251d57;
const TEXT_STYLE: TextStyleOptions = {
  fontFamily: "system-ui, sans-serif",
  fill: 0xf5f3ff,
  fontSize: 13,
  // Quầng tối để chữ đọc rõ trên nền tranh sáng (mây, cầu vồng).
  dropShadow: { color: 0x0b0820, alpha: 0.95, blur: 4, distance: 0, angle: 0 },
};

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/**
 * Bàn chơi vẽ bằng PixiJS. Lớp này không giữ luật: chỉ vẽ góc nhìn server gửi
 * và chạy hoạt ảnh cho các sự kiện công khai (đánh, rút, hô, bắt lỗi).
 */
export class TableScene {
  private readonly table = new Container();
  private readonly fx = new Container();
  private readonly timerRing = new Graphics();
  /** Sao chổi chỉ về người đang có lượt (bay từ người vừa đánh tới người kế). */
  private readonly pointer = new Container();
  private comet: Sprite | null = null;
  private cometTurn = "";
  private cometAge = 0;

  private snap: SeatSnapshot | null = null;
  private lobby: LobbyInfo | null = null;
  private skew = 0;
  private selected: number | null = null;
  private m: TableMetrics;
  private seatPos = new Map<number, Point>();
  private handPos = new Map<number, Point & { rotation: number }>();
  private pilePos: Point = { x: 0, y: 0 };
  private discardPos: Point = { x: 0, y: 0 };
  private tweens: Tween[] = [];
  /** Vật nhấp nháy theo nhịp (viền lá đánh được, quầng bộ rút): tạo lại mỗi lần vẽ. */
  private pulses: { obj: Container; base: number; amp: number; bob?: number; y?: number }[] = [];
  private clock = 0;

  constructor(
    private readonly app: Application,
    private readonly cb: SceneCallbacks,
  ) {
    this.m = tableMetrics(app.screen.width, app.screen.height);
    app.stage.addChild(this.table, this.pointer, this.timerRing, this.fx);
    void loadFx().then(() => {
      if (!this.destroyed) this.render();
    });
    app.ticker.add(this.onTick);
    app.renderer.on("resize", this.onResize);
  }

  private destroyed = false;
  private readonly fps = new FpsWatch();
  private artRequested = false;
  private bigUntil = 0;
  private readonly onTick = (t: { deltaMS: number }) => {
    if (this.snap?.view.chaos) this.fps.sample(t.deltaMS);
    this.tick(t.deltaMS);
  };

  /**
   * Mọi ván đều dùng bộ lá tranh vẽ kỳ ảo (người dùng duyệt 15/12: bàn thường cùng kiểu với Hỗn loạn).
   * Tranh chưa tải xong thì lá hiện bằng hình vẽ code rồi tự đổi.
   */
  private cardSprite(card: Parameters<typeof createCardSprite>[0], w: number, h: number) {
    return createChaosCardSprite(card, w, h);
  }
  private readonly onResize = () => this.render();

  setState(snap: SeatSnapshot | null, lobby: LobbyInfo | null, skew: number) {
    if (snap?.view.seat !== this.snap?.view.seat) this.selected = null;
    this.snap = snap;
    if (snap && !this.artRequested) {
      this.artRequested = true;
      void loadChaosArt().catch((e: unknown) => console.warn("Không tải được tranh lá bài", e));
    }
    this.lobby = lobby;
    this.skew = skew;
    if (this.selected !== null && !snap?.view.hand.some((c) => c.id === this.selected)) {
      this.selected = null;
    }
    this.render();
  }

  /** Lá đánh được ngay bây giờ (đến lượt hoặc đánh chặn). */
  private playable(): Map<number, LegalAction> {
    const out = new Map<number, LegalAction>();
    for (const a of this.snap?.legal ?? []) {
      if (a.type === "play" || a.type === "jumpIn") out.set(a.cardId, a);
    }
    return out;
  }

  private render() {
    this.m = tableMetrics(
      this.app.screen.width,
      this.app.screen.height,
      this.snap?.view.hand.length ?? 0,
    );
    for (const child of this.table.removeChildren()) child.destroy({ children: true });
    this.pulses = [];
    this.seatPos.clear();
    this.handPos.clear();
    const { width: W, height: H } = this.m;

    this.renderBackground(W, H);
    if (!this.snap) return;

    this.renderOpponents();
    const view = this.snap.view;
    if (this.isMyTurn()) {
      // Tới lượt mình: bàn và đối thủ tối đi, đống bài giữa và tay bài vẫn sáng (rọi đèn).
      this.table.addChild(new Graphics().rect(0, 0, W, H).fill({ color: 0x05030f, alpha: 0.34 }));
    }
    this.renderCenter();
    if (view.phase === "playing") this.renderHandLight();
    this.renderHand();
  }

  private isMyTurn() {
    const v = this.snap?.view;
    return !!v && v.phase === "playing" && v.current === v.seat;
  }

  /** Người kế tiếp theo chiều chơi (bỏ qua người đã bị loại trong Hỗn loạn). */
  private nextSeat() {
    const v = this.snap!.view;
    const n = v.players.length;
    let next = v.current;
    for (let i = 0; i < n; i++) {
      next = (((next + v.direction) % n) + n) % n;
      if (!v.chaos?.eliminated.includes(next)) break;
    }
    return next;
  }

  /**
   * Quầng vàng sau tay bài: sáng rõ và nhịp khi tới lượt mình, sáng nhẹ khi người ngay trước
   * đang đánh (sắp tới lượt mình).
   */
  private renderHandLight() {
    const view = this.snap!.view;
    const mine = this.isMyTurn();
    const soon = !mine && this.nextSeat() === view.seat;
    if (!mine && !soon) return;
    const { width: W, cardW, cardH, handY, rowGap, handRows } = this.m;
    const light = new Container();
    const g = new Graphics();
    const cy = handY - rowGap / 2;
    const perRow = handRows === 2 ? Math.ceil(view.hand.length / 2) : view.hand.length;
    const span = Math.min(W - cardW - 16, Math.max(0, perRow - 1) * cardW * 0.66) + cardW;
    const rx = Math.min(W * 0.62, span / 2 + cardW * 1.1);
    const ry = cardH * 0.9 + rowGap / 2;
    for (let i = 0; i < 5; i++) {
      const k = 1 - i * 0.16;
      g.ellipse(W / 2, cy, rx * k, ry * k).fill({ color: 0xffd166, alpha: 0.09 });
    }
    light.addChild(g);
    if (mine) {
      // Viền vàng sáng vắt ngang phía trên tay bài.
      const top = cy - ry * 0.98;
      const line = new Graphics()
        .moveTo(W / 2 - rx * 0.9, top + 10)
        .quadraticCurveTo(W / 2, top - 6, W / 2 + rx * 0.9, top + 10)
        .stroke({ width: 3, color: 0xffe8a8, alpha: 0.9 });
      line
        .moveTo(W / 2 - rx * 0.9, top + 10)
        .quadraticCurveTo(W / 2, top - 6, W / 2 + rx * 0.9, top + 10)
        .stroke({ width: 9, color: 0xffd166, alpha: 0.25 });
      light.addChild(line);
    }
    this.table.addChild(light);
    if (mine) this.pulses.push({ obj: light, base: 0.85, amp: 0.15 });
    else light.alpha = 0.45;
  }

  private name(seat: number) {
    return this.lobby?.players[seat]?.name ?? t("seat", { n: seat + 1 });
  }

  /** Đối thủ xếp theo vòng cung phía trên, theo thứ tự ghế sau mình. */
  /**
   * Nền tranh vẽ (bầu trời đêm cầu vồng, sân khấu mây viền vàng): phủ kín màn, dời cho tâm sân khấu
   * trùng đống bài giữa bàn. Chưa tải xong thì vẽ nền màu như cũ.
   */
  private renderBackground(W: number, H: number) {
    const tex = getFx(W / H < 1 ? "ban-doc" : "ban-ngang");
    if (!tex) {
      const bg = new Graphics().rect(0, 0, W, H).fill(BG);
      bg.ellipse(W / 2, this.m.centerY, W * 0.48, this.m.cardH * 1.25).fill(FELT);
      this.table.addChild(bg);
      return;
    }
    // Tâm sân khấu trong tranh, theo tỉ lệ chiều cao tranh.
    const stage = W / H < 1 ? 0.53 : 0.52;
    const s = Math.max(W / tex.width, H / tex.height) * 1.04;
    const iw = tex.width * s;
    const ih = tex.height * s;
    const sp = new Sprite(tex);
    sp.width = iw;
    sp.height = ih;
    sp.x = (W - iw) / 2;
    sp.y = Math.min(0, Math.max(H - ih, this.m.centerY - stage * ih));
    this.table.addChild(sp);
    // Phủ tối nhẹ để lá bài và chữ nổi trên nền.
    this.table.addChild(new Graphics().rect(0, 0, W, H).fill({ color: 0x0b0820, alpha: 0.22 }));
  }

  private renderOpponents() {
    const view = this.snap!.view;
    const n = view.players.length;
    const others = Array.from({ length: n - 1 }, (_, i) => (view.seat + 1 + i) % n);
    const { width: W, cardH, centerY, ui } = this.m;
    const bottom = centerY - cardH / 2 - 56 * ui;
    const top = 58 + 20 * (ui - 1);
    const rx = W / 2 - 46 * ui;
    const ry = Math.max(30, bottom - top);
    const spread = others.length > 1 ? 0.3 : 0;
    others.forEach((seat, i) => {
      const t = others.length === 1 ? 0.5 : i / (others.length - 1);
      const angle = Math.PI + spread + t * (Math.PI - 2 * spread);
      const x = W / 2 + Math.cos(angle) * rx;
      const y = bottom + Math.sin(angle) * ry;
      this.seatPos.set(seat, { x, y });
      this.renderSeat(seat, x, y);
    });
    this.seatPos.set(view.seat, { x: W / 2, y: this.m.handY });
  }

  private renderSeat(seat: number, x: number, y: number) {
    const view = this.snap!.view;
    const player = this.lobby?.players[seat];
    const count = view.players[seat]?.handCount ?? 0;
    const c = new Container();
    c.position.set(x, y);
    c.scale.set(this.m.ui);
    if (player && !player.connected && !player.bot) c.alpha = 0.5;
    const chaos = view.chaos;
    const ghost = chaos?.eliminated.includes(seat) ?? false;
    if (ghost) c.alpha = 0.45;

    const playing = view.phase === "playing";
    const active = playing && view.current === seat;
    // Tới lượt mình: người khác mờ đi để mắt dồn vào tay bài. Người đang đánh to hơn, có hào quang.
    if (playing && view.current === view.seat && !ghost) c.alpha = Math.min(c.alpha, 0.5);
    const R = active ? 35 : 26;
    if (active) {
      const halo = getFx("hao-quang");
      if (halo) {
        const s = new Sprite(halo);
        s.anchor.set(0.5);
        s.width = s.height = R * 3.4;
        c.addChild(s);
      } else {
        c.addChild(new Graphics().circle(0, 0, R + 8).fill({ color: 0xffd166, alpha: 0.25 }));
      }
    }
    const g = new Graphics();
    g.circle(0, 0, R)
      .fill(player?.bot ? 0x3d3470 : 0x4b3fa3)
      .stroke({ width: active ? 3 : 2, color: active ? 0xffd166 : 0xffffff });
    c.addChild(g);

    const initial = new Text({
      text: (this.name(seat).replace(/^(Máy|Bot)\s+/, "")[0] ?? "?").toUpperCase(),
      style: { ...TEXT_STYLE, fontSize: active ? 26 : 20, fontWeight: "700" },
    });
    initial.anchor.set(0.5);
    c.addChild(initial);

    // Người đang đánh có vòng giờ bán kính 41: đẩy số lá ra ngoài vòng để không bị che.
    const bx = active ? 40 : R * 0.85;
    const by = active ? -38 : -R * 0.77;
    const badge = new Graphics()
      .circle(bx, by, 12)
      .fill(count === 1 ? 0xb3184f : 0x111111)
      .stroke({ width: 1.5, color: 0xffffff, alpha: 0.8 });
    c.addChild(badge);
    const countText = new Text({
      text: String(count),
      style: { ...TEXT_STYLE, fontSize: 12, fontWeight: "700" },
    });
    countText.anchor.set(0.5);
    countText.position.set(bx, by);
    c.addChild(countText);

    const tags: string[] = [];
    if (ghost) tags.push(t("ghostTag"));
    else if (player?.autoplay) tags.push(t("botPlaying"));
    else if (player && !player.connected) tags.push(t("disconnected"));
    const label = new Text({
      text: this.name(seat) + (tags.length ? `\n${tags.join(" · ")}` : ""),
      style: {
        ...TEXT_STYLE,
        fontSize: active ? 14 : 12,
        fontWeight: active ? "800" : "400",
        fill: active ? 0xffd166 : 0xf5f3ff,
        align: "center",
        dropShadow: { color: 0x000000, alpha: 0.8, blur: 3, distance: 0 },
      },
    });
    label.anchor.set(0.5, 0);
    label.position.set(0, R + 5);
    c.addChild(label);

    if (chaos?.bomb?.holder === seat) {
      // Mây Giông lơ lửng cạnh người đang giữ; to hơn khi đã gộp nhiều đám.
      const cloud = bombShake(Math.min(1, chaos.bomb.power / 15), 20);
      cloud.position.set(-30, -30);
      c.addChild(cloud);
    }

    const w = view.lastCardWindow;
    if (count === 1 && w?.seat === seat && w.called) {
      const tag = new Text({
        text: lastCardCall(),
        style: { ...TEXT_STYLE, fontSize: 11, fontWeight: "700", fill: 0xffd166 },
      });
      tag.anchor.set(0.5);
      tag.position.set(0, -40);
      c.addChild(tag);
    }
    this.table.addChild(c);
  }

  private renderCenter() {
    const view = this.snap!.view;
    const { width: W, cardW, cardH, centerY } = this.m;
    this.pilePos = { x: W / 2 - cardW * 0.75, y: centerY };
    this.discardPos = { x: W / 2 + cardW * 0.75, y: centerY };

    // Bộ rút: vài lá úp chồng lên nhau.
    const canDraw = (this.snap!.legal ?? []).some((a) => a.type === "draw");
    // Không có lá nào đánh được: bộ rút sáng nhịp, có mũi tên và chữ "Chạm để rút" (câu 4).
    const drawHint = canDraw && this.isMyTurn() && this.playable().size === 0;
    if (drawHint) {
      const glow = new Graphics();
      for (let i = 0; i < 3; i++) {
        const pad = 6 + i * 6;
        glow
          .roundRect(
            this.pilePos.x - cardW / 2 - pad,
            this.pilePos.y - cardH / 2 - pad,
            cardW + pad * 2,
            cardH + pad * 2,
            cardW * 0.16 + pad,
          )
          .stroke({ width: 5, color: 0xffd166, alpha: 0.55 - i * 0.16 });
      }
      this.table.addChild(glow);
      this.pulses.push({ obj: glow, base: 0.7, amp: 0.3 });
    }
    const layers = Math.max(1, Math.min(3, Math.ceil(view.drawPileCount / 20)));
    for (let i = 0; i < layers; i++) {
      const back = this.cardSprite(null, cardW, cardH);
      back.position.set(this.pilePos.x - i * 2, this.pilePos.y - i * 2);
      if (canDraw) {
        back.eventMode = "static";
        back.cursor = "pointer";
        back.on("pointertap", () => this.cb.onDraw?.());
      }
      this.table.addChild(back);
    }
    if (drawHint) {
      const ui = this.m.ui;
      const arrow = new Container();
      const a = new Graphics()
        .poly([-14, -10, 14, -10, 0, 8])
        .fill(0xffd166)
        .stroke({ width: 2.5, color: 0x2a1a00, join: "round" });
      a.rect(-5, -26, 10, 17).fill(0xffd166).stroke({ width: 2.5, color: 0x2a1a00 });
      const label = new Text({
        text: t("tapToDraw"),
        style: {
          ...TEXT_STYLE,
          fontSize: Math.round(15 * ui),
          fontWeight: "900",
          fill: 0xffd166,
          stroke: { color: 0x2a1a00, width: 4, join: "round" },
        },
      });
      label.anchor.set(0.5, 1);
      label.position.set(0, -30);
      arrow.addChild(a, label);
      arrow.scale.set(ui);
      const ay = this.pilePos.y - cardH / 2 - 10 * ui;
      arrow.position.set(this.pilePos.x, ay);
      this.table.addChild(arrow);
      this.pulses.push({ obj: arrow, base: 1, amp: 0, bob: 6 * ui, y: ay });
    }
    const pileLabel = new Text({
      text: t("drawPile", { n: view.drawPileCount }),
      style: { ...TEXT_STYLE, fontSize: Math.round(12 * this.m.ui), fill: 0xe8e4ff },
    });
    pileLabel.anchor.set(0.5, 0);
    pileLabel.position.set(this.pilePos.x, centerY + cardH / 2 + 6 * this.m.ui);
    this.table.addChild(pileLabel);

    // Màu hiện tại: vòng sáng quanh lá đỉnh.
    const color = view.currentColor ? hexToNumber(COLOR_META[view.currentColor].hex) : 0xffffff;
    const glow = new Graphics()
      .roundRect(-cardW / 2 - 6, -cardH / 2 - 6, cardW + 12, cardH + 12, cardW * 0.18)
      .stroke({ width: 4, color, alpha: view.currentColor ? 1 : 0.3 });
    glow.position.set(this.discardPos.x, this.discardPos.y);
    this.table.addChild(glow);
    const top = this.cardSprite(view.topCard, cardW, cardH);
    top.position.set(this.discardPos.x, this.discardPos.y);
    this.table.addChild(top);
    if (view.chaos) {
      // Thanh Bão: vòng 12 sao quanh chồng bài.
      const meter = chaosMeter(view.chaos.meter, cardH * 0.68);
      meter.position.set(this.discardPos.x, this.discardPos.y);
      this.table.addChild(meter);
    }

    const colorName = view.currentColor ? colorLabel(view.currentColor) : t("anyColor");
    const dir = view.direction === 1 ? t("clockwise") : t("counterClockwise");
    const info = new Text({
      text: t("colorInfo", { color: colorName, dir }),
      style: { ...TEXT_STYLE, fontSize: Math.round(13 * this.m.ui), fill: 0xe8e4ff },
    });
    info.anchor.set(0.5, 0);
    info.position.set(W / 2, centerY + cardH / 2 + 24 * this.m.ui);
    this.table.addChild(info);

    if (view.pendingPenalty) {
      const p = new Text({
        text: t("penaltyPlus", { n: view.pendingPenalty.amount }),
        style: { ...TEXT_STYLE, fontSize: 15, fontWeight: "800", fill: 0xffd166 },
      });
      p.anchor.set(0.5, 1);
      p.position.set(this.discardPos.x, centerY - cardH / 2 - 10);
      this.table.addChild(p);
    }
  }

  /** Bài trên tay xoè hình quạt; lá đánh được nhô lên, lá không đánh được làm mờ. */
  private renderHand() {
    const view = this.snap!.view;
    const { width: W, cardW, cardH, handY, handRows, rowGap } = this.m;
    const hand = view.hand;
    const n = hand.length;
    if (n === 0) return;
    const playable = this.playable();
    const myTurn = this.isMyTurn();
    const lift = cardH * TURN_LIFT;
    const maxSpan = W - cardW - 16;
    // Hai hàng: nửa đầu ở hàng sau (cao hơn), nửa sau ở hàng trước, mỗi hàng xoè riêng.
    const back = handRows === 2 ? Math.ceil(n / 2) : n;
    hand.forEach((card, i) => {
      const row = i < back ? 0 : 1;
      const k = row === 0 ? i : i - back;
      const m = row === 0 ? back : n - back;
      const step = m > 1 ? Math.min(cardW * 0.66, maxSpan / (m - 1)) : 0;
      const startX = W / 2 - (step * (m - 1)) / 2;
      const t = m > 1 ? k / (m - 1) - 0.5 : 0;
      const rotation = t * Math.min(handRows === 2 ? 0.25 : 0.5, m * 0.035);
      const canPlay = playable.has(card.id);
      const isSelected = this.selected === card.id;
      const x = startX + k * step;
      const rowY = handRows === 2 && row === 0 ? handY - rowGap : handY;
      // Tới lượt: cả tay nhô lên một chút, lá đánh được nhô cao hẳn (phỏng vấn lượt, câu 2-3).
      const raise = isSelected
        ? cardH * 0.28
        : canPlay
          ? myTurn
            ? lift
            : 8
          : myTurn
            ? lift * 0.3
            : 0;
      const y = rowY + Math.abs(t) * 14 - raise;
      this.handPos.set(card.id, { x, y, rotation });
      const sprite = this.cardSprite(card, cardW, cardH);
      sprite.position.set(x, y);
      sprite.rotation = rotation;
      if (!canPlay && (myTurn || playable.size > 0)) {
        // Lá không đánh được tối hẳn (không trong suốt, để không lẫn với nền tranh).
        sprite.tint = 0x5a5670;
      } else if (canPlay) {
        const ring = new Graphics();
        const r = cardW * 0.12;
        // Gốc toạ độ của lá ở góc trên trái (pivot ở tâm).
        ring
          .roundRect(-4, -4, cardW + 8, cardH + 8, r + 4)
          .stroke({ width: 10, color: 0xffd166, alpha: 0.35 });
        ring.roundRect(-2, -2, cardW + 4, cardH + 4, r + 2).stroke({ width: 3, color: 0xffe8a8 });
        sprite.addChildAt(ring, 0);
        this.pulses.push({ obj: ring, base: 0.75, amp: 0.25 });
      }
      sprite.eventMode = "static";
      sprite.cursor = canPlay ? "pointer" : "default";
      let pressTimer: ReturnType<typeof setTimeout> | null = null;
      let longPressed = false;
      const clearPress = () => {
        if (pressTimer) clearTimeout(pressTimer);
        pressTimer = null;
      };
      sprite.on("pointerdown", () => {
        longPressed = false;
        clearPress();
        pressTimer = setTimeout(() => {
          longPressed = true;
          this.cb.onLongPressCard?.(card.id);
        }, LONG_PRESS_MS);
      });
      sprite.on("pointerup", clearPress);
      sprite.on("pointerupoutside", clearPress);
      sprite.on("pointerleave", clearPress);
      sprite.on("pointertap", () => {
        clearPress();
        if (longPressed) return;
        if (!canPlay) return;
        if (this.selected === card.id) {
          this.selected = null;
          this.cb.onPlayCard(card.id);
        } else {
          this.selected = card.id;
        }
        this.render();
      });
      this.table.addChild(sprite);
    });
  }

  /** Hoạt ảnh cho các sự kiện vừa xảy ra (vị trí lấy theo bố cục trước khi cập nhật góc nhìn). */
  playEvents(events: GameEvent[]) {
    if (!this.snap) return;
    const me = this.snap.view.seat;
    const { cardW, cardH } = this.m;
    for (const e of events) {
      if (e.type === "played") {
        this.announcePlay(e);
        const from =
          e.seat === me
            ? (this.handPos.get(e.card.id) ?? this.seatPos.get(me)!)
            : (this.seatPos.get(e.seat) ?? this.pilePos);
        const sprite = this.cardSprite(e.card, cardW, cardH);
        this.fly(sprite, from, this.discardPos, {
          duration: 380,
          fromScale: e.seat === me ? 1 : 0.5,
          rotation: (Math.random() - 0.5) * 0.3,
        });
      } else if (e.type === "drew") {
        const to =
          e.seat === me ? { x: this.m.width / 2, y: this.m.handY } : this.seatPos.get(e.seat);
        if (!to) continue;
        for (let i = 0; i < Math.min(e.count, 6); i++) {
          this.fly(this.cardSprite(null, cardW, cardH), this.pilePos, to, {
            duration: 340,
            delay: i * 90,
            toScale: e.seat === me ? 1 : 0.45,
          });
        }
      } else if (e.type === "called") {
        this.floatText(lastCardCall(), this.seatPos.get(e.seat), 0xffd166);
      } else if (e.type === "caught") {
        this.floatText(t("fxCaught"), this.seatPos.get(e.targetSeat), 0xe0457b);
      } else if (e.type === "skipped") {
        this.floatText(t("fxSkipped"), this.seatPos.get(e.seat), 0xc9c3f0);
        // Lá +2/+4 đã có chữ lớn nói ai bị phạt: không báo thêm "mất lượt" cho cùng người.
        const penalty = events.some(
          (x) =>
            x.type === "played" && x.card.type !== "number" && /^(rut2|doimau4)$/.test(x.card.kind),
        );
        if (!penalty) this.bigText(t("fxSkipBig", { name: this.name(e.seat) }), 0xffd166);
      } else if (e.type === "reversed") {
        this.bigText(t("fxReverseBig"), 0xffd166);
      } else if (e.type === "mirrored") {
        const at = this.seatPos.get(e.seat);
        const to = this.seatPos.get(e.targetSeat);
        if (at && to) void mirrorShield(this.fx, at, to, { count: e.amount });
      } else if (e.type === "bomb" && e.what === "exploded") {
        const target = this.seatPos.get(e.seat);
        if (target) {
          const cloud = bombShake(1, 26);
          cloud.position.set(target.x, target.y - 50);
          this.fx.addChild(cloud);
          void cloud
            .explode({ layer: this.fx, target, cards: e.power, shake: this.table, cardW, cardH })
            .finally(() => {
              if (!cloud.destroyed) cloud.destroy({ children: true });
            });
        }
        this.floatText(t("fxBomb"), this.seatPos.get(e.seat), 0xffd166);
      } else if (e.type === "chaosEvent") {
        void playEventBurst(this.fx, this.m.width, this.m.height, e.kind, {
          label: chaosEventName(e.kind),
          caption: chaosEventHelp(e.kind),
        });
      } else if (e.type === "eliminated") {
        this.floatText(t("fxEliminated"), this.seatPos.get(e.seat), 0xe0457b);
      } else if (e.type === "dice") {
        this.floatText(`⚄ ${e.face}`, this.seatPos.get(e.seat), 0xffffff);
      } else if (e.type === "challenged") {
        this.floatText(
          e.success ? t("fxChallengeOk") : t("fxChallengeFail"),
          this.seatPos.get(e.seat),
          0xffd166,
        );
      }
    }
  }

  private fly(
    obj: Container,
    from: Point & { rotation?: number },
    to: Point,
    o: {
      duration: number;
      delay?: number;
      fromScale?: number;
      toScale?: number;
      rotation?: number;
    },
  ) {
    obj.position.set(from.x, from.y);
    obj.scale.set(o.fromScale ?? 1);
    obj.rotation = from.rotation ?? 0;
    obj.alpha = o.delay ? 0 : 1;
    this.fx.addChild(obj);
    this.tweens.push({
      obj,
      from: {
        x: from.x,
        y: from.y,
        rotation: from.rotation ?? 0,
        scale: o.fromScale ?? 1,
        alpha: 1,
      },
      to: { x: to.x, y: to.y, rotation: o.rotation ?? 0, scale: o.toScale ?? 1, alpha: 1 },
      delay: o.delay ?? 0,
      duration: o.duration,
      elapsed: 0,
      onDone: () => obj.destroy({ children: true }),
    });
  }

  /** Lá đặc biệt vừa đánh: chữ lớn giữa bàn nói rõ chuyện gì xảy ra (phỏng vấn trực quan, câu 6). */
  private announcePlay(e: Extract<GameEvent, { type: "played" }>) {
    const view = this.snap?.view;
    if (!view) return;
    const kind = e.card.type === "number" ? null : e.card.kind;
    const chosen = e.chosenColor;
    const sub = chosen ? t("fxColorBig", { c: colorLabel(chosen).toUpperCase() }) : undefined;
    const subColor = chosen ? hexToNumber(COLOR_META[chosen].hex) : undefined;
    if (kind === "rut2" || kind === "doimau4") {
      const n = view.players.length;
      let next = e.seat;
      for (let i = 0; i < n; i++) {
        next = (((next + view.direction) % n) + n) % n;
        if (!view.chaos?.eliminated.includes(next)) break;
      }
      const name = next === view.seat ? t("you").toLocaleLowerCase() : this.name(next);
      this.bigText(t("fxDrawBig", { n: kind === "rut2" ? 2 : 4, name }), 0xffd166, sub, subColor);
    } else if (kind === "doimau" && sub) {
      this.bigText(sub, subColor ?? 0xffffff);
    }
  }

  /** Chữ lớn nổi lên trên đống bài giữa bàn kèm chùm sáng, giữ một nhịp rồi mờ đi. */
  private bigText(text: string, color: number, sub?: string, subColor?: number) {
    const { width: W, cardH, centerY } = this.m;
    const box = new Container();
    const burst = getFx("no-sang");
    if (burst) {
      const b = new Sprite(burst);
      b.anchor.set(0.5);
      b.width = b.height = Math.min(W * 0.7, 300);
      box.addChild(b);
    }
    const main = new Text({
      text,
      style: {
        ...TEXT_STYLE,
        fontSize: Math.round(Math.min(46, Math.max(28, W / 13))),
        fontWeight: "900",
        fill: color,
        stroke: { color: 0x2a1a00, width: 6, join: "round" },
        dropShadow: { color: 0x000000, alpha: 0.6, blur: 6, distance: 3, angle: 1.2 },
        align: "center",
        wordWrap: true,
        wordWrapWidth: W * 0.9,
      },
    });
    main.anchor.set(0.5);
    box.addChild(main);
    if (sub) {
      const s2 = new Text({
        text: sub,
        style: {
          ...TEXT_STYLE,
          fontSize: Math.round(Math.min(30, Math.max(20, W / 20))),
          fontWeight: "900",
          fill: subColor ?? 0xffffff,
          stroke: { color: 0x120c2c, width: 5, join: "round" },
        },
      });
      s2.anchor.set(0.5, 0);
      s2.position.set(0, main.height / 2 + 2);
      box.addChild(s2);
    }
    const at = { x: W / 2, y: centerY - cardH * 0.95 };
    box.position.set(at.x, at.y);
    // Hai chữ lớn liền nhau (vd Đảo chiều rồi Mất lượt): chữ sau đợi chữ trước xong.
    const now = performance.now();
    const wait = Math.max(0, this.bigUntil - now);
    this.bigUntil = now + wait + 1550;
    if (wait) box.alpha = 0;
    this.fx.addChild(box);
    const still = { ...at, rotation: 0, scale: 1, alpha: 1 };
    this.tweens.push({
      obj: box,
      from: { ...at, rotation: 0, scale: 0.4, alpha: 1 },
      to: still,
      delay: wait,
      duration: 260,
      elapsed: 0,
    });
    this.tweens.push({
      obj: box,
      from: still,
      to: { x: at.x, y: at.y - 24, rotation: 0, scale: 1.05, alpha: 0 },
      delay: wait + 1100,
      duration: 450,
      elapsed: 0,
      onDone: () => box.destroy({ children: true }),
    });
  }

  private floatText(text: string, at: Point | undefined, color: number) {
    if (!at) return;
    const t = new Text({
      text,
      style: { ...TEXT_STYLE, fontSize: 18, fontWeight: "800", fill: color },
    });
    t.anchor.set(0.5);
    this.fx.addChild(t);
    this.tweens.push({
      obj: t,
      from: { x: at.x, y: at.y - 30, rotation: 0, scale: 0.8, alpha: 1 },
      to: { x: at.x, y: at.y - 75, rotation: 0, scale: 1.1, alpha: 0 },
      delay: 0,
      duration: 1100,
      elapsed: 0,
      onDone: () => t.destroy(),
    });
  }

  private tick(dt: number) {
    for (const tw of this.tweens) {
      tw.elapsed += dt;
      const local = tw.elapsed - tw.delay;
      if (local < 0) continue;
      const p = easeOutCubic(Math.min(1, local / tw.duration));
      const { from, to, obj } = tw;
      obj.position.set(from.x + (to.x - from.x) * p, from.y + (to.y - from.y) * p);
      obj.rotation = from.rotation + (to.rotation - from.rotation) * p;
      obj.scale.set(from.scale + (to.scale - from.scale) * p);
      obj.alpha = from.alpha + (to.alpha - from.alpha) * p;
    }
    const done = this.tweens.filter((tw) => tw.elapsed - tw.delay >= tw.duration);
    if (done.length) {
      this.tweens = this.tweens.filter((tw) => !done.includes(tw));
      for (const tw of done) tw.onDone?.();
    }
    this.clock += dt;
    const wave = Math.sin(this.clock / 260);
    for (const p of this.pulses) {
      if (p.obj.destroyed) continue;
      p.obj.alpha = p.base + p.amp * wave;
      if (p.bob && p.y !== undefined) p.obj.y = p.y - p.bob * (0.5 + 0.5 * wave);
    }
    this.drawTimer();
    this.drawPointer(dt);
  }

  /**
   * Sao chổi chỉ lượt: mỗi lần đổi lượt bay từ người vừa đi (theo chiều chơi) về phía người kế,
   * rồi đứng gần người đó và nhịp nhẹ. Đảo chiều thì sao chổi bay ngược lại.
   */
  private drawPointer(dt: number) {
    const view = this.snap?.view;
    const tex = getFx("sao-choi");
    if (!view || view.phase !== "playing" || !tex) {
      if (this.comet) this.comet.visible = false;
      return;
    }
    if (!this.comet) {
      this.comet = new Sprite(tex);
      this.comet.anchor.set(0.85, 0.5);
      this.pointer.addChild(this.comet);
    }
    const n = view.players.length;
    const to = this.seatPos.get(view.current);
    const prevSeat = (((view.current - view.direction) % n) + n) % n;
    const from = this.seatPos.get(prevSeat) ?? { x: this.m.width / 2, y: this.m.centerY };
    if (!to) return;
    const key = `${view.current}:${view.direction}`;
    if (key !== this.cometTurn) {
      this.cometTurn = key;
      this.cometAge = 0;
    }
    this.cometAge += dt;
    // Đầu sao chổi dừng ở 78% quãng đường (không che người đang đánh), nhịp 3% quanh đó.
    const p = easeOutCubic(Math.min(1, this.cometAge / 650)) * 0.78;
    const wob = this.cometAge > 650 ? Math.sin(this.cometAge / 260) * 0.03 : 0;
    const k = p + wob;
    // Đi theo đường cong nhẹ qua giữa bàn cho dễ thấy hướng.
    const mid = { x: this.m.width / 2, y: this.m.centerY };
    const qx = (1 - k) * (1 - k) * from.x + 2 * (1 - k) * k * mid.x + k * k * to.x;
    const qy = (1 - k) * (1 - k) * from.y + 2 * (1 - k) * k * mid.y + k * k * to.y;
    const dx = 2 * (1 - k) * (mid.x - from.x) + 2 * k * (to.x - mid.x);
    const dy = 2 * (1 - k) * (mid.y - from.y) + 2 * k * (to.y - mid.y);
    const c = this.comet;
    c.visible = true;
    c.position.set(qx, qy);
    c.rotation = Math.atan2(dy, dx);
    const len = Math.min(220, Math.max(120, this.m.width * 0.35));
    c.width = len;
    c.height = len * 0.67;
    c.alpha = 0.85 + Math.sin(this.cometAge / 200) * 0.15;
  }

  /** Vòng đếm giờ quanh người đang có lượt (lượt của mình hiện ở dòng trạng thái). */
  private drawTimer() {
    const g = this.timerRing;
    g.clear();
    const view = this.snap?.view;
    if (!view || view.phase !== "playing" || view.current === view.seat) return;
    const pos = this.seatPos.get(view.current);
    if (!pos) return;
    if (!this.snap!.turnDeadline) return; // ván tập: không tính giờ
    const total = (this.snap!.view.rules.turnSeconds || 15) * 1000;
    const left = Math.max(0, this.snap!.turnDeadline + this.skew - Date.now());
    const frac = Math.min(1, left / total);
    g.arc(pos.x, pos.y, 41 * this.m.ui, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    g.stroke({ width: 5, color: frac < 0.3 ? 0xe0457b : 0xffd166 });
  }

  /** Gỡ khỏi ứng dụng PixiJS dùng chung (ứng dụng được giữ lại cho lần vào bàn sau). */
  destroy() {
    this.destroyed = true;
    this.tweens = [];
    this.app.ticker.remove(this.onTick);
    this.app.renderer.off("resize", this.onResize);
    for (const layer of [this.table, this.pointer, this.timerRing, this.fx]) {
      this.app.stage.removeChild(layer);
      layer.destroy({ children: true });
    }
  }
}
