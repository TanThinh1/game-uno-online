import {
  applyMatchAction,
  createMatch,
  getLegalActions,
  getPlayerView,
  resolveRules,
  startNextRound,
  type Action,
  type GameEvent,
  type MatchState,
} from "@gamebai/core";
import { botThinkDelayMs, createBot, type BotLevel } from "@gamebai/bot";
import type { LobbyInfo, SeatInfo, SeatSnapshot, TablePhase } from "./protocol.js";
import {
  DEFAULT_RULES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type ClientIntent,
  type RuleSet,
} from "@gamebai/shared-types";

export type { LobbyInfo, SeatInfo, SeatSnapshot, TablePhase } from "./protocol.js";

/** Cửa sổ bắt lỗi "Một lá!" (đặc tả mục 7.2). */
export const CATCH_WINDOW_MS = 3000;
/** Mất kết nối quá lâu thì bot Thường đánh thay (đặc tả mục 11). */
export const TAKEOVER_AFTER_DISCONNECT_MS = 60_000;
/** Hết giờ bấy nhiêu lượt liên tiếp thì bot Thường đánh thay (đặc tả mục 11). */
export const TAKEOVER_AFTER_TIMEOUTS = 3;

export interface Scheduler {
  setTimeout(fn: () => void, ms: number): { clear(): void };
}

export interface TableOutput {
  /** Gửi cho một người. */
  send(sessionId: string, type: "lobby" | "view" | "events" | "error", payload: unknown): void;
}

export class TableError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Logic một bàn chơi, tách khỏi Colyseus để kiểm thử không cần mạng.
 * Server là nguồn sự thật: mọi hành động đi qua core, mỗi người chỉ nhận góc nhìn của mình.
 */
export class GameTable {
  readonly seats: SeatInfo[] = [];
  rules: RuleSet = { ...DEFAULT_RULES };
  match: MatchState | null = null;
  private turnTimer: { clear(): void } | null = null;
  private windowTimer: { clear(): void } | null = null;
  private turnDeadline = 0;
  private hostSessionId: string | null = null;
  private version = 0;
  private botTimer: { clear(): void } | null = null;
  private catchTimer: { clear(): void } | null = null;
  private readonly takeoverTimers = new Map<string, { clear(): void }>();
  private botCounter = 0;

  constructor(
    readonly code: string,
    private readonly scheduler: Scheduler,
    private readonly out: TableOutput,
    private readonly options: {
      seed?: number;
      now?: () => number;
      random?: () => number;
      /** Thời gian máy "nghĩ" (ms); mặc định 0,6 đến 1,5 giây. Kiểm thử đặt nhỏ cho nhanh. */
      botDelayMs?: () => number;
    } = {},
  ) {}

  get phase(): TablePhase {
    if (!this.match) return "lobby";
    if (this.match.winner !== null) return "matchOver";
    return this.match.round.phase === "roundOver" ? "roundOver" : "playing";
  }

  private now() {
    return this.options.now ? this.options.now() : Date.now();
  }

  private random() {
    return this.options.random ? this.options.random() : Math.random();
  }

  /** Số người thật đang có ghế. */
  get humanCount() {
    return this.seats.filter((s) => s.bot === null).length;
  }

  join(sessionId: string, name: string): number {
    if (this.match) throw new TableError("GAME_STARTED", "Ván đã bắt đầu");
    if (this.seats.length >= MAX_PLAYERS) {
      // Phòng đầy vì có máy thì người thật được nhường chỗ của một máy.
      const lastBot = this.seats.findLastIndex((s) => s.bot !== null);
      if (lastBot < 0) throw new TableError("ROOM_FULL", "Phòng đã đủ người");
      this.removeSeatAt(lastBot);
    }
    const humans = this.humanCount;
    const clean = name.trim().slice(0, 20) || `Người chơi ${humans + 1}`;
    // Người thật ngồi trước các máy, để thứ tự ghế ổn định khi thêm bớt máy.
    const at = humans;
    this.seats.splice(at, 0, {
      seat: at,
      sessionId,
      name: clean,
      ready: false,
      connected: true,
      bot: null,
      autoplay: false,
    });
    this.renumber();
    this.hostSessionId ??= sessionId;
    this.broadcastLobby();
    return at;
  }

