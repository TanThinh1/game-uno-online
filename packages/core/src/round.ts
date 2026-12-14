import {
  COLORS,
  DEFAULT_RULES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type Card,
  type CardColor,
  type RuleSet,
} from "@gamebai/shared-types";
import {
  breakRain,
  chaosAcceptHit,
  chaosAfterAction,
  chaosDiscard,
  chaosMirror,
  chaosPlay,
  chaosWinner,
  closeInterrupt,
  ghostCharge,
  initialChaosState,
  interruptOpen,
  mustPlay,
  onCaught,
} from "./chaos.js";
import { cardPoints, createChaosDeck, createDeck, HAND_SIZE, isChaosCard } from "./deck.js";
import { checkTurn, drawCards, endTurn, fail, RuleError, takeFromHand } from "./internal.js";
import { createRng, shuffle } from "./rng.js";
import {
  activeSeats,
  canStackOn,
  hasColorInHand,
  hasLasting,
  isIdenticalToTop,
  matchesTop,
  seatAfter,
} from "./rules.js";
import type { Action, ActionResult, GameEvent, PlayExtra, RoundState } from "./types.js";

export interface StartRoundOptions {
  playerCount: number;
  seed: number;
  /** Ghế người chia, mặc định 0 (đặc tả mục 2). */
  dealer?: number;
  rules?: Partial<RuleSet>;
  /**
   * Thứ tự bộ bài có sẵn thay cho xáo (chỉ dùng cho kiểm thử). Lá trên cùng là phần tử cuối.
   * Phải là đủ 108 lá.
   */
  deck?: readonly Card[];
}

/** Ghép luật mở rộng với mặc định và kiểm tra giới hạn (đặc tả mục 10). */
export function resolveRules(partial: Partial<RuleSet> = {}): RuleSet {
  const rules: RuleSet = { ...DEFAULT_RULES, ...partial };
  if (rules.chaos) {
    // Hỗn loạn: 1 ván, chỉ bật Cộng dồn (và rút xong đánh ngay như thường).
    rules.stackTakeCards = true;
    rules.sevenSwapZeroRotate = false;
    rules.jumpIn = false;
    rules.playAfterDraw = true;
    rules.targetScore = 0;
  }
  if (!Number.isInteger(rules.turnSeconds) || rules.turnSeconds < 10 || rules.turnSeconds > 60) {
    throw new RangeError(`turnSeconds phải từ 10 đến 60: ${rules.turnSeconds}`);
  }
  if (!Number.isInteger(rules.targetScore) || rules.targetScore < 0) {
    throw new RangeError(`targetScore phải là số nguyên không âm: ${rules.targetScore}`);
  }
  return rules;
}

/** Chia bài và lật lá đầu (đặc tả mục 2). */
export function startRound(options: StartRoundOptions): RoundState {
  const { playerCount, seed } = options;
  const dealer = options.dealer ?? 0;
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new RangeError(`Số người phải từ ${MIN_PLAYERS} đến ${MAX_PLAYERS}: ${playerCount}`);
  }
  if (!Number.isInteger(dealer) || dealer < 0 || dealer >= playerCount) {
    throw new RangeError(`Ghế người chia không hợp lệ: ${dealer}`);
  }
  const rules = resolveRules(options.rules);
  const rng = createRng(seed);
  const fresh = rules.chaos ? createChaosDeck(playerCount) : createDeck();
  let pile = options.deck ? options.deck.slice() : shuffle(fresh, rng);

  const hands: Card[][] = Array.from({ length: playerCount }, () => []);
  for (let i = 0; i < HAND_SIZE; i++) {
    for (let p = 1; p <= playerCount; p++) {
      hands[(dealer + p) % playerCount]!.push(pile.pop()!);
    }
  }

  // Lá đầu là ĐM4 thì trả về bộ rút, xáo lại, lật lá khác.
  let first = pile.pop()!;
  // Hỗn loạn: lá mới cũng không được làm lá lật đầu.
  while ((first.type === "wild" && first.kind === "doimau4") || isChaosCard(first)) {
    pile.push(first);
    pile = shuffle(pile, rng);
    first = pile.pop()!;
  }

  const state: RoundState = {
    rules,
    playerCount,
    dealer,
    drawPile: pile,
    discard: [first],
    hands,
    current: (dealer + 1) % playerCount,
    direction: 1,
    currentColor: first.type === "wild" ? null : first.color,
    phase: "playing",
    rngState: rng.state(),
    drawnCardId: null,
    hasDrawn: false,
    pendingPenalty: null,
    pendingSwap: null,
    preCalled: null,
    lastCardWindow: null,
    timeouts: Array.from({ length: playerCount }, () => 0),
    lastPlayedBy: null,
    winner: null,
    roundPoints: 0,
    chaos: rules.chaos ? initialChaosState(playerCount) : null,
  };

  const firstPlayer = state.current;
  if (first.type === "action") {
    if (first.kind === "chan") {
      state.current = seatAfter(state, firstPlayer);
    } else if (first.kind === "daochieu") {
      state.direction = -1;
      state.current = dealer;
    } else {
      drawCards(state, firstPlayer, 2, [], "start");
      if (state.chaos) state.chaos.stats.drawn[firstPlayer] = 2;
      state.current = seatAfter(state, firstPlayer);
    }
  }
  return state;
}

