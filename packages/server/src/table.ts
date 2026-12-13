import {
  applyMatchAction,
  createMatch,
  getLegalActions,
  getPlayerView,
  resolveRules,
  startNextRound,
  type Action,
  type GameEvent,
  type LegalAction,
  type MatchState,
  type PlayerView,
} from "@gamebai/core";
import {
  DEFAULT_RULES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type ClientIntent,
  type RuleSet,
} from "@gamebai/shared-types";

/** Cửa sổ bắt lỗi "Một lá!" (đặc tả mục 7.2). */
export const CATCH_WINDOW_MS = 3000;

export interface Scheduler {
  setTimeout(fn: () => void, ms: number): { clear(): void };
}

export interface SeatInfo {
  seat: number;
  sessionId: string;
  name: string;
  ready: boolean;
  connected: boolean;
}

export type TablePhase = "lobby" | "playing" | "roundOver" | "matchOver";

/** Thông tin sảnh và bảng điểm, giống nhau cho mọi người trong phòng. */
export interface LobbyInfo {
  code: string;
  phase: TablePhase;
  hostSeat: number;
  players: Omit<SeatInfo, "sessionId">[];
  rules: RuleSet;
  scores: number[];
  roundNumber: number;
  matchWinner: number | null;
}

/** Gói gửi riêng từng người khi ván đang chạy. */
export interface SeatSnapshot {
  view: PlayerView;
  legal: LegalAction[];
  /** Thời điểm (ms, đồng hồ server) hết giờ lượt hiện tại. */
  turnDeadline: number;
  /** Tăng sau mỗi thay đổi; client bỏ qua góc nhìn cũ hơn bản đang có. */
  version: number;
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

  constructor(
    readonly code: string,
    private readonly scheduler: Scheduler,
    private readonly out: TableOutput,
    private readonly options: { seed?: number; now?: () => number } = {},
  ) {}

  get phase(): TablePhase {
    if (!this.match) return "lobby";
    if (this.match.winner !== null) return "matchOver";
    return this.match.round.phase === "roundOver" ? "roundOver" : "playing";
  }

  private now() {
    return this.options.now ? this.options.now() : Date.now();
  }

  join(sessionId: string, name: string): number {
    if (this.match) throw new TableError("GAME_STARTED", "Ván đã bắt đầu");
    if (this.seats.length >= MAX_PLAYERS) throw new TableError("ROOM_FULL", "Phòng đã đủ người");
    const seat = this.seats.length;
    const clean = name.trim().slice(0, 20) || `Người chơi ${seat + 1}`;
    this.seats.push({ seat, sessionId, name: clean, ready: false, connected: true });
    this.hostSessionId ??= sessionId;
    this.broadcastLobby();
    return seat;
  }

  leave(sessionId: string) {
    const info = this.seats.find((s) => s.sessionId === sessionId);
    if (!info) return;
    if (this.match) {
      // Đang chơi thì giữ ghế; hết giờ sẽ tự rút và bỏ lượt (kết nối lại và bot đánh thay: luồng 3).
      info.connected = false;
    } else {
      this.seats.splice(this.seats.indexOf(info), 1);
      this.seats.forEach((s, i) => (s.seat = i));
      if (this.hostSessionId === sessionId) this.hostSessionId = this.seats[0]?.sessionId ?? null;
    }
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
      case "setBots":
        throw new TableError("NOT_IMPLEMENTED", "Bot sẽ có ở luồng 3");
      case "start":
        this.requireHost(sessionId);
        this.start();
        return;
      case "emote":
        return;
      default:
        this.applyPlayer(toAction(seat, intent));
    }
  }

  private requireHost(sessionId: string) {
    if (!this.isHost(sessionId))
      throw new TableError("NOT_HOST", "Chỉ chủ phòng làm được việc này");
  }

  /** Bắt đầu trận (ở sảnh) hoặc ván kế tiếp (khi ván trước đã xong). */
  start() {
    if (this.phase === "playing") throw new TableError("GAME_STARTED", "Ván đang chạy");
    if (this.phase === "matchOver") throw new TableError("MATCH_OVER", "Trận đã kết thúc");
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
    const res = applyMatchAction(this.match, action);
    if (!res.ok) throw new TableError(res.error, res.message);
    this.match = res.match;
    this.afterChange(res.events);
  }

  /** Hành động hệ thống theo đồng hồ (hết giờ lượt, đóng cửa sổ bắt lỗi). */
  private applySystem(action: Action) {
    if (!this.match || this.phase !== "playing") return;
    const res = applyMatchAction(this.match, action);
    if (!res.ok) return;
    this.match = res.match;
    this.afterChange(res.events);
  }

  private afterChange(events: GameEvent[]) {
    const round = this.match!.round;
    this.version++;
    if (events.length) for (const s of this.seats) this.out.send(s.sessionId, "events", events);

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
    if (events.some((e) => e.type === "played") && round.lastCardWindow) {
      this.windowTimer?.clear();
      this.windowTimer = this.scheduler.setTimeout(
        () => this.applySystem({ type: "closeLastCardWindow" }),
        CATCH_WINDOW_MS,
      );
    }
    this.broadcastViews();
    this.broadcastLobby();
  }

  private clearTimers() {
    this.turnTimer?.clear();
    this.windowTimer?.clear();
    this.turnTimer = null;
    this.windowTimer = null;
  }

  snapshotFor(seat: number): SeatSnapshot | null {
    if (!this.match) return null;
    return {
      view: getPlayerView(this.match.round, seat),
      legal: getLegalActions(this.match.round, seat),
      turnDeadline: this.turnDeadline,
      version: this.version,
    };
  }

  lobbyInfo(): LobbyInfo {
    const hostSeat = this.seats.find((s) => s.sessionId === this.hostSessionId)?.seat ?? 0;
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
    this.out.send(sessionId, "lobby", this.lobbyInfo());
    const seat = this.seatOf(sessionId);
    const snap = seat === null ? null : this.snapshotFor(seat);
    if (snap) this.out.send(sessionId, "view", snap);
  }

  private broadcastLobby() {
    const info = this.lobbyInfo();
    for (const s of this.seats) this.out.send(s.sessionId, "lobby", info);
  }

  private broadcastViews() {
    for (const s of this.seats) this.out.send(s.sessionId, "view", this.snapshotFor(s.seat));
  }

  dispose() {
    this.clearTimers();
  }
}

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
