/**
 * Chế độ Hỗn loạn (tài liệu thiết kế đã duyệt 14/12/2026): 8 lá mới, thanh Bão 12 điểm nổ
 * biến cố ngẫu nhiên, Phản Quang dội mọi đòn bắt rút, loại người có từ 30 lá.
 * Luật thường nằm ở round.ts; file này chỉ chạy khi `state.chaos` khác null.
 */
import {
  CHAOS_EVENT_KINDS,
  COLORS,
  LASTING_CHAOS_EVENTS,
  type Card,
  type CardColor,
  type ChaosEventKind,
} from "@gamebai/shared-types";
import {
  addHit,
  addMeter,
  endTurn,
  fail,
  isColor,
  noteHand,
  pick,
  randInt,
  randShuffle,
  resolveHit,
  takeFromHand,
  withMeterPaused,
} from "./internal.js";
import { isChaosCard } from "./deck.js";
import {
  activeSeats,
  canStackOn,
  hasColorInHand,
  hasLasting,
  matchesTop,
  seatAfter,
} from "./rules.js";
import type { ChaosState, GameEvent, PendingPenalty, PlayExtra, RoundState } from "./types.js";

export function initialChaosState(playerCount: number): ChaosState {
  const zeros = () => Array.from({ length: playerCount }, () => 0);
  return {
    meter: 0,
    eliminated: [],
    bomb: null,
    lock: null,
    effects: [],
    rain: null,
    hits: [],
    discards: [],
    interruptSeq: 0,
    nextHitId: 1,
    ghostCooldown: zeros(),
    stormBy: null,
    lastEvent: null,
    stats: {
      mirrors: zeros(),
      bombHits: zeros(),
      ghostCharges: zeros(),
      storms: zeros(),
      drawn: zeros(),
      maxHand: zeros(),
    },
  };
}

/** Cửa sổ phản ứng đang mở (có đòn chờ dội hoặc lá chờ bỏ): bàn dừng chờ. */
export function interruptOpen(s: RoundState): boolean {
  const c = s.chaos;
  return !!c && (c.hits.length > 0 || c.discards.length > 0);
}

function isKind(card: Card, kind: string): boolean {
  return card.type !== "number" && card.kind === kind;
}

/** Màu ngẫu nhiên khác các màu loại trừ (lá không màu của Hỗn loạn, Đổi Gió). */
function randomColor(s: RoundState, exclude: (CardColor | null | undefined)[]): CardColor {
  const options = COLORS.filter((c) => !exclude.includes(c));
  return pick(s, options.length ? options : COLORS);
}

function lockedColor(s: RoundState): CardColor | null {
  return s.chaos?.lock?.color ?? null;
}

/** Số lá phạt của Rút 2 và ĐM4, gấp đôi khi có Bão Cấp 12. */
function penaltyValue(s: RoundState, kind: "rut2" | "doimau4"): number {
  const base = kind === "rut2" ? 2 : 4;
  return hasLasting(s, "bao12") ? base * 2 : base;
}

/** Hỗn loạn: số lá được bỏ, luôn giữ lại ít nhất 1 lá. */
function keepOne(s: RoundState, seat: number, want: number): number {
  return Math.max(0, Math.min(want, s.hands[seat]!.length - 1));
}

function requireDiscard(s: RoundState, seat: number, want: number) {
  const count = keepOne(s, seat, want);
  if (count <= 0) return;
  const c = s.chaos!;
  const existing = c.discards.find((d) => d.seat === seat);
  if (existing) existing.count += count;
  else c.discards.push({ seat, count });
  c.interruptSeq++;
}

/** Bỏ lá xuống dưới lá đỉnh (lá đỉnh và màu hiện tại không đổi). */
function buryCards(s: RoundState, cards: Card[]) {
  const top = s.discard.pop()!;
  s.discard.push(...cards, top);
}

function removeFromHand(s: RoundState, seat: number, ids: readonly number[]): Card[] {
  const hand = s.hands[seat]!;
  const out: Card[] = [];
  for (const id of ids) {
    const i = hand.findIndex((c) => c.id === id);
    if (i >= 0) out.push(hand.splice(i, 1)[0]!);
  }
  return out;
}