const TURN_ACTIONS = new Set<Action["type"]>([
  "play",
  "draw",
  "pass",
  "challenge",
  "acceptPenalty",
  "swapWith",
  "jumpIn",
  "timeout",
]);

/**
 * Áp dụng một hành động lên ván. Hàm thuần: không đổi `state` truyền vào.
 * Hành động sai trả về lỗi và không có trạng thái mới (đặc tả mục 12).
 */
export function applyAction(state: RoundState, action: Action): ActionResult {
  if (state.phase === "roundOver") {
    return { ok: false, error: "ROUND_OVER", message: "Ván đã kết thúc" };
  }
  const s = cloneState(state);
  const events: GameEvent[] = [];
  try {
    if ("seat" in action) checkSeat(s, action.seat);
    if (s.chaos && TURN_ACTIONS.has(action.type)) {
      if (interruptOpen(s)) fail("PENDING_DECISION", "Đang chờ cửa sổ phản ứng");
      if ("seat" in action && s.chaos.eliminated.includes(action.seat)) {
        fail("NOT_YOUR_TURN", "Người đã bị loại không đánh được");
      }
    }
    if (TURN_ACTIONS.has(action.type) && s.lastCardWindow) {
      // Cửa sổ bắt lỗi đóng khi người kế tiếp làm hành động đầu tiên (mục 7).
      events.push({ type: "windowClosed", seat: s.lastCardWindow.seat });
      s.lastCardWindow = null;
    }
    switch (action.type) {
      case "play":
        checkTurn(s, action.seat);
        play(s, action.seat, action.cardId, action.chosenColor, events, false, action.extra);
        break;
      case "draw":
        draw(s, action.seat, events);
        break;
      case "pass":
        pass(s, action.seat, events);
        break;
      case "challenge":
        challenge(s, action.seat, events);
        break;
      case "acceptPenalty":
        checkTurn(s, action.seat);
        acceptPenalty(s, action.seat, events);
        break;
      case "swapWith":
        swapWith(s, action.seat, action.targetSeat, events);
        break;
      case "jumpIn":
        jumpIn(s, action.seat, action.cardId, action.chosenColor, events, action.extra);
        break;
      case "callLastCard":
        callLastCard(s, action.seat, events);
        break;
      case "catchLastCard":
        catchLastCard(s, action.seat, action.targetSeat, events);
        break;
      case "timeout":
        timeout(s, events);
        break;
      case "closeLastCardWindow":
        // Đóng ở trên nếu là hành động lượt; ở đây đóng do hết 3 giây.
        if (s.lastCardWindow) {
          events.push({ type: "windowClosed", seat: s.lastCardWindow.seat });
          s.lastCardWindow = null;
        }
        break;
      case "mirror":
        chaosMirror(s, action.seat, action.hitId, action.cardId, action.targetSeat, events);
        break;
      case "acceptHit":
        chaosAcceptHit(s, action.seat, action.hitId, events);
        break;
      case "discardCards":
        chaosDiscard(s, action.seat, action.cardIds, events);
        break;
      case "ghostCharge":
        ghostCharge(s, action.seat, events);
        break;
      case "closeInterrupt":
        if (!s.chaos) fail("RULE_DISABLED", "Chỉ có ở chế độ Hỗn loạn");
        closeInterrupt(s, events);
        break;
    }
    if ("seat" in action && TURN_ACTIONS.has(action.type)) s.timeouts[action.seat] = 0;
    chaosAfterAction(s, events);
    checkRoundEnd(s, events);
  } catch (err) {
    if (err instanceof RuleError) return { ok: false, error: err.code, message: err.message };
    throw err;
  }
  return { ok: true, state: s, events };
}

