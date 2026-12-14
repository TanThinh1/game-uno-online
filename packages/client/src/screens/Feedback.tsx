import { useState } from "react";
import { useT } from "../game/i18n";
import { analyticsEnabled, track } from "../game/telemetry";

const FEEDBACK_URL = import.meta.env.VITE_FEEDBACK_URL as string | undefined;

/** Có chỗ nhận góc ý không (PostHog bật, hoặc có link biểu mẫu khi build). */
export const feedbackAvailable = analyticsEnabled || !!FEEDBACK_URL;

/** Nút "Góp ý" cho người chơi beta: gửi vào PostHog, hoặc mở biểu mẫu ngoài. */
export function FeedbackButton({ where }: { where: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!feedbackAvailable) return null;
  if (!analyticsEnabled && FEEDBACK_URL) {
    return (
      <a className="btn small" href={FEEDBACK_URL} target="_blank" rel="noreferrer">
        {t("feedback")}
      </a>
    );
  }
  return (
    <>
      <button className="btn small" onClick={() => setOpen(true)}>
        {t("feedback")}
      </button>
      {open && <FeedbackDialog where={where} onClose={() => setOpen(false)} />}
    </>
  );
}

function FeedbackDialog({ where, onClose }: { where: string; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const clean = text.trim();
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog feedback"
        role="dialog"
        aria-label={t("feedbackTitle")}
        onClick={(e) => e.stopPropagation()}
      >
        <h3>{t("feedbackTitle")}</h3>
        {sent ? (
          <p>{t("feedbackThanks")}</p>
        ) : (
          <textarea
            aria-label={t("feedbackTitle")}
            value={text}
            maxLength={1000}
            rows={5}
            placeholder={t("feedbackPlaceholder")}
            onChange={(e) => setText(e.target.value)}
          />
        )}
        <div className="row">
          {!sent && (
            <button
              className="btn primary"
              disabled={!clean}
              onClick={() => {
                track("feedback", { text: clean, where, width: window.innerWidth });
                setSent(true);
              }}
            >
              {t("feedbackSend")}
            </button>
          )}
          <button className="btn" onClick={onClose}>
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
}
