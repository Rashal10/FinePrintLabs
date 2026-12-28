// Draws a medicine: tablets, capsules, bottles. People pick the look so it matches what is in their hand.

import { svg } from "./dom.js";

export const COLOURS = { white: ["#ffffff", "#cfdad6"], yellow: ["#ffd95e", "#d79f16"], orange: ["#ff9d5c", "#d8642a"], pink: ["#ffa7b8", "#d9637d"], red: ["#ef6a5e", "#b2332b"], purple: ["#b79af0", "#7a57c4"], blue: ["#79b8f2", "#2f78c0"], green: ["#8bd3a6", "#3a9462"], brown: ["#c79a72", "#8a5c37"] };
export const SHAPES = { round: "Round", oval: "Oval", capsule: "Capsule", liquid: "Liquid", drops: "Drops", inhaler: "Inhaler", injection: "Injection", cream: "Cream", patch: "Patch", sachet: "Sachet" };
const FROM_FORM = { tablet: "round", capsule: "capsule" };

/** A look for a medicine nobody has described yet: always the same for the same name. */
export function lookFor(name, form) {
  let n = 7;
  for (const c of name.toLowerCase()) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const colours = Object.keys(COLOURS), shape = FROM_FORM[form] ?? (SHAPES[form] ? form : n % 3 ? "round" : "oval");
  return { shape: shape === "round" && n % 4 === 0 ? "oval" : shape, colour: colours[n % colours.length], second: colours[(n >> 5) % colours.length] };
}

let made = 0;
export function pill(look, { size = 56, title } = {}) {
  const { shape = "round", colour = "white", second = "white" } = look ?? {}, id = "p" + ++made;
  const [a, b] = COLOURS[colour] ?? COLOURS.white, [c, d] = COLOURS[second] ?? COLOURS.white;
  const fill = (n, x, y) => svg("linearGradient", { id: id + n, x1: 0, y1: 0, x2: 0.35, y2: 1 }, svg("stop", { offset: 0, "stop-color": x }), svg("stop", { offset: 1, "stop-color": y }));
  const A = `url(#${id}a)`, C = `url(#${id}c)`, shine = (p) => svg("path", { d: p, fill: "none", stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round", opacity: 0.75 });
  const parts = {
    round: () => [svg("circle", { cx: 32, cy: 32, r: 23, fill: A }), svg("circle", { cx: 32, cy: 32, r: 18.5, fill: "none", stroke: b, opacity: 0.35, "stroke-width": 1.5 }), svg("path", { d: "M18 32h28", stroke: b, opacity: 0.55, "stroke-width": 2 }), shine("M18 24a17 17 0 0 1 10-8")],
    oval: () => [svg("rect", { x: 6, y: 18, width: 52, height: 28, rx: 14, fill: A }), svg("path", { d: "M32 21v22", stroke: b, opacity: 0.5, "stroke-width": 2 }), shine("M15 25q3-3 8-3")],
    capsule: () => [svg("path", { d: "M32 19H18a13 13 0 0 0 0 26h14z", fill: A }), svg("path", { d: "M32 19h14a13 13 0 0 1 0 26H32z", fill: C }), svg("path", { d: "M32 19v26", stroke: "#0002", "stroke-width": 1.5 }), shine("M14 26q3-3 9-3")],
    liquid: () => [svg("rect", { x: 25, y: 7, width: 14, height: 9, rx: 2, fill: "#50635e" }), svg("path", { d: "M27 16h10v5q9 3 9 11v20a5 5 0 0 1-5 5H23a5 5 0 0 1-5-5V32q0-8 9-11z", fill: "#dfeae6" }), svg("path", { d: "M18 36h28v16a5 5 0 0 1-5 5H23a5 5 0 0 1-5-5z", fill: A }), shine("M23 31v8")],
    drops: () => [svg("path", { d: "M32 7q17 20 17 31a17 17 0 0 1-34 0Q15 27 32 7z", fill: A }), shine("M23 38a10 10 0 0 0 6 9")],
    inhaler: () => [svg("rect", { x: 22, y: 6, width: 16, height: 24, rx: 4, fill: "#d8e3df" }), svg("path", { d: "M18 24h24v20h12v13H26a8 8 0 0 1-8-8z", fill: A }), shine("M23 31v10")],
    injection: () => [svg("path", { d: "M32 5v11", stroke: "#7a8d87", "stroke-width": 2 }), svg("rect", { x: 24, y: 15, width: 16, height: 32, rx: 4, fill: "#e4eeea" }), svg("rect", { x: 24, y: 27, width: 16, height: 20, rx: 3, fill: A }), svg("path", { d: "M32 47v9M24 57h16", stroke: "#50635e", "stroke-width": 4, "stroke-linecap": "round" })],
    cream: () => [svg("path", { d: "M20 8h24l-3 36H23z", fill: A }), svg("rect", { x: 23, y: 45, width: 18, height: 11, rx: 3, fill: "#50635e" }), shine("M26 14l1 14")],
    patch: () => [svg("rect", { x: 10, y: 14, width: 44, height: 36, rx: 9, fill: A }), svg("rect", { x: 21, y: 23, width: 22, height: 18, rx: 4, fill: "#fff", opacity: 0.55 })],
    sachet: () => [svg("path", { d: "M15 9l4 3 4-3 4 3 5-3 5 3 4-3 4 3 4-3v46l-4-3-4 3-4-3-5 3-5-3-4 3-4-3-4 3z", fill: A }), svg("path", { d: "M22 27h20M22 34h13", stroke: "#fff", "stroke-width": 3, opacity: 0.7, "stroke-linecap": "round" })],
  };
  return svg("svg", { viewBox: "0 0 64 64", width: size, height: size, class: "pill", ...(title ? { role: "img", "aria-label": title } : { "aria-hidden": "true" }) }, svg("defs", {}, fill("a", a, b), fill("c", c, d)), ...(parts[shape] ?? parts.round)());
}
