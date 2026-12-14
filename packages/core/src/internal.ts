/** Phần dùng chung giữa luật thường (round.ts) và chế độ Hỗn loạn (chaos.ts). */
import { COLORS, type Card, type CardColor } from "@gamebai/shared-types";
import { createRng, shuffle } from "./rng.js";
import { activeSeats, seatAfter } from "./rules.js";
import type { DrawReason, ErrorCode, GameEvent, HitReason, RoundState } from "./types.js";

export class RuleError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export function fail(code: ErrorCode, message: string): never {
  throw new RuleError(code, message);
}

/** Số nguyên ngẫu nhiên trong [0, max) từ RNG của ván (giữ được khi xem lại). */
export function randInt(s: RoundState, max: number): number {
  const rng = createRng(s.rngState);
  const v = rng.int(max);
  s.rngState = rng.state();
  return v;
}

export function randShuffle<T>(s: RoundState, items: readonly T[]): T[] {
  const rng = createRng(s.rngState);
  const out = shuffle(items, rng);
  s.rngState = rng.state();
  return out;
}

export function pick<T>(s: RoundState, items: readonly T[]): T {
  return items[randInt(s, items.length)]!;
}

/** Hỗn loạn: không nạp thanh trong lúc đang giải biến cố (tránh nổ dây chuyền). */
let meterPaused = 0;

export function withMeterPaused(fn: () => void) {
  meterPaused++;
  try {
    fn();
  } finally {
    meterPaused--;
  }
}

export function addMeter(s: RoundState, amount: number, seat: number | null) {
  const c = s.chaos;
  if (!c || meterPaused > 0 || amount <= 0) return;
  const before = c.meter;
  c.meter = Math.min(12, c.meter + amount);
  if (before < 12 && c.meter >= 12) c.stormBy = seat;
}

/**
 * Rút `count` lá cho `seat`. Hết bộ rút thì xáo chồng bài trừ lá đỉnh (mục 8);
 * vẫn hết thì rút được bao nhiêu hay bấy nhiêu. Trả về các lá đã rút.
 * Hỗn loạn: nạp thanh Bão và loại người có từ 30 lá sau lần rút.
 */
export function drawCards(
  s: RoundState,
  seat: number,
  count: number,
  events: GameEvent[],
  reason: DrawReason,
): Card[] {
  const drawn: Card[] = [];
  for (let i = 0; i < count; i++) {
    if (s.drawPile.length === 0) reshuffle(s, events);
    const card = s.drawPile.pop();
    if (!card) break;
    s.hands[seat]!.push(card);
    drawn.push(card);
  }
  events.push({ type: "drew", seat, count: drawn.length, reason });
  const c = s.chaos;
  if (c && reason !== "start") {
    c.stats.drawn[seat]! += drawn.length;
    noteHand(s, seat);
    addMeter(s, Math.min(3, drawn.length), seat);
    if (s.hands[seat]!.length >= ELIMINATION_HAND && !c.eliminated.includes(seat)) {
      eliminate(s, seat, events);
    }
  }
  return drawn;
}

/** Hỗn loạn: có từ 30 lá sau một lần rút hoặc bị phạt thì bị loại. */
export const ELIMINATION_HAND = 30;

export function noteHand(s: RoundState, seat: number) {
  const st = s.chaos?.stats;
  if (st) st.maxHand[seat] = Math.max(st.maxHand[seat]!, s.hands[seat]!.length);
}

export function reshuffle(s: RoundState, events: GameEvent[]) {
  if (s.discard.length <= 1) return;
  const top = s.discard.pop()!;
  const rng = createRng(s.rngState);
  // Lá Đổi màu không lưu màu đã chọn trên lá, nên quay về bộ rút là đã "mất màu".
  s.drawPile = shuffle(s.discard, rng);
  s.rngState = rng.state();
  s.discard = [top];
  events.push({ type: "reshuffled", count: s.drawPile.length });
}

/** Chuyển lượt. Hỗn loạn: mỗi lần chuyển lượt là một nhịp của Mây Giông, Nhật Thực và biến cố. */
export function endTurn(s: RoundState, seat: number, events: GameEvent[], steps = 1) {
  s.current = seatAfter(s, seat, steps);
  s.drawnCardId = null;
  s.hasDrawn = false;
  s.preCalled = null;
  if (s.chaos) tick(s, events);
}

