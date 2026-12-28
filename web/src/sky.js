// The sky behind the day: dawn, morning, afternoon, evening and night, with the sun and moon where they should be.
// Every sky is already painted; only its opacity changes, so it costs almost nothing.

import { h, svg } from "./dom.js";

const PHASES = [["night", 0], ["dawn", 5 * 60], ["morning", 8 * 60], ["day", 11 * 60], ["evening", 17 * 60], ["night", 20 * 60]];
export const phaseAt = (m) => PHASES.findLast(([, from]) => m >= from)[0];

export function sky() {
  const star = (i) => { const r = (n) => ((Math.sin(i * 91.7 + n * 47.3) * 43758.5453) % 1 + 1) % 1; return svg("circle", { cx: (r(1) * 800).toFixed(1), cy: (r(2) * 200).toFixed(1), r: (0.6 + r(3) * 1.3).toFixed(2), opacity: (0.4 + r(4) * 0.6).toFixed(2) }); };
  const cloud = (cls) => svg("svg", { class: "cloud " + cls, viewBox: "0 0 160 60" }, svg("path", { d: "M20 52a16 16 0 0 1 2-32 26 26 0 0 1 48-8 20 20 0 0 1 34 8 17 17 0 0 1 34 12 11 11 0 0 1-2 20z" }));
  const wheel = h("div", { class: "wheel" }, h("div", { class: "sun" }), h("div", { class: "moon" }, h("i")));
  const box = h("div", { class: "sky", "aria-hidden": "true" }, ...["night", "dawn", "morning", "day", "evening"].map((p) => h("div", { class: "wash " + p })),
    svg("svg", { class: "stars", viewBox: "0 0 800 220", preserveAspectRatio: "xMidYMid slice" }, ...Array.from({ length: 70 }, (_, i) => star(i))), wheel, cloud("one"), cloud("two"),
    svg("svg", { class: "hills", viewBox: "0 0 800 120", preserveAspectRatio: "none" }, svg("path", { class: "far", d: "M0 70q90-50 190-18t210-14 190 6 210-26v102H0z" }), svg("path", { class: "near", d: "M0 96q130-46 270-14t260-4 270-14v56H0z" })));
  const set = (minutes) => { const p = phaseAt(minutes); if (box.dataset.phase !== p) box.dataset.phase = p; wheel.style.transform = `rotate(${((minutes - 13 * 60) / 1440) * 360}deg)`; return p; };
  return { box, set };
}
