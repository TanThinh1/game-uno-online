/**
 * Phần giao diện riêng của chế độ Hỗn loạn: thanh Bão, biến cố đang chạy, cửa sổ phản ứng
 * (dội Phản Quang, chọn lá bỏ), hồn ma, chọn người/màu khi đánh lá mới, mô tả lá.
 * Hình ảnh là bản tạm; luồng thiết kế sẽ thay bằng hình và hiệu ứng riêng.
 */
import { useEffect, useRef, useState } from "react";
import type { LegalAction, PlayerView } from "@gamebai/core";
import { COLOR_META, COLORS, type Card, type CardColor } from "@gamebai/shared-types";
import { cardName, chaosKindOf } from "../game/cards";
import {
  chaosCardHelp,
  chaosEventHelp,
  chaosEventName,
  colorName,
  kindName,
  useT,
} from "../game/i18n";
import { send } from "../game/net";
import { COLOR_SYMBOL, colorButtonStyle } from "./Art";

type Name = (seat: number) => string;

const SEEN_KEY = "bcv.chaosSeen";

function activeOthers(view: PlayerView) {
  const out = view.chaos?.eliminated ?? [];
  return view.players.map((p) => p.seat).filter((s) => s !== view.seat && !out.includes(s));
}

/** Thanh Bão, Mây Giông, Nhật Thực, Mưa Rào và biến cố đang kéo dài. */
export function ChaosStrip({ view, name }: { view: PlayerView; name: Name }) {
  const t = useT();
  const c = view.chaos;
  // Chạm thẻ biến cố để đọc lại luật (phỏng vấn trực quan, câu 7).
  const [open, setOpen] = useState<string | null>(null);
  if (!c) return null;
  const pct = Math.round((c.meter / 12) * 100);
  const openEffect = c.effects.find((e) => e.kind === open);
  return (
    <div className="chaos-strip" data-testid="chaos-strip">
      <div
        className="storm-meter"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={12}
        aria-valuenow={c.meter}
        aria-label={t("meter", { n: c.meter })}
      >
        <div className="storm-fill" style={{ width: `${pct}%` }} />
        <span>{t("meter", { n: c.meter })}</span>
      </div>
      <div className="chaos-chips">
        {c.bomb && (
          <span className="chip warn">
            {t("bombOn", { name: name(c.bomb.holder), n: c.bomb.power })}
          </span>
        )}
        {c.lock && <span className="chip">{t("lockOn", { color: colorName(c.lock.color) })}</span>}
        {c.rain && <span className="chip">{t("rainOn", { n: c.rain.count })}</span>}
        {c.effects.map((e) => (
          <button
            type="button"
            key={e.kind}
            className={`chip effect${open === e.kind ? " open" : ""}`}
            title={chaosEventHelp(e.kind)}
            aria-expanded={open === e.kind}
            onClick={() => setOpen(open === e.kind ? null : e.kind)}
          >
            {t("effectLeft", { name: chaosEventName(e.kind), n: e.turnsLeft })}
            {e.kind === "nangmua" && e.sunny && e.rainy
              ? ` (${t("sunRain", { sun: colorName(e.sunny), rain: colorName(e.rainy) })})`
              : ""}
            <span aria-hidden="true"> ⓘ</span>
          </button>
        ))}
      </div>
      {openEffect && (
        <p className="chip-help" role="note" onClick={() => setOpen(null)}>
          {chaosEventHelp(openEffect.kind)}
        </p>
      )}
    </div>
  );
}

/** Biến cố vừa nổ: hiện to giữa màn hình 2 giây (giảm chuyển động thì không rung lắc). */
export function EventBurst({ view }: { view: PlayerView }) {
  const last = view.chaos?.lastEvent;
  const [shown, setShown] = useState<typeof last>(null);
  const seq = useRef(last?.seq ?? 0);
  useEffect(() => {
    if (!last || last.seq === seq.current) return;
    seq.current = last.seq;
    setShown(last);
  }, [last]);
  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(() => setShown(null), 2200);
    return () => clearTimeout(id);
  }, [shown]);
  if (!shown) return null;
  return (
    // Bàn chơi vẽ hiệu ứng nổ (chaos-art); ở đây chỉ báo cho trình đọc màn hình.
    <div className="sr-only" role="status" data-testid="event-burst">
      <strong>{chaosEventName(shown.kind)}</strong>
      <span>{chaosEventHelp(shown.kind)}</span>
    </div>
  );
}

