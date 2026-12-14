import type { AnyActionKind, AnyWildKind, CardColor } from "./brand.js";

export type NumberValue = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type Card =
  | { id: number; type: "number"; color: CardColor; value: NumberValue }
  | { id: number; type: "action"; color: CardColor; kind: AnyActionKind }
  | { id: number; type: "wild"; kind: AnyWildKind };

/** Luật mở rộng bật tắt được (đặc tả mục 10). Mặc định tất cả tắt. */
export interface RuleSet {
  stackTakeCards: boolean;
  sevenSwapZeroRotate: boolean;
  jumpIn: boolean;
  playAfterDraw: boolean;
  turnSeconds: number;
  targetScore: number;
  /** Chế độ Hỗn loạn (tài liệu thiết kế 14/12/2026): 1 ván, lá mới, biến cố, loại người. */
  chaos: boolean;
}

export const DEFAULT_RULES: RuleSet = {
  stackTakeCards: false,
  sevenSwapZeroRotate: false,
  jumpIn: false,
  playAfterDraw: true,
  turnSeconds: 15,
  targetScore: 500,
  chaos: false,
};
