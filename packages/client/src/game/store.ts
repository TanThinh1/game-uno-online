import { create } from "zustand";
import type { Room } from "@colyseus/sdk";
import type { GameEvent } from "@gamebai/core";
import type { LobbyInfo, SeatSnapshot } from "@gamebai/server/protocol";

export type Status = "home" | "connecting" | "room";

export interface Toast {
  id: number;
  text: string;
  kind: "info" | "error";
}

export interface GameStore {
  status: Status;
  /** Đang thử kết nối lại sau khi rớt mạng. */
  reconnecting: boolean;
  room: Room | null;
  lobby: LobbyInfo | null;
  snap: SeatSnapshot | null;
  /** Độ lệch đồng hồ: giờ máy này trừ giờ server (ms). */
  clockSkew: number;
  /** Sự kiện chưa được bàn chơi vẽ hoạt ảnh. */
  pendingEvents: GameEvent[];
  log: string[];
  toasts: Toast[];
  /** Lá Đổi màu đang chờ chọn màu trước khi đánh. */
  colorPickFor: { cardId: number; kind: "play" | "jumpIn" } | null;
}

export const useGame = create<GameStore>(() => ({
  status: "home",
  reconnecting: false,
  room: null,
  lobby: null,
  snap: null,
  clockSkew: 0,
  pendingEvents: [],
  log: [],
  toasts: [],
  colorPickFor: null,
}));

let toastId = 0;
export function toast(text: string, kind: Toast["kind"] = "info") {
  const id = ++toastId;
  useGame.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, kind }] }));
  setTimeout(
    () => useGame.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    kind === "error" ? 3500 : 2500,
  );
}

/** Thời gian còn lại của lượt hiện tại (giây, làm tròn lên). */
export function secondsLeft(snap: SeatSnapshot | null, skew: number, now = Date.now()) {
  if (!snap) return 0;
  return Math.max(0, Math.ceil((snap.turnDeadline + skew - now) / 1000));
}
