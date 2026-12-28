import { $, $$, h } from "./dom.js";
import { EASE, still } from "./motion.js";
import { pill } from "./pill.js";
import { foot } from "./foot.js";

// A week of pills. Pressing works like the real one in the app, and nothing is saved.
const WEEK = [
  ["Mon", "round", "orange"],
  ["Tue", "capsule", "pink", "red"],
  ["Wed", "oval", "white"],
  ["Thu", "capsule", "blue", "white"],
  ["Fri", "round", "yellow"],
  ["Sat", "oval", "purple"],
  ["Sun", "capsule", "green", "yellow"],
];
const now = (new Date().getDay() + 6) % 7;
$("#week").append(
  h(
    "ul",
    {},
    WEEK.map(([day, shape, colour, second], i) => {
      const thing = pill({ shape, colour, second }, { size: 90 }),
        said = h("span", {}, i === now ? "Today" : day),
        box = h("li", { class: "pocket" + (i === now ? " is-today" : ""), "data-state": "due" });
      const button = h(
        "button",
        {
          type: "button",
          class: "press",
          "aria-pressed": "false",
          "aria-label": `${day}, take the pill`,
          onclick: () => {
            const out = box.dataset.state === "taken",
              from = thing.getBoundingClientRect();
            box.dataset.state = out ? "due" : "taken";
            button.setAttribute("aria-pressed", String(!out));
            said.textContent = out ? (i === now ? "Today" : day) : "Taken";
            if (!out) fall(thing, from);
          },
        },
        h(
          "span",
          { class: "dome" },
          h("span", { class: "hole" }),
          h("span", { class: "foil" }, h("i"), h("i"), h("i"), h("i")),
          h("span", { class: "inside" }, thing),
        ),
      );
      box.append(button, said);
      return box;
    }),
  ),
);
const strip = $("#week");
if (strip.scrollWidth > strip.clientWidth)
  strip.scrollLeft = $(".is-today").offsetLeft - strip.clientWidth / 2 + 60;

/** Out of the foil, up a little, and down past the edge of the screen. */
function fall(thing, r) {
  if (still()) return;
  const ghost = h("div", { class: "ghost", "aria-hidden": "true" }, thing.cloneNode(true)),
    side = (Math.random() - 0.5) * 260,
    s = r.width / 64,
    down = innerHeight - r.top + 80,
    turn = (Math.random() - 0.5) * 700;
  document.body.append(ghost);
  const frames = Array.from({ length: 21 }, (_, i) => {
    const t = i / 20;
    return {
      transform: `translate3d(${r.left + r.width / 2 - 32 + side * t}px, ${r.top + r.height / 2 - 32 - 420 * t + (down + 420) * t * t}px, 0) rotate(${turn * t}deg) scale(${s * (1 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.6)))})`,
    };
  });
  ghost.animate(frames, { duration: 1000, easing: "linear" }).finished.then(
    () => ghost.remove(),
    () => ghost.remove(),
  );
}

// Three real ways a medicine gets written down. The app reads each of them the same way.
const LINES = {
  "US hospital": [
    ["Metformin", "the medicine"],
    ["↑", "goes up"],
    ["1000 mg", "the strength"],
    ["BID", "morning and night"],
    ["c̄ meals", "with food"],
  ],
  "Clinic in India": [
    ["Dolo 650", "paracetamol, 650 mg"],
    ["1-0-1", "morning and night"],
    ["× 5 days", "then stop"],
    ["after food", "after food"],
  ],
  "Only when needed": [
    ["Acetaminophen", "same as paracetamol"],
    ["500 mg", "the strength"],
    ["q6h", "6 hours apart"],
    ["PRN", "only when needed"],
  ],
};
const gloss = $("#gloss");
$("#lines").append(
  ...Object.entries(LINES).map(([name, words], i) =>
    h(
      "button",
      {
        class: "quiet",
        type: "button",
        "aria-pressed": String(i === 0),
        onclick: (e) => {
          if (e.currentTarget.getAttribute("aria-pressed") === "true") return;
          for (const b of $$("#lines button")) b.setAttribute("aria-pressed", String(b === e.currentTarget));
          gloss.replaceChildren(...words.map(([a, b]) => h("div", {}, h("dt", {}, a), h("dd", {}, b))));
          read();
        },
      },
      name,
    ),
  ),
);
/** The shorthand is there at once; the plain words follow underneath, one by one. */
function read() {
  if (still()) return;
  [...gloss.children].forEach((n, i) => {
    n.firstChild.animate(
      [
        { transform: "translateY(.25em)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 320, delay: i * 40, easing: EASE.out, fill: "backwards" },
    );
    n.lastChild.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], {
      duration: 420,
      delay: 260 + i * 130,
      easing: EASE.out,
      fill: "backwards",
    });
  });
}
new IntersectionObserver(
  (seen, eye) => {
    if (seen.some((s) => s.isIntersecting)) {
      eye.disconnect();
      read();
    }
  },
  { threshold: 0.6 },
).observe(gloss);

const one = pill({ shape: "capsule", colour: "red", second: "pink" }, { size: 400 }),
  two = pill({ shape: "round", colour: "blue" }, { size: 400 });
one.classList.add("a");
two.classList.add("b");
$("#meet").append(one, two);

foot($("#foot"));

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
