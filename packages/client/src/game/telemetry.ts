/**
 * Bắt lỗi (Sentry) và số liệu (PostHog). Cả hai chỉ bật khi lúc build có khoá:
 *   VITE_SENTRY_DSN, VITE_POSTHOG_KEY (dự án PostHog ở máy chủ EU).
 * Không có khoá thì mọi hàm ở đây không làm gì, thư viện cũng không được tải.
 */
import type { PostHog } from "posthog-js";
import { serverHttpUrl } from "./serverUrl";

const env = import.meta.env;
const SENTRY_DSN = env.VITE_SENTRY_DSN as string | undefined;
const POSTHOG_KEY = env.VITE_POSTHOG_KEY as string | undefined;
const POSTHOG_UI = (env.VITE_POSTHOG_UI_HOST as string | undefined) || "https://eu.posthog.com";
/**
 * Gửi qua server game (server/src/relay.ts) vì trình chặn quảng cáo chặn thẳng *.sentry.io và
 * *.posthog.com. Đặt VITE_TELEMETRY_DIRECT=1 để gửi thẳng.
 */
const DIRECT = env.VITE_TELEMETRY_DIRECT === "1";
const RELEASE = (env.VITE_RELEASE as string | undefined) || "dev";

type Props = Record<string, string | number | boolean>;

const FIRST_KEY = "bcv:lan-dau";
let posthog: PostHog | null = null;
const queue: [string, Props][] = [];

export const analyticsEnabled = !!POSTHOG_KEY;
export const errorTrackingEnabled = !!SENTRY_DSN;

export function initTelemetry() {
  if (SENTRY_DSN) {
    void import("@sentry/browser").then((Sentry) => {
      Sentry.init({
        dsn: SENTRY_DSN,
        ...(DIRECT ? {} : { tunnel: `${serverHttpUrl()}/t/s` }),
        release: RELEASE,
        environment: env.MODE,
        // Chỉ bắt lỗi, không đo hiệu năng, không ghi màn hình.
        tracesSampleRate: 0,
      });
      // Lỗi thử cho tiêu chí "một lỗi cố ý hiện trên Sentry trong 1 phút": mở trang với ?thu-loi
      if (new URLSearchParams(location.search).has("thu-loi")) {
        setTimeout(() => {
          throw new Error(`Lỗi thử Sentry (${RELEASE})`);
        }, 0);
      }
    });
  }
  if (POSTHOG_KEY) {
    void import("posthog-js").then(({ default: ph }) => {
      ph.init(POSTHOG_KEY, {
        api_host: DIRECT
          ? (env.VITE_POSTHOG_HOST as string | undefined) || "https://eu.i.posthog.com"
          : `${serverHttpUrl()}/t/p`,
        ui_host: POSTHOG_UI,
        // Chỉ các sự kiện game tự gửi và lượt xem trang; không ghi thao tác, không ghi màn hình.
        autocapture: false,
        capture_pageview: true,
        disable_session_recording: true,
        person_profiles: "identified_only",
        persistence: "localStorage",
      });
      ph.register({ release: RELEASE, lang: document.documentElement.lang });
      posthog = ph;
      // Người chơi mới: lần đầu mở game trên máy này.
      if (!localStorage.getItem(FIRST_KEY)) {
        localStorage.setItem(FIRST_KEY, new Date().toISOString());
        ph.capture("first_open", { standalone: matchMedia("(display-mode: standalone)").matches });
      }
      for (const [event, props] of queue.splice(0)) ph.capture(event, props);
    });
  }
}

/** Ghi một sự kiện số liệu (người mới, trận bắt đầu, ván xong...). */
export function track(event: string, props: Props = {}) {
  if (!POSTHOG_KEY) return;
  if (posthog) posthog.capture(event, props);
  else if (queue.length < 50) queue.push([event, props]);
}
