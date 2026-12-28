import { $, h, svg } from "./dom.js";
import { still } from "./motion.js";
import { clock, minutes } from "./schedule.js";
import { pill } from "./pill.js";
import { sky } from "./sky.js";

const open = $("#open"), heaven = sky();
open.prepend(heaven.box);
open.dataset.phase = heaven.set(minutes(clock()));

// A pack to play with. Pressing works like the real one and nothing is saved.
const LOOKS = [["round", "yellow"], ["capsule", "blue", "white"], ["oval", "pink"], ["capsule", "red", "yellow"], ["round", "white"], ["oval", "green"], ["oval", "purple"], ["round", "orange"], ["capsule", "green", "white"]];
$("#toy").append(h("div", { class: "strip" }, h("ul", { class: "pockets" }, LOOKS.map(([shape, colour, second], i) => {
  const thing = pill({ shape, colour, second: second ?? "white" }, { size: 90 }), box = h("li", { class: "pocket", "data-state": "due" });
  const button = h("button", { type: "button", class: "press", "aria-pressed": "false", "aria-label": `Pill ${i + 1}`, onclick: () => {
    const out = box.dataset.state === "taken", from = thing.getBoundingClientRect();
    box.dataset.state = out ? "due" : "taken";
    button.setAttribute("aria-pressed", String(!out));
    if (!out) fall(thing, from);
  } }, h("span", { class: "dome" }, h("span", { class: "hole" }), h("span", { class: "foil" }, h("i"), h("i"), h("i"), h("i")), h("span", { class: "inside" }, thing), h("span", { class: "gloss" })));
  box.append(button);
  return box;
}))));
/** Out of the foil, up a little, and down past the edge of the screen. */
function fall(thing, r) {
  if (still()) return;
  const ghost = h("div", { class: "ghost", "aria-hidden": "true" }, thing.cloneNode(true)), side = (Math.random() - 0.5) * 260, s = r.width / 64, down = innerHeight - r.top + 80, turn = (Math.random() - 0.5) * 700;
  document.body.append(ghost);
  const frames = Array.from({ length: 21 }, (_, i) => { const t = i / 20; return { transform: `translate3d(${r.left + r.width / 2 - 32 + side * t}px, ${r.top + r.height / 2 - 32 - 190 * t + (down + 190) * t * t}px, 0) rotate(${turn * t}deg) scale(${s * (1 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.6)))})` }; });
  ghost.animate(frames, { duration: 950, easing: "linear" }).finished.then(() => ghost.remove(), () => ghost.remove());
}

const A = { shape: "oval", colour: "pink" }, F = { shape: "round", colour: "white" }, M = { shape: "capsule", colour: "blue", second: "white" }, T = { shape: "oval", colour: "yellow" };
let k = 0;
$("#packs").append(...[["Morning", [["Apixaban", A], ["Furosemide", F], ["Metformin", M]]], ["Night", [["Apixaban", A], ["Metformin", M], ["Atorvastatin", T]]]].map(([name, list], i) => h("div", { class: "strip", vars: { "--i": i } }, h("h3", {}, name), list.map(([label, look]) => h("span", { vars: { "--k": k++ } }, pill(look, { size: 44 }), h("small", {}, label))))));
const one = pill({ shape: "round", colour: "orange" }, { size: 200 }), two = pill({ shape: "capsule", colour: "purple", second: "white" }, { size: 200 });
one.classList.add("a"); two.classList.add("b");
$("#meet").append(svg("svg", { class: "wire", viewBox: "0 0 500 300" }, svg("path", { d: "M85 98C230 60 250 250 410 214", pathLength: 1 })), one, two);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
