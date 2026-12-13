import { useEffect } from "react";
import { resumeSavedSession } from "./game/net";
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
  }, []);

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
