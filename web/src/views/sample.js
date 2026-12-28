import * as store from "../store.js";
import { h } from "../dom.js";
import { toast } from "../motion.js";
import { addDays, dosesOn, today } from "../schedule.js";

/** A made-up person with a week of history, so everything can be tried without typing. */
export default async function ({ go }) {
  const there = store.people().find((p) => p.sample);
  if (there) { await store.set({ person: there.id }); go("today", { replace: true }); return { title: "Sample", node: h("div") }; }
  const id = store.newId(), day = today(), from = addDays(day, -20), s = store.settings(), india = /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone), at = s.slots;
  const plan = (...slots) => ({ kind: "daily", times: slots.map((x) => ({ at: at[x], n: 1 })), from });
  const med = (name, ingredients, strength, p, shape, colour, more = {}) => ({ id: store.newId(), type: "med", person: id, name, ingredients, strength, plan: p, look: { shape, colour, second: "white" }, added: from, past: [], left: null, note: "", ...more });
  const meds = [med("Warfarin", ["warfarin"], "5 mg", plan("evening"), "round", "pink"), med("Metformin", ["metformin"], "1000 mg", { ...plan("morning", "evening"), food: "with" }, "oval", "white", { past: [{ name: "Metformin", strength: "500 mg", plan: { ...plan("morning", "evening"), food: "with" }, until: addDays(day, -5) }] }), med("Lisinopril", ["lisinopril"], "10 mg", plan("morning"), "round", "yellow", { left: 6 }), med("Atorvastatin", ["atorvastatin"], "40 mg", plan("night"), "oval", "blue"), med("Advil", ["ibuprofen"], "200 mg", { kind: "prn", times: [{ at: at.morning, n: 1 }], from }, "round", "orange")];
  const doses = [];
  for (let d = from; d < day; d = addDays(d, 1)) for (const x of dosesOn(meds, d)) if (!([addDays(day, -2), addDays(day, -9)].includes(d) && x.time === at.night)) doses.push({ id: x.id, type: "dose", person: id, med: x.med.id, name: x.version.name, strength: x.version.strength, day: d, time: x.time, n: x.n, state: "taken", at: new Date(`${d}T${x.time}`).toISOString() });
  const bp = [[138, 86], [142, 88], [135, 84], [131, 82], [134, 83], [128, 80]].map(([top, low], i) => ({ id: store.newId(), type: "entry", person: id, kind: "pressure", day: addDays(day, i - 6), time: "09:00", values: { top, low }, note: "" }));
  await store.save([{ id, type: "person", sample: true, name: "Rosa (sample)", order: store.people().length, colour: "coral", born: "1955-04-12", blood: "O+", allergies: [{ name: "Penicillin", ingredients: ["penicillin g"], group: "penicillin" }], conditions: ["Atrial fibrillation", "Type 2 diabetes"], contacts: [{ name: "Elena", who: "Daughter", phone: "555-0142" }] }, { ...s, country: s.country ?? (india ? "IN" : "US"), person: id }, ...meds, ...doses, ...bp,
    { id: store.newId(), type: "question", person: id, text: "Why did my metformin go up?", day, done: false }, { id: store.newId(), type: "visit", person: id, title: "Blood test", day: addDays(day, 3), time: "09:30", place: "Clinic lab", note: "INR" }]);
  toast("Rosa is made up. Delete her any time under People.");
  go("today", { replace: true });
  return { title: "Sample", node: h("div") };
}
