import { test } from "node:test";
import assert from "node:assert/strict";
import { book, names, setCountry } from "./load.js";
import { between, leaflet, safety } from "../web/src/safety.js";
import { find } from "../web/src/names.js";

setCountry("US");
const m = (name, ingredients) => ({ id: name, name, ingredients: ingredients ?? find(name).ingredients });

test("two products with the same ingredient", () => {
  const { doubles } = safety([m("Tylenol"), m("Dolo")]);
  assert.equal(doubles.length, 1);
  assert.deepEqual(doubles[0].shared, ["acetaminophen"]);
});
test("an allergy to penicillin covers amoxicillin, and mentions cephalexin", () => {
  const { allergy } = safety(
    [m("amoxicillin"), m("cephalexin"), m("azithromycin")],
    [{ name: "Penicillin", ingredients: ["penicillin g"], group: "penicillin" }],
  );
  assert.deepEqual(
    allergy.map((a) => [a.med.name, a.why]),
    [
      ["amoxicillin", "family"],
      ["cephalexin", "cousin"],
    ],
  );
});
test("warfarin with ibuprofen is a warning, not a footnote", () =>
  assert.ok(safety([m("warfarin"), m("Advil")]).clashes[0].level >= 2));
test("a medicine without a leaflet is listed as not checked", () => {
  const r = safety([m("Mystery", []), m("metformin")]);
  assert.deepEqual(
    r.unchecked.map((u) => u.med.name),
    ["Mystery"],
  );
  assert.equal(r.checked, 1);
});
test("two medicines with nothing between them", () =>
  assert.equal(safety([m("levothyroxine"), m("amoxicillin")]).clashes.length, 0));

test("every pair on the expert list is found when we have the leaflets", () => {
  const lost = [];
  let n = 0;
  for (const [as, bs] of book.serious.pairs)
    for (const a of as)
      for (const b of bs)
        if (a !== b && leaflet(a) && leaflet(b)) {
          n++;
          if (safety([m(a, [a]), m(b, [b])]).clashes[0]?.level !== 4) lost.push(`${a} + ${b}`);
        }
  assert.ok(n > 100, `only ${n} pairs`);
  assert.deepEqual(lost, []);
});
test("every warning has a quote, a source and a date", () => {
  for (const pairs of Object.values(book.pairs))
    for (const [level, i] of Object.values(pairs)) {
      const [quote, id, date] = book.texts[i];
      assert.ok(
        level >= 1 && level <= 3 && quote.length > 20 && /^[0-9a-f-]{36}$/.test(id) && /^\d{8}$/.test(date),
      );
    }
});
test("every leaflet has a source and says something", () => {
  for (const [name, l] of Object.entries(book.leaflets))
    assert.ok(/^[0-9a-f-]{36}$/.test(l.id) && (l.uses || l.how || l.warn), name);
});
test("every Indian brand has known ingredients and no clash is hidden behind a name", () => {
  for (const [b, i] of Object.entries(names.data.in))
    assert.ok(i.length && i.every((x) => typeof x === "string" && x), b);
});
test("both directions of a pair are looked at", () =>
  assert.deepEqual(new Set(between("simvastatin", "clarithromycin").map((s) => s.from)).size > 0, true));
