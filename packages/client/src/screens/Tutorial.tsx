import { useState } from "react";
import { lastCardCall, useT, type MessageKey } from "../game/i18n";
import { updateSettings } from "../game/settings";

const STEPS: { title: MessageKey; body: MessageKey; demo: string }[] = [
  { title: "tut1Title", body: "tut1Body", demo: "🏁" },
  { title: "tut2Title", body: "tut2Body", demo: "7 → 7" },
  { title: "tut3Title", body: "tut3Body", demo: "⊘ ⇄ +2 ✦ +4" },
  { title: "tut4Title", body: "tut4Body", demo: "🂠" },
  { title: "tut5Title", body: "tut5Body", demo: "✋" },
];

/** Hướng dẫn 5 bước, tự hiện ở ván đầu tiên và mở lại được từ trang chủ. */
export function Tutorial({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [step, setStep] = useState(0);
  const s = STEPS[step]!;
  const last = step === STEPS.length - 1;
  const finish = () => {
    updateSettings({ tutorialDone: true });
    onClose();
  };
  return (
    <div className="overlay">
      <div className="dialog tutorial" role="dialog" aria-label={t("tutTitle")}>
        <p className="muted">{t("tutStep", { n: step + 1, total: STEPS.length })}</p>
        <div className="tut-demo" aria-hidden="true">
          {s.demo}
        </div>
        <h3>{t(s.title)}</h3>
        <p>{t(s.body, { call: lastCardCall() })}</p>
        <div className="dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={i === step ? "on" : ""} />
          ))}
        </div>
        <div className="row">
          {step > 0 ? (
            <button className="btn" onClick={() => setStep(step - 1)}>
              {t("back")}
            </button>
          ) : (
            <button className="btn" onClick={finish}>
              {t("skip")}
            </button>
          )}
          <button className="btn primary" onClick={() => (last ? finish() : setStep(step + 1))}>
            {last ? t("done") : t("next")}
          </button>
        </div>
      </div>
    </div>
  );
}
