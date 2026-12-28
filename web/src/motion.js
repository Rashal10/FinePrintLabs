// Movement. Only transform, opacity and clip are animated, so the browser can do the work off the main thread.
// Everything here can be interrupted, and all of it is a plain change when the device asks for less motion.

import { calm, h, icon } from "./dom.js";

export const EASE = {
  out: "cubic-bezier(.22, 1, .36, 1)",
  inOut: "cubic-bezier(.77, 0, .175, 1)",
  sheet: "cubic-bezier(.32, .72, 0, 1)",
  back: "cubic-bezier(.34, 1.36, .64, 1)",
};
const root = document.documentElement;
export const still = () => calm.matches || document.hidden;
export const light = () => root.dataset.motion === "light";

/** Lets the screen draw once, so long work is cut into pieces and nothing on it stops moving. */
export const breath = () =>
  new Promise((r) => (document.hidden ? r() : requestAnimationFrame(() => setTimeout(r))));

/** Watches the frames of a big animation. Two slow ones in a row, and this device gets the lighter effects from then on. */
let slow = 0;
function measure(ms) {
  const gaps = [];
  let last = performance.now(),
    end = last + ms;
  const step = (now) => {
    gaps.push(now - last);
    last = now;
    if (now < end) return requestAnimationFrame(step);
    gaps.sort((a, b) => a - b);
    slow = gaps[(gaps.length * 0.8) | 0] > 34 && !document.hidden ? slow + 1 : 0;
    if (slow > 1) {
      root.dataset.motion = "light";
      try {
        localStorage.setItem("motion", "light");
      } catch {}
    }
  };
  requestAnimationFrame(step);
}

/** A pill thrown from one place to another: up, over and down, turning on the way. */
export function fly(node, from, to, { time = 620, turn = 260, lift = 90 } = {}) {
  if (still() || !from || !to) return Promise.resolve();
  const ghost = node.cloneNode(true),
    box = h("div", { class: "ghost", "aria-hidden": "true" }, ghost);
  document.body.append(box);
  const size = 64,
    a = {
      x: from.left + from.width / 2 - size / 2,
      y: from.top + from.height / 2 - size / 2,
      s: from.width / size,
    },
    b = { x: to.left + to.width / 2 - size / 2, y: to.top + to.height / 2 - size / 2, s: to.width / size };
  const n = light() ? 6 : 18,
    top = Math.max(lift, Math.abs(b.y - a.y) * 0.22),
    frames = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n,
        e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2,
        y = a.y + (b.y - a.y) * e - Math.sin(Math.PI * t) * top,
        s = (a.s + (b.s - a.s) * t) * (1 + Math.sin(Math.PI * t) * 0.35);
      return {
        transform: `translate3d(${a.x + (b.x - a.x) * (t * 0.7 + e * 0.3)}px, ${y}px, 0) rotate(${turn * t}deg) scale(${s})`,
      };
    });
  measure(time);
  const move = box.animate(frames, { duration: time, easing: "linear", fill: "both" });
  return move.finished.catch(() => {}).then(() => box.remove());
}

