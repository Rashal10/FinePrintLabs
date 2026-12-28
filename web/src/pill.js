// Draws a medicine: tablets, capsules, bottles. People pick the look so it matches what is in their hand.

import { svg } from "./dom.js";

export const COLOURS = {
  white: ["#ffffff", "#aebbb3"],
  yellow: ["#ffcf24", "#b98500"],
  orange: ["#ff7f3a", "#b8480c"],
  pink: ["#ff9bb5", "#c4476a"],
  red: ["#e2402f", "#8f1c10"],
  purple: ["#8c68e6", "#5434a8"],
  blue: ["#3d7df2", "#1b4aa8"],
  green: ["#24b26b", "#0d6b3c"],
  brown: ["#a86f46", "#6b401f"],
};
export const SHAPES = {
  round: "Round",
  oval: "Oval",
  capsule: "Capsule",
  liquid: "Liquid",
  drops: "Drops",
  inhaler: "Inhaler",
  injection: "Injection",
  cream: "Cream",
  patch: "Patch",
  sachet: "Sachet",
};
const FROM_FORM = { tablet: "round", capsule: "capsule" };

/** A look for a medicine nobody has described yet: always the same for the same name. */
export function lookFor(name, form) {
  let n = 7;
  for (const c of name.toLowerCase()) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const colours = Object.keys(COLOURS),
    shape = FROM_FORM[form] ?? (SHAPES[form] ? form : n % 3 ? "round" : "oval");
  return {
    shape: shape === "round" && n % 4 === 0 ? "oval" : shape,
    colour: colours[n % colours.length],
    second: colours[(n >> 5) % colours.length],
  };
}

/** Flat, like the pictures printed on a pack. White ones get a thin edge so they show on white. */
export function pill(look, { size = 56, title } = {}) {
  const { shape = "round", colour = "white", second = "white" } = look ?? {},
    [A, a] = COLOURS[colour] ?? COLOURS.white,
    [B, b] = COLOURS[second] ?? COLOURS.white;
  const edge = (c, d) => (c === "#ffffff" ? { stroke: d, "stroke-width": 2 } : {}),
    line = (d, stroke = a, width = 2.5) =>
      svg("path", { d, fill: "none", stroke, "stroke-width": width, "stroke-linecap": "round" });
  const parts = {
    round: () => [
      svg("circle", { cx: 32, cy: 32, r: 23, fill: A, ...edge(A, a) }),
      line("M10 32h44", a, 1.6),
    ],
    oval: () => [
      svg("rect", { x: 5, y: 18, width: 54, height: 28, rx: 14, fill: A, ...edge(A, a) }),
      line("M32 19v26", a, 1.6),
    ],
    capsule: () => [
      svg("path", { d: "M32 19H18a13 13 0 0 0 0 26h14z", fill: A, ...edge(A, a) }),
      svg("path", { d: "M32 19h14a13 13 0 0 1 0 26H32z", fill: B, ...edge(B, b) }),
    ],
    liquid: () => [
      svg("rect", { x: 25, y: 7, width: 14, height: 9, fill: "#10201a" }),
      svg("path", {
        d: "M27 16h10v5q9 3 9 11v20a5 5 0 0 1-5 5H23a5 5 0 0 1-5-5V32q0-8 9-11z",
        fill: A,
        ...edge(A, a),
      }),
      svg("rect", { x: 18, y: 35, width: 28, height: 13, fill: "#fff" }),
    ],
    drops: () => [
      svg("path", { d: "M32 7q17 20 17 31a17 17 0 0 1-34 0Q15 27 32 7z", fill: A, ...edge(A, a) }),
    ],
    inhaler: () => [
      svg("rect", { x: 22, y: 6, width: 16, height: 20, rx: 3, fill: "#8fa097" }),
      svg("path", { d: "M18 24h24v20h12v13H26a8 8 0 0 1-8-8z", fill: A, ...edge(A, a) }),
    ],
    injection: () => [
      line("M32 5v11", "#10201a"),
      svg("rect", { x: 24, y: 15, width: 16, height: 32, rx: 2, fill: "#c5d0c9" }),
      svg("rect", { x: 24, y: 27, width: 16, height: 20, rx: 2, fill: A, ...edge(A, a) }),
      line("M32 47v9M24 57h16", "#10201a", 4),
    ],
    cream: () => [
      svg("path", { d: "M20 8h24l-3 36H23z", fill: A, ...edge(A, a) }),
      svg("rect", { x: 23, y: 45, width: 18, height: 11, fill: "#10201a" }),
    ],
    patch: () => [
      svg("rect", { x: 10, y: 14, width: 44, height: 36, rx: 9, fill: A, ...edge(A, a) }),
      svg("rect", { x: 21, y: 23, width: 22, height: 18, rx: 3, fill: "#fff" }),
    ],
    sachet: () => [
      svg("path", {
        d: "M15 9l4 3 4-3 4 3 5-3 5 3 4-3 4 3 4-3v46l-4-3-4 3-4-3-5 3-5-3-4 3-4-3-4 3z",
        fill: A,
        ...edge(A, a),
      }),
      line("M23 27h18M23 35h11", a, 3),
    ],
  };
  return svg(
    "svg",
    {
      viewBox: "0 0 64 64",
      width: size,
      height: size,
      class: "pill",
      ...(title ? { role: "img", "aria-label": title } : { "aria-hidden": "true" }),
    },
    ...(parts[shape] ?? parts.round)(),
  );
}