function tick(s: RoundState, events: GameEvent[]) {
  const c = s.chaos!;
  c.ghostCooldown = c.ghostCooldown.map((v) => Math.max(0, v - 1));
  if (c.lock) {
    c.lock.turnsLeft--;
    if (c.lock.turnsLeft <= 0) c.lock = null;
  }
  for (const e of c.effects) e.turnsLeft--;
  c.effects = c.effects.filter((e) => e.turnsLeft > 0);
  const bomb = c.bomb;
  if (bomb) {
    bomb.turnsLeft--;
    if (bomb.turnsLeft <= 0) {
      c.bomb = null;
      c.stats.bombHits[bomb.holder]!++;
      events.push({ type: "bomb", seat: bomb.holder, what: "exploded", power: bomb.power });
      addHit(s, bomb.holder, bomb.power, [], null, "bomb", events);
    } else {
      bomb.holder = seatAfter(s, bomb.holder);
      events.push({ type: "bomb", seat: bomb.holder, what: "moved", power: bomb.power });
    }
  }
}

export function holdsMirror(s: RoundState, seat: number): boolean {
  return s.hands[seat]!.some((c) => c.type === "action" && c.kind === "guong");
}

/**
 * Hỗn loạn: một đòn bắt rút (hoặc nhận lá tặng) nhắm vào `seat`. Người có Phản Quang được
 * 3 giây để dội (bàn dừng chờ); không có thì chịu ngay.
 */
export function addHit(
  s: RoundState,
  seat: number,
  amount: number,
  cards: Card[],
  from: number | null,
  reason: HitReason,
  events: GameEvent[],
) {
  const c = s.chaos!;
  if (c.eliminated.includes(seat)) {
    s.drawPile.unshift(...cards);
    return;
  }
  if (amount <= 0 && cards.length === 0) return;
  if (holdsMirror(s, seat)) {
    c.hits.push({ id: c.nextHitId++, seat, amount, cards, from, reason });
    c.interruptSeq++;
    return;
  }
  resolveHit(s, seat, amount, cards, events);
}

export function resolveHit(
  s: RoundState,
  seat: number,
  amount: number,
  cards: Card[],
  events: GameEvent[],
) {
  if (cards.length > 0) {
    // Lá được tặng như bài được chia: không làm bị loại.
    s.hands[seat]!.push(...cards);
    noteHand(s, seat);
    if (s.lastCardWindow?.seat === seat) s.lastCardWindow = null;
  }
  if (amount > 0) {
    if (s.lastCardWindow?.seat === seat) s.lastCardWindow = null;
    drawCards(s, seat, amount, events, "penalty");
  }
}

/** Hỗn loạn: loại người chơi; bài của họ chia đều vòng tròn, bắt đầu từ ghế kế theo chiều chơi. */
export function eliminate(s: RoundState, seat: number, events: GameEvent[]) {
  const c = s.chaos!;
  c.eliminated.push(seat);
  events.push({ type: "eliminated", seat });
  const hand = s.hands[seat]!;
  s.hands[seat] = [];
  if (activeSeats(s).length > 0) {
    let t = seatAfter(s, seat);
    for (const card of hand) {
      s.hands[t]!.push(card);
      t = seatAfter(s, t);
    }
  } else {
    s.drawPile.unshift(...hand);
  }
  for (const h of c.hits.filter((h) => h.seat === seat)) s.drawPile.unshift(...h.cards);
  c.hits = c.hits.filter((h) => h.seat !== seat);
  c.discards = c.discards.filter((d) => d.seat !== seat);
  c.interruptSeq++;
  if (c.bomb && c.bomb.holder === seat) c.bomb.holder = seatAfter(s, seat);
  if (s.lastCardWindow?.seat === seat) s.lastCardWindow = null;
  if (s.preCalled === seat) s.preCalled = null;
  c.ghostCooldown[seat] = 0;
}

export function takeFromHand(s: RoundState, seat: number, cardId: number): Card {
  const card = s.hands[seat]!.find((c) => c.id === cardId);
  if (!card) fail("CARD_NOT_IN_HAND", `Lá ${cardId} không có trên tay`);
  return card;
}

export function checkTurn(s: RoundState, seat: number) {
  if (seat !== s.current) fail("NOT_YOUR_TURN", `Chưa đến lượt ghế ${seat}`);
}

export function isColor(color: unknown): color is CardColor {
  return (COLORS as readonly unknown[]).includes(color);
}