/** Cửa sổ phản ứng của mình: bị đòn (dội hoặc chịu) và lá phải bỏ. Hồn ma nạp thanh. */
export function ChaosReactions({
  view,
  legal,
  name,
  secs,
}: {
  view: PlayerView;
  legal: LegalAction[];
  name: Name;
  secs: number;
}) {
  const t = useT();
  const c = view.chaos;
  const [picked, setPicked] = useState<number[]>([]);
  const discard = legal.find((a) => a.type === "discardCards");
  const pickCount = discard?.pickCount ?? 0;
  useEffect(() => setPicked([]), [pickCount, c?.interruptSeq]);
  if (!c) return null;

  const myHits = c.hits.filter((h) => h.seat === view.seat);
  const mirrors = legal.filter(
    (a): a is Extract<LegalAction, { type: "mirror" }> => a.type === "mirror",
  );
  const ghost = legal.find((a) => a.type === "ghostCharge");
  const eliminated = c.eliminated.includes(view.seat);
  const waitingOn = [...new Set([...c.hits.map((h) => h.seat), ...c.discards.map((d) => d.seat)])];

  return (
    <>
      {eliminated && view.phase === "playing" && (
        <div className="banner ghost-banner">
          {t("ghostBanner")}{" "}
          <button
            className="btn small"
            disabled={!ghost}
            title={ghost ? undefined : t("ghostWait")}
            onClick={() => send({ t: "ghostCharge" })}
          >
            {t("ghostCharge")}
          </button>
        </div>
      )}
      {myHits.length === 0 && pickCount === 0 && waitingOn.length > 0 && (
        <p className="status react-wait">
          {t("reactWait", { name: waitingOn.map(name).join(", "), s: secs })}
        </p>
      )}
      {myHits[0] && (
        <div className="sheet" role="dialog" aria-label={t("hitTitle", { n: myHits[0].amount })}>
          <h3>
            {myHits[0].reason === "gift"
              ? t("hitGift", { n: myHits[0].amount })
              : t("hitTitle", { n: myHits[0].amount })}
          </h3>
          <p className="hint">{t("hitHint", { s: secs })}</p>
          <div className="grid">
            {activeOthers(view).map((seat) => {
              const m = mirrors.find((a) => a.hitId === myHits[0]!.id && a.targetSeat === seat);
              if (!m) return null;
              return (
                <button
                  key={seat}
                  className="btn primary"
                  onClick={() =>
                    send({ t: "mirror", hitId: m.hitId, cardId: m.cardId, targetSeat: seat })
                  }
                >
                  {t("mirrorTo", { name: name(seat) })}
                </button>
              );
            })}
          </div>
          <button className="btn" onClick={() => send({ t: "acceptHit", hitId: myHits[0]!.id })}>
            {t("acceptHit")}
          </button>
        </div>
      )}
      {myHits.length === 0 && pickCount > 0 && (
        <div className="sheet" role="dialog" aria-label={t("discardTitle", { n: pickCount })}>
          <h3>{t("discardTitle", { n: pickCount })}</h3>
          <CardPicker cards={view.hand} picked={picked} max={pickCount} onChange={setPicked} />
          <p className="hint">{t("discardHint")}</p>
          <button
            className="btn primary"
            disabled={picked.length !== pickCount}
            onClick={() => send({ t: "discardCards", cardIds: picked })}
          >
            {t("discardConfirm", { n: pickCount })}
          </button>
        </div>
      )}
    </>
  );
}

