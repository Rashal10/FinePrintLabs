// Marking doses as taken or skipped, and counting what is left in the pack.

import * as store from "./store.js";
import { clock, daysBetween, dosesOn, today } from "./schedule.js";

export const stateOf = (id) => store.get(id)?.state ?? null;

/** Saves one or more doses in one go. `state` is "taken", "skipped" or null to undo. */
export function mark(doses, state, at = new Date().toISOString()) {
  const put = [], remove = [], left = new Map();
  for (const d of doses) {
    const old = store.get(d.id), med = store.get(d.med.id);
    if ((old?.state ?? null) === state) continue;
    if (state) put.push({ id: d.id, type: "dose", person: med.person, med: med.id, name: d.version.name, strength: d.version.strength, day: d.day, time: d.time, n: d.n, state, at }); else remove.push(d.id);
    const change = (old?.state === "taken" ? old.n : 0) - (state === "taken" ? d.n : 0);
    if (med.left != null && change) left.set(med.id, Math.max(0, (left.get(med.id) ?? med.left) + change));
  }
  for (const [id, n] of left) put.push({ ...store.get(id), left: n });
  return store.save(put, remove);
}
export function takeNow(med, n) {
  const id = `${med.id}|now|${store.newId()}`, dose = { id, type: "dose", person: med.person, med: med.id, name: med.name, strength: med.strength, day: today(), time: clock(), n, state: "taken", at: new Date().toISOString(), prn: true };
  store.save([dose, ...(med.left != null ? [{ ...med, left: Math.max(0, med.left - n) }] : [])]);
  return () => store.save(med.left != null ? [{ ...store.get(med.id), left: med.left }] : [], [id]);
}
export const prnDoses = (med) => store.list("dose", med.person).filter((d) => d.med === med.id && d.prn).sort((a, b) => b.at.localeCompare(a.at));

/** What was due and not taken between two days, for the doctor's page. */
export function missed(person, from, to) {
  const meds = store.meds(person), out = [];
  for (let i = 0; i <= daysBetween(from, to); i++) {
    const day = new Date(Date.parse(from + "T12:00Z") + i * 864e5).toISOString().slice(0, 10);
    for (const d of dosesOn(meds.filter((m) => m.added <= day), day)) { const s = stateOf(d.id); if (s !== "taken" && (day < today() || d.time < clock())) out.push({ ...d, state: s }); }
  }
  return out;
}
export function given(person, from, to) {
  return store.list("dose", person).filter((d) => d.state === "taken" && d.day >= from && d.day <= to);
}
