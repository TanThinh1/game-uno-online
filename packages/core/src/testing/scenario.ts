/**
 * Công cụ dựng ván theo ký hiệu của đặc tả (mục 14), chỉ dùng cho kiểm thử.
 * Mã lá: "T5" (Tím 5), "C-chan", "N-dao", "H-rut2", "DM" (Đổi màu), "DM4".
 * Màu: T Tím, C Cam, N Ngọc, H Hồng.
 */
import { DEFAULT_RULES, type Card, type CardColor, type RuleSet } from "@gamebai/shared-types";
import { createDeck, DECK_SIZE } from "../deck.js";
import { checkCardConservation } from "../invariants.js";
import { allZones, applyAction } from "../round.js";
import type { Action, ActionResult, RoundState } from "../types.js";

const COLOR_CODE: Record<string, CardColor> = { T: "tim", C: "cam", N: "ngoc", H: "hong" };

function matches(card: Card, code: string): boolean {
  if (code === "DM") return card.type === "wild" && card.kind === "doimau";
  if (code === "DM4") return card.type === "wild" && card.kind === "doimau4";
  const color = COLOR_CODE[code[0]!];
  if (!color || card.type === "wild" || card.color !== color) return false;
  const rest = code.slice(1);
  if (/^\d$/.test(rest)) return card.type === "number" && card.value === Number(rest);
  const kind = { "-chan": "chan", "-dao": "daochieu", "-rut2": "rut2" }[rest];
  if (!kind) throw new Error(`Mã lá không hợp lệ: ${code}`);
  return card.type === "action" && card.kind === kind;
}

/** Kho lá chưa dùng; mỗi lần lấy một lá khớp mã. */
export class CardPool {
  private readonly left: Card[] = createDeck();

  take(code: string): Card {
    const i = this.left.findIndex((c) => matches(c, code));
    if (i < 0) throw new Error(`Hết lá ${code}`);
    return this.left.splice(i, 1)[0]!;
  }

  /** Lấy lá bất kỳ không khớp bộ lọc (để làm bài "độn"). */
  takeWhere(pred: (c: Card) => boolean): Card {
    const i = this.left.findIndex(pred);
    if (i < 0) throw new Error("Không còn lá phù hợp");
    return this.left.splice(i, 1)[0]!;
  }

  rest(): Card[] {
    return this.left.splice(0);
  }
}

export interface ScenarioOptions {
  players: number;
  /** Bài trên tay từng ghế, theo mã lá. Ghế không ghi nhận một lá số 8 hoặc 9. */
  hands: string[][];
  /** Lá đỉnh chồng bài. */
  top: string;
  /** Màu hiện tại; mặc định là màu lá đỉnh (null nếu lá đỉnh là Đổi màu). */
  color?: CardColor | null;
  current?: number;
  direction?: 1 | -1;
  dealer?: number;
  rules?: Partial<RuleSet>;
  /** Lá trên cùng bộ rút, rút theo thứ tự trong mảng. */
  drawTop?: string[];
  /** Lá còn lại để ở đâu: bộ rút (mặc định), dưới lá đỉnh chồng bài, hay trên tay một ghế. */
  restTo?: "draw" | "discard" | number;
}

export function scenario(o: ScenarioOptions): RoundState {
  const pool = new CardPool();
  const hands = o.hands.map((h) => h.map((code) => pool.take(code)));
  const top = pool.take(o.top);
  const drawTop = (o.drawTop ?? []).map((code) => pool.take(code)).reverse();
  // Ghế không ghi bài nhận một lá số 8 hoặc 9 để không ai có 0 lá ngoài ý muốn.
  while (hands.length < o.players) {
    hands.push([pool.takeWhere((c) => c.type === "number" && c.value >= 8)]);
  }
  const rest = pool.rest();
  let drawPile = [...drawTop];
  let discard = [top];
  if (o.restTo === "discard") discard = [...rest, top];
  else if (typeof o.restTo === "number") hands[o.restTo]!.push(...rest);
  else drawPile = [...rest, ...drawTop];

  const state: RoundState = {
    rules: { ...DEFAULT_RULES, ...o.rules },
    playerCount: o.players,
    dealer: o.dealer ?? o.players - 1,
    drawPile,
    discard,
    hands,
    current: o.current ?? 0,
    direction: o.direction ?? 1,
    currentColor: o.color !== undefined ? o.color : top.type === "wild" ? null : top.color,
    phase: "playing",
    rngState: 12345,
    drawnCardId: null,
    hasDrawn: false,
    pendingPenalty: null,
    pendingSwap: null,
    preCalled: null,
    lastCardWindow: null,
    timeouts: Array.from({ length: o.players }, () => 0),
    chaos: null,
    lastPlayedBy: null,
    winner: null,
    roundPoints: 0,
  };
  assertConserved(state);
  return state;
}

export function assertConserved(state: RoundState) {
  const errors = checkCardConservation(allZones(state));
  if (errors.length) throw new Error(errors.join("; "));
}

/** Áp dụng và đòi hỏi thành công; trả về trạng thái mới. */
export function ok(state: RoundState, action: Action): RoundState {
  const res = applyAction(state, action);
  if (!res.ok) throw new Error(`Mong thành công nhưng lỗi ${res.error}: ${res.message}`);
  assertConserved(res.state);
  return res.state;
}

/** Áp dụng và đòi hỏi lỗi; trả về mã lỗi. */
export function err(state: RoundState, action: Action): string {
  const res: ActionResult = applyAction(state, action);
  if (res.ok) throw new Error(`Mong lỗi nhưng hành động ${action.type} thành công`);
  return res.error;
}

/** id của lá đầu tiên trên tay ghế khớp mã. */
export function idOf(state: RoundState, seat: number, code: string): number {
  const card = state.hands[seat]!.find((c) => matches(c, code));
  if (!card) throw new Error(`Ghế ${seat} không có lá ${code}`);
  return card.id;
}

/** Bộ bài 108 lá sao cho lá lật đầu ván là lá có mã `code` (dùng với startRound({deck})). */
export function deckWithFirst(code: string, players: number): Card[] {
  const pool = new CardPool();
  const first = pool.take(code);
  const rest = pool.rest();
  const dealt = rest.splice(rest.length - 7 * players);
  const deck = [...rest, first, ...dealt];
  if (deck.length !== DECK_SIZE) throw new Error("Bộ bài sai");
  return deck;
}

export { matches as cardMatches };
