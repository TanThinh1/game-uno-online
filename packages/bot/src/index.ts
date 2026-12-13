/**
 * Giao diện chung cho bot (luồng 3 làm mức Dễ, Thường; luồng 4 làm mức Khó).
 * Bot chỉ nhận góc nhìn của chính nó, không bao giờ thấy bài người khác.
 */
export type BotLevel = "de" | "thuong" | "kho";

export interface Bot<View, Action> {
  readonly level: BotLevel;
  chooseAction(view: View, legal: readonly Action[]): Action;
}

/** Độ trễ giả lập để bot giống người (0,6 đến 1,5 giây). */
export function botThinkDelayMs(random: () => number = Math.random): number {
  return Math.round(600 + random() * 900);
}
