import { useEffect, useRef } from "react";
import { getPixiApp } from "../game/pixiApp";
import { TableScene } from "../game/TableScene";
import { useGame } from "../game/store";

/** Gắn bàn PixiJS vào React; bàn tự vẽ lại khi góc nhìn đổi và chạy hoạt ảnh sự kiện. */
export function TableCanvas({
  onPlayCard,
  onLongPressCard,
  onDraw,
}: {
  onPlayCard: (cardId: number) => void;
  onLongPressCard?: (cardId: number) => void;
  onDraw?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const playRef = useRef(onPlayCard);
  playRef.current = onPlayCard;
  const pressRef = useRef(onLongPressCard);
  pressRef.current = onLongPressCard;
  const drawRef = useRef(onDraw);
  drawRef.current = onDraw;

  useEffect(() => {
    let scene: TableScene | null = null;
    let unsub: (() => void) | null = null;
    let ro: ResizeObserver | null = null;
    let cancelled = false;
    getPixiApp()
      .then((app) => {
        const el = host.current;
        if (cancelled || !el) return;
        el.appendChild(app.canvas);
        app.resizeTo = el;
        app.resize();
        // Pixi chỉ nghe sự kiện resize của cửa sổ: khung bàn co lại khi thanh Bão hiện ra
        // (cửa sổ không đổi) thì phải tự báo, kẻo bài trên tay tràn khỏi đáy màn.
        ro = new ResizeObserver(() => app.resize());
        ro.observe(el);
        scene = new TableScene(app, {
          onPlayCard: (id) => playRef.current(id),
          onLongPressCard: (id) => pressRef.current?.(id),
          onDraw: () => drawRef.current?.(),
        });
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
      })
      .catch((e: unknown) => console.error("Không khởi tạo được bàn chơi", e));
    return () => {
      cancelled = true;
      ro?.disconnect();
      unsub?.();
      scene?.destroy();
    };
  }, []);

  return <div ref={host} className="table" data-testid="table" />;
}
