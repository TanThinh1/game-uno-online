/**
 * Cho bot đấu nhau để đo tỉ lệ thắng và thời gian mỗi nước.
 *   pnpm --filter @gamebai/bot arena kho de 1000
 *   pnpm --filter @gamebai/bot arena kho thuong 500 --sims 120
 */
import { runArena } from "../src/arena.js";
import type { BotLevel } from "../src/basic.js";

const args = process.argv.slice(2);
const level = (x: string | undefined, d: BotLevel): BotLevel =>
  x === "de" || x === "thuong" || x === "kho" ? x : d;
const a = level(args[0], "kho");
const b = level(args[1], "de");
const games = Number(args[2] ?? 200);
const simsAt = args.indexOf("--sims");
const sims = simsAt >= 0 ? Number(args[simsAt + 1]) : undefined;

const t0 = performance.now();
const r = runArena(a, b, games, { hard: sims ? { simulations: sims } : undefined });
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
console.log(`${a} đấu ${b}, ${r.games} ván (2 người, đổi lượt đi trước):`);
console.log(`  ${a} thắng ${pct(r.winRate)}, lỗi ${r.errors}, ván không xong ${r.unfinished}`);
for (const d of r.decisionMs) {
  console.log(
    `  thời gian mỗi nước của ${d.level}: trung bình ${d.avg.toFixed(1)} ms, p95 ${d.p95.toFixed(1)} ms, lớn nhất ${d.max.toFixed(1)} ms`,
  );
}
console.log(`  tổng ${((performance.now() - t0) / 1000).toFixed(1)} giây`);