/** Sao chép sâu trạng thái. Lá bài là dữ liệu bất biến nên dùng chung được. */
export function cloneState(state: RoundState): RoundState {
  return {
    ...state,
    rules: { ...state.rules },
    drawPile: state.drawPile.slice(),
    discard: state.discard.slice(),
    hands: state.hands.map((h) => h.slice()),
    timeouts: state.timeouts.slice(),
    pendingPenalty: state.pendingPenalty
      ? {
          ...state.pendingPenalty,
          challenge: state.pendingPenalty.challenge ? { ...state.pendingPenalty.challenge } : null,
        }
      : null,
    lastCardWindow: state.lastCardWindow ? { ...state.lastCardWindow } : null,
    chaos: state.chaos ? cloneChaos(state.chaos) : null,
  };
}

function cloneChaos(c: NonNullable<RoundState["chaos"]>): NonNullable<RoundState["chaos"]> {
  return {
    ...c,
    eliminated: c.eliminated.slice(),
    bomb: c.bomb ? { ...c.bomb } : null,
    lock: c.lock ? { ...c.lock } : null,
    effects: c.effects.map((e) => ({ ...e })),
    rain: c.rain ? { ...c.rain } : null,
    hits: c.hits.map((h) => ({ ...h, cards: h.cards.slice() })),
    discards: c.discards.map((d) => ({ ...d })),
    ghostCooldown: c.ghostCooldown.slice(),
    lastEvent: c.lastEvent ? { ...c.lastEvent } : null,
    stats: {
      mirrors: c.stats.mirrors.slice(),
      bombHits: c.stats.bombHits.slice(),
      ghostCharges: c.stats.ghostCharges.slice(),
      storms: c.stats.storms.slice(),
      drawn: c.stats.drawn.slice(),
      maxHand: c.stats.maxHand.slice(),
    },
  };
}

function checkSeat(s: RoundState, seat: number) {
  if (!Number.isInteger(seat) || seat < 0 || seat >= s.playerCount) {
    fail("NOT_YOUR_TURN", `Ghế không hợp lệ: ${seat}`);
  }
}

function checkNoDecision(s: RoundState) {
  if (s.pendingPenalty) fail("PENDING_DECISION", "Đang phải chấp nhận hoặc nghi ngờ phạt");
  if (s.pendingSwap !== null) fail("PENDING_DECISION", "Đang phải chọn người đổi bài");
  if (s.chaos?.rain) fail("PENDING_DECISION", "Đang có Mưa Rào: nối hoặc chịu");
  if (interruptOpen(s)) fail("PENDING_DECISION", "Đang chờ cửa sổ phản ứng");
}

function checkColor(color: CardColor | undefined): CardColor {
  if (color === undefined || !COLORS.includes(color)) {
    fail("COLOR_REQUIRED", "Đánh lá Đổi màu phải chọn màu");
  }
  return color;
}