/** New number rolls in over the old one. The new value is in the page at once for anyone reading along. */
export function roll(node, text, up = true) {
  text = String(text);
  if (node.dataset.now === text) return;
  const first = node.dataset.now === undefined,
    old = node.dataset.now;
  node.dataset.now = text;
  const now = h("span", { class: "roll-in" }, text);
  if (first || still()) return node.replaceChildren(now);
  const out = h("span", { class: "roll-out", "aria-hidden": "true" }, old),
    d = up ? 1 : -1;
  node.replaceChildren(now, out);
  now.animate(
    [
      { transform: `translateY(${70 * d}%)`, opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 320, easing: EASE.out },
  );
  out
    .animate(
      [
        { transform: "none", opacity: 1 },
        { transform: `translateY(${-70 * d}%)`, opacity: 0 },
      ],
      { duration: 220, easing: EASE.out, fill: "forwards" },
    )
    .finished.then(
      () => out.remove(),
      () => out.remove(),
    );
}

/** Things arrive one after another, once, when a page first opens. */
export function arrive(nodes, { gap = 55, y = 18, delay = 0 } = {}) {
  if (still()) return;
  nodes.slice(0, 14).forEach((n, i) =>
    n.animate(
      [
        { opacity: 0, transform: `translateY(${y}px)` },
        { opacity: 1, transform: "none" },
      ],
      { duration: 420, delay: delay + i * gap, easing: EASE.out, fill: "backwards" },
    ),
  );
}

/** Changes a list and lets everything that stays glide to its new place. Items are matched by data-key. */
export function shuffle(box, change) {
  if (still()) return change();
  const was = new Map(
    [...box.querySelectorAll("[data-key]")].map((n) => [n.dataset.key, n.getBoundingClientRect()]),
  );
  change();
  const rows = [...box.querySelectorAll("[data-key]")].map((n) => [
    n,
    was.get(n.dataset.key),
    n.getBoundingClientRect(),
  ]);
  for (const [n, a, b] of rows) {
    if (!a)
      n.animate(
        [
          { opacity: 0, transform: "scale(.96)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 260, easing: EASE.out },
      );
    else if ((Math.abs(a.top - b.top) > 1 || Math.abs(a.left - b.left) > 1) && b.top < innerHeight * 1.5)
      n.animate(
        [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: "none" }],
        { duration: 380, easing: EASE.out },
      );
  }
}

/** Opens or closes a folding part to its real height. */
export function unfold(box, open) {
  const from = box.hidden ? 0 : box.offsetHeight;
  box.getAnimations().forEach((a) => a.cancel());
  box.hidden = false;
  const to = open ? box.scrollHeight : 0;
  if (still()) {
    box.hidden = !open;
    return;
  }
  box
    .animate(
      [
        { height: from + "px", opacity: open ? 0 : 1, overflow: "clip" },
        { height: to + "px", opacity: open ? 1 : 0, overflow: "clip" },
      ],
      { duration: open ? 320 : 220, easing: EASE.out, fill: open ? "none" : "forwards" },
    )
    .finished.then(
      (a) => {
        if (!open) {
          box.hidden = true;
          a.cancel();
        }
      },
      () => {},
    );
}

/** A small shake for a form that isn't finished. The message next to the field says why. */
export const nudge = (node) => {
  node.focus?.({ preventScroll: true });
  node.scrollIntoView({ block: "center", behavior: still() ? "auto" : "smooth" });
  if (!still())
    node.animate(
      [0, -6, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 280, easing: "ease-out" },
    );
};

/** A panel that slides up on phones and stands in the middle on computers. Drag it down, press Escape or tap outside to close. */
export function sheet(title, content, { wide = false, onclose } = {}) {
  const body = h("div", { class: "sheet-body" }),
    id = "s" + Math.random().toString(36).slice(2);
  const box = h(
    "dialog",
    { class: "sheet" + (wide ? " wide" : ""), "aria-labelledby": id },
    h(
      "div",
      { class: "sheet-inner" },
      h("div", { class: "grip", "aria-hidden": "true" }),
      h(
        "header",
        {},
        h("h2", { id }, title),
        h(
          "button",
          { class: "round", type: "button", "aria-label": "Close", onclick: () => close() },
          icon("close"),
        ),
      ),
      body,
    ),
  );
  const inner = box.firstChild;
  let closing = false,
    closed = false;
  const close = (value) => {
    if (closing) return;
    closing = true;
    box.classList.add("closing");
    const done = () => {
      if (closed) return;
      closed = true;
      box.close();
      box.remove();
      onclose?.(value);
    };
    if (still()) return done();
    const now = getComputedStyle(inner).transform;
    inner
      .animate(
        innerWidth < 700
          ? [{ transform: now }, { transform: "translateY(105%)" }]
          : [
              { transform: "none", opacity: 1 },
              { transform: "scale(.99)", opacity: 0 },
            ],
        { duration: innerWidth < 700 ? 260 : 160, easing: EASE.out, fill: "forwards" },
      )
      .finished.then(done, done);
  };
  body.append(...[typeof content === "function" ? content(close) : content].flat());
  box.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  // Pressing Escape twice closes a dialog without asking us first.
  box.addEventListener("close", () => {
    if (closed) return;
    closing = closed = true;
    box.remove();
    onclose?.();
  });
  box.addEventListener("pointerdown", (e) => {
    if (e.target === box) close();
  });
  drag(inner, close);
  document.body.append(box);
  box.showModal();
  return close;
}
function drag(inner, close) {
  let start = null;
  const top = inner.querySelector("header"),
    grip = inner.querySelector(".grip");
  for (const handle of [top, grip]) {
    handle.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button") || innerWidth >= 700) return;
      start = { y: e.clientY, t: e.timeStamp };
      handle.setPointerCapture(e.pointerId);
      inner.style.transition = "none";
    });
    handle.addEventListener("pointermove", (e) => {
      if (!start) return;
      const y = e.clientY - start.y;
      inner.style.transform = `translateY(${y > 0 ? y : y / 6}px)`;
    });
    const end = (e) => {
      if (!start) return;
      const y = e.clientY - start.y,
        speed = y / Math.max(1, e.timeStamp - start.t);
      start = null;
      inner.style.transition = "";
      if (y > 120 || speed > 0.5) close();
      else inner.style.transform = "";
    };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }
}

