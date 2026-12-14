/* Service worker của Bài Cầu Vồng: lưu sẵn giao diện để mở được khi mất mạng.
 * - Trang (điều hướng): lấy từ mạng trước, mất mạng thì dùng bản đã lưu.
 * - Tệp trong assets/ (tên có mã băm, không đổi nội dung): lấy từ bộ nhớ trước.
 * - Tệp khác cùng nguồn: trả bản đã lưu ngay, cập nhật ngầm.
 * Không đụng tới máy chủ game (WebSocket) và dịch vụ bên ngoài. */
const CACHE = "bcv-v1";
const SCOPE = self.registration.scope;
const SHELL = [
  "",
  "index.html",
  "manifest.webmanifest",
  "logo.svg",
  "icon-192.png",
  "icon-512.png",
];

/** Lưu khung trang và các tệp JS/CSS mà index.html nạp ngay (lần đầu mở, chúng tải trước
 * khi service worker kịp chạy nên phải lưu chủ động). */
async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL.map((p) => new URL(p, SCOPE).href));
  const html = await (await cache.match(new URL("index.html", SCOPE).href)).text();
  const assets = [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map(
    (m) => new URL(m[1], SCOPE).href,
  );
  await cache.addAll(assets);
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;

  if (req.mode === "navigate") {
    // GitHub Pages trả link /p/MÃ bằng 404.html (mã 404) nhưng vẫn là trang game: dùng luôn.
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(CACHE).then((c) => c.put(new URL("index.html", SCOPE).href, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(new URL("index.html", SCOPE).href).then((r) => r || Response.error()),
        ),
    );
    return;
  }

  if (url.pathname.includes("/assets/")) {
    event.respondWith(
      caches.match(req, { ignoreVary: true }).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              void caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreVary: true }).then((hit) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit || Response.error());
      return hit || fresh;
    }),
  );
});
