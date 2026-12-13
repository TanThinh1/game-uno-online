import type { GameEvent } from "@gamebai/core";
import type { Sfx } from "./audio";

/** Âm thanh và rung cho một loạt sự kiện từ server. Tách riêng để kiểm thử không cần Web Audio. */
export function cuesForEvents(
  events: readonly GameEvent[],
  mySeat: number,
): { sfx: Sfx[]; vibrate: number[] | null } {
  const sfx: Sfx[] = [];
  let vibrate: number[] | null = null;
  for (const e of events) {
    switch (e.type) {
      case "played":
        sfx.push("play");
        break;
      case "drew":
        if (e.reason === "start") sfx.push("deal");
        else if (e.reason === "draw" || e.reason === "timeout") sfx.push("draw");
        else {
          sfx.push("penalty");
          if (e.seat === mySeat) vibrate = [60, 40, 60];
        }
        break;
      case "skipped":
        sfx.push("skip");
        break;
      case "reversed":
      case "rotated":
        sfx.push("reverse");
        break;
      case "reshuffled":
        sfx.push("shuffle");
        break;
      case "called":
        sfx.push("call");
        break;
      case "caught":
        sfx.push("penalty");
        if (e.targetSeat === mySeat) vibrate = [60, 40, 60];
        break;
      case "roundOver":
        sfx.push(e.winner === mySeat ? "win" : "lose");
        break;
      default:
        break;
    }
  }
  // Không phát chồng cùng một tiếng nhiều lần trong một loạt.
  return { sfx: [...new Set(sfx)], vibrate };
}
