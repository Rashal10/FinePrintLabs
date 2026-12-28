// Puts an old medicine list beside a new one. "Not mentioned" is never read as "stopped".

import { who } from "./parse.js";
import { often, perDay } from "./schedule.js";

const mg = (s) => {
  const m = /^([\d.,/]+)\s*(mcg|mg|g)\b/i.exec(s ?? "");
  return m && !m[1].includes("/")
    ? parseFloat(m[1].replace(/,/g, "")) * { mcg: 0.001, mg: 1, g: 1000 }[m[2].toLowerCase()]
    : null;
};
export const sameStrength = (a, b) => {
  const x = mg(a),
    y = mg(b);
  return x != null && y != null
    ? Math.abs(x - y) < 1e-6
    : (a ?? "").replace(/\s/g, "").toLowerCase() === (b ?? "").replace(/\s/g, "").toLowerCase();
};
const drift = (a, b) => {
  const p = perDay(a),
    q = perDay(b);
  return p != null && q != null && Math.abs(p - q) > 1e-6;
};

/** old and new: [{ name, ingredients, strength, plan, line, status }] → [{ kind, old, now, what }] */
export function compare(old, now) {
  const rows = [],
    left = [...old],
    used = new Set();
  for (const n of now) {
    const same = left.filter((o) => !used.has(o) && who(o) === who(n));
    const o = same.find((x) => sameStrength(x.strength, n.strength)) ?? same[0] ?? null;
    if (o) used.add(o);
    if (n.status === "stopped") {
      rows.push({ kind: "stopped", old: o, now: n, what: [] });
      continue;
    }
    if (!o) {
      rows.push({ kind: "new", old: null, now: n, what: [] });
      continue;
    }
    const what = [];
    if (n.strength && o.strength && !sameStrength(o.strength, n.strength))
      what.push({ field: "strength", from: o.strength, to: n.strength });
    if (
      n.plan &&
      o.plan &&
      ((o.plan.kind === "prn") !== (n.plan.kind === "prn") ||
        drift(o.plan, n.plan) ||
        (o.plan.every || 1) !== (n.plan.every || 1))
    ) {
      const a = often(o.plan),
        b = often(n.plan),
        same = a === b;
      what.push({
        field: "often",
        from: same ? `${a}, ${total(o.plan)}` : a,
        to: same ? `${b}, ${total(n.plan)}` : b,
      });
    }
    if (o.name && n.name && o.name.toLowerCase() !== n.name.toLowerCase())
      what.push({ field: "name", from: o.name, to: n.name });
    const blank = (!n.strength && o.strength ? ["strength"] : []).concat(!n.plan && o.plan ? ["often"] : []);
    rows.push({
      kind: what.some((w) => w.field !== "name") ? "changed" : "same",
      old: o,
      now: n,
      what,
      blank,
    });
  }
  for (const o of left)
    if (!used.has(o) && o.status !== "stopped") rows.push({ kind: "missing", old: o, now: null, what: [] });
  const order = ["changed", "new", "stopped", "missing", "same"];
  return rows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
const total = (p) => `${+perDay(p).toFixed(2)} in all`;

/** What is worth asking the doctor about these differences. Questions only, never advice. */
export function questions(rows) {
  return rows.flatMap(({ kind, old, now, what, blank }) => {
    const name = (now ?? old).name;
    if (kind === "missing") return [`${name} isn't on the new paper. Should I still take it?`];
    if (kind === "changed")
      return what
        .filter((w) => w.field !== "name")
        .map(
          (w) =>
            `${name} was ${w.from.toLowerCase()} and the new paper says ${w.to.toLowerCase()}. Is that right, and why did it change?`,
        );
    if (kind === "new") return [`What is ${name} for, and how long do I take it?`];
    if (kind === "stopped")
      return [
        now?.unsure?.includes("status")
          ? `${name} is on hold. When do I start it again?`
          : `Why was ${name} stopped?`,
      ];
    if (blank?.length)
      return [
        `The new paper lists ${name} but not ${blank.includes("strength") ? "the strength" : "how often to take it"}. Is it the same as before?`,
      ];
    if (what.length)
      return [`The new paper says ${now.name} and I have ${old.name} at home. Are they the same medicine?`];
    return [];
  });
}
