import { MAX_PLAYERS, MIN_PLAYERS, type RuleSet } from "@gamebai/shared-types";
import { BOT_LEVEL_NAMES, type BotLevel } from "@gamebai/bot";
import { leaveRoom, send } from "../game/net";
import { appPath } from "../game/paths";
import { toast, useGame } from "../game/store";

const RULE_LABELS: [keyof RuleSet, string][] = [
  ["stackTakeCards", "Cộng dồn Rút 2 / Đổi màu rút 4"],
  ["sevenSwapZeroRotate", "7 đổi bài, 0 xoay bài"],
  ["jumpIn", "Đánh chặn"],
  ["playAfterDraw", "Được đánh lá vừa rút"],
];

export function Lobby() {
  const lobby = useGame((s) => s.lobby);
  if (!lobby) return <main className="screen">Đang vào phòng…</main>;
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
      await navigator.share({ title: "Vào chơi cùng mình", url: link }).catch(() => {});
    } else await copy(link, "Đã chép link mời");
  };

  return (
    <main className="screen lobby">
      <header className="bar">
        <button className="icon" aria-label="Rời phòng" onClick={() => void leaveRoom()}>
          ←
        </button>
        <h2>Sảnh chờ</h2>
        <span />
      </header>

      <section className="code-box">
        <span className="muted">Mã phòng</span>
        <strong data-testid="room-code">{lobby.code}</strong>
      </section>
      <div className="row">
        <button className="btn" onClick={() => void copy(lobby.code, "Đã chép mã phòng")}>
          Sao chép mã
        </button>
        <button className="btn" onClick={() => void share()}>
          Chia sẻ link
        </button>
      </div>

      <h3>
        Người chơi ({lobby.players.length}/{MAX_PLAYERS})
      </h3>
      <ul className="players">
        {lobby.players.map((p) => (
          <li key={p.seat} className={p.seat === lobby.yourSeat ? "me" : ""}>
            <span className="avatar">{p.name.replace(/^Máy\s+/, "")[0]?.toUpperCase()}</span>
            <span className="pname">{p.name}</span>
            <span className="muted">
              {p.bot
                ? `Máy ${BOT_LEVEL_NAMES[p.bot]}`
                : p.seat === lobby.hostSeat
                  ? "Chủ phòng"
                  : !p.connected
                    ? "Mất kết nối"
                    : p.ready
                      ? "Sẵn sàng"
                      : "Chưa sẵn sàng"}
            </span>
          </li>
        ))}
        {lobby.players.length < MAX_PLAYERS && (
          <li className="empty">Ghế trống: mời bạn hoặc thêm máy</li>
        )}
      </ul>

      {isHost && (
        <div className="bots row">
          <span>Máy</span>
          <button
            className="icon"
            aria-label="Bớt máy"
            disabled={bots.length === 0}
            onClick={() => send({ t: "setBots", count: bots.length - 1, level: botLevel })}
          >
            −
          </button>
          <strong aria-label="Số máy">{bots.length}</strong>
          <button
            className="icon"
            aria-label="Thêm máy"
            disabled={humans + bots.length >= MAX_PLAYERS}
            onClick={() => send({ t: "setBots", count: bots.length + 1, level: botLevel })}
          >
            +
          </button>
          <select
            aria-label="Mức máy"
            value={botLevel}
            onChange={(e) =>
              send({
                t: "setBots",
                count: bots.length,
                level: e.target.value as BotLevel,
              })
            }
          >
            <option value="de">Dễ</option>
            <option value="thuong">Thường</option>
            <option value="kho">Khó</option>
          </select>
        </div>
      )}

      <h3>Luật mở rộng {isHost ? "" : "(chủ phòng chỉnh)"}</h3>
      <ul className="rules">
        {RULE_LABELS.map(([key, label]) => (
          <li key={key}>
            <label>
              <span>{label}</span>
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
            <span>Giây mỗi lượt</span>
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
            <span>Điểm thắng trận</span>
            <select
              value={lobby.rules.targetScore}
              disabled={!isHost}
              onChange={(e) =>
                send({ t: "setRules", rules: { targetScore: Number(e.target.value) } })
              }
            >
              <option value={0}>Chơi 1 ván</option>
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
            ? `Cần ${MIN_PLAYERS}–${MAX_PLAYERS} người (thêm máy hoặc mời bạn)`
            : "Bắt đầu"}
        </button>
      ) : (
        <button
          className={`btn sticky ${me?.ready ? "" : "primary"}`}
          onClick={() => send({ t: "ready", ready: !me?.ready })}
        >
          {me?.ready ? "Huỷ sẵn sàng" : "Sẵn sàng"}
        </button>
      )}
    </main>
  );
}