function swapHands(s: RoundState, a: number, b: number, events: GameEvent[]) {
  const mine = s.hands[a]!;
  s.hands[a] = s.hands[b]!;
  s.hands[b] = mine;
  noteHand(s, a);
  noteHand(s, b);
  if (s.lastCardWindow && (s.lastCardWindow.seat === a || s.lastCardWindow.seat === b)) {
    s.lastCardWindow = null;
  }
  events.push({ type: "handSwap", seat: a, targetSeat: b });
}

function othersActive(s: RoundState, seat: number): number[] {
  return activeSeats(s).filter((p) => p !== seat);
}

function checkTarget(s: RoundState, seat: number, target: number | undefined): number {
  if (
    target === undefined ||
    !Number.isInteger(target) ||
    target === seat ||
    !othersActive(s, seat).includes(target)
  ) {
    fail("INVALID_TARGET", `Không chọn được ghế ${String(target)}`);
  }
  return target;
}

interface EffectContext {
  skips: number;
  penalty: PendingPenalty | null;
  extraTurn: boolean;
}

/**
 * Đánh một lá ở chế độ Hỗn loạn (đã kiểm tra lượt). Gồm cả dội Phản Quang khi đang bị phạt,
 * nối Mưa Rào, Cầu Vồng Đôi và mọi hiệu ứng lá mới.
 */
export function chaosPlay(
  s: RoundState,
  seat: number,
  cardId: number,
  chosenColor: CardColor | undefined,
  extra: PlayExtra | undefined,
  events: GameEvent[],
  jumpedIn: boolean,
) {
  const c = s.chaos!;
  if (interruptOpen(s)) fail("PENDING_DECISION", "Đang chờ cửa sổ phản ứng");
  const hand = s.hands[seat]!;
  const card = takeFromHand(s, seat, cardId);

  if (s.pendingPenalty && isKind(card, "guong")) {
    mirrorPenalty(s, seat, card, extra?.targetSeat, events);
    return;
  }
  const stacking = s.pendingPenalty !== null;
  if (stacking) {
    if (!canStackOn(s, card))
      fail("ILLEGAL_CARD", "Đang có phạt: chỉ được chấp nhận, dồn hoặc dội");
  } else if (c.rain) {
    if (!isKind(card, "muabai")) fail("ILLEGAL_CARD", "Đang có Mưa Rào: nối Mưa Rào hoặc chịu");
  } else {
    if (s.drawnCardId !== null && cardId !== s.drawnCardId) {
      fail("ONLY_DRAWN_CARD", "Sau khi rút chỉ được đánh lá vừa rút");
    }
    if (!matchesTop(s, card)) fail("ILLEGAL_CARD", "Lá không hợp lệ");
  }

  // Cầu Vồng Đôi: đánh kèm các lá cùng số (màu nào cũng được), lá cuối quyết định màu.
  const extras: Card[] = [];
  if (extra?.extraCardIds?.length) {
    if (!hasLasting(s, "cauvongdoi") || card.type !== "number" || stacking || c.rain) {
      fail("ILLEGAL_CARD", "Chỉ đánh nhiều lá cùng số khi có Cầu Vồng Đôi");
    }
    if (s.drawnCardId !== null) fail("ONLY_DRAWN_CARD", "Sau khi rút chỉ được đánh lá vừa rút");
    for (const id of extra.extraCardIds) {
      const e = takeFromHand(s, seat, id);
      if (id === cardId || extras.includes(e) || e.type !== "number" || e.value !== card.value) {
        fail("ILLEGAL_CARD", "Các lá đánh kèm phải cùng số");
      }
      extras.push(e);
    }
  }

  let color: CardColor;
  let lockColor: CardColor | null = null;
  if (card.type === "wild") {
    if (card.kind === "doimau" || card.kind === "doimau4") {
      if (!isColor(chosenColor)) fail("COLOR_REQUIRED", "Đánh lá Đổi màu phải chọn màu");
      if (chosenColor === lockedColor(s)) fail("ILLEGAL_CARD", "Màu này đang bị Nhật Thực che");
      color = chosenColor;
    } else if (card.kind === "khoamau") {
      if (!isColor(extra?.lockColor)) fail("COLOR_REQUIRED", "Nhật Thực phải chọn màu bị che");
      lockColor = extra.lockColor;
      color = randomColor(s, [lockColor]);
    } else {
      color = randomColor(s, [lockedColor(s)]);
    }
  } else {
    const last = extras[extras.length - 1] ?? card;
    color = last.type === "wild" ? card.color : last.color;
  }
  const bluff =
    card.type === "wild" &&
    card.kind === "doimau4" &&
    !stacking &&
    hasColorInHand(hand, s.currentColor, card.id);

  for (const pc of [card, ...extras]) {
    hand.splice(hand.indexOf(pc), 1);
    s.discard.push(pc);
    events.push({
      type: "played",
      seat,
      card: pc,
      ...(pc.type === "wild" ? { chosenColor: color } : {}),
      ...(jumpedIn ? { jumpIn: true } : {}),
    });
  }
  s.lastPlayedBy = seat;
  s.currentColor = color;
  s.drawnCardId = null;
  s.hasDrawn = false;
  if (hand.length === 1) s.lastCardWindow = { seat, called: s.preCalled === seat };
  s.preCalled = null;

  addMeter(s, isChaosCard(card) ? 2 : card.type === "number" ? 0 : 1, seat);

  // Nắng Mưa: màu nắng được bỏ thêm 1 lá, màu mưa phải rút 1.
  const sun = c.effects.find((e) => e.kind === "nangmua");
  if (sun && card.type !== "wild") {
    if (card.color === sun.sunny) requireDiscard(s, seat, 1);
    else if (card.color === sun.rainy) addHit(s, seat, 1, [], null, "sun", events);
  }

  const ctx: EffectContext = {
    skips: 0,
    penalty: s.pendingPenalty,
    extraTurn: false,
  };
  s.pendingPenalty = null;
  applyEffect(s, seat, card, ctx, events, { extra, lockColor, bluff, stacking, auto: false });
  finishTurn(s, seat, ctx, events);
}

