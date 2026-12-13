import { useEffect, useRef, useState } from "react";
import type { LegalAction } from "@gamebai/core";
import { BRAND, COLOR_META, COLORS, type CardColor } from "@gamebai/shared-types";
import { cardName } from "../game/cards";
import { tableMetrics } from "../game/layout";
import { leaveRoom, send } from "../game/net";
import { secondsLeft, useGame } from "../game/store";
import { TableCanvas } from "./TableCanvas";

function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

/** Kích thước vùng bàn (để nút React khớp toạ độ với bàn PixiJS). */
function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export function Game() {
  const lobby = useGame((s) => s.lobby)!;
  const snap = useGame((s) => s.snap);
  const skew = useGame((s) => s.clockSkew);
  const log = useGame((s) => s.log);
  const reconnecting = useGame((s) => s.reconnecting);
  const colorPickFor = useGame((s) => s.colorPickFor);
  const [menu, setMenu] = useState(false);
  const [wrapRef, { w, h }] = useElementSize<HTMLDivElement>();
  useTick(250);

  const view = snap?.view;
  const legal = snap?.legal ?? [];
  const me = lobby.players[lobby.yourSeat];
  const name = (seat: number) =>
    seat === lobby.yourSeat ? "Bạn" : (lobby.players[seat]?.name ?? `Ghế ${seat + 1}`);
  const has = (type: LegalAction["type"]) => legal.find((a) => a.type === type);

  const playCard = (cardId: number) => {
    const a = legal.find(
      (l): l is Extract<LegalAction, { type: "play" | "jumpIn" }> =>
        (l.type === "play" || l.type === "jumpIn") && l.cardId === cardId,
    );
    if (!a) return;
    if (a.needsColor) useGame.setState({ colorPickFor: { cardId, kind: a.type } });
    else send({ t: a.type, cardId });
  };
  const pickColor = (color: CardColor) => {
    if (!colorPickFor) return;
    send({ t: colorPickFor.kind, cardId: colorPickFor.cardId, chosenColor: color });
    useGame.setState({ colorPickFor: null });
  };

  const leader = lobby.scores.reduce((b, s, i) => (s > (lobby.scores[b] ?? 0) ? i : b), 0);
  const m = tableMetrics(w, h);
  const myTurn = view && view.current === view.seat && view.phase === "playing";
  const secs = secondsLeft(snap, skew);
  const catchTarget = legal.find((a) => a.type === "catchLastCard");
  const swaps = legal.filter(
    (a): a is Extract<LegalAction, { type: "swapWith" }> => a.type === "swapWith",
  );
  const penalty = view?.pendingPenalty && myTurn ? view.pendingPenalty : null;
  const playable = new Set(
    legal
      .filter((a) => a.type === "play" || a.type === "jumpIn")
      .map((a) => (a as { cardId: number }).cardId),
  );
  const over = lobby.phase === "roundOver" || lobby.phase === "matchOver";

  return (
    <main className="game">
      <header className="bar game-bar">
        <button className="icon" aria-label="Menu" onClick={() => setMenu((v) => !v)}>
          ≡
        </button>
        <span>
          Ván {lobby.roundNumber} · {name(leader)} {lobby.scores[leader] ?? 0} điểm
        </span>
        <span className="muted">{lobby.code}</span>
      </header>
      {menu && (
        <div className="menu">
          <button className="btn" onClick={() => void leaveRoom()}>
            Rời bàn
          </button>
        </div>
      )}
      {reconnecting && <div className="banner">Mất kết nối, đang nối lại…</div>}
      {me?.autoplay && (
        <div className="banner">
          Máy đang đánh thay bạn.{" "}
          <button className="btn small" onClick={() => send({ t: "resume" })}>
            Tôi chơi tiếp
          </button>
        </div>
      )}
      <p className="log" aria-live="polite" data-testid="log">
        {log[log.length - 1] ?? ""}
      </p>

      <div className="table-wrap" ref={wrapRef}>
        <TableCanvas onPlayCard={playCard} />

        <div className="actions" style={{ top: m.handTop - 50 }}>
          {has("draw") && (
            <button className="btn" onClick={() => send({ t: "draw" })}>
              Rút
            </button>
          )}
          {has("callLastCard") && (
            <button className="btn call" onClick={() => send({ t: "callLastCard" })}>
              {BRAND.lastCardCall.vi}
            </button>
          )}
          {has("pass") && (
            <button className="btn" onClick={() => send({ t: "pass" })}>
              Bỏ lượt
            </button>
          )}
          {catchTarget && catchTarget.type === "catchLastCard" && (
            <button
              className="btn call"
              onClick={() => send({ t: "catchLastCard", targetSeat: catchTarget.targetSeat })}
            >
              Bắt lỗi {name(catchTarget.targetSeat)}
            </button>
          )}
        </div>

        <p className="status">
          {view?.phase !== "playing"
            ? ""
            : myTurn
              ? `Lượt của bạn · ${secs} giây`
              : `Lượt của ${name(view.current)} · ${secs} giây`}
        </p>

        {/* Bản sao bài trên tay cho trình đọc màn hình và bàn phím. */}
        <ul className="sr-only" aria-label="Bài trên tay">
          {view?.hand.map((c) => (
            <li key={c.id}>
              <button
                data-testid="hand-card"
                data-card-id={c.id}
                disabled={!playable.has(c.id)}
                onClick={() => playCard(c.id)}
              >
                {cardName(c)}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {penalty && (
        <div className="sheet" role="dialog" aria-label="Bị phạt">
          <h3>
            {penalty.kind === "doimau4" && view?.lastPlayedBy !== null
              ? `${name(view!.lastPlayedBy!)} đánh Đổi màu rút 4`
              : `Bị phạt rút ${penalty.amount}`}
          </h3>
          {playable.size > 0 && <p className="muted">Hoặc chạm lá để cộng dồn.</p>}
          <div className="row">
            <button className="btn" onClick={() => send({ t: "acceptPenalty" })}>
              Chấp nhận (rút {penalty.amount})
            </button>
            {penalty.challengeable && (
              <button className="btn primary" onClick={() => send({ t: "challenge" })}>
                Nghi ngờ
              </button>
            )}
          </div>
          {penalty.challengeable && (
            <p className="hint">Nghi ngờ sai: rút {penalty.amount + 2}. Đúng: người đánh rút 4.</p>
          )}
        </div>
      )}

      {swaps.length > 0 && (
        <div className="sheet" role="dialog" aria-label="Chọn người đổi bài">
          <h3>Đổi bài với ai?</h3>
          <div className="grid">
            {swaps.map((a) => (
              <button
                key={a.targetSeat}
                className="btn"
                onClick={() => send({ t: "swapWith", targetSeat: a.targetSeat })}
              >
                {name(a.targetSeat)} ({view?.players[a.targetSeat]?.handCount} lá)
              </button>
            ))}
          </div>
        </div>
      )}

      {colorPickFor && (
        <div className="overlay" onClick={() => useGame.setState({ colorPickFor: null })}>
          <div
            className="dialog"
            role="dialog"
            aria-label="Chọn màu"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Chọn màu</h3>
            <div className="grid">
              {COLORS.map((c) => (
                <button
                  key={c}
                  className="btn color"
                  style={{ background: COLOR_META[c].hex }}
                  onClick={() => pickColor(c)}
                >
                  {COLOR_META[c].vi} {SYMBOLS[COLOR_META[c].symbol]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {over && <RoundOver />}
    </main>
  );
}

const SYMBOLS: Record<string, string> = {
  circle: "●",
  triangle: "▲",
  square: "■",
  diamond: "◆",
};

function RoundOver() {
  const lobby = useGame((s) => s.lobby)!;
  const snap = useGame((s) => s.snap);
  const view = snap?.view;
  const isHost = lobby.yourSeat === lobby.hostSeat;
  const hostAway = !lobby.players[lobby.hostSeat]?.connected;
  const matchOver = lobby.phase === "matchOver";
  const winner = view?.winner ?? null;
  const name = (seat: number) =>
    seat === lobby.yourSeat ? "Bạn" : (lobby.players[seat]?.name ?? `Ghế ${seat + 1}`);
  const order = lobby.players
    .map((p) => p.seat)
    .sort((a, b) => (lobby.scores[b] ?? 0) - (lobby.scores[a] ?? 0));

  return (
    <div className="overlay">
      <div className="dialog round-over" role="dialog" aria-label="Kết thúc ván">
        <h2>
          {matchOver
            ? `${name(lobby.matchWinner ?? winner ?? 0)} thắng trận!`
            : winner !== null
              ? `${name(winner)} thắng ván!`
              : "Hết ván"}
        </h2>
        {view && <p className="muted">+{view.roundPoints} điểm</p>}
        <table>
          <thead>
            <tr>
              <th>Người chơi</th>
              <th>Bài còn</th>
              <th>Tổng</th>
            </tr>
          </thead>
          <tbody>
            {order.map((seat) => (
              <tr key={seat}>
                <td>{lobby.players[seat]?.name}</td>
                <td>{view?.players[seat]?.handCount || "—"}</td>
                <td>{lobby.scores[seat] ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">
          {lobby.rules.targetScore === 0
            ? "Chơi 1 ván"
            : `Mục tiêu: ${lobby.rules.targetScore} điểm`}
        </p>
        {isHost || hostAway ? (
          <button className="btn primary" onClick={() => send({ t: "start" })}>
            {matchOver ? "Chơi trận mới" : "Ván tiếp theo"}
          </button>
        ) : (
          <p className="hint">Chờ chủ phòng bắt đầu ván tiếp theo…</p>
        )}
        <button className="btn" onClick={() => void leaveRoom()}>
          Về trang chủ
        </button>
      </div>
    </div>
  );
}
