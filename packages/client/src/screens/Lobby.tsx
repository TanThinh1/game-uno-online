import { MAX_PLAYERS, MIN_PLAYERS, type RuleSet } from "@gamebai/shared-types";
import type { BotLevel } from "@gamebai/bot";
import { BOT_LEVEL_KEYS, useT, type MessageKey } from "../game/i18n";
import { leaveRoom, send } from "../game/net";
import { appPath } from "../game/paths";
import { toast, useGame } from "../game/store";

const RULE_LABELS: [keyof RuleSet, MessageKey][] = [
  ["stackTakeCards", "ruleStack"],
  ["sevenSwapZeroRotate", "ruleSevenZero"],
  ["jumpIn", "ruleJumpIn"],
  ["playAfterDraw", "rulePlayAfterDraw"],
];

export function Lobby() {
  const t = useT();
  const lobby = useGame((s) => s.lobby);
  if (!lobby) return <main className="screen">{t("enteringRoom")}</main>;
  const me = lobby.players[lobby.yourSeat];
  const isHost = lobby.yourSeat === lobby.hostSeat;
  const bots = lobby.players.filter((p) => p.bot);
  const humans = lobby.players.length - bots.length;
  const botLevel = bots[0]?.bot ?? "thuong";
  const link = `${location.origin}${appPath(`p/${lobby.code}`)}`;

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch {
      toast(text);
    }
  };
  const share = async () => {
    if (navigator.share) {
      await navigator.share({ title: t("shareTitle"), url: link }).catch(() => {});
    } else await copy(link, t("copiedLink"));
  };

  return (
    <main className="screen lobby">
      <header className="bar">
        <button className="icon" aria-label={t("leaveRoom")} onClick={() => void leaveRoom()}>
          ←
        </button>
        <h2>{t("lobby")}</h2>
        <span />
      </header>

      <section className="code-box">
        <span className="muted">{t("roomCode")}</span>
        <strong data-testid="room-code">{lobby.code}</strong>
      </section>
      <div className="row">
        <button className="btn" onClick={() => void copy(lobby.code, t("copiedCode"))}>
          {t("copyCode")}
        </button>
        <button className="btn" onClick={() => void share()}>
          {t("shareLink")}
        </button>
      </div>

      <h3>
        {t("players")} ({lobby.players.length}/{MAX_PLAYERS})
      </h3>
      <ul className="players">
        {lobby.players.map((p) => (
          <li key={p.seat} className={p.seat === lobby.yourSeat ? "me" : ""}>
            <span className="avatar">{p.name.replace(/^(Máy|Bot)\s+/, "")[0]?.toUpperCase()}</span>
            <span className="pname">{p.name}</span>
            <span className="muted">
              {p.bot
                ? t("botLevel", { level: t(BOT_LEVEL_KEYS[p.bot]) })
                : p.seat === lobby.hostSeat
                  ? t("host")
                  : !p.connected
                    ? t("disconnected")
                    : p.ready
                      ? t("ready")
                      : t("notReady")}
            </span>
          </li>
        ))}
        {lobby.players.length < MAX_PLAYERS && <li className="empty">{t("emptySeat")}</li>}
      </ul>

      {isHost && (
        <div className="bots row">
          <span>{t("bot")}</span>
          <button
            className="icon"
            aria-label={t("removeBot")}
            disabled={bots.length === 0}
            onClick={() => send({ t: "setBots", count: bots.length - 1, level: botLevel })}
          >
            −
          </button>
          <strong aria-label={t("botCount")}>{bots.length}</strong>
          <button
            className="icon"
            aria-label={t("addBot")}
            disabled={humans + bots.length >= MAX_PLAYERS}
            onClick={() => send({ t: "setBots", count: bots.length + 1, level: botLevel })}
          >
            +
          </button>
          <select
            aria-label={t("botDifficulty")}
            value={botLevel}
            onChange={(e) =>
              send({
                t: "setBots",
                count: bots.length,
                level: e.target.value as BotLevel,
              })
            }
          >
            <option value="de">{t("levelDe")}</option>
            <option value="thuong">{t("levelThuong")}</option>
            <option value="kho">{t("levelKho")}</option>
          </select>
        </div>
      )}

      <h3>
        {t("houseRules")} {isHost ? "" : t("hostEdits")}
      </h3>
      <ul className="rules">
        <li>
          <label>
            <span>
              {t("chaosRule")}
              <small className="muted"> {t("chaosModeHint")}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              data-testid="rule-chaos"
              checked={lobby.rules.chaos}
              disabled={!isHost}
              onChange={(e) => send({ t: "setRules", rules: { chaos: e.target.checked } })}
            />
          </label>
        </li>
        {lobby.rules.chaos && <li className="muted">{t("chaosRulesLocked")}</li>}
        {!lobby.rules.chaos &&
          RULE_LABELS.map(([key, label]) => (
            <li key={key}>
              <label>
                <span>{t(label)}</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={Boolean(lobby.rules[key])}
                  disabled={!isHost}
                  onChange={(e) => send({ t: "setRules", rules: { [key]: e.target.checked } })}
                />
              </label>
            </li>
          ))}
        <li>
          <label>
            <span>{t("turnSeconds")}</span>
            <select
              value={lobby.rules.turnSeconds}
              disabled={!isHost}
              onChange={(e) =>
                send({ t: "setRules", rules: { turnSeconds: Number(e.target.value) } })
              }
            >
              {[10, 15, 20, 30, 45, 60].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </li>
        <li>
          <label>
            <span>{t("targetScore")}</span>
            <select
              value={lobby.rules.targetScore}
              disabled={!isHost || lobby.rules.chaos}
              onChange={(e) =>
                send({ t: "setRules", rules: { targetScore: Number(e.target.value) } })
              }
            >
              <option value={0}>{t("oneRound")}</option>
              {[200, 300, 500].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </li>
      </ul>

      {isHost ? (
        <button
          className="btn primary sticky"
          disabled={lobby.players.length < MIN_PLAYERS}
          onClick={() => send({ t: "start" })}
        >
          {lobby.players.length < MIN_PLAYERS
            ? t("needPlayers", { min: MIN_PLAYERS, max: MAX_PLAYERS })
            : t("start")}
        </button>
      ) : (
        <button
          className={`btn sticky ${me?.ready ? "" : "primary"}`}
          onClick={() => send({ t: "ready", ready: !me?.ready })}
        >
          {me?.ready ? t("unready") : t("ready")}
        </button>
      )}
    </main>
  );
}
