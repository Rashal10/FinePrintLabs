import { test } from "node:test";
import assert from "node:assert/strict";
import { setCountry, SLOTS } from "./load.js";
import { dates, readPaper, toPlan } from "../web/src/parse.js";
import { compare, questions } from "../web/src/compare.js";
import { find, suggest } from "../web/src/names.js";
import { perDay } from "../web/src/schedule.js";

const read = (text, country = "US") => {
  setCountry(country);
  return readPaper(text, { country });
};
const one = (text, country) => {
  const { meds } = read(text, country);
  assert.equal(meds.length, 1, JSON.stringify(meds.map((m) => m.name)));
  return meds[0];
};
const daily = (m) => {
  const p = toPlan(m.often, m.amount, SLOTS, "2026-01-01");
  return p?.kind === "prn" ? "prn" : p && perDay(p);
};

for (const [line, country, ingredients, strength, a_day] of [
  ["Metformin 500 mg BID", "US", "metformin", "500 mg", 2],
  ["Lisinopril 10mg PO daily", "US", "lisinopril", "10 mg", 1],
  ["Tab. Dolo 650 TDS x 5 days", "IN", "acetaminophen", "650", 3],
  ["Tab Telma 40 1-0-0", "IN", "telmisartan", "40", 1],
  ["Tab. Ecosprin 75 mg 0-1-0", "IN", "aspirin", "75 mg", 1],
  ["Levothyroxine 0.075 mg every morning", "US", "levothyroxine", "0.075 mg", 1],
  ["Take 2 tablets of acetaminophen 500 mg every 6 hours as needed", "US", "acetaminophen", "500 mg", "prn"],
  ["Methotrexate 15 mg once a week", "US", "methotrexate", "15 mg", 1 / 7],
  ["Amoxicillin 500 mg every 8 hours for 7 days", "US", "amoxicillin", "500 mg", 3],
  ["Prednisone 5 mg every other day", "US", "prednisone", "5 mg", 0.5],
  ["Tab Metformin 500 mg ½-0-½", "IN", "metformin", "500 mg", 1],
])
  test(line, () => {
    const m = one(line, country);
    assert.equal(m.entry.ingredients.join(), ingredients);
    assert.equal(m.strength, strength);
    assert.equal(
      typeof a_day === "number" ? +daily(m).toFixed(4) : daily(m),
      typeof a_day === "number" ? +a_day.toFixed(4) : a_day,
    );
  });

test("a strength without a unit is flagged", () =>
  assert.ok(one("Tab Telma 40 1-0-0", "IN").unsure.includes("strength")));
test("a brand with an unknown ending is not taken for the plain brand", () => {
  const m = one("Tab Glycomet GP1 1-0-1", "IN");
  assert.equal(m.entry, null);
  assert.ok(m.unsure.includes("name"));
});
test("an unknown name is kept and flagged", () => {
  const m = one("Tab. Xyzopril 5 mg BD", "IN");
  assert.equal(m.name, "Xyzopril");
  assert.ok(m.unsure.includes("name"));
});
test("from the old dose to the new one", () =>
  assert.equal(one("Metformin increased from 500 mg to 1,000 mg twice a day").strength, "1000 mg"));
test("OD on eye drops is a question", () =>
  assert.ok(one("Timolol eye drops 0.5% OD").unsure.includes("often")));
test("no frequency stays empty", () => assert.equal(one("Atorvastatin 40 mg").often, null));
test("stop, hold and allergies", () => {
  const r = read(
    "Stop aspirin 81 mg. Hold metformin 500 mg until you see your doctor. You are allergic to codeine.",
  );
  assert.deepEqual(
    r.meds.map((m) => [m.name.toLowerCase(), m.status]),
    [
      ["aspirin", "stopped"],
      ["metformin", "stopped"],
    ],
  );
  assert.ok(r.meds[1].unsure.includes("status"));
  assert.deepEqual(r.allergies, ["codeine"]);
});
test("lab values are not medicines", () =>
  assert.equal(
    read("Potassium 3.4 on admission. Drink plenty of water. Sodium 138, calcium 9.1.").meds.length,
    0,
  ));
test("dates follow the country", () => {
  assert.equal(dates("03/04/2026", "US")[0].day, "2026-03-04");
  assert.equal(dates("03/04/2026", "IN")[0].day, "2026-04-03");
  assert.ok(dates("03/04/2026", "IN")[0].unsure);
  assert.equal(dates("25/12/2026", "US")[0].day, "2026-12-25");
  assert.equal(dates("31/02/2026", "IN").length, 0);
});
test("the same medicine under two names is one medicine", () => {
  setCountry("IN");
  assert.deepEqual(find("Crocin")?.ingredients ?? find("Dolo").ingredients, find("Tylenol").ingredients);
  assert.equal(suggest("para")[0].ingredients.join(), "acetaminophen");
});

