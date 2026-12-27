// Keeps the site on the device so it opens without internet. It only ever touches this site's own files,
// and never sees documents: those are read inside the page and are not requests.

const SHELL = "site-{{version}}", READER = "reader-{{reader_version}}";
const SHELL_FILES = {{shell}}, READER_FILES = {{reader}};

self.addEventListener("install", (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (/^(site|reader)-/.test(name) && name !== SHELL && name !== READER) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (e.request.mode === "navigate") { // pages: newest first, the saved copy without internet
    e.respondWith(fetch(e.request).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? (await caches.match("./"))));
    return;
  }
  e.respondWith((async () => {
    const saved = await caches.match(e.request);
    if (saved) return saved;
    const answer = await fetch(e.request);
    const file = url.href.slice(self.registration.scope.length);
    if (answer.ok && READER_FILES.includes(file)) { const copy = answer.clone(); e.waitUntil(caches.open(READER).then((c) => c.put(e.request, copy))); }
    return answer;
  })());
});

// Someone who installs the app wants all of it to work offline, so get the readers too.
self.addEventListener("message", (e) => {
  if (e.data !== "everything") return;
  e.waitUntil(caches.open(READER).then(async (c) => { for (const file of READER_FILES) if (!(await c.match(file))) await c.add(file); }));
});
