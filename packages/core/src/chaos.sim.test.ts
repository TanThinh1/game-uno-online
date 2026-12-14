/**
 * Mô phỏng chế độ Hỗn loạn: chơi ngẫu nhiên nhiều ván bằng hành động hợp lệ của mọi ghế
 * (cả cửa sổ phản ứng, hồn ma), kiểm tra bảo toàn lá và ván luôn kết thúc.
 * Đặt CHAOS_SIM=10000 để chạy nhiều ván hơn trên máy.
 */
import { describe, expect, it } from "vitest";
import { fillRandomChoices } from "./chaosRandom.js";
import { deckSizeFor } from "./deck.js";
import { checkCardConservation } from "./invariants.js";
import { createRng, type Rng } from "./rng.js";
import { allZones, applyAction, startRound } from "./round.js";
import type { Action, RoundState } from "./types.js";
import { getLegalActions, getPlayerView } from "./view.js";

function randomAction(s: RoundState, rng: Rng): Action {
  const c = s.chaos!;
  const open = c.hits.length > 0 || c.discards.length > 0;
  const roll = rng.next();
  if (open && roll < 0.15) return { type: "closeInterrupt" };
  if (!open && roll < 0.03) return { type: "timeout" };
  if (roll < 0.05 && s.lastCardWindow) return { type: "closeLastCardWindow" };
  const legal = Array.from({ length: s.playerCount }, (_, seat) => getLegalActions(s, seat)).flat();
  if (legal.length === 0) return open ? { type: "closeInterrupt" } : { type: "timeout" };
  return fillRandomChoices(s, legal[rng.int(legal.length)]!, rng);
}

export function simulate(seed: number, players: number, maxSteps = 30000) {
  let s = startRound({ playerCount: players, seed, rules: { chaos: true } });
  const total = deckSizeFor(true, players);
  const rng = createRng(seed ^ 0x5bd1e995);
  const seen = new Set<string>();
  let steps = 0;
  for (; steps < maxSteps && s.phase === "playing"; steps++) {
    const action = randomAction(s, rng);
    const res = applyAction(s, action);
    if (!res.ok) throw new Error(`${JSON.stringify(action)} lỗi ${res.error}: ${res.message}`);
    s = res.state;
    for (const e of res.events) seen.add(e.type === "chaosEvent" ? `event:${e.kind}` : e.type);
    const errors = checkCardConservation(allZones(s), total);
    if (errors.length) throw new Error(`seed ${seed} bước ${steps}: ${errors.join("; ")}`);
    if (steps % 25 === 0) for (let p = 0; p < players; p++) getPlayerView(s, p);
  }
  return { state: s, steps, seen };
}

describe("Hỗn loạn: mô phỏng", () => {
  const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process;
  const runs = Number(env?.env.CHAOS_SIM ?? 60);
  it(`${runs} ván ngẫu nhiên 2–6 người đều kết thúc và bảo toàn lá`, () => {
    const seen = new Set<string>();
    let unfinished = 0;
    for (let i = 0; i < runs; i++) {
      const players = 2 + (i % 5);
      const r = simulate(1000 + i, players);
      r.seen.forEach((k) => seen.add(k));
      if (r.state.phase !== "roundOver") unfinished++;
      else {
        const view = getPlayerView(r.state, 0);
        expect(view.chaos!.ranking).toHaveLength(players);
        expect(view.chaos!.ranking[0]).toBe(r.state.winner);
      }
    }
    expect(unfinished).toBe(0);
    for (const k of ["eliminated", "mirrored", "dice", "gift", "bomb", "rain", "faded", "locked"]) {
      expect(seen.has(k), k).toBe(true);
    }
    expect([...seen].filter((k) => k.startsWith("event:")).length).toBeGreaterThan(10);
  }, 120_000);
});