const med = (name, strength, n, more = {}) => ({
  name,
  ingredients: find(name)?.ingredients ?? [],
  strength,
  plan: {
    kind: "daily",
    from: "2026-01-01",
    times: Array.from({ length: n }, (_, i) => ({ at: `${10 + i}:00`, n: 1 })),
  },
  status: "now",
  line: name,
  unsure: [],
  ...more,
});
test("'every 6 hours as needed' keeps its limit", () => {
  const plan = (text) => {
    const m = one(text);
    return toPlan(m.often, m.amount, SLOTS, "2026-01-01");
  };
  assert.equal(plan("Acetaminophen 500 mg every 6 hours as needed").gap, 6);
  assert.equal(plan("Oxycodone 5 mg every 4 to 6 hours as needed").gap, undefined);
});
test("a line under 'STOP: X' is never taken as stopped, it asks", () => {
  const list = (text) => read(text).meds.map((m) => [m.name.toLowerCase(), m.status, m.under ?? null]);
  assert.deepEqual(
    list("STOP: Aspirin 81 mg\nAtorvastatin 40 mg at bedtime\nContinue lisinopril 10 mg once daily"),
    [
      ["aspirin", "stopped", null],
      ["atorvastatin", "now", "stopped"],
      ["lisinopril", "now", null],
    ],
  );
  assert.deepEqual(list("Stop: aspirin 81 mg. Metformin 500 mg twice daily."), [
    ["aspirin", "stopped", null],
    ["metformin", "now", "stopped"],
  ]);
  assert.deepEqual(list("Stopped medicines:\nAspirin 81 mg\nRanitidine 150 mg"), [
    ["aspirin", "stopped", null],
    ["ranitidine", "stopped", null],
  ]);
  assert.deepEqual(list("Stopped medicines:\nAspirin 81 mg\n\nMetformin 500 mg twice daily"), [
    ["aspirin", "stopped", null],
    ["metformin", "now", "stopped"],
  ]);
  assert.deepEqual(list("Stopped medicines:\n\nAspirin 81 mg\n\nRanitidine 150 mg"), [
    ["aspirin", "stopped", null],
    ["ranitidine", "stopped", null],
  ]);
  assert.deepEqual(list("STOP ECOSPRIN\nMetformin 500 mg twice daily").at(-1), ["metformin", "now", null]);
  assert.deepEqual(list("Home medications: metformin 500 mg daily\nApixaban 5 mg twice daily").at(-1), [
    "apixaban",
    "now",
    "before",
  ]);
});
test("a c with a line over it means with", () => {
  for (const t of ["Metformin 1000 mg BID c\u0304 meals", "Metformin 1000 mg BID with meals"])
    assert.equal(one(t).food, "with");
});
test("what changed: all five kinds", () => {
  setCountry("US");
  const rows = compare(
    [
      med("metformin", "500 mg", 2),
      med("lisinopril", "10 mg", 1),
      med("aspirin", "81 mg", 1),
      med("Tylenol", "500 mg", 1),
    ],
    [
      med("metformin", "1000 mg", 2),
      med("apixaban", "5 mg", 2),
      med("aspirin", "81 mg", 1, { status: "stopped" }),
      med("acetaminophen", "0.5 g", 1),
    ],
  );
  assert.deepEqual(
    rows.map((r) => [r.kind, (r.now ?? r.old).name]),
    [
      ["changed", "metformin"],
      ["new", "apixaban"],
      ["stopped", "aspirin"],
      ["missing", "lisinopril"],
      ["same", "acetaminophen"],
    ],
  );
  assert.deepEqual(rows[0].what, [{ field: "strength", from: "500 mg", to: "1000 mg" }]);
  assert.match(questions(rows).join("\n"), /lisinopril isn't on the new paper\. Should I still take it\?/);
});
test("a paper that leaves the dose out does not count as a change", () => {
  const [r] = compare([med("metformin", "500 mg", 2)], [med("metformin", "", 0, { plan: null })]);
  assert.equal(r.kind, "same");
  assert.deepEqual(r.blank, ["strength", "often"]);
});
test("a changed number of times a day is a change", () =>
  assert.equal(compare([med("metformin", "500 mg", 2)], [med("metformin", "500 mg", 1)])[0].kind, "changed"));
test("the time of a visit is only filled in when it can't be misread", () => {
  const time = (t) => read(`Follow up with Dr. Chen on January 12, 2027 at ${t}.`).visits[0].time;
  assert.deepEqual(["14:30", "2:30 pm", "10:15", "9 am", "2:30"].map(time), [
    "14:30",
    "14:30",
    "10:15",
    "09:00",
    null,
  ]);
});