interface EffectOptions {
  extra?: PlayExtra | undefined;
  lockColor?: CardColor | null;
  bluff?: boolean;
  stacking?: boolean;
  /** Hiệu ứng chạy tự động (từ Phai Màu): mọi lựa chọn do máy chọn ngẫu nhiên. */
  auto: boolean;
}

function applyEffect(
  s: RoundState,
  seat: number,
  card: Card,
  ctx: EffectContext,
  events: GameEvent[],
  opt: EffectOptions,
) {
  const c = s.chaos!;
  if (card.type === "number") return;
  switch (card.kind) {
    case "chan":
      ctx.skips++;
      return;
    case "daochieu":
      s.direction = s.direction === 1 ? -1 : 1;
      events.push({ type: "reversed", direction: s.direction });
      if (activeSeats(s).length === 2) ctx.skips++;
      return;
    case "rut2":
    case "doimau4": {
      const amount = penaltyValue(s, card.kind);
      const single = card.kind === "doimau4" && !opt.stacking && ctx.penalty === null;
      ctx.penalty = {
        amount: (ctx.penalty?.amount ?? 0) + amount,
        kind: card.kind,
        challenge: single ? { by: seat, bluff: opt.bluff ?? false } : null,
      };
      return;
    }
    case "guong":
    case "doimau":
      return;
    case "muabai":
      c.rain = { count: (c.rain?.count ?? 0) + 1, lastBy: seat };
      events.push({ type: "rain", seat, count: c.rain.count });
      return;
    case "xamau":
      if (!opt.auto) fade(s, seat, card.color, ctx, events);
      return;
    case "xucxac":
      rollDice(s, seat, ctx, events);
      return;
    case "tangqua":
      gift(s, seat, opt.auto ? undefined : opt.extra, events);
      return;
    case "bom": {
      const holder = pick(s, activeSeats(s));
      const turnsLeft = 2 + randInt(s, 5);
      if (c.bomb) {
        c.bomb = { holder, turnsLeft, power: c.bomb.power + 5 };
        events.push({ type: "bomb", seat: holder, what: "merged", power: c.bomb.power });
      } else {
        c.bomb = { holder, turnsLeft, power: 5 };
        events.push({ type: "bomb", seat: holder, what: "landed", power: 5 });
      }
      return;
    }
    case "traotay": {
      // Lá cuối là Lốc Xoáy thì về đích luôn, không đổi.
      if (s.hands[seat]!.length === 0) return;
      const others = othersActive(s, seat);
      if (others.length) swapHands(s, seat, pick(s, others), events);
      return;
    }
    case "khoamau": {
      const color = opt.lockColor ?? randomColor(s, [s.currentColor]);
      c.lock = { color, by: seat, turnsLeft: activeSeats(s).length };
      events.push({ type: "locked", seat, color });
      return;
    }
  }
}

