export const $ = (s, from = document) => from.querySelector(s);
export const $$ = (s, from = document) => [...from.querySelectorAll(s)];
export const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Builds elements from plain text only, so nothing in a pasted paper can run as code. */
export function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "vars") for (const [n, x] of Object.entries(v)) e.style.setProperty(n, x);
    else if (k === "value") e.value = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...children.flat(3).filter((c) => c != null && c !== false));
  return e;
}
export function svg(tag, props = {}, ...children) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props)) if (v != null) e.setAttribute(k, v);
  e.append(...children.flat());
  return e;
}
/** Text with <mark data-i> around each span; spans are [from, to, i]. */
export function marked(text, spans) {
  const out = [];
  let at = 0;
  for (const [a, b, i] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (b <= at) continue;
    out.push(text.slice(at, Math.max(a, at)), h("mark", { "data-i": i }, text.slice(Math.max(a, at), b)));
    at = b;
  }
  return [...out, text.slice(at)];
}

const ICONS = {
  today: "M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z",
  meds: "M9.6 4.6a4.2 4.2 0 0 1 6 0l3.8 3.8a4.2 4.2 0 0 1-6 6l-8.8-8.8M4.6 9.6a4.2 4.2 0 0 0 0 6l3.8 3.8a4.2 4.2 0 0 0 6 0l4.9-4.9M9 9l6 6",
  check: "M12 3.5 5 6v5.5c0 4.3 2.9 7.4 7 9 4.1-1.6 7-4.7 7-9V6zM9 12l2.2 2.2L15.2 10",
  card: "M4 6h16v12H4zM4 10h16M8 14.5h4",
  more: "M5 7h14M5 12h14M5 17h9",
  plus: "M12 5v14M5 12h14",
  back: "M14.5 5.5 8 12l6.5 6.5",
  next: "M9.5 5.5 16 12l-6.5 6.5",
  close: "M6 6l12 12M18 6 6 18",
  camera: "M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4",
  paste: "M8 5.5H6V20h12V5.5h-2M9 4h6v3.5H9zM9 12h6M9 15.5h4",
  type: "M5 6h14M12 6v13M9 19h6",
  bell: "M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5zM10 20.5h4",
  print: "M7 9V4.5h10V9M7 16.5H4.5V9h15v7.5H17M7 14h10v6H7z",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  people:
    "M9 11.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M3.5 19.5c.4-3.3 2.6-5 5.5-5s5.1 1.7 5.5 5M16 11.5a2.8 2.8 0 0 0 0-5.6M17 14.8c2 .5 3.2 2.2 3.5 4.7",
  chart: "M4.5 5v14.5h15M8 15l3.5-4.5 3 2.5L19 7.5",
  question: "M9 9.2a3 3 0 1 1 4.4 2.7c-1 .6-1.4 1.1-1.4 2.3M12 17.8v.1",
  calendar: "M5 7h14v12.5H5zM5 11h14M8.5 4.5V8M15.5 4.5V8",
  paper: "M7 4h7l4 4v12H7zM14 4v4h4M10 12.5h5M10 16h5",
  gear: "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M12 4v2.3M12 17.7V20M4 12h2.3M17.7 12H20M6.3 6.3 8 8M16 16l1.7 1.7M6.3 17.7 8 16M16 8l1.7-1.7",
  tick: "M5 12.5 10 17.5 19.5 7",
  warn: "M12 4.5 3.5 19.5h17zM12 10v4.5M12 17.2v.1",
  undo: "M8 5 4.5 8.5 8 12M4.5 8.5H14a5 5 0 0 1 0 10H9",
  skip: "M6 6l7 6-7 6zM17 6v12",
  edit: "M5 19l.8-3.8L16 5l3 3L8.8 18.2z",
  bin: "M5.5 7.5h13M9.5 7.5V5h5v2.5M7 7.5l.8 12h8.4l.8-12",
  share: "M12 15V4.5M8 8l4-3.5L16 8M6 12v7.5h12V12",
  qr: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h2v2h-2zM17 17h2v2h-2zM14 18.5h.5",
  search: "M10.5 16a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11M14.7 14.7 19.5 19.5",
  phone:
    "M7 4.5l2.5 4-2 2c1 2.4 2.6 4 5 5l2-2 4 2.5c0 2.5-1.5 3.5-3 3.5C10 19.5 4.5 14 4.5 8c0-1.5 1-3.5 2.5-3.5z",
  food: "M7 4v7M5 4v4a2 2 0 0 0 4 0V4M7 11v9M16 4c-2 1-2.5 4-2.5 7H16zM16 4v16",
  box: "M4.5 8 12 4.5 19.5 8v8.5L12 20l-7.5-3.5zM4.5 8 12 11.5 19.5 8M12 11.5V20",
};
export const icon = (name, props = {}) =>
  svg(
    "svg",
    { viewBox: "0 0 24 24", class: "icon", "aria-hidden": "true", ...props },
    svg("path", { d: ICONS[name] }),
  );

const LOCALE = () => (document.documentElement.dataset.country === "IN" ? "en-IN" : "en-US");
const date = (day) => new Date(day + "T12:00Z"),
  made = new Map();
/** Setting up a date format is slow and a page asks for dozens, so each one is made once. */
const format = (options) => {
  const key = LOCALE() + JSON.stringify(options);
  if (!made.has(key)) made.set(key, new Intl.DateTimeFormat(LOCALE(), options));
  return made.get(key);
};
export const longDay = (day) =>
  format({ weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(date(day));
export const shortDay = (day) =>
  format({ day: "numeric", month: "short", timeZone: "UTC" }).format(date(day));
export const fullDay = (day) =>
  format({ day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date(day));
export const shortMonth = (day) => format({ month: "short", timeZone: "UTC" }).format(date(day));
export const weekdayName = (day) => format({ weekday: "long", timeZone: "UTC" }).format(date(day));
export const dayLetter = (day) => format({ weekday: "short", timeZone: "UTC" }).format(date(day));
export const showTime = (time) => {
  const d = new Date();
  d.setHours(+time.slice(0, 2), +time.slice(3), 0, 0);
  return format({ hour: "numeric", minute: "2-digit" })
    .format(d)
    .replace(/\b([ap])m\b/i, (m) => m.toLowerCase());
};
const FRACTION = { 0.25: "¼", 0.5: "½", 1.5: "1½", 2.5: "2½" };
export const count = (n) => FRACTION[n] ?? String(+Number(n).toFixed(2));
export const many = (n, one, more = one + "s") => `${n} ${n === 1 ? one : more}`;
export const face = (p, big) =>
  h(
    "i",
    { class: "face" + (big ? " big" : ""), "data-colour": p.colour, "aria-hidden": "true" },
    (p.name.trim()[0] ?? "?").toUpperCase(),
  );

/** A name with a very long word in it, like hydrochlorothiazide, is set narrower so it fits. */
export const longWord = (name) => (/[^\s-]{13,}/.test(name) ? "long" : null);
