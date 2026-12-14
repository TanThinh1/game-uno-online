import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { playSfx, unlockAudio } from "./game/audio";
import { registerServiceWorker } from "./game/pwa";
import { initTelemetry } from "./game/telemetry";
import "./styles.css";

initTelemetry();
registerServiceWorker();

// Trình duyệt chỉ cho phát tiếng sau thao tác đầu tiên của người chơi.
document.addEventListener("pointerdown", unlockAudio, { passive: true });
document.addEventListener("keydown", unlockAudio);
// Tiếng bấm nhẹ cho mọi nút.
document.addEventListener("click", (e) => {
  if ((e.target as HTMLElement | null)?.closest?.("button")) playSfx("click");
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