/** Asks before something that can't be undone. */
export const confirm = (title, text, yes, { danger = true, no = "Cancel" } = {}) =>
  new Promise((done) =>
    sheet(
      title,
      (close) => [
        h("p", {}, text),
        h(
          "div",
          { class: "row end" },
          h("button", { class: "quiet", type: "button", onclick: () => close(false) }, no),
          h("button", { class: danger ? "danger" : "main", type: "button", onclick: () => close(true) }, yes),
        ),
      ],
      { onclose: (v) => done(!!v) },
    ),
  );

let toastBox;
/** A short note at the bottom, with an optional way back. */
export function toast(text, undo) {
  toastBox?.remove();
  const box = (toastBox = h(
    "div",
    { class: "toast", role: "status" },
    h("span", {}, text),
    undo &&
      h(
        "button",
        {
          type: "button",
          onclick: () => {
            undo();
            leave();
          },
        },
        "Undo",
      ),
  ));
  const leave = () => {
    box.classList.add("out");
    setTimeout(() => box.remove(), still() ? 0 : 220);
  };
  document.body.append(box);
  let timer = setTimeout(leave, undo ? 7000 : 4000);
  box.addEventListener("pointerenter", () => clearTimeout(timer));
  box.addEventListener("pointerleave", () => (timer = setTimeout(leave, 2500)));
}

/** Changes the page. `kind` picks the way it moves: tab, deeper or back. A medicine's pill travels between the list and its page. */
export function turn(kind, change) {
  if (still()) return change();
  const pills = () =>
    [...document.querySelectorAll("#main [data-pill]")]
      .slice(0, 12)
      .map((e) => [e, e.getBoundingClientRect()])
      .filter(([, b]) => b.bottom > 0 && b.top < innerHeight);
  const from = new Map(pills().map(([e, b]) => [e.dataset.pill, b]));
  change();
  const page = document.querySelector("#main").firstElementChild,
    move = (e, frames, duration, easing = EASE.out) => e.animate(frames, { duration, easing });
  const start = kind === "tab" ? "translateY(10px)" : `translateX(${kind === "deeper" ? 26 : -26}px)`,
    travel = pills().filter(([e]) => from.has(e.dataset.pill));
  // The parts slide one by one around the pill, because the pill has its own way to go.
  if (!travel.length || kind === "tab")
    return void move(
      page,
      [
        { opacity: 0, transform: start },
        { opacity: 1, transform: "none" },
      ],
      260,
    );
  for (const part of page.children)
    if (!part.contains(travel[0][0]))
      move(
        part,
        [
          { opacity: 0, transform: start },
          { opacity: 1, transform: "none" },
        ],
        300,
      );
  for (const [e, to] of travel.slice(0, 1)) {
    const a = from.get(e.dataset.pill),
      x = a.left + a.width / 2 - to.left - to.width / 2,
      y = a.top + a.height / 2 - to.top - to.height / 2;
    move(
      e,
      [{ transform: `translate(${x}px, ${y}px) scale(${a.width / to.width})` }, { transform: "none" }],
      420,
    );
  }
}
