// The rule that matters most: a strength, a schedule or a "stop" that was misread is never shown as certain.
// Asking the person is always fine, and so is finding nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setCountry, SLOTS } from "./load.js";
import { PAPERS } from "./papers.js";
import { readPaper, toPlan } from "../web/src/parse.js";
import { sameStrength } from "../web/src/compare.js";
import { perDay } from "../web/src/schedule.js";

const inside = (m) => [...(m.entry?.ingredients ?? [])].sort();

function matches(m, name) {
  if (name.startsWith("?")) {
    const brand = name.slice(1).toLowerCase();
    return (
      m.line.toLowerCase().includes(brand) && (!m.entry || m.name.toLowerCase().startsWith(brand.slice(0, 4)))
    );
  }
  const found = inside(m).join("+");
  return (
    found === name.split("+").sort().join("+") ||
    inside(m).some((i) => i.startsWith(name + " ")) ||
    (name === "insulin" && found.startsWith("insulin"))
  );
}

/** How often, in the words of papers.js. */
function howOften(m) {
  if (m.status === "stopped") return "stop";
  const plan = toPlan(m.often, null, SLOTS, "2026-01-01");
  if (!plan) return "";
  return plan.kind === "prn" ? "prn" : String(+perDay(plan).toFixed(3));
}

function mistakes(m, strength, often) {
  if (often === "stop") return m.status === "stopped" ? [] : ["not stopped"];
  const asks = (field) => m.unsure.includes(field) || m.unsure.includes("more"),
    out = [];
  if (m.strength && !sameStrength(m.strength, strength) && !asks("strength")) out.push(m.strength);
  if (howOften(m) && howOften(m) !== often && !asks("often")) out.push(howOften(m));
  return out;
}

let found = 0,
  all = 0;
for (const [country, text, expected] of PAPERS)
  test(`paper: ${text.trim().split("\n")[0].slice(0, 60)}`, () => {
    setCountry(country);
    const left = readPaper(text, { country }).meds.filter((m) => m.status !== "before");
    for (const line of expected) {
      const [name, strength, often] = line.split("|"),
        at = left.findIndex((m) => matches(m, name));
      all++;
      if (at < 0) continue;
      found++;
      const [m] = left.splice(at, 1);
      assert.deepEqual(mistakes(m, strength, often), [], `${line}  <-  ${m.line}`);
    }
  });
test("nearly every medicine on the papers is found", () =>
  assert.ok(found / all > 0.93, `${found} of ${all}`));