function play(
  s: RoundState,
  seat: number,
  cardId: number,
  chosenColor: CardColor | undefined,
  events: GameEvent[],
  jumpedIn: boolean,
  extra?: PlayExtra,
) {
  if (s.chaos) {
    chaosPlay(s, seat, cardId, chosenColor, extra, events, jumpedIn);
    return;
  }
  if (s.pendingSwap !== null) fail("PENDING_DECISION", "Đang phải chọn người đổi bài");
  const hand = s.hands[seat]!;
  const card = takeFromHand(s, seat, cardId);
  const stacking = s.pendingPenalty !== null;
  if (stacking) {
    if (!canStackOn(s, card)) fail("ILLEGAL_CARD", "Đang có phạt: chỉ được chấp nhận hoặc dồn");
  } else {
    if (s.drawnCardId !== null && cardId !== s.drawnCardId) {
      fail("ONLY_DRAWN_CARD", "Sau khi rút chỉ được đánh lá vừa rút");
    }
    if (!matchesTop(s, card)) fail("ILLEGAL_CARD", "Lá không hợp lệ");
  }
  const color = card.type === "wild" ? checkColor(chosenColor) : card.color;
  const bluff =
    card.type === "wild" &&
    card.kind === "doimau4" &&
    !stacking &&
    hasColorInHand(hand, s.currentColor, card.id);

  hand.splice(hand.indexOf(card), 1);
  s.discard.push(card);
  s.lastPlayedBy = seat;
  s.currentColor = color;
  s.drawnCardId = null;
  s.hasDrawn = false;
  events.push({
    type: "played",
    seat,
    card,
    ...(card.type === "wild" ? { chosenColor: color } : {}),
    ...(jumpedIn ? { jumpIn: true } : {}),
  });

  if (hand.length === 1) s.lastCardWindow = { seat, called: s.preCalled === seat };
  s.preCalled = null;

  const next = seatAfter(s, seat);
  if (card.type === "number") {
    const special = s.rules.sevenSwapZeroRotate && hand.length > 0;
    if (special && card.value === 7) {
      // Chờ người đánh chọn người đổi bài; chưa mở cửa sổ bắt lỗi vì tay sắp đổi.
      s.lastCardWindow = null;
      s.pendingSwap = seat;
      s.current = seat;
      return;
    }
    if (special && card.value === 0) {
      rotateHands(s, events);
    }
    endTurn(s, seat, events);
    return;
  }
  if (card.type === "action") {
    if (card.kind === "chan") {
      events.push({ type: "skipped", seat: next });
      endTurn(s, seat, events, 2);
    } else if (card.kind === "daochieu") {
      s.direction = s.direction === 1 ? -1 : 1;
      events.push({ type: "reversed", direction: s.direction });
      if (s.playerCount === 2) {
        events.push({ type: "skipped", seat: next });
        endTurn(s, seat, events, 2);
      } else {
        endTurn(s, seat, events);
      }
    } else if (s.rules.stackTakeCards) {
      s.pendingPenalty = {
        amount: (s.pendingPenalty?.amount ?? 0) + 2,
        kind: "rut2",
        challenge: null,
      };
      endTurn(s, seat, events);
    } else {
      drawCards(s, next, 2, events, "penalty");
      events.push({ type: "skipped", seat: next });
      endTurn(s, seat, events, 2);
    }
    return;
  }
  if (card.kind === "doimau4") {
    s.pendingPenalty = stacking
      ? { amount: s.pendingPenalty!.amount + 4, kind: "doimau4", challenge: null }
      : { amount: 4, kind: "doimau4", challenge: { by: seat, bluff } };
  }
  endTurn(s, seat, events);
}

function rotateHands(s: RoundState, events: GameEvent[]) {
  const rotated: Card[][] = Array.from({ length: s.playerCount }, () => []);
  for (let i = 0; i < s.playerCount; i++) rotated[seatAfter(s, i)] = s.hands[i]!;
  s.hands = rotated;
  // Có 1 lá do xoay bài thì không phải hô (mục 7.5).
  s.lastCardWindow = null;
  events.push({ type: "rotated", direction: s.direction });
}

function draw(s: RoundState, seat: number, events: GameEvent[]) {
  checkTurn(s, seat);
  if (s.pendingPenalty || s.chaos?.rain) {
    // Đang bị phạt mà bấm rút thì coi như chấp nhận phạt (Hỗn loạn: gãy chuỗi Mưa Rào).
    acceptPenalty(s, seat, events);
    return;
  }
  checkNoDecision(s);
  if (s.hasDrawn) fail("ALREADY_DRAWN", "Mỗi lượt chỉ được rút 1 lá");
  if (s.chaos && mustPlay(s, seat)) fail("MUST_PLAY", "Hạn Hán: có lá đánh được thì phải đánh");
  const [card] = drawCards(s, seat, 1, events, "draw");
  s.preCalled = null;
  if (s.chaos?.eliminated.includes(seat)) return;
  if (card && s.rules.playAfterDraw && matchesTop(s, card)) {
    s.hasDrawn = true;
    s.drawnCardId = card.id;
    return;
  }
  endTurn(s, seat, events);
}

