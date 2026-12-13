import { BRAND, COLOR_META, COLORS } from "@gamebai/shared-types";
import { DECK_SIZE } from "@gamebai/core";
import { TableCanvas } from "./TableCanvas";

export function App() {
  return (
    <main className="app">
      <header>
        <img src="/logo.svg" alt="" width={48} height={48} />
        <h1>{BRAND.gameName}</h1>
      </header>
      <TableCanvas />
      <p className="note">
        Bản khung luồng 1: bộ {DECK_SIZE} lá, 4 màu{" "}
        {COLORS.map((c) => (
          <span key={c} className="swatch" style={{ background: COLOR_META[c].hex }}>
            {COLOR_META[c].vi}
          </span>
        ))}
      </p>
    </main>
  );
}
