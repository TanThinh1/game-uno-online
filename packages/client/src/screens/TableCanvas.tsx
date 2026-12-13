import { useEffect, useRef } from "react";
import { Application } from "pixi.js";
import { TableScene } from "../game/TableScene";
import { useGame } from "../game/store";

/** Gắn bàn PixiJS vào React; bàn tự vẽ lại khi góc nhìn đổi và chạy hoạt ảnh sự kiện. */
export function TableCanvas({ onPlayCard }: { onPlayCard: (cardId: number) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const playRef = useRef(onPlayCard);
  playRef.current = onPlayCard;

  useEffect(() => {
    const app = new Application();
    let scene: TableScene | null = null;
    let unsub: (() => void) | null = null;
    let cancelled = false;
    void app
      .init({
        resizeTo: host.current!,
        background: "#1B1640",
        antialias: true,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
      })
      .then(() => {
        if (cancelled) return app.destroy(true);
        host.current!.appendChild(app.canvas);
        scene = new TableScene(app, { onPlayCard: (id) => playRef.current(id) });
        const sync = () => {
          const s = useGame.getState();
          if (s.pendingEvents.length) {
            scene!.playEvents(s.pendingEvents);
            useGame.setState({ pendingEvents: [] });
          }
          scene!.setState(s.snap, s.lobby, s.clockSkew);
        };
        useGame.setState({ pendingEvents: [] });
        sync();
        unsub = useGame.subscribe((s, prev) => {
          if (s.snap !== prev.snap || s.lobby !== prev.lobby || s.pendingEvents.length) sync();
        });
      });
    return () => {
      cancelled = true;
      unsub?.();
      scene?.destroy();
      if (app.renderer) app.destroy(true, { children: true });
    };
  }, []);

  return <div ref={host} className="table" data-testid="table" />;
}
