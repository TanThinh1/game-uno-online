import { useEffect, useRef } from "react";
import { Application, Graphics } from "pixi.js";
import { COLOR_META, COLORS } from "@gamebai/shared-types";

/** Bàn chơi trống dựng bằng PixiJS: 4 lá úp xòe ra, chứng minh WebGL chạy được. */
export function TableCanvas() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const app = new Application();
    let cancelled = false;
    void app.init({ resizeTo: host.current!, background: "#1B1640", antialias: true }).then(() => {
      if (cancelled) return app.destroy(true);
      host.current!.appendChild(app.canvas);
      COLORS.forEach((c, i) => {
        const g = new Graphics()
          .roundRect(-35, -50, 70, 100, 10)
          .fill(COLOR_META[c].hex)
          .stroke({ width: 3, color: 0xffffff });
        g.position.set(app.screen.width / 2 + (i - 1.5) * 40, app.screen.height / 2);
        g.rotation = (i - 1.5) * 0.15;
        app.stage.addChild(g);
      });
    });
    return () => {
      cancelled = true;
      if (app.renderer) app.destroy(true);
    };
  }, []);

  return <div ref={host} className="table" data-testid="table" />;
}
