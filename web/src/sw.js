// Keeps the app's own files on the device so it opens without internet. build.py fills in the names.

const SHELL = "app-__VERSION__",
  READER = "reader-__READER_VERSION__";
const SHELL_FILES = __SHELL__,
  READER_FILES = __READER__;

self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(SHELL_FILES))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (/^(app|reader)-/.test(name) && name !== SHELL && name !== READER) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    url.origin !== location.origin ||
    !url.href.startsWith(self.registration.scope)
  )
    return;
  if (e.request.mode === "navigate") {
    // pages: newest first, the saved copy without internet or when it's too slow
    e.respondWith(
      (async () => {
        const saved = await caches.match(e.request, { ignoreSearch: true }),
          fresh = fetch(e.request);
        if (!saved) return fresh;
        return Promise.race([fresh.catch(() => saved), new Promise((r) => setTimeout(() => r(saved), 3000))]);
      })(),
    );
    return;
  }
  e.respondWith(
    (async () => {
      const saved = await caches.match(e.request);
      if (saved) return saved;
      const answer = await fetch(e.request),
        file = url.href.slice(self.registration.scope.length);
      if (answer.ok && READER_FILES.includes(file)) {
        const copy = answer.clone();
        e.waitUntil(caches.open(READER).then((c) => c.put(e.request, copy)));
      }
      return answer;
    })(),
  );
});