  /** Rời phòng hẳn (tự bấm rời, hoặc hết hạn kết nối lại). */
  leave(sessionId: string) {
    const info = this.seats.find((s) => s.sessionId === sessionId);
    if (!info) return;
    this.takeoverTimers.get(sessionId)?.clear();
    this.takeoverTimers.delete(sessionId);
    if (this.match) {
      // Đang chơi thì giữ ghế, bot Thường đánh thay đến hết trận.
      info.connected = false;
      info.autoplay = true;
      this.scheduleBots();
    } else {
      this.removeSeatAt(this.seats.indexOf(info));
    }
    if (this.hostSessionId === sessionId) {
      this.hostSessionId =
        this.seats.find((s) => s.bot === null && s.connected)?.sessionId ??
        this.seats.find((s) => s.bot === null)?.sessionId ??
        null;
    }
    this.broadcastLobby();
  }

  /** Mất kết nối ngoài ý muốn: giữ ghế, chờ kết nối lại; quá 60 giây khi đang chơi thì bot đánh thay. */
  disconnect(sessionId: string) {
    const info = this.seats.find((s) => s.sessionId === sessionId);
    if (!info) return;
    info.connected = false;
    if (this.match && !info.autoplay) {
      this.takeoverTimers.get(sessionId)?.clear();
      this.takeoverTimers.set(
        sessionId,
        this.scheduler.setTimeout(() => {
          this.takeoverTimers.delete(sessionId);
          if (info.connected || !this.seats.includes(info)) return;
          info.autoplay = true;
          this.broadcastLobby();
          this.scheduleBots();
        }, TAKEOVER_AFTER_DISCONNECT_MS),
      );
    }
    this.broadcastLobby();
  }

  /** Kết nối lại: trả quyền chơi cho người đó và gửi lại toàn bộ trạng thái. */
  reconnect(sessionId: string) {
    const info = this.seats.find((s) => s.sessionId === sessionId);
    if (!info) return;
    this.takeoverTimers.get(sessionId)?.clear();
    this.takeoverTimers.delete(sessionId);
    info.connected = true;
    info.autoplay = false;
    this.sendFullState(sessionId);
    this.broadcastLobby();
    this.scheduleBots();
  }

  private removeSeatAt(index: number) {
    this.seats.splice(index, 1);
    this.renumber();
  }

  private renumber() {
    this.seats.forEach((s, i) => (s.seat = i));
  }

  /** Đặt số máy trong phòng (ở sảnh), thay toàn bộ máy cũ. */
  setBots(count: number, level: BotLevel) {
    const free = MAX_PLAYERS - this.humanCount;
    if (!Number.isInteger(count) || count < 0 || count > free) {
      throw new TableError("INVALID_BOTS", `Số máy phải từ 0 đến ${free}`);
    }
    for (let i = this.seats.length - 1; i >= 0; i--) {
      if (this.seats[i]!.bot !== null) this.seats.splice(i, 1);
    }
    for (let i = 0; i < count; i++) {
      this.botCounter++;
      this.seats.push({
        seat: 0,
        sessionId: `bot:${this.botCounter}`,
        name: `Máy ${BOT_NAMES[i % BOT_NAMES.length]}`,
        ready: true,
        connected: true,
        bot: level,
        autoplay: false,
      });
    }
    this.renumber();
    this.broadcastLobby();
  }

  seatOf(sessionId: string): number | null {
    return this.seats.find((s) => s.sessionId === sessionId)?.seat ?? null;
  }

  isHost(sessionId: string) {
    return this.hostSessionId === sessionId;
  }

