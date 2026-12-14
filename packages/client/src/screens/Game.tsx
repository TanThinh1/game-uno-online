import { useEffect, useRef, useState } from "react";
import type { LegalAction } from "@gamebai/core";
import { COLOR_META, COLORS, type CardColor } from "@gamebai/shared-types";
import { colorName, lastCardCall, useT } from "../game/i18n";
import { useSettings } from "../game/settings";
import { SettingsDialog } from "./Settings";
import { Tutorial } from "./Tutorial";
import { cardName } from "../game/cards";
import { tableMetrics } from "../game/layout";
import { leaveRoom, send } from "../game/net";
import { FeedbackButton } from "./Feedback";
import { secondsLeft, useGame } from "../game/store";
import { TableCanvas } from "./TableCanvas";
import {
  CardHelp,
  ChaosPickDialog,
  ChaosReactions,
  ChaosResults,
  ChaosStrip,
  EventBurst,
  RevealedHands,
  chaosPickFor,
  type ChaosPick,
} from "./ChaosPanel";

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
  const t = useT();
  const [panel, setPanel] = useState<"settings" | "tutorial" | null>(() =>
    useSettings.getState().tutorialDone ? null : "tutorial",
  );
  const lobby = useGame((s) => s.lobby)!;
  const snap = useGame((s) => s.snap);
  const skew = useGame((s) => s.clockSkew);
  const log = useGame((s) => s.log);
  const reconnecting = useGame((s) => s.reconnecting);
  const colorPickFor = useGame((s) => s.colorPickFor);
  const room = useGame((s) => s.room);
  const [menu, setMenu] = useState(false);
  const [wrapRef, { w, h }] = useElementSize<HTMLDivElement>();
  const [chaosPick, setChaosPick] = useState<ChaosPick | null>(null);
  const [helpCard, setHelpCard] = useState<number | null>(null);
  useTick(250);

  const view = snap?.view;
  const legal = snap?.legal ?? [];
  const me = lobby.players[lobby.yourSeat];
  const name = (seat: number) =>
    seat === lobby.yourSeat ? t("you") : (lobby.players[seat]?.name ?? t("seat", { n: seat + 1 }));
  const has = (type: LegalAction["type"]) => legal.find((a) => a.type === type);

  const playCard = (cardId: number) => {
    const a = legal.find(
      (l): l is Extract<LegalAction, { type: "play" | "jumpIn" }> =>
        (l.type === "play" || l.type === "jumpIn") && l.cardId === cardId,
    );
    if (!a) return;
    const pick = view ? chaosPickFor(view, a) : null;
    if (pick) setChaosPick(pick);
    else if (a.needsColor) useGame.setState({ colorPickFor: { cardId, kind: a.type } });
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
  const chaos = view?.chaos ?? null;
  const reacting = !!chaos && (chaos.hits.length > 0 || chaos.discards.length > 0);
  const rain = chaos?.rain && myTurn && !penalty && !reacting ? chaos.rain : null;
  const playable = new Set(
    legal
      .filter((a) => a.type === "play" || a.type === "jumpIn")
      .map((a) => (a as { cardId: number }).cardId),
  );
  const over = lobby.phase === "roundOver" || lobby.phase === "matchOver";

  return (
    <main className="game">
      <header className="bar game-bar">
        <button className="icon" aria-label={t("menu")} onClick={() => setMenu((v) => !v)}>
          ≡
        </button>
        <span>
          {t("roundInfo", {
            n: lobby.roundNumber,
            name: name(leader),
            score: lobby.scores[leader] ?? 0,
          })}
        </span>
        <span className="muted">
          {room?.local ? <span className="offline-badge">{t("offline")}</span> : lobby.code}
        </span>
      </header>
      {menu && (
        <div className="menu">
          <button className="btn" onClick={() => setPanel("settings")}>
            {t("settings")}
          </button>
          <button className="btn" onClick={() => setPanel("tutorial")}>
            {t("howToPlay")}
          </button>
          <button className="btn" onClick={() => void leaveRoom()}>
            {t("leaveTable")}
          </button>
        </div>
      )}
      {reconnecting && <div className="banner">{t("reconnecting")}</div>}
      {me?.autoplay && (
        <div className="banner">
          {t("autoplay")}{" "}
          <button className="btn small" onClick={() => send({ t: "resume" })}>
            {t("resume")}
          </button>
        </div>
      )}
      {view && chaos && <ChaosStrip view={view} name={name} />}
      <p className="log" aria-live="polite" data-testid="log">
        {log[log.length - 1] ?? ""}
      </p>

      <div className="table-wrap" ref={wrapRef}>
        <TableCanvas onPlayCard={playCard} onLongPressCard={setHelpCard} />

        <div className="actions" style={{ top: m.handTop - 50 }}>
          {has("draw") && (
            <button className="btn" onClick={() => send({ t: "draw" })}>
              {t("draw")}
            </button>
          )}
          {has("callLastCard") && (
            <button className="btn call" onClick={() => send({ t: "callLastCard" })}>
              {lastCardCall()}
            </button>
          )}
          {has("pass") && (
            <button className="btn" onClick={() => send({ t: "pass" })}>
              {t("pass")}
            </button>
          )}
          {catchTarget && catchTarget.type === "catchLastCard" && (
            <button
              className="btn call"
              onClick={() => send({ t: "catchLastCard", targetSeat: catchTarget.targetSeat })}
            >
              {t("catch", { name: name(catchTarget.targetSeat) })}
            </button>
          )}
        </div>

        <p className="status">
          {view?.phase !== "playing" || reacting
            ? ""
            : myTurn
              ? t("yourTurn", { s: secs })
              : t("theirTurn", { name: name(view.current), s: secs })}
        </p>

        {/* Bản sao bài trên tay cho trình đọc màn hình và bàn phím. */}
        <ul className="sr-only" aria-label={t("handLabel")}>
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

      {view && chaos && (
        <>
          <EventBurst view={view} />
          <RevealedHands view={view} name={name} />
          <ChaosReactions view={view} legal={legal} name={name} secs={secs} />
          <CardHelp view={view} cardId={helpCard} onClose={() => setHelpCard(null)} />
          {chaosPick && (
            <ChaosPickDialog
              view={view}
              pick={chaosPick}
              name={name}
              onClose={() => setChaosPick(null)}
            />
          )}
        </>
      )}

      {rain && (
        <div className="sheet" role="dialog" aria-label={t("rainTitle", { n: rain.count })}>
          <h3>{t("rainTitle", { n: rain.count })}</h3>
          <button className="btn" onClick={() => send({ t: "acceptPenalty" })}>
            {t("rainBreak", { n: rain.count })}
          </button>
        </div>
      )}

      {penalty && !reacting && (
        <div className="sheet" role="dialog" aria-label={t("penaltyTitle")}>
          <h3>
            {penalty.kind === "doimau4" && view?.lastPlayedBy !== null
              ? t("penaltyWild4", { name: name(view!.lastPlayedBy!) })
              : t("penaltyTake", { n: penalty.amount })}
          </h3>
          {playable.size > 0 && <p className="muted">{t("orStack")}</p>}
          <div className="row">
            <button className="btn" onClick={() => send({ t: "acceptPenalty" })}>
              {t("accept", { n: penalty.amount })}
            </button>
            {penalty.challengeable && (
              <button className="btn primary" onClick={() => send({ t: "challenge" })}>
                {t("challenge")}
              </button>
            )}
          </div>
          {penalty.challengeable && (
            <p className="hint">{t("challengeHint", { wrong: penalty.amount + 2 })}</p>
          )}
        </div>
      )}

      {swaps.length > 0 && (
        <div className="sheet" role="dialog" aria-label={t("swapTitle")}>
          <h3>{t("swapWho")}</h3>
          <div className="grid">
            {swaps.map((a) => (
              <button
                key={a.targetSeat}
                className="btn"
                onClick={() => send({ t: "swapWith", targetSeat: a.targetSeat })}
              >
                {name(a.targetSeat)} (
                {t("cardsCount", { n: view?.players[a.targetSeat]?.handCount ?? 0 })})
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
            aria-label={t("pickColor")}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>{t("pickColor")}</h3>
            <div className="grid">
              {COLORS.map((c) => (
                <button
                  key={c}
                  className="btn color"
                  style={{ background: COLOR_META[c].hex }}
                  onClick={() => pickColor(c)}
                >
                  {colorName(c)} {SYMBOLS[COLOR_META[c].symbol]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {over && <RoundOver />}
      {panel === "settings" && <SettingsDialog onClose={() => setPanel(null)} />}
      {panel === "tutorial" && <Tutorial onClose={() => setPanel(null)} />}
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
  const t = useT();
  const lobby = useGame((s) => s.lobby)!;
  const snap = useGame((s) => s.snap);
  const view = snap?.view;
  const isHost = lobby.yourSeat === lobby.hostSeat;
  const hostAway = !lobby.players[lobby.hostSeat]?.connected;
  const matchOver = lobby.phase === "matchOver";
  const winner = view?.winner ?? null;
  const name = (seat: number) =>
    seat === lobby.yourSeat ? t("you") : (lobby.players[seat]?.name ?? t("seat", { n: seat + 1 }));
  const order = lobby.players
    .map((p) => p.seat)
    .sort((a, b) => (lobby.scores[b] ?? 0) - (lobby.scores[a] ?? 0));

  return (
    <div className="overlay">
      <div className="dialog round-over" role="dialog" aria-label={t("roundOverTitle")}>
        <h2>
          {matchOver
            ? t("wonMatch", { name: name(lobby.matchWinner ?? winner ?? 0) })
            : winner !== null
              ? t("wonRound", { name: name(winner) })
              : t("roundEnded")}
        </h2>
        {view?.chaos ? (
          <ChaosResults view={view} name={name} />
        ) : (
          view && <p className="muted">{t("points", { n: view.roundPoints })}</p>
        )}
        {!view?.chaos && (
          <table>
            <thead>
              <tr>
                <th>{t("player")}</th>
                <th>{t("cardsLeft")}</th>
                <th>{t("total")}</th>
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
        )}
        <p className="muted">
          {lobby.rules.targetScore === 0
            ? t("oneRound")
            : t("goal", { n: lobby.rules.targetScore })}
        </p>
        {isHost || hostAway ? (
          <button className="btn primary" onClick={() => send({ t: "start" })}>
            {matchOver ? t("newMatch") : t("nextRound")}
          </button>
        ) : (
          <p className="hint">{t("waitHost")}</p>
        )}
        <button className="btn" onClick={() => void leaveRoom()}>
          {t("home")}
        </button>
        <FeedbackButton where="roundOver" />
      </div>
    </div>
  );
}
