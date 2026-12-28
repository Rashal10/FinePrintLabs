// Which doses are due on which day. Days are "2026-12-28" and times "08:00", always the clock on the wall,
// so daylight saving and travel never move or drop a dose.

const at = (day) => Date.parse(day + "T12:00Z");
const two = (n) => String(n).padStart(2, "0");
export const today = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const clock = (d = new Date()) => `${two(d.getHours())}:${two(d.getMinutes())}`;
export const addDays = (day, n) => new Date(at(day) + n * 864e5).toISOString().slice(0, 10);
/** True for a real day like "2026-02-28", false for "2026-02-30" or anything else. */
export const isDay = (s) => /^\d{4}-\d\d-\d\d$/.test(s ?? "") && !Number.isNaN(at(s)) && addDays(s, 0) === s;
export const daysBetween = (a, b) => Math.round((at(b) - at(a)) / 864e5);
export const weekday = (day) => new Date(at(day)).getUTCDay();
export const minutes = (time) => +time.slice(0, 2) * 60 + +time.slice(3);

export const SLOTS = [
  ["morning", "Morning", 4 * 60],
  ["noon", "Midday", 11 * 60],
  ["evening", "Evening", 16 * 60],
  ["night", "Night", 20 * 60],
];
export const slotOf = (time) => {
  const m = minutes(time);
  return m < 240 ? "night" : SLOTS.findLast(([, , from]) => m >= from)[0];
};

/** Every 6 hours from 08:00 → 08:00, 14:00, 20:00, 02:00, sorted by the clock. */
export function everyHours(hours, first = "08:00", n = 1) {
  return Array.from({ length: Math.floor(24 / hours) }, (_, i) => (minutes(first) + i * hours * 60) % 1440)
    .sort((a, b) => a - b)
    .map((m) => ({ at: `${two((m / 60) | 0)}:${two(m % 60)}`, n }));
}

/** What the medicine looked like on that day: changes never rewrite the past. */
function versionOn(med, day) {
  return med.past?.find((v) => day <= v.until) ?? med;
}

function runs(plan, day) {
  if (!plan || plan.kind === "prn") return false;
  if (plan.from && day < plan.from) return false;
  if (plan.until && day > plan.until) return false;
  if (plan.days?.length) return plan.days.includes(weekday(day));
  if (plan.every > 1) return daysBetween(plan.from, day) % plan.every === 0;
  return true;
}

/** Doses due on a day: [{ med, version, time, n, id }], earliest first. */
export function dosesOn(meds, day) {
  const out = [];
  for (const med of meds) {
    if (med.stoppedOn && day >= med.stoppedOn) continue;
    const version = versionOn(med, day);
    if (runs(version.plan, day))
      for (const t of version.plan.times)
        out.push({ med, version, day, time: t.at, n: t.n, id: `${med.id}|${day}|${t.at}` });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time) || a.med.name.localeCompare(b.med.name));
}

/** Changes a medicine from `day` on and keeps what it was before. */
export function change(med, day, next) {
  const { name, strength, plan, note, look, past = [], ...rest } = med;
  const before = { name, strength, plan, until: addDays(day, -1) };
  const started = plan?.from ?? med.added;
  // Changed twice in one day: yesterday's version is already saved and must not be replaced by this morning's.
  const keep =
    (started && started > before.until) || past.some((v) => v.until >= before.until)
      ? past
      : [...past, before];
  return { ...rest, name, strength, plan, note, look, ...next, past: keep };
}

/** Takes a stopped medicine up again. The days in between stay empty, so they never count as missed. */
export function resume(med, day) {
  const { name, strength, plan, stoppedOn, past = [] } = med;
  if (!stoppedOn || stoppedOn >= day) return { ...med, stoppedOn: null };
  const { until, ...open } = plan ?? {},
    last = addDays(stoppedOn, -1),
    taken = med.added <= last && !past.some((v) => v.until >= last);
  return {
    ...med,
    stoppedOn: null,
    plan: until < day ? open : plan, // a course that has ended would never be due again
    past: [
      ...past,
      ...(taken ? [{ name, strength, plan, until: last }] : []),
      { name, strength, plan: null, stopped: true, until: addDays(day, -1) },
    ],
  };
}

/** The day the pack runs out, or null if that is more than a year away. */
export function runsOut(med, day, left = med.left, taken = () => false) {
  if (left == null || med.stoppedOn || !med.plan || med.plan.kind === "prn") return null;
  for (let i = 0; i < 400; i++) {
    const d = addDays(day, i);
    for (const dose of dosesOn([med], d)) {
      if (taken(dose.id)) continue;
      left -= dose.n;
      if (left < 0) return d;
    }
  }
  return null;
}

const NUMBER = { 1: "Once", 2: "Twice", 3: "3 times", 4: "4 times" };
const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** "Twice a day", "Every other day", "Mondays". */
export function often(plan) {
  if (!plan) return "Times not set";
  if (plan.kind === "prn") return plan.gap ? `When needed, every ${plan.gap} hours at most` : "When needed";
  const n = plan.times.length,
    daily = `${NUMBER[n] ?? n + " times"} a day`;
  const which =
    plan.days?.length && plan.days.length < 7
      ? plan.days
          .map((d) => DAY[d] + "s")
          .join(", ")
          .replace(/, ([^,]*)$/, " and $1")
      : plan.every === 2
        ? "Every other day"
        : plan.every === 7
          ? "Once a week"
          : plan.every > 2
            ? `Every ${plan.every} days`
            : "";
  return !which ? daily : n > 1 ? `${which}, ${daily.toLowerCase()}` : which;
}
export const perDay = (plan) =>
  !plan || plan.kind === "prn"
    ? null
    : (plan.times.reduce((a, t) => a + t.n, 0) * (plan.days?.length ? plan.days.length / 7 : 1)) /
      (plan.every || 1);
