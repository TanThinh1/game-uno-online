import { createBasicBot, type Bot, type BotLevel } from "./basic.js";
import { createHardBot, type HardBotOptions } from "./hard.js";

export {
  BOT_LEVEL_NAMES,
  botThinkDelayMs,
  createBasicBot,
  type Bot,
  type BotLevel,
} from "./basic.js";
export { createHardBot, type HardBotOptions } from "./hard.js";
export { BOT_PERSONAS, botPersona, type BotPersona } from "./personas.js";

/** Tạo bot theo mức. Mức Khó nhận thêm tuỳ chọn số lần mô phỏng (mặc định đủ nhanh cho điện thoại). */
export function createBot(
  level: BotLevel,
  random: () => number = Math.random,
  hard?: HardBotOptions,
): Bot {
  return level === "kho" ? createHardBot(random, hard) : createBasicBot(level, random);
}
export { createChaosBot } from "./chaos.js";
