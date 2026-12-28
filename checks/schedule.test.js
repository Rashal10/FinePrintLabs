import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  addDays,
  change,
  clock,
  daysBetween,
  dosesOn,
  everyHours,
  isDay,
  often,
  perDay,
  resume,
  runsOut,
  slotOf,
  today,
  weekday,
} from "../web/src/schedule.js";
import { reminders, visitFile } from "../web/src/calendar.js";

const at = (...times) => times.map((t) => ({ at: t, n: 1 })),
  med = (plan, more = {}) => ({
    id: "m",
    name: "Metformin",
    strength: "500 mg",
    plan: { kind: "daily", from: "2026-01-01", ...plan },
    added: "2026-01-01",
    past: [],
    ...more,
  });
const days = (m, from, n) =>
  Array.from({ length: n }, (_, i) => addDays(from, i)).filter((d) => dosesOn([m], d).length);

test("twice a day gives two doses, in order", () =>
  assert.deepEqual(
    dosesOn([med({ times: at("21:00", "08:00") })], "2026-03-01").map((d) => d.time),
    ["08:00", "21:00"],
  ));
test("leap day and year end are ordinary days", () => {
  const m = med({ times: at("08:00"), from: "2027-12-30" });
  assert.equal(days(m, "2027-12-30", 70).length, 70);
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2027-02-28", 1), "2027-03-01");
  assert.equal(daysBetween("2027-12-31", "2028-03-01"), 61);
});
test("every other day stays in step across months", () =>
  assert.deepEqual(days(med({ times: at("08:00"), every: 2, from: "2026-01-29" }), "2026-01-29", 8), [
    "2026-01-29",
    "2026-01-31",
    "2026-02-02",
    "2026-02-04",
  ]));
test("Mondays and Thursdays only", () =>
  assert.ok(
    days(med({ times: at("08:00"), days: [1, 4] }), "2026-06-01", 28).every((d) =>
      [1, 4].includes(weekday(d)),
    ),
  ));
test("a five-day course has five days", () =>
  assert.deepEqual(
    days(med({ times: at("08:00"), from: "2026-02-26", until: "2026-03-02" }), "2026-02-20", 20),
    ["2026-02-26", "2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"],
  ));
test("when needed is never due", () =>
  assert.equal(dosesOn([med({ kind: "prn", times: at("08:00") })], "2026-03-01").length, 0));
test("every 6 hours crosses midnight", () =>
  assert.deepEqual(
    everyHours(6, "08:00").map((t) => t.at),
    ["02:00", "08:00", "14:00", "20:00"],
  ));
test("3 in the morning belongs to the night", () =>
  assert.deepEqual(["03:59", "04:00", "12:00", "17:00", "23:00"].map(slotOf), [
    "night",
    "morning",
    "noon",
    "evening",
    "night",
  ]));
test("a change starts today and leaves yesterday alone", () => {
  const old = med({ times: at("08:00") }),
    now = change(old, "2026-03-10", {
      strength: "1000 mg",
      plan: { ...old.plan, times: at("08:00", "20:00") },
    });
  assert.equal(dosesOn([now], "2026-03-09")[0].version.strength, "500 mg");
  assert.equal(dosesOn([now], "2026-03-09").length, 1);
  assert.equal(dosesOn([now], "2026-03-10")[0].version.strength, "1000 mg");
  assert.equal(dosesOn([now], "2026-03-10").length, 2);
  const twice = change(now, "2026-03-10", { strength: "850 mg" });
  assert.equal(twice.past.length, 1);
  assert.equal(dosesOn([twice], "2026-03-09")[0].version.strength, "500 mg");
});
test("stopping ends doses that day", () => {
  const m = med({ times: at("08:00") }, { stoppedOn: "2026-03-10" });
  assert.equal(dosesOn([m], "2026-03-09").length, 1);
  assert.equal(dosesOn([m], "2026-03-10").length, 0);
});
test("the pack runs out on the first day without enough", () => {
  const m = med({ times: at("08:00", "20:00") }, { left: 6 });
  assert.equal(runsOut(m, "2026-03-01"), "2026-03-04");
  assert.equal(
    runsOut(m, "2026-03-01", 6, (id) => id === "m|2026-03-01|08:00"),
    "2026-03-04",
  );
  assert.equal(runsOut(med({ times: at("08:00"), until: "2026-03-02" }, { left: 6 }), "2026-03-01"), null);
});
test("plans in words", () => {
  assert.equal(often(med({ times: at("08:00"), every: 7 }).plan), "Once a week");
  assert.equal(often(med({ times: at("08:00"), days: [1, 3, 5] }).plan), "Mondays, Wednesdays and Fridays");
  assert.equal(perDay(med({ times: at("08:00", "20:00"), every: 2 }).plan), 1);
});

