// Marking doses as taken or skipped, and counting what is left in the pack.

import * as store from "./store.js";
import { addDays, clock, dosesOn, today } from "./schedule.js";

export const stateOf = (id) => store.get(id)?.state ?? null;

/** Saves one or more doses in one go. `state` is "taken", "skipped" or null to undo; `at` is when it was taken, if not now. */
export function mark(doses, state, at) {
  const put = [],
    remove = [],
    left = new Map();
  for (const d of doses) {
    const old = store.get(d.id),
      med = store.get(d.med.id);
    if (!med || (!at && (old?.state ?? null) === state)) continue;
    if (state)
      put.push({
        id: d.id,
        type: "dose",
        person: med.person,
        med: med.id,
        name: d.version.name,
        strength: d.version.strength,
        day: d.day,
        time: d.time,
        n: d.n,
        state,
        at: at ?? new Date().toISOString(),
      });
    else remove.push(d.id);
    const change = (old?.state === "taken" ? old.n : 0) - (state === "taken" ? d.n : 0);
    if (med.left != null && change) left.set(med.id, Math.max(0, (left.get(med.id) ?? med.left) + change));
  }
  for (const [id, n] of left) put.push({ ...store.get(id), left: n });
  return store.save(put, remove);
}
export async function takeNow({ id: medId }, n) {
  const med = store.get(medId),
    id = `${medId}|now|${store.newId()}`,
    used = med.left != null ? Math.min(n, med.left) : 0,
    dose = {
      id,
      type: "dose",
      person: med.person,
      med: med.id,
      name: med.name,
      strength: med.strength,
      day: today(),
      time: clock(),
      n,
      state: "taken",
      at: new Date().toISOString(),
      prn: true,
    };
  await store.save(used ? [dose, { ...med, left: med.left - used }] : [dose]);
  return () => {
    const now = store.get(medId);
    return store.save(used && now ? [{ ...now, left: now.left + used }] : [], [id]);
  };
}
export const prnDoses = (med) =>
  store
    .list("dose", med.person)
    .filter((d) => d.med === med.id && d.prn)
    .sort((a, b) => b.at.localeCompare(a.at));

/** What was due and not taken between two days, for the doctor's page. */
export function missed(person, from, to) {
  const meds = store.meds(person),
    out = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const known = meds.filter((m) => m.added <= day);
    for (const d of dosesOn(known, day)) {
      const s = stateOf(d.id);
      if (s !== "taken" && (day < today() || d.time < clock())) out.push({ ...d, state: s });
    }
  }
  return out;
}
