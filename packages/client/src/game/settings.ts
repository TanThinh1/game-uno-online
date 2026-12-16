import { BRAND } from "@gamebai/shared-types";
import { create } from "zustand";

export type Lang = "vi" | "en";

/** Cài đặt người chơi, lưu trên máy (localStorage). */
export interface Settings {
  lang: Lang;
  /** Âm lượng hiệu ứng và nhạc, từ 0 đến 1. */
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  vibrate: boolean;
  /** Chuông báo tới lượt (phỏng vấn lượt, câu 7: bật sẵn). */
  turnAlert: boolean;
  /** Đã xem hướng dẫn lần đầu. */
  tutorialDone: boolean;
}

const KEY = "bcv:caidat";

function detectLang(): Lang {
  const nav = typeof navigator === "undefined" ? "vi" : (navigator.language ?? "vi");
  return nav.toLowerCase().startsWith("vi") ? "vi" : "en";
}

function load(): Settings {
  const defaults: Settings = {
    lang: detectLang(),
    sfxVolume: 0.7,
    musicVolume: 0.35,
    muted: false,
    vibrate: true,
    turnAlert: true,
    tutorialDone: false,
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Partial<Settings>;
    return {
      lang: saved.lang === "en" || saved.lang === "vi" ? saved.lang : defaults.lang,
      sfxVolume: clamp01(saved.sfxVolume, defaults.sfxVolume),
      musicVolume: clamp01(saved.musicVolume, defaults.musicVolume),
      muted: saved.muted === true,
      vibrate: saved.vibrate !== false,
      turnAlert: saved.turnAlert !== false,
      tutorialDone: saved.tutorialDone === true,
    };
  } catch {
    return defaults;
  }
}

function clamp01(x: unknown, d: number): number {
  return typeof x === "number" && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : d;
}

export const useSettings = create<Settings>(load);

function applyLang(lang: Lang) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lang;
  document.title = lang === "en" ? BRAND.gameNameEn : BRAND.gameName;
}
applyLang(useSettings.getState().lang);

useSettings.subscribe((s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Chế độ riêng tư có thể chặn localStorage: bỏ qua.
  }
  applyLang(s.lang);
});

export function updateSettings(patch: Partial<Settings>) {
  useSettings.setState(patch);
}