function CardPicker({
  cards,
  picked,
  max,
  onChange,
}: {
  cards: Card[];
  picked: number[];
  max: number;
  onChange: (ids: number[]) => void;
}) {
  return (
    <div className="card-picker">
      {cards.map((card) => {
        const on = picked.includes(card.id);
        return (
          <label key={card.id} className={on ? "pick on" : "pick"}>
            <input
              type="checkbox"
              checked={on}
              disabled={!on && picked.length >= max}
              onChange={() =>
                onChange(on ? picked.filter((x) => x !== card.id) : [...picked, card.id])
              }
            />
            {cardName(card)}
          </label>
        );
      })}
    </div>
  );
}

export type ChaosPick =
  | { kind: "target"; cardId: number }
  | { kind: "gift"; cardId: number }
  | { kind: "lock"; cardId: number }
  | { kind: "extra"; cardId: number; type: "play" | "jumpIn" };

/**
 * Lá cần chọn thêm trước khi đánh. Trả về lựa chọn cần hỏi, hoặc null để đánh ngay.
 * Phản Quang (đang bị phạt) và Gió Đưa chọn người, Nhật Thực chọn màu, Cầu Vồng Đôi chọn lá kèm.
 */
export function chaosPickFor(view: PlayerView, action: LegalAction): ChaosPick | null {
  if (!view.chaos || (action.type !== "play" && action.type !== "jumpIn")) return null;
  const card = view.hand.find((c) => c.id === action.cardId);
  if (!card) return null;
  if (action.needsLock) return { kind: "lock", cardId: card.id };
  if (action.needsGift) return { kind: "gift", cardId: card.id };
  if (action.needsTarget) return { kind: "target", cardId: card.id };
  const rainbow = view.chaos.effects.some((e) => e.kind === "cauvongdoi");
  if (rainbow && card.type === "number" && view.drawnCardId === null) {
    const same = view.hand.filter(
      (c) => c.id !== card.id && c.type === "number" && c.value === card.value,
    );
    if (same.length) return { kind: "extra", cardId: card.id, type: action.type };
  }
  return null;
}

export function ChaosPickDialog({
  view,
  pick,
  name,
  onClose,
}: {
  view: PlayerView;
  pick: ChaosPick;
  name: Name;
  onClose: () => void;
}) {
  const t = useT();
  const [picked, setPicked] = useState<number[]>([]);
  const others = activeOthers(view);
  const card = view.hand.find((c) => c.id === pick.cardId);
  if (!card) return null;
  const play = (extra: Record<string, unknown>) => {
    send({ t: pick.kind === "extra" ? pick.type : "play", cardId: pick.cardId, extra });
    onClose();
  };
  const sameNumber = view.hand.filter(
    (c) =>
      c.id !== card.id && c.type === "number" && card.type === "number" && c.value === card.value,
  );
  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog" role="dialog" onClick={(e) => e.stopPropagation()}>
        {pick.kind === "lock" && (
          <>
            <h3>{t("lockPick")}</h3>
            <div className="grid">
              {COLORS.map((c: CardColor) => (
                <button
                  key={c}
                  className="btn color"
                  style={colorButtonStyle(c)}
                  onClick={() => play({ lockColor: c })}
                >
                  {colorName(c)} {COLOR_SYMBOL[COLOR_META[c].symbol]}
                </button>
              ))}
            </div>
          </>
        )}
        {(pick.kind === "target" || pick.kind === "gift") && (
          <>
            <h3>{pick.kind === "gift" ? t("giftTitle") : t("pickTarget")}</h3>
            {pick.kind === "gift" && (
              <>
                <p className="hint">{t("giftPick")}</p>
                <CardPicker
                  cards={view.hand.filter((c) => c.id !== card.id)}
                  picked={picked}
                  max={2}
                  onChange={setPicked}
                />
              </>
            )}
            <div className="grid">
              {others.map((seat) => (
                <button
                  key={seat}
                  className="btn primary"
                  onClick={() =>
                    play({
                      targetSeat: seat,
                      ...(pick.kind === "gift" && picked.length ? { giftCardIds: picked } : {}),
                    })
                  }
                >
                  {name(seat)} ({view.players[seat]?.handCount ?? 0})
                </button>
              ))}
            </div>
          </>
        )}
        {pick.kind === "extra" && (
          <>
            <h3>{t("extraTitle")}</h3>
            <CardPicker
              cards={sameNumber}
              picked={picked}
              max={sameNumber.length}
              onChange={setPicked}
            />
            <div className="row">
              <button className="btn" onClick={() => play({})}>
                {t("playAlone")}
              </button>
              <button
                className="btn primary"
                disabled={picked.length === 0}
                onClick={() => play({ extraCardIds: picked })}
              >
                {t("playWith", { n: picked.length + 1 })}
              </button>
            </div>
          </>
        )}
        <button className="btn" onClick={onClose}>
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}

