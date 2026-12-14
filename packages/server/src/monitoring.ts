/**
 * Bắt lỗi server bằng Sentry, chỉ bật khi có biến môi trường SENTRY_DSN (đặt trên Render).
 * Không có DSN thì chỉ ghi ra log như cũ.
 */
type SentryLike = { captureException(e: unknown, hint?: object): unknown };

let sentry: SentryLike | null = null;

export async function initMonitoring() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  const Sentry = await import("@sentry/node");
  Sentry.init({
    dsn,
    release: process.env.RENDER_GIT_COMMIT ?? "dev",
    environment: process.env.SENTRY_ENVIRONMENT ?? "staging",
    tracesSampleRate: 0,
  });
  sentry = Sentry;
  console.log("Đã bật Sentry cho server");
}

/** Ghi lỗi bất ngờ (không phải lỗi luật chơi) lên Sentry và log. */
export function captureError(e: unknown, context: Record<string, unknown> = {}) {
  console.error("Lỗi server", context, e);
  sentry?.captureException(e, { extra: context });
}