function pass(s: RoundState, seat: number, events: GameEvent[]) {
  checkTurn(s, seat);
  checkNoDecision(s);
  if (!s.hasDrawn) fail("MUST_DRAW_FIRST", "Phải rút trước khi bỏ lượt");
  if (s.chaos && mustPlay(s, seat)) fail("MUST_PLAY", "Hạn Hán: có lá đánh được thì phải đánh");
  events.push({ type: "passed", seat });
  endTurn(s, seat, events);
}

function challenge(s: RoundState, seat: number, events: GameEvent[]) {
  checkTurn(s, seat);
  const info = s.pendingPenalty?.challenge;
  if (!info) fail("NO_PENDING_PENALTY", "Không có lá Đổi màu rút 4 để nghi ngờ");
  const amount = s.pendingPenalty!.amount;
  s.pendingPenalty = null;
  events.push({ type: "challenged", seat, targetSeat: info.by, success: info.bluff });
  if (info.bluff) {
    // Nghi ngờ đúng: người đánh rút 4, người nghi ngờ đi lượt của mình (mục 6).
    drawCards(s, info.by, amount, events, "challenge");
    return;
  }
  drawCards(s, seat, amount + 2, events, "challenge");
  events.push({ type: "skipped", seat });
  endTurn(s, seat, events);
}

function acceptPenalty(s: RoundState, seat: number, events: GameEvent[]) {
  if (!s.pendingPenalty && s.chaos?.rain) {
    // Gãy chuỗi Mưa Rào: rút xong vẫn đi lượt của mình.
    breakRain(s, seat, events);
    return;
  }
  const pending = s.pendingPenalty;
  if (!pending) fail("NO_PENDING_PENALTY", "Không có phạt đang chờ");
  s.pendingPenalty = null;
  drawCards(s, seat, pending.amount, events, "penalty");
  events.push({ type: "skipped", seat });
  endTurn(s, seat, events);
}

function swapWith(s: RoundState, seat: number, target: number, events: GameEvent[]) {
  if (!s.rules.sevenSwapZeroRotate) fail("RULE_DISABLED", "Luật 7 đổi bài đang tắt");
  checkTurn(s, seat);
  if (s.pendingSwap !== seat) fail("INVALID_TARGET", "Không có lượt đổi bài đang chờ");
  if (!Number.isInteger(target) || target < 0 || target >= s.playerCount || target === seat) {
    fail("INVALID_TARGET", `Không đổi bài được với ghế ${target}`);
  }
  const mine = s.hands[seat]!;
  s.hands[seat] = s.hands[target]!;
  s.hands[target] = mine;
  s.pendingSwap = null;
  s.lastCardWindow = null;
  events.push({ type: "swapped", seat, targetSeat: target });
  endTurn(s, seat, events);
}

/** Đánh chặn đang bật: luật mở rộng, hoặc biến cố Mưa Bóng Mây của chế độ Hỗn loạn. */
export function jumpInEnabled(s: RoundState): boolean {
  return s.rules.jumpIn || hasLasting(s, "muabongmay");
}

function jumpIn(
  s: RoundState,
  seat: number,
  cardId: number,
  chosenColor: CardColor | undefined,
  events: GameEvent[],
  extra?: PlayExtra,
) {
  if (!jumpInEnabled(s)) fail("RULE_DISABLED", "Luật đánh chặn đang tắt");
  if (seat === s.current) {
    play(s, seat, cardId, chosenColor, events, false, extra);
    return;
  }
  checkNoDecision(s);
  const card = takeFromHand(s, seat, cardId);
  if (!isIdenticalToTop(s, card)) fail("ILLEGAL_CARD", "Chỉ đánh chặn bằng lá giống hệt lá đỉnh");
  events.push({ type: "skipped", seat: s.current });
  s.current = seat;
  s.drawnCardId = null;
  s.hasDrawn = false;
  s.preCalled = null;
  play(s, seat, cardId, chosenColor, events, true, extra);
}

