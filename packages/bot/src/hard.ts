import {
  applyAction,
  createDeck,
  createRng,
  getLegalActions,
  type LegalAction,
  type PlayerAction,
  type PlayerView,
  type Rng,
  type RoundState,
} from "@gamebai/core";
import { COLORS, type Card, type CardColor } from "@gamebai/shared-types";
import { countColors, createBasicBot, PROFILE, strip, type Bot } from "./basic.js";

export interface HardBotOptions {
  /** Tổng số ván mô phỏng cho mỗi quyết định, chia đều cho các nước đi ứng viên. */
  simulations?: number;
  /** Số bước mô phỏng tiếp sau nước đi; hết bước thì chấm theo số lá còn lại. */
  maxSteps?: number;
  /** Ngân sách thời gian mỗi quyết định (ms); quá thì dừng mô phỏng sớm. */
  budgetMs?: number;
}

const now = (): number =>
  (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now();

/** Xác suất người đánh ĐM4 là đánh lén (dùng khi đoán bài để quyết định nghi ngờ). */
const BLUFF_PRIOR = 0.3;

/**
 * Bot Khó: đếm lá (bộ bài trừ bài trên tay và chồng bài đã đánh là các lá chưa biết), đoán bài
 * đối thủ bằng cách chia ngẫu nhiên các lá chưa biết theo đúng số lá mỗi người, rồi với mỗi nước
 * đi ứng viên cho các bot Thường chơi tiếp đến hết ván nhiều lần (Monte Carlo) và chọn nước có
 * tỉ lệ thắng cao nhất. Không bao giờ nhìn bài thật của người khác.
 */
export function createHardBot(
  random: () => number = Math.random,
  options: HardBotOptions = {},
): Bot {
  // Chọn qua công cụ đấu bot (scripts/arena.ts): nhìn ngắn 15 bước nhưng nhiều lần đoán cho
  // kết quả tốt hơn mô phỏng đến hết ván với ít lần đoán.
  const simulations = options.simulations ?? 1600;
  const maxSteps = options.maxSteps ?? 15;
  const budgetMs = options.budgetMs ?? 150;
  const base = createBasicBot("kho", random);
  const p = PROFILE.kho;
  return {
    level: "kho",
    wantsToCatch: () => random() < p.catchChance,
    chooseAction(view, legal) {
      if (legal.length === 0) return null;
      if (view.current !== view.seat || view.phase !== "playing") return null;
      // Hô "Một lá!" trước khi đánh lá áp chót: luôn làm, không cần mô phỏng.
      const call = legal.find((a) => a.type === "callLastCard");
      if (call && view.hand.length === 2) return strip(call);

      const candidates = candidateActions(view, legal);
      if (candidates.length <= 1) return candidates[0] ?? base.chooseAction(view, legal);

      // Cùng một bộ "thế giới" đoán và cùng chuỗi số ngẫu nhiên cho mọi ứng viên (common random
      // numbers): khác biệt điểm phản ánh nước đi chứ không phải may rủi của lần đoán.
      const rng = createRng(Math.floor(random() * 2 ** 32));
      const samples = Math.max(8, Math.floor(simulations / candidates.length));
      const totals = candidates.map(() => 0);
      const deadline = now() + budgetMs;
      for (let i = 0; i < samples && (i < 8 || now() < deadline); i++) {
        const world = sampleWorld(view, legal, rng);
        const seed = rng.int(2 ** 31);
        candidates.forEach((action, k) => {
          totals[k]! += rollout(world, action, view.seat, createRng(seed), maxSteps);
        });
      }
      let best = candidates[0]!;
      let bestScore = -Infinity;
      candidates.forEach((action, k) => {
        if (totals[k]! > bestScore) {
          bestScore = totals[k]!;
          best = action;
        }
      });
      return best;
    },
  };
}

/** Các nước đi đáng cân nhắc. Lá đổi màu chỉ thử với hai màu mình có nhiều nhất để đỡ tốn. */
export function candidateActions(view: PlayerView, legal: readonly LegalAction[]): PlayerAction[] {
  const out: PlayerAction[] = [];
  const counts = countColors(view.hand);
  const colorsByCount = COLORS.slice().sort((a, b) => counts[b] - counts[a]);
  for (const a of legal) {
    if (a.type === "catchLastCard" || a.type === "callLastCard" || a.type === "jumpIn") continue;
    if (a.type === "play" && a.needsColor) {
      const plain = strip(a) as Extract<PlayerAction, { type: "play" }>;
      for (const color of colorsByCount.slice(0, 2)) out.push({ ...plain, chosenColor: color });
      continue;
    }
    out.push(strip(a));
  }
  // Hai lá giống hệt nhau (cùng màu, cùng số) cho kết quả như nhau: chỉ giữ một.
  const byId = new Map(view.hand.map((c) => [c.id, c]));
  const seen = new Set<string>();
  return out.filter((a) => {
    const key =
      a.type === "play"
        ? `${cardKey(byId.get(a.cardId))}:${a.chosenColor ?? ""}`
        : JSON.stringify(a);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function cardKey(c: Card | undefined): string {
  if (!c) return "?";
  if (c.type === "number") return `${c.color}${c.value}`;
  if (c.type === "action") return `${c.color}${c.kind}`;
  return c.kind;
}

/** Đoán một trạng thái đầy đủ khớp với góc nhìn: chia ngẫu nhiên các lá chưa biết. */
export function sampleWorld(view: PlayerView, legal: readonly LegalAction[], rng: Rng): RoundState {
  const known = new Set<number>();
  for (const c of view.hand) known.add(c.id);
  for (const c of view.discard) known.add(c.id);
  const unknown = createDeck().filter((c) => !known.has(c.id));
  for (let i = unknown.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [unknown[i], unknown[j]] = [unknown[j]!, unknown[i]!];
  }
  const hands: Card[][] = view.players.map((pl) =>
    pl.seat === view.seat ? view.hand.slice() : unknown.splice(0, pl.handCount),
  );
  const pending = view.pendingPenalty;
  const preCalled =
    view.hand.length === 2 && !legal.some((a) => a.type === "callLastCard") ? view.seat : null;
  return {
    rules: { ...view.rules },
    playerCount: view.players.length,
    dealer: view.dealer,
    drawPile: unknown,
    discard: view.discard.slice(),
    hands,
    current: view.current,
    direction: view.direction,
    currentColor: view.currentColor,
    phase: "playing",
    rngState: rng.int(2 ** 31),
    drawnCardId: view.drawnCardId,
    hasDrawn: view.hasDrawn,
    pendingPenalty: pending
      ? {
          amount: pending.amount,
          kind: pending.kind,
          challenge: pending.challengeable
            ? { by: view.lastPlayedBy ?? 0, bluff: rng.next() < BLUFF_PRIOR }
            : null,
        }
      : null,
    pendingSwap: view.pendingSwap,
    chaos: null,
    preCalled,
    lastCardWindow: view.lastCardWindow ? { ...view.lastCardWindow } : null,
    timeouts: view.players.map(() => 0),
    lastPlayedBy: view.lastPlayedBy,
    winner: null,
    roundPoints: 0,
  };
}

/**
 * Áp nước đi rồi cho bot Thường chơi mọi ghế đến hết ván. Điểm: 1 nếu mình thắng; chưa xong thì
 * điểm nhỏ theo số lá còn lại so với đối thủ ít lá nhất.
 */
function rollout(
  start: RoundState,
  action: PlayerAction,
  me: number,
  rng: Rng,
  maxSteps: number,
): number {
  const first = applyAction(start, action);
  if (!first.ok) return -1;
  let s = first.state;
  const random = () => rng.next();
  const policy = createBasicBot("thuong", random);
  for (let step = 0; step < maxSteps && s.phase === "playing"; step++) {
    if (s.lastCardWindow && !s.lastCardWindow.called && s.lastCardWindow.seat !== me) {
      // Đối thủ quên hô: mình bắt (bot Khó luôn để ý).
      const res = applyAction(s, {
        type: "catchLastCard",
        seat: me,
        targetSeat: s.lastCardWindow.seat,
      });
      if (res.ok) {
        s = res.state;
        continue;
      }
    }
    const seat = s.current;
    const legal = getLegalActions(s, seat);
    const a = policy.chooseAction(viewLite(s, seat), legal);
    if (!a) break;
    const res = applyAction(s, a);
    if (!res.ok) break;
    s = res.state;
  }
  if (s.phase === "roundOver") return s.winner === me ? 1 : 0;
  const mine = s.hands[me]!.length;
  const others = Math.min(...s.hands.filter((_, i) => i !== me).map((h) => h.length));
  return 0.5 + Math.max(-0.4, Math.min(0.4, (others - mine) / 20));
}

/** Góc nhìn rút gọn cho bot Thường trong mô phỏng (không chép mảng để chạy nhanh). */
function viewLite(s: RoundState, seat: number): PlayerView {
  return {
    seat,
    hand: s.hands[seat]!,
    players: s.hands.map((h, i) => ({ seat: i, handCount: h.length })),
    topCard: s.discard[s.discard.length - 1]!,
    discard: s.discard,
    currentColor: s.currentColor as CardColor | null,
    current: s.current,
    direction: s.direction,
    dealer: s.dealer,
    drawPileCount: s.drawPile.length,
    phase: s.phase,
    rules: s.rules,
    pendingPenalty: s.pendingPenalty
      ? {
          amount: s.pendingPenalty.amount,
          kind: s.pendingPenalty.kind,
          challengeable: s.pendingPenalty.challenge !== null,
        }
      : null,
    pendingSwap: s.pendingSwap,
    chaos: null,
    drawnCardId: s.current === seat ? s.drawnCardId : null,
    hasDrawn: s.current === seat && s.hasDrawn,
    lastCardWindow: s.lastCardWindow,
    lastPlayedBy: s.lastPlayedBy,
    winner: s.winner,
    roundPoints: s.roundPoints,
  };
}