/** Phai Màu: bỏ hết lá cùng màu, hiệu ứng chạy theo thứ tự ngẫu nhiên, luôn giữ ít nhất 1 lá. */
function fade(
  s: RoundState,
  seat: number,
  color: CardColor,
  ctx: EffectContext,
  events: GameEvent[],
) {
  const hand = s.hands[seat]!;
  let same = hand.filter((c) => c.type !== "wild" && c.color === color);
  if (same.length > 0 && same.length === hand.length) {
    const keep = pick(s, same);
    same = same.filter((c) => c !== keep);
  }
  if (same.length === 0) return;
  const dropped = removeFromHand(
    s,
    seat,
    same.map((c) => c.id),
  );
  buryCards(s, dropped);
  events.push({ type: "faded", seat, count: dropped.length });
  for (const card of randShuffle(s, dropped)) {
    applyEffect(s, seat, card, ctx, events, { auto: true, stacking: ctx.penalty !== null });
  }
  if (s.lastCardWindow?.seat === seat && hand.length !== 1) s.lastCardWindow = null;
  if (s.hands[seat]!.length === 1 && !s.lastCardWindow) {
    s.lastCardWindow = { seat, called: false };
  }
}

/** Xúc Xắc Bảy Sắc: 1 bỏ 2 lá, 2 người kế rút 2, 3 tráo tay ngẫu nhiên, 4 tự rút 2, 5 cả bàn rút 1, 6 đi thêm lượt. */
function rollDice(s: RoundState, seat: number, ctx: EffectContext, events: GameEvent[]) {
  const face = 1 + randInt(s, 6);
  events.push({ type: "dice", seat, face });
  switch (face) {
    case 1:
      requireDiscard(s, seat, 2);
      break;
    case 2:
      addHit(s, seatAfter(s, seat), 2, [], seat, "dice", events);
      break;
    case 3: {
      const others = othersActive(s, seat);
      if (others.length && s.hands[seat]!.length > 0) swapHands(s, seat, pick(s, others), events);
      break;
    }
    case 4:
      addHit(s, seat, 2, [], seat, "dice", events);
      break;
    case 5:
      for (const p of othersActive(s, seat)) addHit(s, p, 1, [], seat, "dice", events);
      break;
    default:
      ctx.extraTurn = true;
  }
}

/** Gió Đưa: đưa 2 lá cho người chọn; thiếu lựa chọn thì máy chọn ngẫu nhiên. */
function gift(s: RoundState, seat: number, extra: PlayExtra | undefined, events: GameEvent[]) {
  const others = othersActive(s, seat);
  if (others.length === 0) return;
  const target =
    extra?.targetSeat !== undefined && others.includes(extra.targetSeat)
      ? extra.targetSeat
      : pick(s, others);
  const count = keepOne(s, seat, 2);
  if (count <= 0) return;
  const hand = s.hands[seat]!;
  let ids = (extra?.giftCardIds ?? []).filter(
    (id, i, all) => all.indexOf(id) === i && hand.some((c) => c.id === id),
  );
  if (ids.length > count) ids = ids.slice(0, count);
  while (ids.length < count) {
    const rest = hand.filter((c) => !ids.includes(c.id));
    ids.push(pick(s, rest).id);
  }
  const cards = removeFromHand(s, seat, ids);
  events.push({ type: "gift", seat, targetSeat: target, count: cards.length });
  addHit(s, target, 0, cards, seat, "gift", events);
}