  /** Xử lý ý định từ client. Lỗi được gửi lại riêng cho người gửi. */
  handle(sessionId: string, intent: ClientIntent) {
    try {
      this.dispatch(sessionId, intent);
    } catch (e) {
      if (!(e instanceof TableError)) throw e;
      this.out.send(sessionId, "error", { t: "error", code: e.code, message: e.message });
    }
  }

  private dispatch(sessionId: string, intent: ClientIntent) {
    const seat = this.seatOf(sessionId);
    if (seat === null) throw new TableError("NOT_SEATED", "Bạn chưa có ghế trong phòng");
    const info = this.seats[seat]!;
    if (info.autoplay && intent.t !== "emote") {
      // Người chơi đã quay lại: lấy lại quyền tự đánh.
      info.autoplay = false;
      this.broadcastLobby();
      this.scheduleBots();
    }
    switch (intent.t) {
      case "ready": {
        if (this.match) throw new TableError("GAME_STARTED", "Ván đã bắt đầu");
        this.seats[seat]!.ready = !!intent.ready;
        this.broadcastLobby();
        return;
      }
      case "setRules": {
        this.requireHost(sessionId);
        if (this.match) throw new TableError("GAME_STARTED", "Không đổi luật giữa trận");
        try {
          this.rules = resolveRules({ ...this.rules, ...pickRules(intent.rules) });
        } catch (e) {
          throw new TableError("INVALID_RULES", (e as Error).message);
        }
        this.broadcastLobby();
        return;
      }
      case "setBots": {
        this.requireHost(sessionId);
        if (this.match) throw new TableError("GAME_STARTED", "Không đổi số máy giữa trận");
        const level = intent.level === "de" ? "de" : "thuong";
        this.setBots(Number(intent.count), level);
        return;
      }
      case "resume":
        return;
      case "start":
        // Chủ phòng mất kết nối thì người khác bấm ván tiếp được, để bàn không bị kẹt.
        if (!this.hostConnected()) {
          if (!this.match) this.requireHost(sessionId);
        } else this.requireHost(sessionId);
        this.start();
        return;
      case "emote":
        return;
      default:
        this.applyPlayer(toAction(seat, intent));
    }
  }

  private hostConnected() {
    return this.seats.some((s) => s.sessionId === this.hostSessionId && s.connected);
  }

  private requireHost(sessionId: string) {
    if (!this.isHost(sessionId))
      throw new TableError("NOT_HOST", "Chỉ chủ phòng làm được việc này");
  }

  /** Bắt đầu trận (ở sảnh) hoặc ván kế tiếp (khi ván trước đã xong). */
  start() {
    if (this.phase === "playing") throw new TableError("GAME_STARTED", "Ván đang chạy");
    if (this.phase === "matchOver") {
      // Chơi trận mới với cùng những người trong phòng.
      this.match = null;
    }
    if (!this.match) {
      if (this.seats.length < MIN_PLAYERS) {
        throw new TableError("NOT_ENOUGH_PLAYERS", `Cần ít nhất ${MIN_PLAYERS} người`);
      }
      const seed = this.options.seed ?? Math.floor(Math.random() * 2 ** 32);
      this.match = createMatch({ playerCount: this.seats.length, seed, rules: this.rules });
    } else {
      this.match = startNextRound(this.match);
    }
    this.afterChange([]);
  }

  private applyPlayer(action: Action) {
    if (!this.match) throw new TableError("NOT_STARTED", "Ván chưa bắt đầu");
    this.applyAction(action);
  }

  private applyAction(action: Action) {
    const res = applyMatchAction(this.match!, action);
    if (!res.ok) throw new TableError(res.error, res.message);
    this.match = res.match;
    this.afterChange(res.events);
  }

  /** Hành động hệ thống theo đồng hồ (hết giờ lượt, đóng cửa sổ bắt lỗi). */
  private applySystem(action: Action) {
    this.applySystemSafe(action);
  }

