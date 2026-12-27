export const $ = (s, from = document) => from.querySelector(s);
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith("on") ? e.addEventListener(k.slice(2), v) : v !== false && v != null && e.setAttribute(k, v === true ? "" : v);
  e.append(...children.flat().filter((c) => c != null));
  return e;
}
export function svg(tag, props = {}, ...children) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  e.append(...children);
  return e;
}
/** Text with <mark data-i> around each span; spans are [from, to, i]. `plain` turns the unmarked text into nodes. */
export function marked(text, spans, plain = (t) => [t]) {
  const out = [];
  let at = 0;
  for (const [a, b, i] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (b <= at) continue;
    out.push(...plain(text.slice(at, Math.max(a, at)), at), h("mark", { "data-i": i }, text.slice(Math.max(a, at), b)));
    at = b;
  }
  return [...out, ...plain(text.slice(at), at)];
}
/** Runs draw(seconds) every frame while `box` is on screen and draw returns true. Call the result to wake it. */
export function loop(box, draw) {
  let id = 0, last = 0, visible = false, awake = true;
  const frame = (now) => {
    const dt = Math.min(0.04, (now - last) / 1000 || 0.016);
    last = now;
    awake = draw(dt);
    id = awake && visible ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => { awake = true; if (visible && !id) { last = performance.now(); id = requestAnimationFrame(frame); } };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && awake) wake(); }).observe(box);
  return wake;
}