/** Đang bị phạt (Rút 2/ĐM4/dồn) thì đánh Phản Quang màu nào cũng được để dội cả phạt sang người chọn. */
function mirrorPenalty(
  s: RoundState,
  seat: number,
  card: Card,
  target: number | undefined,
  events: GameEvent[],
) {
  const to = checkTarget(s, seat, target);
  const pending = s.pendingPenalty!;
  const hand = s.hands[seat]!;
  hand.splice(hand.indexOf(card), 1);
  s.discard.push(card);
  s.currentColor = (card as { color: CardColor }).color;
  s.lastPlayedBy = seat;
  s.pendingPenalty = null;
  events.push({ type: "played", seat, card });
  events.push({ type: "mirrored", seat, targetSeat: to, amount: pending.amount });
  s.chaos!.stats.mirrors[seat]!++;
  addMeter(s, 2, seat);
  if (hand.length === 1) s.lastCardWindow = { seat, called: s.preCalled === seat };
  s.preCalled = null;
  addHit(s, to, pending.amount, [], seat, "mirror", events);
  endTurn(s, seat, events);
}

function finishTurn(s: RoundState, seat: number, ctx: EffectContext, events: GameEvent[]) {
  if (ctx.penalty) s.pendingPenalty = ctx.penalty;
  if (ctx.extraTurn && !ctx.penalty) {
    s.current = seat;
    s.drawnCardId = null;
    s.hasDrawn = false;
    s.preCalled = null;
    return;
  }
  for (let k = 1; k <= ctx.skips; k++)
    events.push({ type: "skipped", seat: seatAfter(s, seat, k) });
  endTurn(s, seat, events, 1 + ctx.skips);
}

/** Người có lượt gãy chuỗi Mưa Rào: cả bàn trừ người nối cuối rút hết; người gãy vẫn đi lượt mình. */
export function breakRain(s: RoundState, seat: number, events: GameEvent[]) {
  const c = s.chaos!;
  const rain = c.rain;
  if (!rain) return;
  c.rain = null;
  events.push({ type: "rainBroke", seat, count: rain.count });
  for (const p of othersActive(s, rain.lastBy)) {
    addHit(s, p, rain.count, [], rain.lastBy, "rain", events);
  }
}

/** Dội Phản Quang khi bị đòn ngoài lượt. */
export function chaosMirror(
  s: RoundState,
  seat: number,
  hitId: number,
  cardId: number,
  target: number,
  events: GameEvent[],
) {
  const c = s.chaos;
  if (!c) fail("RULE_DISABLED", "Chỉ có ở chế độ Hỗn loạn");
  const hit = c.hits.find((h) => h.id === hitId && h.seat === seat);
  if (!hit) fail("NO_PENDING_PENALTY", "Không có đòn nào để dội");
  const card = takeFromHand(s, seat, cardId);
  if (!isKind(card, "guong")) fail("ILLEGAL_CARD", "Chỉ dội được bằng Phản Quang");
  const to = checkTarget(s, seat, target);
  c.hits = c.hits.filter((h) => h !== hit);
  c.interruptSeq++;
  const hand = s.hands[seat]!;
  hand.splice(hand.indexOf(card), 1);
  s.discard.push(card);
  s.currentColor = (card as { color: CardColor }).color;
  s.lastPlayedBy = seat;
  events.push({ type: "played", seat, card });
  events.push({
    type: "mirrored",
    seat,
    targetSeat: to,
    amount: hit.amount + hit.cards.length,
  });
  c.stats.mirrors[seat]!++;
  addMeter(s, 2, seat);
  if (hand.length === 1) s.lastCardWindow = { seat, called: false };
  addHit(s, to, hit.amount, hit.cards, seat, "mirror", events);
}

