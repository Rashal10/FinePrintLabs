import { UserError } from "./engine.js";

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const calm = matchMedia("(prefers-reduced-motion: reduce)");
const still = () => calm.matches || document.hidden;

/** Scrolls a box, or the whole page, gently. `where` is asked again on every frame, so the page may grow meanwhile. Any scroll by the visitor stops it. */
const gliding = new Map();
export function glide(box, where) {
  const page = box === document.scrollingElement, from = box.scrollTop;
  const goal = () => Math.max(0, Math.min(where(), box.scrollHeight - box.clientHeight));
  gliding.get(box)?.();
  if (still()) { box.scrollTop = where(); return Promise.resolve(); }
  return new Promise((done) => {
    const time = Math.min(1050, 420 + Math.abs(goal() - from) * 0.45), began = performance.now(), listen = page ? window : box, events = ["wheel", "touchstart", "keydown"];
    let frame;
    const stop = () => { cancelAnimationFrame(frame); events.forEach((e) => listen.removeEventListener(e, stop)); gliding.delete(box); done(); };
    const step = (now) => {
      const t = Math.min(1, Math.max(0, now - began) / time), eased = (1 - Math.cos(Math.PI * t)) / 2;
      box.scrollTo({ top: from + (goal() - from) * eased, behavior: "instant" });
      if (t < 1) frame = requestAnimationFrame(step); else stop();
    };
    events.forEach((e) => listen.addEventListener(e, stop, { passive: true }));
    gliding.set(box, Object.assign(stop, { goal }));
    frame = requestAnimationFrame(step);
  });
}

/** Makes a change inside a box and lets the box grow or shrink to its new height, so nothing below it jumps. */
const resizing = new WeakMap();
export function smoothly(box, change, time = 420) {
  if (still()) { resizing.get(box)?.cancel(); return change(); }
  const most = innerHeight * 1.3, from = Math.min(box.getBoundingClientRect().height, most);
  resizing.get(box)?.cancel();
  change();
  const to = Math.min(box.getBoundingClientRect().height, most);
  if (Math.abs(to - from) < 2) return;
  resizing.set(box, box.animate([{ height: from + "px", overflow: "clip" }, { height: to + "px", overflow: "clip" }], { duration: time, easing: "cubic-bezier(.3, 0, .1, 1)" }));
}
/** Folds a box away, then empties it. */
export function fold(box) {
  if (!box.firstChild) return;
  resizing.get(box)?.cancel();
  if (still()) { box.replaceChildren(); return; }
  const folding = box.animate([{ height: Math.min(box.getBoundingClientRect().height, innerHeight * 1.3) + "px", overflow: "clip", opacity: 1 }, { opacity: 0, offset: 0.6 }, { height: "0px", overflow: "clip", opacity: 0 }], { duration: 300, easing: "ease-in-out", fill: "forwards" });
  resizing.set(box, folding);
  folding.finished.then(() => { box.replaceChildren(); folding.cancel(); }, () => {});
}
/** New words in the same place fade in. */
export function retitle(node, text) {
  if (node.textContent === text) return;
  const first = !node.textContent;
  node.textContent = text;
  if (!first && !still()) node.animate([{ opacity: 0, translate: "0 .35rem" }, { opacity: 1, translate: "0" }], { duration: 320, easing: "ease-out" });
}

// Builds elements from plain text only, so nothing in a pasted document can run as code.
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "class") node.className = value;
    else if (key in node && typeof value !== "string") node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat(9).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const examples = () => fetch("examples.json").then((r) => r.json());
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const chars = (text) => Array.from(text); // Python counts characters; JavaScript counts some emoji as two
export const say = (error, fallback) => {
  if (error instanceof UserError) return error.message;
  console.error(error);
  return fallback;
};


