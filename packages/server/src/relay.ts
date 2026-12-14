import type { IncomingMessage, Server, ServerResponse } from "node:http";

/**
 * Chuyển tiếp số liệu (PostHog) và báo lỗi (Sentry) của trình duyệt qua chính server game.
 * Trình chặn quảng cáo và chống theo dõi (Edge, Brave, uBlock...) chặn thẳng *.sentry.io và
 * *.posthog.com, nên nhiều người chơi sẽ không gửi được gì. Đi qua tên miền của server thì không bị chặn.
 *
 *   POST /t/s        → Sentry: đọc DSN trong dòng đầu của envelope, gửi tới đúng dự án
 *   *    /t/p/static, /t/p/array → tệp tĩnh và cấu hình PostHog (eu-assets.i.posthog.com)
 *   *    /t/p/...    → API PostHog (POSTHOG_HOST, mặc định eu.i.posthog.com)
 */
export const RELAY_PREFIX = "/t/";
const MAX_BODY = 1024 * 1024;
const POSTHOG_HOST = (process.env.POSTHOG_HOST ?? "https://eu.i.posthog.com").replace(/\/$/, "");
const POSTHOG_ASSETS = POSTHOG_HOST.replace("://eu.i.", "://eu-assets.i.").replace(
  "://us.i.",
  "://us-assets.i.",
);

type Fetch = typeof fetch;

/** Đặt bộ chuyển tiếp lên trước các route HTTP của Colyseus (gọi sau `gameServer.listen`). */
export function installRelay(server: Server, fetchImpl: Fetch = fetch) {
  const original = server.listeners("request") as ((...args: unknown[]) => void)[];
  server.removeAllListeners("request");
  server.on("request", (req: IncomingMessage, res: ServerResponse) => {
    if (req.url?.startsWith(RELAY_PREFIX)) {
      handleRelay(req, res, fetchImpl).catch((e: unknown) => {
        console.error("Lỗi chuyển tiếp", e);
        if (!res.headersSent) res.writeHead(502, corsHeaders(req));
        res.end();
      });
      return;
    }
    for (const listener of original) listener.call(server, req, res);
  });
}

function corsHeaders(req: IncomingMessage): Record<string, string> {
  return {
    "access-control-allow-origin": req.headers.origin ?? "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, content-encoding",
    "access-control-max-age": "86400",
    vary: "origin",
  };
}

async function readBody(req: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

/** Địa chỉ gửi envelope Sentry, lấy từ DSN trong dòng đầu; chỉ nhận máy chủ *.sentry.io. */
export function sentryTarget(envelope: Buffer): string | null {
  const firstLine = envelope.subarray(0, envelope.indexOf(10) >>> 0).toString("utf8");
  let dsn: URL;
  try {
    dsn = new URL((JSON.parse(firstLine) as { dsn?: string }).dsn ?? "");
  } catch {
    return null;
  }
  const projectId = dsn.pathname.replace(/^\//, "");
  if (dsn.protocol !== "https:" || !dsn.hostname.endsWith(".sentry.io")) return null;
  if (!/^\d+$/.test(projectId)) return null;
  return `https://${dsn.hostname}/api/${projectId}/envelope/`;
}

async function handleRelay(req: IncomingMessage, res: ServerResponse, fetchImpl: Fetch) {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors).end();
    return;
  }
  const url = new URL(req.url!, "http://relay");
  const body = req.method === "POST" ? await readBody(req) : undefined;
  if (body === null) {
    res.writeHead(413, cors).end();
    return;
  }

  let target: string | null = null;
  const headers: Record<string, string> = {};
  if (url.pathname === "/t/s" && req.method === "POST") {
    target = sentryTarget(body!);
    headers["content-type"] = "application/x-sentry-envelope";
  } else if (url.pathname.startsWith("/t/p/")) {
    const rest = url.pathname.slice("/t/p".length) + url.search;
    const asset = rest.startsWith("/static/") || rest.startsWith("/array/");
    target = (asset ? POSTHOG_ASSETS : POSTHOG_HOST) + rest;
    for (const h of ["content-type", "content-encoding"]) {
      const v = req.headers[h];
      if (typeof v === "string") headers[h] = v;
    }
  }
  if (!target) {
    res.writeHead(404, cors).end();
    return;
  }

  // IP thật của người chơi để PostHog đoán quốc gia (không lưu IP nếu dự án tắt).
  const ip = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim();
  if (ip) headers["x-forwarded-for"] = ip;

  const upstream = await fetchImpl(target, {
    method: req.method,
    headers,
    body: body ? new Uint8Array(body) : undefined,
  });
  const out = Buffer.from(await upstream.arrayBuffer());
  res.writeHead(upstream.status, {
    ...cors,
    "content-type": upstream.headers.get("content-type") ?? "application/octet-stream",
  });
  res.end(out);
}