export function chaosAcceptHit(s: RoundState, seat: number, hitId: number, events: GameEvent[]) {
  const c = s.chaos;
  if (!c) fail("RULE_DISABLED", "Chỉ có ở chế độ Hỗn loạn");
  const hit = c.hits.find((h) => h.id === hitId && h.seat === seat);
  if (!hit) fail("NO_PENDING_PENALTY", "Không có đòn nào để chịu");
  c.hits = c.hits.filter((h) => h !== hit);
  c.interruptSeq++;
  resolveHit(s, seat, hit.amount, hit.cards, events);
}

export function chaosDiscard(
  s: RoundState,
  seat: number,
  cardIds: readonly number[],
  events: GameEvent[],
) {
  const c = s.chaos;
  if (!c) fail("RULE_DISABLED", "Chỉ có ở chế độ Hỗn loạn");
  const entry = c.discards.find((d) => d.seat === seat);
  if (!entry) fail("NO_PENDING_PENALTY", "Không có lá nào phải bỏ");
  const count = keepOne(s, seat, entry.count);
  const hand = s.hands[seat]!;
  const ids = Array.isArray(cardIds) ? cardIds : [];
  const unique = new Set(ids);
  if (unique.size !== ids.length || ids.length !== count) {
    fail("ILLEGAL_CARD", `Phải chọn đúng ${count} lá khác nhau`);
  }
  for (const id of ids) {
    if (!hand.some((card) => card.id === id))
      fail("CARD_NOT_IN_HAND", `Lá ${id} không có trên tay`);
  }
  finishDiscard(s, seat, ids, events);
}

function finishDiscard(s: RoundState, seat: number, ids: readonly number[], events: GameEvent[]) {
  const c = s.chaos!;
  c.discards = c.discards.filter((d) => d.seat !== seat);
  c.interruptSeq++;
  const cards = removeFromHand(s, seat, ids);
  if (cards.length) {
    buryCards(s, cards);
    events.push({ type: "discarded", seat, count: cards.length });
  }
  const hand = s.hands[seat]!;
  if (hand.length === 1) s.lastCardWindow = { seat, called: false };
}

/** Hết 3 giây: đòn còn lại bị chịu, lá phải bỏ do máy chọn ngẫu nhiên. */
export function closeInterrupt(s: RoundState, events: GameEvent[]) {
  const c = s.chaos;
  if (!c) return;
  // Chịu đòn có thể sinh đòn mới (không: chịu thì chỉ rút), nên lặp đến khi hết.
  while (c.hits.length) {
    const hit = c.hits.shift()!;
    resolveHit(s, hit.seat, hit.amount, hit.cards, events);
  }
  while (c.discards.length) {
    const d = c.discards[0]!;
    const count = keepOne(s, d.seat, d.count);
    const ids = randShuffle(s, s.hands[d.seat]!)
      .slice(0, count)
      .map((card) => card.id);
    finishDiscard(s, d.seat, ids, events);
  }
  c.interruptSeq++;
}

export function ghostCharge(s: RoundState, seat: number, events: GameEvent[]) {
  const c = s.chaos;
  if (!c) fail("RULE_DISABLED", "Chỉ có ở chế độ Hỗn loạn");
  if (!c.eliminated.includes(seat)) fail("INVALID_TARGET", "Chỉ hồn ma mới nạp được thanh Bão");
  if (c.ghostCooldown[seat]! > 0) fail("INVALID_TARGET", "Mỗi vòng hồn ma chỉ nạp được 1 lần");
  addMeter(s, 1, seat);
  c.ghostCooldown[seat] = activeSeats(s).length;
  c.stats.ghostCharges[seat]!++;
  events.push({ type: "ghost", seat, meter: c.meter });
}

