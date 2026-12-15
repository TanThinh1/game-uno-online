import { useEffect, useState, type FormEvent } from "react";
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@gamebai/shared-types";
import { gameName, useT } from "../game/i18n";
import { createRoom, joinRoom, playWithBots, savedName, wakeServer } from "../game/net";
import { codeFromPath } from "../game/paths";
import { useSettings } from "../game/settings";
import { MiniCard } from "./Art";
import { FeedbackButton } from "./Feedback";
import { SettingsDialog } from "./Settings";
import { Tutorial } from "./Tutorial";

const CODE_RE = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

export function Home({ connecting }: { connecting: boolean }) {
  const t = useT();
  const lang = useSettings((s) => s.lang);
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(() => codeFromPath(location.pathname));
  const [panel, setPanel] = useState<"settings" | "tutorial" | null>(null);
  const cleanName = name.trim();
  const codeOk = CODE_RE.test(code);
  const server = useServerStatus();

  const join = (e: FormEvent) => {
    e.preventDefault();
    if (cleanName && codeOk) void joinRoom(code, cleanName);
  };

  return (
    <main className="screen home">
      <div className="hero-fan" aria-hidden="true">
        <MiniCard art="nen-tim" color="tim">
          7
        </MiniCard>
        <MiniCard art="mat-sau" />
        <MiniCard art="doimau4" />
      </div>
      <h1>{gameName(lang)}</h1>
      <p className="tagline">{t("tagline")}</p>

      <label className="field">
        <span>{t("yourName")}</span>
        <input
          value={name}
          maxLength={20}
          placeholder={t("namePlaceholder")}
          autoComplete="nickname"
          onChange={(e) => setName(e.target.value)}
        />
      </label>

      <button
        className="btn primary"
        disabled={!cleanName || connecting}
        onClick={() => void createRoom(cleanName)}
      >
        {t("createRoom")}
      </button>

      <p className="muted">{t("orJoin")}</p>
      <form className="row" onSubmit={join}>
        <input
          aria-label={t("roomCode")}
          className="code-input"
          value={code}
          maxLength={ROOM_CODE_LENGTH}
          placeholder={t("roomCodePlaceholder")}
          autoCapitalize="characters"
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
        />
        <button className="btn" type="submit" disabled={!cleanName || !codeOk || connecting}>
          {t("join")}
        </button>
      </form>

      <button
        className="btn"
        disabled={!cleanName || connecting}
        onClick={() => void playWithBots(cleanName)}
      >
        {t("playBots")}
      </button>
      <button
        className="btn chaos-btn"
        disabled={!cleanName || connecting}
        title={t("chaosModeHint")}
        data-testid="play-chaos"
        onClick={() => void playWithBots(cleanName, true)}
      >
        {t("playChaos")}
      </button>
      <p className="hint">{t("chaosModeHint")}</p>
      {!cleanName && <p className="hint">{t("enterName")}</p>}
      {connecting && <p className="hint">{t("connecting")}</p>}
      {server === "waking" && (
        <p className="hint" role="status">
          {t("serverWaking")}
        </p>
      )}
      {server === "down" && (
        <p className="hint" role="alert">
          {t("serverDown")}
        </p>
      )}

      <div className="row home-links">
        <button className="btn small" onClick={() => setPanel("tutorial")}>
          {t("howToPlay")}
        </button>
        <button className="btn small" onClick={() => setPanel("settings")}>
          {t("settings")}
        </button>
        <FeedbackButton where="home" />
      </div>

      {panel === "settings" && <SettingsDialog onClose={() => setPanel(null)} />}
      {panel === "tutorial" && <Tutorial onClose={() => setPanel(null)} />}
    </main>
  );
}

/** Đánh thức server ngay khi mở trang; chỉ báo "đang khởi động" khi chờ quá 1,5 giây. */
function useServerStatus() {
  const [status, setStatus] = useState<"checking" | "waking" | "ready" | "down">("checking");
  useEffect(() => {
    let done = false;
    const slow = setTimeout(() => {
      // Mất mạng thì báo luôn là chưa kết nối được (vẫn chơi với máy được).
      if (!done) setStatus(navigator.onLine ? "waking" : "down");
    }, 1500);
    void wakeServer().then((ok) => {
      done = true;
      clearTimeout(slow);
      setStatus(ok ? "ready" : "down");
    });
    return () => clearTimeout(slow);
  }, []);
  return status;
}
