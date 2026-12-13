import { useState, type FormEvent } from "react";
import { BRAND, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@gamebai/shared-types";
import { createRoom, joinRoom, playWithBots, savedName } from "../game/net";

/** Mã phòng trong link mời dạng /p/ABC234. */
function codeFromUrl(): string {
  const m = location.pathname.match(/^\/p\/([A-Za-z0-9]+)/);
  return m ? m[1]!.toUpperCase() : "";
}

const CODE_RE = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

export function Home({ connecting }: { connecting: boolean }) {
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(codeFromUrl);
  const cleanName = name.trim();
  const codeOk = CODE_RE.test(code);

  const join = (e: FormEvent) => {
    e.preventDefault();
    if (cleanName && codeOk) void joinRoom(code, cleanName);
  };

  return (
    <main className="screen home">
      <img src="/logo.svg" alt="" width={96} height={96} className="logo" />
      <h1>{BRAND.gameName}</h1>
      <p className="tagline">Game bài đổi màu chơi cùng bạn bè</p>

      <label className="field">
        <span>Tên của bạn</span>
        <input
          value={name}
          maxLength={20}
          placeholder="Ví dụ: Lan"
          autoComplete="nickname"
          onChange={(e) => setName(e.target.value)}
        />
      </label>

      <button
        className="btn primary"
        disabled={!cleanName || connecting}
        onClick={() => void createRoom(cleanName)}
      >
        Tạo phòng mới
      </button>

      <p className="muted">hoặc vào phòng của bạn bè</p>
      <form className="row" onSubmit={join}>
        <input
          aria-label="Mã phòng"
          className="code-input"
          value={code}
          maxLength={ROOM_CODE_LENGTH}
          placeholder="Mã phòng (6 ký tự)"
          autoCapitalize="characters"
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
        />
        <button className="btn" type="submit" disabled={!cleanName || !codeOk || connecting}>
          Vào
        </button>
      </form>

      <button
        className="btn"
        disabled={!cleanName || connecting}
        onClick={() => void playWithBots(cleanName)}
      >
        Chơi với máy
      </button>
      {!cleanName && <p className="hint">Nhập tên để bắt đầu.</p>}
      {connecting && <p className="hint">Đang kết nối…</p>}
    </main>
  );
}