/** Hạn Hán: có lá đánh được thì không được rút hoặc bỏ lượt. */
export function mustPlay(s: RoundState, seat: number): boolean {
  if (!hasLasting(s, "hanhan") || s.pendingPenalty || s.chaos?.rain) return false;
  const hand = s.hands[seat]!;
  if (s.drawnCardId !== null) {
    const drawn = hand.find((c) => c.id === s.drawnCardId);
    return !!drawn && matchesTop(s, drawn);
  }
  return hand.some((c) => matchesTop(s, c));
}

/** Tiếng Sấm: bắt được người quên hô thì người bắt bỏ 2 lá. */
export function onCaught(s: RoundState, seat: number) {
  if (hasLasting(s, "tiengsam") && !s.chaos!.eliminated.includes(seat)) requireDiscard(s, seat, 2);
}

/** Sau mỗi hành động: chuyển lượt khỏi ghế bị loại, nổ biến cố khi thanh đầy. */
export function chaosAfterAction(s: RoundState, events: GameEvent[]) {
  const c = s.chaos;
  if (!c || s.phase !== "playing") return;
  if (c.eliminated.includes(s.current)) {
    s.pendingPenalty = null;
    s.current = seatAfter(s, s.current);
    s.drawnCardId = null;
    s.hasDrawn = false;
    s.preCalled = null;
  }
  if (activeSeats(s).length <= 1) return;
  if (c.meter >= 12 && !interruptOpen(s)) {
    const kind = pick(s, CHAOS_EVENT_KINDS);
    const by = c.stormBy;
    c.meter = 0;
    c.stormBy = null;
    if (by !== null) c.stats.storms[by]!++;
    c.lastEvent = { kind, seq: (c.lastEvent?.seq ?? 0) + 1 };
    events.push({ type: "chaosEvent", kind, seat: by });
    withMeterPaused(() => fireEvent(s, kind, events));
    if (c.eliminated.includes(s.current)) chaosAfterAction(s, events);
  }
}

/** Nổ một biến cố (test gọi trực tiếp). */
export function fireEvent(s: RoundState, kind: ChaosEventKind, events: GameEvent[]) {
  const c = s.chaos!;
  const active = activeSeats(s);
  const counts = active.map((p) => s.hands[p]!.length);
  if (LASTING_CHAOS_EVENTS.includes(kind)) {
    const turns = active.length;
    const existing = c.effects.find((e) => e.kind === kind);
    if (existing) existing.turnsLeft = turns;
    else if (kind === "nangmua") {
      const sunny = randomColor(s, []);
      c.effects.push({ kind, turnsLeft: turns, sunny, rainy: randomColor(s, [sunny]) });
    } else c.effects.push({ kind, turnsLeft: turns });
    return;
  }
  switch (kind) {
    case "giomua": {
      const next = s.hands.slice();
      for (const p of active) next[seatAfter(s, p)] = s.hands[p]!;
      s.hands = next;
      for (const p of active) noteHand(s, p);
      s.lastCardWindow = null;
      events.push({ type: "handsPassed", direction: s.direction });
      return;
    }
    case "nangam": {
      const max = Math.max(...counts);
      for (const p of active) if (s.hands[p]!.length === max) requireDiscard(s, p, 5);
      return;
    }
    case "caycao": {
      const min = Math.min(...counts);
      for (const p of active)
        if (s.hands[p]!.length === min) addHit(s, p, 2, [], null, "event", events);
      return;
    }
    case "doigio": {
      s.direction = s.direction === 1 ? -1 : 1;
      events.push({ type: "reversed", direction: s.direction });
      s.currentColor = randomColor(s, [s.currentColor, lockedColor(s)]);
      events.push({ type: "colorChanged", color: s.currentColor });
      return;
    }
    case "saobang": {
      const flips: { seat: number; card: Card }[] = [];
      for (const p of active) {
        if (s.drawPile.length === 0) {
          const top = s.discard.pop()!;
          s.drawPile = randShuffle(s, s.discard);
          s.discard = [top];
        }
        const card = s.drawPile.pop();
        if (card) flips.push({ seat: p, card });
      }
      events.push({ type: "starFlip", flips });
      const value = (card: Card) => (card.type === "number" ? card.value : 0);
      const values = flips.map((f) => value(f.card));
      const max = Math.max(...values);
      const min = Math.min(...values);
      for (const f of flips) {
        if (max !== min && value(f.card) === min) {
          s.hands[f.seat]!.push(f.card);
          noteHand(s, f.seat);
        } else s.drawPile.unshift(f.card);
      }
      if (max !== min) {
        for (const f of flips) if (value(f.card) === max) requireDiscard(s, f.seat, 2);
      }
      return;
    }
    case "aoanh": {
      if (active.length < 2) return;
      const [a, b] = randShuffle(s, active);
      swapHands(s, a!, b!, events);
      return;
    }
  }
}

