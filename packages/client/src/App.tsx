import { useEffect } from "react";
import { setMusic } from "./game/audio";
import { resumeSavedSession } from "./game/net";
import { getPixiApp } from "./game/pixiApp";
import { useGame } from "./game/store";
import { Home } from "./screens/Home";
import { Lobby } from "./screens/Lobby";
import { Game } from "./screens/Game";
import { Toasts } from "./screens/Toasts";

export function App() {
  const status = useGame((s) => s.status);
  const phase = useGame((s) => s.lobby?.phase);

  useEffect(() => {
    // Tải lại trang giữa ván thì vào lại đúng ghế.
    void resumeSavedSession();
    // Khởi tạo WebGL ngay khi mở trang, để lúc vào bàn không phải chờ.
    getPixiApp().catch((e: unknown) => console.error("Không khởi tạo được đồ hoạ", e));
  }, []);

  const inGame = status === "room" && !!phase && phase !== "lobby";
  useEffect(() => setMusic(inGame ? "table" : "menu"), [inGame]);

  let screen;
  if (status === "room" && phase && phase !== "lobby") screen = <Game />;
  else if (status === "room") screen = <Lobby />;
  else screen = <Home connecting={status === "connecting"} />;

  return (
    <>
      {screen}
      <Toasts />
    </>
  );
}
