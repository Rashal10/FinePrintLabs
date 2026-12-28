// The colour behind the day: pink at dawn, yellow in the morning, then green, orange and night. The sun or moon crosses its own lane beside the title.
// Every colour is already painted; only its opacity changes, so it costs almost nothing.

import { h } from "./dom.js";

const PHASES = [
  ["night", 0],
  ["dawn", 5 * 60],
  ["morning", 8 * 60],
  ["day", 11 * 60],
  ["evening", 17 * 60],
  ["night", 20 * 60],
];
const phaseAt = (m) => PHASES.findLast(([, from]) => m >= from)[0];

export function sky() {
  const orb = h(
    "div",
    { class: "orb", "aria-hidden": "true" },
    h("div", { class: "sun" }),
    h("div", { class: "moon" }),
  );
  const box = h(
    "div",
    { class: "sky", "aria-hidden": "true" },
    ["night", "dawn", "morning", "day", "evening"].map((p) => h("div", { class: "wash " + p })),
  );
  const set = (minutes) => {
    const p = phaseAt(minutes);
    if (box.dataset.phase !== p) box.dataset.phase = p;
    orb.style.setProperty("--p", p === "night" ? ((minutes + 240) % 1440) / 540 : (minutes - 300) / 900);
    return p;
  };
  return { box, orb, set };
}