// The clock changes twice a year in New York and never in India. Doses must not move, double or vanish.
for (const zone of ["America/New_York", "Asia/Kolkata", "Pacific/Auckland", "America/Los_Angeles"])
  test(`clock changes and midnight in ${zone}`, () => {
    const code = `import { today, clock, addDays, dosesOn } from ${JSON.stringify(new URL("../web/src/schedule.js", import.meta.url).href)};
    const m = { id: "m", name: "x", added: "2026-01-01", plan: { kind: "daily", from: "2026-01-01", times: [{ at: "02:30", n: 1 }, { at: "08:00", n: 1 }] } }; let d = "2026-01-01", n = 0;
    for (let i = 0; i < 365; i++) { n += dosesOn([m], d).length; d = addDays(d, 1); }
    console.log(d, n, today(new Date(2026, 2, 8, 0, 0, 1)), today(new Date(2026, 2, 8, 23, 59)), clock(new Date(2026, 10, 1, 8, 0)));`;
    assert.equal(
      execFileSync(process.execPath, ["--input-type=module", "-e", code], {
        env: { ...process.env, TZ: zone },
      })
        .toString()
        .trim(),
      "2027-01-01 730 2026-03-08 2026-03-08 08:00",
    );
  });
test("today follows the wall clock", () => {
  const d = new Date(2026, 11, 31, 23, 59);
  assert.equal(today(d), "2026-12-31");
  assert.equal(clock(d), "23:59");
});

const file = (meds, options) => reminders(meds, "2026-03-01", options),
  unfolded = (s) => s.replace(/\r\n /g, "");
test("calendar: medicines at one time share one event", () => {
  const f = unfolded(
    file([
      med({ times: at("08:00", "20:00") }),
      med({ times: at("08:00") }, { id: "n", name: "Aspirin", strength: "81 mg" }),
    ]),
  );
  assert.equal(f.match(/BEGIN:VEVENT/g).length, 2);
  assert.match(f, /DTSTART:20260301T080000\r\n/);
  assert.match(f, /SUMMARY:Metformin 500 mg\\, Aspirin 81 mg/);
  assert.match(f, /RRULE:FREQ=DAILY\r\n/);
});
test("calendar: rules for days, gaps and courses", () => {
  const f = unfolded(
    file([
      med({ times: at("08:00"), days: [1, 5] }),
      med({ times: at("09:00"), every: 2, from: "2026-02-28" }, { id: "b" }),
      med({ times: at("10:00"), until: "2026-03-05" }, { id: "c" }),
    ]),
  );
  assert.match(f, /DTSTART:20260302T080000[\s\S]*?BYDAY=MO,FR/);
  assert.match(f, /DTSTART:20260302T090000[\s\S]*?INTERVAL=2/);
  assert.match(f, /UNTIL=20260305T235900/);
});
test("calendar: private mode names nothing", () => {
  const f = file([med({ times: at("08:00") })], { hide: true, who: "Mum" });
  assert.doesNotMatch(f, /Metformin|Mum/);
  assert.match(f, /SUMMARY:Medicine time/);
});
test("calendar: lines stay within 75 bytes, every line ends the same way", () => {
  const f = file([med({ times: at("08:00") }, { name: "Paracetamol दवा ".repeat(12) })]);
  for (const l of f.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75, l);
  assert.doesNotMatch(f.replace(/\r\n/g, ""), /[\r\n]/);
});
test("calendar: a visit without a time takes the whole day", () =>
  assert.match(
    visitFile([{ id: "v", title: "Blood test", day: "2026-12-31" }]),
    /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/,
  ));
test("calendar: the same rule from another day is another event", () => {
  const f = unfolded(
      file([
        med({ times: at("08:00") }),
        med({ times: at("08:00"), from: "2026-03-05" }, { id: "b", name: "Aspirin" }),
      ]),
    ),
    ids = f.match(/UID:.*/g);
  assert.match(f, /DTSTART:20260305T080000/);
  assert.equal(new Set(ids).size, 2);
});
test("taking a stopped medicine again leaves the days between empty", () => {
  const m = resume(med({ times: at("08:00") }, { stoppedOn: "2026-03-10" }), "2026-03-20");
  assert.deepEqual(
    ["2026-03-09", "2026-03-10", "2026-03-19", "2026-03-20"].map((d) => dosesOn([m], d).length),
    [1, 0, 0, 1],
  );
  const again = resume({ ...m, stoppedOn: "2026-03-25" }, "2026-03-28");
  assert.deepEqual(
    ["2026-03-09", "2026-03-15", "2026-03-24", "2026-03-26", "2026-03-28"].map(
      (d) => dosesOn([again], d).length,
    ),
    [1, 0, 1, 0, 1],
  );
  const sameDay = resume(med({ times: at("08:00") }, { stoppedOn: "2026-03-10" }), "2026-03-10");
  assert.equal(dosesOn([sameDay], "2026-03-10").length, 1);
  assert.equal(sameDay.past?.length ?? 0, 0);
});
test("a finished course taken up again has no last day", () => {
  const m = resume(
    med({ times: at("08:00"), until: "2026-03-05" }, { stoppedOn: "2026-03-04" }),
    "2026-04-01",
  );
  assert.equal(dosesOn([m], "2026-04-02").length, 1);
});
test("only real days count as days", () =>
  assert.deepEqual(["2026-02-28", "2026-02-30", "2026-13-01", "today", undefined].map(isDay), [
    true,
    false,
    false,
    false,
    false,
  ]));
