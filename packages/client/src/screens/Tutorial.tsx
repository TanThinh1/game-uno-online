import { useState, type ReactNode } from "react";
import { lastCardCall, useT, type MessageKey } from "../game/i18n";
import { updateSettings } from "../game/settings";
import { MiniCard } from "./Art";

// Minh hoạ bằng chính lá tranh vẽ của game, để hướng dẫn trông giống bàn chơi thật.
const STEPS: { title: MessageKey; body: MessageKey; demo: ReactNode }[] = [
  {
    title: "tut1Title",
    body: "tut1Body",
    demo: (
      <>
        <MiniCard art="nen-cam" color="cam" small>
          3
        </MiniCard>
        <MiniCard art="nen-ngoc" color="ngoc" small>
          8
        </MiniCard>
        <MiniCard art="mat-sau" small />
      </>
    ),
  },
  {
    title: "tut2Title",
    body: "tut2Body",
    demo: (
      <>
        <MiniCard art="nen-ngoc" color="ngoc">
          7
        </MiniCard>
        <span>→</span>
        <MiniCard art="nen-hong" color="hong">
          7
        </MiniCard>
      </>
    ),
  },
  {
    title: "tut3Title",
    body: "tut3Body",
    demo: (
      <>
        <MiniCard art="chan" color="tim" small>
          ⊘
        </MiniCard>
        <MiniCard art="daochieu" color="cam" small>
          ⇄
        </MiniCard>
        <MiniCard art="rut2" color="ngoc" small>
          +2
        </MiniCard>
        <MiniCard art="doimau" small>
          ✦
        </MiniCard>
        <MiniCard art="doimau4" small>
          +4
        </MiniCard>
      </>
    ),
  },
  { title: "tut4Title", body: "tut4Body", demo: <MiniCard art="mat-sau" /> },
  {
    title: "tut5Title",
    body: "tut5Body",
    demo: (
      <>
        <MiniCard art="nen-tim" color="tim">
          5
        </MiniCard>
        <span>!</span>
      </>
    ),
  },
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