function callLastCard(s: RoundState, seat: number, events: GameEvent[]) {
  const w = s.lastCardWindow;
  if (w && w.seat === seat && !w.called) {
    w.called = true;
    events.push({ type: "called", seat });
  } else if (
    s.current === seat &&
    s.hands[seat]!.length === 2 &&
    s.pendingPenalty === null &&
    s.pendingSwap === null &&
    s.preCalled !== seat
  ) {
    s.preCalled = seat;
    events.push({ type: "called", seat });
  }
  // Ngoài hai trường hợp trên: không có tác dụng, không phạt (mục 7.4).
}

function catchLastCard(s: RoundState, seat: number, target: number, events: GameEvent[]) {
  const w = s.lastCardWindow;
  if (!w || w.seat !== target || w.called || seat === target) {
    fail("CANNOT_CATCH", "Không bắt lỗi được lúc này");
  }
  if (s.chaos?.eliminated.includes(seat)) fail("CANNOT_CATCH", "Hồn ma không bắt lỗi được");
  s.lastCardWindow = null;
  events.push({ type: "caught", seat, targetSeat: target });
  drawCards(s, target, 2, events, "caught");
  if (s.chaos) onCaught(s, seat);
}

function timeout(s: RoundState, events: GameEvent[]) {
  const seat = s.current;
  const count = s.timeouts[seat]! + 1;
  events.push({ type: "timedOut", seat });
  if (s.chaos?.rain && !s.pendingPenalty) breakRain(s, seat, events);
  if (interruptOpen(s)) {
    // Người gãy Mưa Rào cầm Phản Quang: lượt kết thúc, cửa sổ phản ứng vẫn chạy.
    endTurn(s, seat, events);
  } else if (s.chaos?.eliminated.includes(seat)) {
    // Bị loại do gãy Mưa Rào: chuyển lượt ở chaosAfterAction.
  } else if (s.pendingPenalty) {
    acceptPenalty(s, seat, events);
  } else if (s.pendingSwap === seat) {
    swapWith(s, seat, fewestCardsSeat(s, seat), events);
  } else if (s.hasDrawn) {
    events.push({ type: "passed", seat });
    endTurn(s, seat, events);
  } else {
    // Rút 1 lá rồi bỏ lượt, không tự đánh lá vừa rút (mục 11).
    drawCards(s, seat, 1, events, "timeout");
    endTurn(s, seat, events);
  }
  s.timeouts[seat] = count;
}

/** Người ít bài nhất, hoà thì ghế gần nhất theo chiều chơi (hết giờ chọn đổi bài, mục 11). */
export function fewestCardsSeat(s: RoundState, seat: number): number {
  let best = seatAfter(s, seat);
  for (let k = 2; k < activeSeats(s).length; k++) {
    const other = seatAfter(s, seat, k);
    if (s.hands[other]!.length < s.hands[best]!.length) best = other;
  }
  return best;
}

function checkRoundEnd(s: RoundState, events: GameEvent[]) {
  if (s.phase !== "playing") return;
  let winner: number | null;
  if (s.chaos) {
    winner = chaosWinner(s);
    if (winner === null) return;
  } else {
    if (s.pendingPenalty || s.pendingSwap !== null) return;
    // Thường chỉ người vừa đánh hết bài có 0 lá. Luật cộng dồn có thể làm hai người cùng hết:
    // khi đó người đánh lá đỉnh thắng.
    const empty = s.hands.map((h, i) => (h.length === 0 ? i : -1)).filter((i) => i >= 0);
    if (empty.length === 0) return;
    winner = s.lastPlayedBy !== null && empty.includes(s.lastPlayedBy) ? s.lastPlayedBy : empty[0]!;
  }
  s.phase = "roundOver";
  s.winner = winner;
  s.roundPoints = s.hands.reduce(
    (sum, hand, i) => (i === winner ? sum : sum + hand.reduce((a, c) => a + cardPoints(c), 0)),
    0,
  );
  s.pendingSwap = null;
  s.pendingPenalty = s.chaos ? null : s.pendingPenalty;
  s.lastCardWindow = null;
  s.drawnCardId = null;
  events.push({ type: "roundOver", winner, points: s.roundPoints });
}

/** Mọi lá đang ở bộ rút, chồng bài, các tay và đòn đang chờ (để kiểm tra bất biến số lá). */
export function allZones(s: RoundState): Card[][] {
  return [s.drawPile, s.discard, ...s.hands, ...(s.chaos?.hits.map((h) => h.cards) ?? [])];
}