  private afterChange(events: GameEvent[]) {
    const round = this.match!.round;
    this.version++;
    if (events.length) for (const s of this.humans()) this.out.send(s.sessionId, "events", events);

    const turnChanged =
      events.length === 0 ||
      events.some((e) => e.type !== "called" && e.type !== "windowClosed" && e.type !== "caught");
    if (round.phase !== "playing") {
      this.clearTimers();
    } else if (turnChanged) {
      this.turnTimer?.clear();
      const ms = this.rules.turnSeconds * 1000;
      this.turnDeadline = this.now() + ms;
      this.turnTimer = this.scheduler.setTimeout(() => this.applySystem({ type: "timeout" }), ms);
    }
    const windowOpened = events.some((e) => e.type === "played") && round.lastCardWindow;
    if (windowOpened) {
      this.windowTimer?.clear();
      this.windowTimer = this.scheduler.setTimeout(
        () => this.applySystem({ type: "closeLastCardWindow" }),
        CATCH_WINDOW_MS,
      );
    }
    // Hết giờ nhiều lượt liên tiếp: bot Thường đánh thay đến khi người đó quay lại.
    for (const s of this.seats) {
      if (s.bot === null && !s.autoplay && round.timeouts[s.seat]! >= TAKEOVER_AFTER_TIMEOUTS) {
        s.autoplay = true;
      }
    }
    this.broadcastViews();
    this.broadcastLobby();
    this.scheduleBots();
    if (windowOpened) this.scheduleCatch();
  }

  private clearTimers() {
    this.turnTimer?.clear();
    this.windowTimer?.clear();
    this.botTimer?.clear();
    this.catchTimer?.clear();
    this.turnTimer = null;
    this.windowTimer = null;
    this.botTimer = null;
    this.catchTimer = null;
  }

  /** Ghế do máy điều khiển: ghế máy, hoặc người đang được đánh thay. */
  private botLevelOf(seat: number): BotLevel | null {
    const s = this.seats[seat];
    if (!s) return null;
    if (s.bot) return s.bot;
    return s.autoplay ? "thuong" : null;
  }

  /** Hẹn giờ cho máy đánh nếu đến lượt ghế máy. Mỗi thay đổi hẹn lại từ đầu. */
  private scheduleBots() {
    this.botTimer?.clear();
    this.botTimer = null;
    if (!this.match || this.phase !== "playing") return;
    const seat = this.match.round.current;
    const level = this.botLevelOf(seat);
    if (!level) return;
    const version = this.version;
    this.botTimer = this.scheduler.setTimeout(
      () => {
        this.botTimer = null;
        if (!this.match || this.phase !== "playing" || this.version !== version) return;
        const round = this.match.round;
        if (round.current !== seat || this.botLevelOf(seat) === null) return;
        const action = createBot(level, () => this.random()).chooseAction(
          getPlayerView(round, seat),
          getLegalActions(round, seat),
        );
        if (action) this.applySystemSafe(action);
      },
      this.options.botDelayMs?.() ?? botThinkDelayMs(() => this.random()),
    );
  }

  /** Cửa sổ bắt lỗi vừa mở: máy có thể bắt người quên hô, trước khi cửa sổ đóng. */
  private scheduleCatch() {
    this.catchTimer?.clear();
    this.catchTimer = null;
    const w = this.match?.round.lastCardWindow;
    if (!w || w.called) return;
    const catcher = this.seats.find((s) => {
      if (s.seat === w.seat) return false;
      const level = this.botLevelOf(s.seat);
      return level !== null && createBot(level, () => this.random()).wantsToCatch();
    });
    if (!catcher) return;
    const delay = 900 + Math.round(this.random() * 1500);
    this.catchTimer = this.scheduler.setTimeout(() => {
      this.catchTimer = null;
      this.applySystemSafe({ type: "catchLastCard", seat: catcher.seat, targetSeat: w.seat });
    }, delay);
  }

