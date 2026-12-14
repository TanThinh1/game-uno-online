import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { installRelay, sentryTarget } from "./relay.js";

const DSN = "https://abc123@o1.ingest.de.sentry.io/4512";

let server: Server | null = null;
afterEach(() => server?.close());

async function start(calls: { url: string; init: RequestInit }[]) {
  server = createServer();
  // Giả route của Colyseus: mọi đường khác trả "game".
  server.on("request", (_req, res) => res.end("game"));
  installRelay(server, (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response("ok", { status: 200, headers: { "content-type": "text/plain" } });
  }) as typeof fetch);
  await new Promise<void>((r) => server!.listen(0, r));
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
}

describe("chuyển tiếp Sentry/PostHog qua server", () => {
  it("đọc DSN trong envelope, chỉ nhận *.sentry.io", () => {
    const env = (dsn: string) => Buffer.from(`${JSON.stringify({ dsn })}\n{"type":"event"}\n{}`);
    expect(sentryTarget(env(DSN))).toBe("https://o1.ingest.de.sentry.io/api/4512/envelope/");
    expect(sentryTarget(env("https://k@evil.example.com/1"))).toBeNull();
    expect(sentryTarget(Buffer.from("rác"))).toBeNull();
  });

  it("gửi envelope tới Sentry, gửi API và tệp tĩnh tới PostHog, route khác để Colyseus lo", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const base = await start(calls);
    const envelope = `${JSON.stringify({ dsn: DSN })}\n{"type":"event"}\n{"message":"x"}`;

    const s = await fetch(`${base}/t/s`, { method: "POST", body: envelope });
    expect(s.status).toBe(200);
    expect(calls[0]!.url).toBe("https://o1.ingest.de.sentry.io/api/4512/envelope/");
    expect(Buffer.from(calls[0]!.init.body as Uint8Array).toString()).toBe(envelope);

    const gz = new Uint8Array([31, 139, 8, 0, 1, 2, 255]);
    await fetch(`${base}/t/p/e/?compression=gzip-js`, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: gz,
    });
    expect(calls[1]!.url).toBe("https://eu.i.posthog.com/e/?compression=gzip-js");
    expect([...(calls[1]!.init.body as Uint8Array)]).toEqual([...gz]);

    await fetch(`${base}/t/p/static/array.js`);
    expect(calls[2]!.url).toBe("https://eu-assets.i.posthog.com/static/array.js");
    await fetch(`${base}/t/p/array/phc_x/config.js`);
    expect(calls[3]!.url).toBe("https://eu-assets.i.posthog.com/array/phc_x/config.js");

    const pre = await fetch(`${base}/t/s`, {
      method: "OPTIONS",
      headers: { origin: "https://a.b" },
    });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe("https://a.b");

    expect(await (await fetch(`${base}/__healthcheck`)).text()).toBe("game");
    const bad = await fetch(`${base}/t/khac`);
    expect(bad.status).toBe(404);
    expect(calls).toHaveLength(4);
  });
});
