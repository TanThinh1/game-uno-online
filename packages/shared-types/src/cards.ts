import type { ActionKind, CardColor, WildKind } from "./brand.js";

export type NumberValue = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type Card =
  | { id: number; type: "number"; color: CardColor; value: NumberValue }
  | { id: number; type: "action"; color: CardColor; kind: ActionKind }
  | { id: number; type: "wild"; kind: WildKind };

/** Luật mở rộng bật tắt được (đặc tả mục 10). Mặc định tất cả tắt. */
export interface RuleSet {
  stackTakeCards: boolean;
  sevenSwapZeroRotate: boolean;
  jumpIn: boolean;
  playAfterDraw: boolean;
  turnSeconds: number;
  targetScore: number;
}

export const DEFAULT_RULES: RuleSet = {
  stackTakeCards: false,
  sevenSwapZeroRotate: false,
  jumpIn: false,
  playAfterDraw: true,
  turnSeconds: 15,
  targetScore: 500,
};