  /** Hành động của máy: sai thì bỏ qua (trạng thái đã đổi trong lúc máy "nghĩ"). */
  private applySystemSafe(action: Action) {
    if (!this.match || this.phase !== "playing") return;
    try {
      this.applyAction(action);
    } catch (e) {
      if (!(e instanceof TableError)) throw e;
    }
  }

  snapshotFor(seat: number): SeatSnapshot | null {
    if (!this.match) return null;
    return {
      view: getPlayerView(this.match.round, seat),
      legal: getLegalActions(this.match.round, seat),
      turnDeadline: this.turnDeadline,
      serverNow: this.now(),
      version: this.version,
    };
  }

  lobbyInfo(): Omit<LobbyInfo, "yourSeat"> {
    const hostSeat = this.seats.find((s) => s.sessionId === this.hostSessionId)?.seat ?? -1;
    return {
      code: this.code,
      phase: this.phase,
      hostSeat,
      players: this.seats.map(({ sessionId: _id, ...rest }) => rest),
      rules: { ...this.rules },
      scores: this.match?.scores.slice() ?? this.seats.map(() => 0),
      roundNumber: this.match?.roundNumber ?? 0,
      matchWinner: this.match?.winner ?? null,
    };
  }

  /** Gửi lại toàn bộ trạng thái cho một người (khi vừa vào phòng). */
  sendFullState(sessionId: string) {
    const seat = this.seatOf(sessionId);
    this.out.send(sessionId, "lobby", { ...this.lobbyInfo(), yourSeat: seat ?? -1 });
    const snap = seat === null ? null : this.snapshotFor(seat);
    if (snap) this.out.send(sessionId, "view", snap);
  }

  private humans() {
    return this.seats.filter((s) => s.bot === null);
  }

  private broadcastLobby() {
    const info = this.lobbyInfo();
    for (const s of this.humans())
      this.out.send(s.sessionId, "lobby", { ...info, yourSeat: s.seat });
  }

  private broadcastViews() {
    for (const s of this.humans()) this.out.send(s.sessionId, "view", this.snapshotFor(s.seat));
  }

  dispose() {
    this.clearTimers();
    for (const t of this.takeoverTimers.values()) t.clear();
    this.takeoverTimers.clear();
  }
}

const BOT_NAMES = ["Mây", "Gió", "Sóng", "Nắng", "Sao"];

const RULE_KEYS = Object.keys(DEFAULT_RULES) as (keyof RuleSet)[];

/** Chỉ nhận các khoá luật đã biết, đúng kiểu. */
function pickRules(input: unknown): Partial<RuleSet> {
  const out: Partial<RuleSet> = {};
  if (typeof input !== "object" || input === null) return out;
  for (const key of RULE_KEYS) {
    const value = (input as Record<string, unknown>)[key];
    if (value === undefined) continue;
    if (typeof value !== typeof DEFAULT_RULES[key]) {
      throw new TableError("INVALID_RULES", `Luật ${key} sai kiểu`);
    }
    (out as Record<string, unknown>)[key] = value;
  }
  return out;
}

/** Đổi ý định client thành hành động core; ghế lấy từ phiên kết nối, không tin client. */
export function toAction(seat: number, intent: ClientIntent): Action {
  switch (intent.t) {
    case "play":
      return { type: "play", seat, cardId: intent.cardId, chosenColor: intent.chosenColor };
    case "jumpIn":
      return { type: "jumpIn", seat, cardId: intent.cardId, chosenColor: intent.chosenColor };
    case "draw":
    case "pass":
    case "callLastCard":
    case "challenge":
    case "acceptPenalty":
      return { type: intent.t, seat };
    case "catchLastCard":
    case "swapWith":
      return { type: intent.t, seat, targetSeat: intent.targetSeat };
    default:
      throw new TableError("UNKNOWN_INTENT", `Ý định không hợp lệ: ${intent.t}`);
  }
}
