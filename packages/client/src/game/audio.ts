/**
 * Âm thanh tự tổng hợp bằng Web Audio: không có file âm thanh nào (0 byte tải về), không lo
 * giấy phép. Mỗi hiệu ứng là vài nốt sóng ngắn hoặc tiếng ồn lọc, giữ nhỏ và dịu để chơi lâu
 * không mệt. Nhạc nền là vòng hợp âm chậm, chỉ bật khi người chơi đã chạm vào trang.
 */
import { useSettings } from "./settings";

export type Sfx =
  | "shuffle"
  | "deal"
  | "play"
  | "draw"
  | "skip"
  | "reverse"
  | "penalty"
  | "call"
  | "win"
  | "lose"
  | "click"
  | "turn"
  | "tick";

type Ctx = AudioContext;
let ctx: Ctx | null = null;
let sfxGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function audio(): Ctx | null {
  if (ctx) return ctx;
  const AC =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  sfxGain = ctx.createGain();
  musicGain = ctx.createGain();
  sfxGain.connect(ctx.destination);
  musicGain.connect(ctx.destination);
  applyVolumes();
  const len = Math.floor(ctx.sampleRate * 0.5);
  noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

function applyVolumes() {
  const s = useSettings.getState();
  if (sfxGain) sfxGain.gain.value = s.muted ? 0 : s.sfxVolume * 0.5;
  if (musicGain) musicGain.gain.value = s.muted ? 0 : s.musicVolume * 0.18;
}
useSettings.subscribe(applyVolumes);

/** Trình duyệt chỉ cho phát tiếng sau một lần chạm: gọi hàm này trong sự kiện chạm đầu tiên. */
export function unlockAudio() {
  const c = audio();
  if (c && c.state === "suspended") void c.resume();
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 1) {
  const c = ctx!;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(sfxGain!);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function glide(from: number, to: number, start: number, dur: number, vol = 0.8) {
  const c = ctx!;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + dur);
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(sfxGain!);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

/** Tiếng "xoẹt" của lá bài: tiếng ồn qua bộ lọc dải. */
function swish(start: number, dur: number, freq = 2500, vol = 0.6) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(freq, start);
  filter.Q.value = 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter).connect(g).connect(sfxGain!);
  src.start(start);
  src.stop(start + dur + 0.02);
}

export function playSfx(name: Sfx) {
  const c = audio();
  if (!c || c.state !== "running" || useSettings.getState().muted) return;
  const t = c.currentTime + 0.005;
  switch (name) {
    case "shuffle":
      for (let i = 0; i < 6; i++) swish(t + i * 0.06, 0.07, 1800 + i * 200, 0.5);
      break;
    case "deal":
      swish(t, 0.06, 3000, 0.4);
      break;
    case "play":
      swish(t, 0.08, 2200, 0.6);
      tone(180, t + 0.02, 0.08, "sine", 0.5);
      break;
    case "draw":
      swish(t, 0.1, 1400, 0.45);
      break;
    case "skip":
      tone(520, t, 0.09, "square", 0.25);
      tone(390, t + 0.09, 0.12, "square", 0.2);
      break;
    case "reverse":
      glide(400, 800, t, 0.18, 0.5);
      glide(800, 400, t + 0.18, 0.18, 0.4);
      break;
    case "penalty":
      tone(220, t, 0.14, "sawtooth", 0.25);
      tone(165, t + 0.14, 0.22, "sawtooth", 0.25);
      break;
    case "call":
      tone(660, t, 0.1, "triangle", 0.7);
      tone(880, t + 0.1, 0.18, "triangle", 0.7);
      break;
    case "win":
      [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.12, 0.3, "triangle", 0.6));
      break;
    case "lose":
      [392, 330, 262].forEach((f, i) => tone(f, t + i * 0.16, 0.3, "sine", 0.5));
      break;
    case "click":
      tone(1200, t, 0.03, "sine", 0.25);
      break;
    case "turn":
      // Chuông báo lượt: ba nốt đi lên, rõ hơn mọi tiếng khác (phỏng vấn lượt, câu 2).
      if (!useSettings.getState().turnAlert) break;
      [784, 988, 1319].forEach((f, i) => tone(f, t + i * 0.09, 0.32, "triangle", 0.7));
      tone(1319, t + 0.27, 0.5, "sine", 0.35);
      break;
    case "tick":
      tone(1500, t, 0.04, "square", 0.18);
      break;
  }
}

/** Rung nhẹ trên điện thoại (Android; iPhone không hỗ trợ và bỏ qua). */
export function buzz(pattern: number | number[]) {
  if (!useSettings.getState().vibrate) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Một số trình duyệt ném lỗi khi chưa có thao tác người dùng.
  }
}

// --- Nhạc nền: bốn hợp âm chậm, đệm nhẹ, lặp lại. ---
const CHORDS = [
  [261.63, 329.63, 392.0],
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66],
];
let musicTimer: ReturnType<typeof setInterval> | null = null;
let musicMode: "menu" | "table" | null = null;
let chordIndex = 0;

function playChord(mode: "menu" | "table") {
  const c = ctx;
  if (!c || !musicGain || c.state !== "running") return;
  const chord = CHORDS[chordIndex++ % CHORDS.length]!;
  const t = c.currentTime + 0.05;
  const len = mode === "menu" ? 3.8 : 3.0;
  chord.forEach((f, i) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.value = mode === "menu" ? f : f * 1.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5 - i * 0.1, t + 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(g).connect(musicGain!);
    osc.start(t);
    osc.stop(t + len + 0.05);
  });
}

/** Bật nhạc theo màn hình (menu hoặc bàn chơi), null để tắt. */
export function setMusic(mode: "menu" | "table" | null) {
  if (mode === musicMode) return;
  musicMode = mode;
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
  if (!mode) return;
  playChord(mode);
  musicTimer = setInterval(() => playChord(mode), mode === "menu" ? 4000 : 3200);
}
