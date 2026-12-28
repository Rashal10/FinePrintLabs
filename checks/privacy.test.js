// The promise is "nothing leaves this device", so the code must not be able to break it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const src = new URL("../web/src/", import.meta.url),
  files = readdirSync(src, { recursive: true })
    .map(String)
    .filter((f) => /\.(js|html|css|webmanifest)$/.test(f)),
  text = (f) => readFileSync(new URL(f.replace(/\\/g, "/"), src), "utf8");
test("no script can send data out", () => {
  for (const f of files.filter((f) => f.endsWith(".js"))) {
    const s = text(f);
    assert.doesNotMatch(
      s,
      /XMLHttpRequest|sendBeacon|WebSocket|EventSource|RTCPeer|\beval\(|new Function|innerHTML|insertAdjacentHTML|document\.write|document\.cookie/,
      f,
    );
    for (const [, what] of s.matchAll(/\bfetch\(([^)]*)/g))
      assert.match(what, /^("data\/|base \+ |e\.request)/, `${f}: fetch(${what})`);
  }
});
test("nothing is loaded from another site", () => {
  for (const f of files)
    assert.doesNotMatch(
      text(f),
      /(?:src|srcset|poster|action)="https?:|<link[^>]+(?:stylesheet|preload|icon)[^>]+https?:|url\(\s*["']?https?:|import\(?\s*["']https?:/,
      f,
    );
});
test("the server and the page both forbid other sites", () => {
  const header = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url))).headers[0].headers.find(
    (h) => h.key === "Content-Security-Policy",
  ).value;
  for (const rule of ["default-src 'none'", "connect-src 'self'", "form-action 'none'", "base-uri 'none'"])
    assert.ok(header.includes(rule), rule);
  assert.doesNotMatch(header, /https?:|unsafe-inline|'unsafe-eval'|\*/);
  assert.match(readFileSync(new URL("../web/build.py", import.meta.url), "utf8"), /connect-src 'self'/);
  for (const page of ["index.html", "app.html"])
    assert.match(text(page), /Content-Security-Policy" content="{{csp}}"/);
});
