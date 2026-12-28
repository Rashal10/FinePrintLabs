// The colour behind the day: pink at dawn, yellow in the morning, then green, orange and night, with the sun or moon where it should be.
// Every colour is already painted; only its opacity changes, so it costs almost nothing.

import { h } from "./dom.js";

const PHASES = [["night", 0], ["dawn", 5 * 60], ["morning", 8 * 60], ["day", 11 * 60], ["evening", 17 * 60], ["night", 20 * 60]];
export const phaseAt = (m) => PHASES.findLast(([, from]) => m >= from)[0];

export function sky() {
  const wheel = h("div", { class: "wheel" }, h("div", { class: "sun" }), h("div", { class: "moon" }));
  const box = h("div", { class: "sky", "aria-hidden": "true" }, ["night", "dawn", "morning", "day", "evening"].map((p) => h("div", { class: "wash " + p })), wheel);
  const set = (minutes) => { const p = phaseAt(minutes); if (box.dataset.phase !== p) box.dataset.phase = p; wheel.style.transform = `rotate(${((minutes - 13 * 60) / 1440) * 360}deg)`; return p; };
  return { box, set };
}