/** Kết thúc ván Hỗn loạn: còn một người, hoặc có người hết bài khi mọi hiệu ứng đã xong. */
export function chaosWinner(s: RoundState): number | null {
  const c = s.chaos!;
  const active = activeSeats(s);
  if (active.length <= 1) return active[0] ?? null;
  if (s.pendingPenalty || c.rain || interruptOpen(s)) return null;
  const empty = active.filter((p) => s.hands[p]!.length === 0);
  if (empty.length === 0) return null;
  return s.lastPlayedBy !== null && empty.includes(s.lastPlayedBy) ? s.lastPlayedBy : empty[0]!;
}

/** Xếp hạng: người thắng, người còn chơi ít bài hơn xếp trên, người bị loại sau cùng (loại trước xếp dưới). */
export function chaosRanking(s: RoundState): number[] {
  const c = s.chaos;
  if (!c) return [];
  const active = activeSeats(s)
    .filter((p) => p !== s.winner)
    .sort((a, b) => s.hands[a]!.length - s.hands[b]!.length || a - b);
  return [...(s.winner !== null ? [s.winner] : []), ...active, ...c.eliminated.slice().reverse()];
}

export type ChaosTitle =
  "vuaGuong" | "nanNhanBom" | "honMaPha" | "nguoiGoiBao" | "tayNhatRac" | "latKeo";

/** Danh hiệu vui cuối ván: mỗi danh hiệu cho người có chỉ số cao nhất (phải lớn hơn 0). */
export function chaosTitles(s: RoundState): { title: ChaosTitle; seat: number }[] {
  const c = s.chaos;
  if (!c) return [];
  const best = (values: number[]): number | null => {
    let seat: number | null = null;
    values.forEach((v, i) => {
      if (v > 0 && (seat === null || v > values[seat]!)) seat = i;
    });
    return seat;
  };
  const out: { title: ChaosTitle; seat: number }[] = [];
  const add = (title: ChaosTitle, seat: number | null) => {
    if (seat !== null) out.push({ title, seat });
  };
  add("vuaGuong", best(c.stats.mirrors));
  add("nanNhanBom", best(c.stats.bombHits));
  add("honMaPha", best(c.stats.ghostCharges));
  add("nguoiGoiBao", best(c.stats.storms));
  add("tayNhatRac", best(c.stats.drawn));
  // Lật kèo: người thắng từng là người nhiều bài nhất bàn.
  const w = s.winner;
  if (w !== null && c.stats.maxHand[w]! >= 10) {
    const top = Math.max(...c.stats.maxHand);
    if (c.stats.maxHand[w] === top) add("latKeo", w);
  }
  return out;
}

/** Turn đang có lựa chọn phải làm (để server cộng thêm 5 giây). */
export function turnNeedsChoice(s: RoundState): boolean {
  if (!s.chaos) return false;
  const hand = s.hands[s.current] ?? [];
  if (s.pendingPenalty && hand.some((card) => isKind(card, "guong"))) return true;
  return hand.some(
    (card) =>
      isKind(card, "tangqua") ||
      isKind(card, "khoamau") ||
      (hasLasting(s, "cauvongdoi") && card.type === "number"),
  );
}

export { ELIMINATION_HAND } from "./internal.js";
