// Reminders as a calendar file. Times have no time zone, so 8:00 stays 8:00 wherever the phone is.

import { addDays, dosesOn } from "./schedule.js";

const clean = (s) =>
  String(s)
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");
/** Calendar lines may be 75 bytes long at most; longer ones go on after a space. */
function fold(line) {
  const out = [],
    enc = new TextEncoder();
  let now = "",
    size = 0;
  for (const c of line) {
    const n = enc.encode(c).length;
    if (size + n > 74) {
      out.push(now);
      now = " ";
      size = 1;
    }
    now += c;
    size += n;
  }
  return [...out, now].join("\r\n");
}
const stamp = (day, time) => `${day.replace(/-/g, "")}T${time.replace(":", "")}00`;
const DAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

function rule(plan) {
  const until = plan.until ? `;UNTIL=${stamp(plan.until, "23:59")}` : "";
  if (plan.days?.length && plan.days.length < 7)
    return `FREQ=WEEKLY;BYDAY=${plan.days.map((d) => DAY[d]).join(",")}${until}`;
  return `FREQ=DAILY${plan.every > 1 ? `;INTERVAL=${plan.every}` : ""}${until}`;
}

/** One repeating event for each time of day; medicines taken together share one alert. */
export function reminders(meds, day, { hide = false, who = "", early = 0 } = {}) {
  const groups = new Map();
  for (const med of meds) {
    if (med.stoppedOn || !med.plan || med.plan.kind === "prn") continue;
    for (const t of med.plan.times) {
      const first = firstDay(med, t.at, day);
      if (!first) continue;
      const k = [t.at, rule(med.plan), first].join("|");
      if (!groups.has(k)) groups.set(k, { at: t.at, first, rule: rule(med.plan), items: [] });
      groups
        .get(k)
        .items.push(`${t.n !== 1 ? `${t.n} × ` : ""}${med.name}${med.strength ? ` ${med.strength}` : ""}`);
    }
  }
  return file(
    [...groups.values()]
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((g) => ({
        uid: `${hash(who + g.at + g.rule + (g.first === day ? "" : g.first))}@tldrx`,
        start: stamp(g.first, g.at),
        minutes: 10,
        rule: g.rule,
        early,
        title: hide ? "Medicine time" : `${who ? who + ": " : ""}${g.items.join(", ")}`,
        text: hide ? "Open TLDRx to see what is due." : g.items.join("\n"),
      })),
  );
}
function firstDay(med, time, from) {
  for (let i = 0; i < 400; i++) {
    const d = addDays(from, i);
    if (dosesOn([med], d).some((x) => x.time === time)) return d;
  }
  return null;
}
const hash = (s) => {
  let h = 5381;
  for (const c of s) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return h.toString(36);
};

export const visitFile = (visits, hide) =>
  file(
    visits
      .filter((v) => v.day)
      .map((v) => ({
        uid: `${v.id}@tldrx`,
        ...(v.time
          ? { start: stamp(v.day, v.time), minutes: 30 }
          : { whole: v.day.replace(/-/g, ""), next: addDays(v.day, 1).replace(/-/g, "") }),
        early: v.time ? 120 : 0,
        title: hide ? "Appointment" : v.title,
        text: hide ? "" : [v.place, v.note].filter(Boolean).join("\n"),
      })),
  );

function file(events) {
  const now = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TLDRx//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...events.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${now}`,
      ...(e.whole
        ? [`DTSTART;VALUE=DATE:${e.whole}`, `DTEND;VALUE=DATE:${e.next}`]
        : [`DTSTART:${e.start}`, `DURATION:PT${e.minutes}M`]),
      ...(e.rule ? [`RRULE:${e.rule}`] : []),
      `SUMMARY:${clean(e.title)}`,
      ...(e.text ? [`DESCRIPTION:${clean(e.text)}`] : []),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `TRIGGER:-PT${e.early}M`,
      `DESCRIPTION:${clean(e.title)}`,
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