// Shows text with marked parts. A span is { start, end, tone, id }; where spans overlap, the strongest tone wins.
export const TONES = ["duty", "kept", "unsure", "warn", "when", "catch", "bad"];
export function paint(text, spans, onpick) {
  const all = chars(text);
  const cuts = [...new Set([0, all.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((a, b) => a - b);
  const paper = h("div", { class: "paper", tabindex: "0", role: "region" });
  for (let i = 0; i + 1 < cuts.length; i++) {
    const piece = all.slice(cuts[i], cuts[i + 1]).join("");
    const over = spans.filter((s) => s.start <= cuts[i] && s.end >= cuts[i + 1]);
    if (!over.length) { paper.append(piece); continue; }
    const tones = over.map((s) => s.tone).filter(Boolean).sort((a, b) => TONES.indexOf(b) - TONES.indexOf(a));
    const smallest = [...over].sort((a, b) => a.end - a.start - (b.end - b.start))[0];
    paper.append(h("mark", { class: tones[0] ?? "", "data-ids": over.map((s) => ` ${s.id} `).join(""), onclick: () => onpick(smallest.id) }, piece));
  }
  return paper;
}

export function point(root, id) {
  let first;
  $$(".paper mark", root).forEach((m) => {
    const on = m.dataset.ids.includes(` ${id} `);
    m.classList.toggle("on", on);
    if (on) first ??= m;
  });
  $$(".paper", root).forEach((paper) => {
    const mark = $("mark.on", paper);
    if (mark && paper.scrollHeight > paper.clientHeight + 1) { const top = paper.scrollTop + mark.getBoundingClientRect().top - paper.getBoundingClientRect().top - paper.clientHeight / 3; glide(paper, () => top); }
  });
  return first;
}

/** Scrolls the page to something, unless it is already in view. */
export function bring(node) {
  if (!node) return;
  const paper = node.closest(".paper"), moving = paper && paper !== node && gliding.get(paper), shift = moving ? paper.scrollTop - moving.goal() : 0; // the paper itself may still be scrolling
  const page = document.scrollingElement, box = node.getBoundingClientRect(), top = box.top + shift;
  if (top >= 0 && top + box.height <= innerHeight) return;
  const goal = page.scrollTop + top - Math.max(24, (innerHeight - box.height) / 2);
  glide(page, () => goal);
}

// The sentence or line around a span, with the span marked.
export function quoted(text, span, tone) {
  const all = chars(text);
  let from = span.start, to = span.end;
  const stop = (i) => all[i] === "\n" || (/[.!?]/.test(all[i]) && /\s/.test(all[i + 1] ?? " "));
  while (from > 0 && !stop(from - 1) && span.start - from < 160) from--;
  if (!/[.!?\n]/.test(all[to - 1] ?? "")) while (to < all.length && !stop(to) && to - span.end < 160) to++;
  if (all[to] && all[to] !== "\n" && stop(to)) to++;
  const before = all.slice(from, span.start).join("").trimStart(), after = all.slice(span.end, to).join("").trimEnd();
  return [before, before || after ? h("mark", { class: tone }, span.text) : span.text, after];
}

export function copyButton(label, text) {
  const button = h("button", { type: "button", onclick: async () => {
    button.style.minWidth = button.offsetWidth + "px"; // the row must not shift when the label changes
    try {
      await navigator.clipboard.writeText(text());
      button.textContent = "Copied";
    } catch {
      button.textContent = "Your browser blocked copying";
    }
    setTimeout(() => { button.textContent = label; }, 2500);
  } }, label);
  return button;
}

export const verdict = (tone, title, ...body) => h("div", { class: "verdict " + tone }, h("h2", { tabindex: "-1" }, title), body.map((b) => (typeof b === "string" ? h("p", {}, b) : b)));

export function reveal(root) {
  const heading = $("h1, h2", root);
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

// Small line icons, drawn here so nothing has to be downloaded.
const ICONS = {
  loop: "M20 11a8 8 0 0 0-14.3-4L3 9.500M3 4v5.500h5.500M4 13a8 8 0 0 0 14.300 4L21 14.500M21 20v-5.500h-5.500",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5.500l3.500 2",
  door: "M5 21V3.500h10V8M15 16v5H5M11 12h10M18 9l3 3-3 3",
  lost: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM6.500 6.500l11 11",
  coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM14.800 8.800c-.6-1-1.700-1.300-2.800-1.300-1.500 0-2.800.8-2.800 2.200 0 3 5.800 1.500 5.800 4.500 0 1.500-1.400 2.300-3 2.300-1.300 0-2.500-.5-3-1.600M12 5.800v12.400",
  pencil: "M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500",
  scales: "M12 4v16M7.500 20h9M5 7h14M5 7l-3 7a3.200 3.200 0 0 0 6 0zM19 7l-3 7a3.200 3.200 0 0 0 6 0z",
  flag: "M5 21V4M5 4.500c5-3 8 3 14 0v9c-6 3-9-3-14 0",
  shield: "M12 3l8 3v6c0 4.500-3.300 7.800-8 9-4.700-1.200-8-4.500-8-9V6zM8.500 8.500l7 7",
  weight: "M9.500 8a2.500 2.500 0 1 1 5 0M6.500 8h11L20 20H4z",
  card: "M3 6h18v12H3zM3 10h18M6.500 14.500h4",
  eye: "M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  differ: "M5 9h14M5 15h14M16 4L8 20",
};
export function icon(name) {
  const make = (tag, props) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); return n; };
  const svg = make("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", class: "icon" });
  svg.append(make("path", { d: ICONS[name], fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" }));
  return svg;
}

export const later = (ms) => new Promise((done) => setTimeout(done, ms));
export const utc = (iso) => new Date(iso + "T00:00:00Z");
export const show = (iso, options) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(utc(iso));
export const isoDate = (year, month, day) => {
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return !Number.isNaN(utc(iso).getTime()) && utc(iso).toISOString().startsWith(iso) ? iso : null;
};
export const today = () => { const d = new Date(); return isoDate(d.getFullYear(), d.getMonth() + 1, d.getDate()); };

// A tear-off calendar page. It flips when the day changes.
export function setLeaf(leaf, iso) {
  leaf.className = iso ? "leaf" : "leaf blank";
  leaf.replaceChildren(...(iso ? [h("span", {}, show(iso, { month: "short" })), h("b", {}, show(iso, { day: "numeric" })), h("span", {}, show(iso, { year: "numeric" }))] : [h("b", {}, "?")]));
  if (iso && !calm.matches) leaf.animate([{ transform: "perspective(30rem) rotateX(-75deg)", opacity: 0.3 }, { transform: "perspective(30rem) rotateX(12deg)", offset: 0.7 }, { transform: "none" }], { duration: 420, easing: "ease-out" });
}
