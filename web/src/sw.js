// Keeps the app on the device so it opens without internet. It only touches this site's own files.
// Medicines and papers are never requests, so nothing personal passes through here.

const SHELL = "app-{{version}}", READER = "reader-{{reader_version}}";
const SHELL_FILES = {{shell}}, READER_FILES = {{reader}};

self.addEventListener("install", (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (/^(app|reader)-/.test(name) && name !== SHELL && name !== READER) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (e.request.mode === "navigate") { // pages: newest first, the saved copy without internet or when it's too slow
    e.respondWith((async () => {
      const saved = await caches.match(e.request, { ignoreSearch: true }), fresh = fetch(e.request);
      if (!saved) return fresh;
      return Promise.race([fresh.catch(() => saved), new Promise((r) => setTimeout(() => r(saved), 3000))]);
    })());
    return;
  }
  e.respondWith((async () => {
    const saved = await caches.match(e.request);
    if (saved) return saved;
    const answer = await fetch(e.request), file = url.href.slice(self.registration.scope.length);
    if (answer.ok && READER_FILES.includes(file)) { const copy = answer.clone(); e.waitUntil(caches.open(READER).then((c) => c.put(e.request, copy))); }
    return answer;
  })());
});