/** Mô tả lá Hỗn loạn: chạm giữ, và tự hiện 2 giây lần đầu gặp lá đó. */
export function CardHelp({
  view,
  cardId,
  onClose,
}: {
  view: PlayerView;
  cardId: number | null;
  onClose: () => void;
}) {
  const t = useT();
  const [auto, setAuto] = useState<Card | null>(null);
  useEffect(() => {
    if (!view.chaos) return;
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]") as string[];
    } catch {
      seen = [];
    }
    const fresh = view.hand.find((c) => {
      const k = chaosKindOf(c);
      return k !== null && !seen.includes(k);
    });
    if (!fresh) return;
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, chaosKindOf(fresh)]));
    setAuto(fresh);
  }, [view.hand, view.chaos]);
  // Đồng hồ riêng: góc nhìn mới (bài trên tay đổi) không được huỷ việc tự ẩn.
  useEffect(() => {
    if (!auto) return;
    // Lần đầu cầm lá mới: để đủ lâu để đọc, chạm vào thì ẩn.
    const id = setTimeout(() => setAuto(null), 7000);
    return () => clearTimeout(id);
  }, [auto]);

  const pressed = cardId === null ? null : (view.hand.find((c) => c.id === cardId) ?? null);
  const card = pressed ?? auto;
  if (!card) return null;
  const kind = chaosKindOf(card);
  const close = () => {
    setAuto(null);
    onClose();
  };
  return (
    <div className="card-help" role="status" onClick={close}>
      <strong>{kind && !pressed ? t("newCard", { name: kindName(kind) }) : cardName(card)}</strong>
      {kind && <span>{chaosCardHelp(kind)}</span>}
      {kind && !pressed && <small>{t("holdToReread")}</small>}
    </div>
  );
}

/** Trăng Rằm: bài mọi người lộ ra (danh sách gọn). */
export function RevealedHands({ view, name }: { view: PlayerView; name: Name }) {
  const t = useT();
  const hands = view.chaos?.revealedHands;
  if (!hands || view.phase !== "playing") return null;
  return (
    <details className="revealed">
      <summary>{t("revealed")}</summary>
      {hands.map((h, seat) =>
        seat === view.seat || h.length === 0 ? null : (
          <p key={seat}>
            <b>{name(seat)}:</b> {h.map((c) => cardName(c)).join(", ")}
          </p>
        ),
      )}
    </details>
  );
}

/** Bảng xếp hạng và danh hiệu vui cuối ván Hỗn loạn. */
export function ChaosResults({ view, name }: { view: PlayerView; name: Name }) {
  const t = useT();
  const c = view.chaos;
  if (!c) return null;
  return (
    <>
      <h3>{t("ranking")}</h3>
      <ol className="ranking" data-testid="chaos-ranking">
        {c.ranking.map((seat) => (
          <li key={seat}>
            {name(seat)}{" "}
            <span className="muted">
              {c.eliminated.includes(seat)
                ? t("eliminatedShort")
                : t("cardsShort", { n: view.players[seat]?.handCount ?? 0 })}
            </span>
          </li>
        ))}
      </ol>
      {c.titles.length > 0 && (
        <>
          <h3>{t("titlesHead")}</h3>
          <ul className="titles">
            {c.titles.map((x) => (
              <li key={x.title}>
                <b>{t(`title_${x.title}`)}</b>: {name(x.seat)}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
