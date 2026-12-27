import { test } from "node:test";
import assert from "node:assert/strict";
import { check, wordScore } from "../web/check.js";
import { PATIENTS, spoiled } from "../web/patients.js";

const kinds = (note, summary) => check(note, summary).issues.map((i) => i.kind);

for (const p of PATIENTS) {
  test(`${p.name}: a correct summary is left alone`, () => assert.deepEqual(check(p.note, p.right).issues, []));
  test(`${p.name}: every planted mistake is found, and nothing else`, () => {
    const text = spoiled(p), { issues } = check(p.note, text);
    assert.equal(issues.length, p.wrong.length, JSON.stringify(issues.map((i) => i.title)));
    for (const i of issues) assert.ok(i.summary && i.note);
  });
}

for (const [name, note, summary, expected] of [
  ["same dose in another unit", "Take acetaminophen 1 g twice a day.", "Tylenol 1000 mg BID.", []],
  ["ten times the dose", "Digoxin 0.125 mg daily.", "Digoxin 1.25 mg daily.", ["dose"]],
  ["micrograms are not milligrams", "Levothyroxine 50 mcg daily.", "Levothyroxine 50 mg daily.", ["dose"]],
  ["the old dose", "Metoprolol was reduced from 50 mg to 25 mg.", "Metoprolol 50 mg.", ["dose"]],
  ["a dose before the name", "Take 10 mg of lisinopril daily.", "Lisinopril 20 mg daily.", ["dose"]],
  ["every 12 hours is twice a day", "Doxycycline 100 mg every 12 hours.", "Doxycycline 100 mg twice daily.", []],
  ["weekly is not daily", "Methotrexate 15 mg once a week.", "Methotrexate 15 mg daily.", ["often"]],
  ["a lost “as needed”", "Oxycodone 5 mg every 6 hours as needed.", "Oxycodone 5 mg every 6 hours.", ["prn"]],
  ["do not stop means keep taking", "Do not stop taking metoprolol.", "Keep taking metoprolol.", []],
  ["a list after one verb", "Stop aspirin and naproxen.", "Aspirin was stopped. Take naproxen.", ["status"]],
  ["stopped and started in one sentence", "Aspirin was stopped and warfarin 5 mg daily was started.", "Stop aspirin. Take warfarin 5 mg daily.", []],
  ["a lost allergy", "Allergic to penicillin.", "No known drug allergies.", ["allergy"]],
  ["a medicine from nowhere", "Take aspirin.", "Take aspirin and warfarin.", ["added"]],
  ["a medicine left out", "Take aspirin 81 mg. Take atorvastatin 40 mg.", "Take aspirin 81 mg.", ["missing"]],
  ["a dropped “no”", "The X-ray shows no fracture.", "The X-ray shows a fracture.", ["finding"]],
  ["a warning is not a finding", "No fever today. Come back if you have a fever.", "Come back if you have a fever.", []],
  ["another number", "Potassium was 5.9.", "Potassium was 3.9.", ["number"]],
  ["empty texts", "", "", []],
]) test(name, () => assert.deepEqual(kinds(note, summary), expected));

test("the word score barely notices ten times the dose", () => {
  const p = PATIENTS[0];
  assert.equal(wordScore(p.right, p.right), 100);
  assert.ok(wordScore(p.right, p.right.replace("5 mg once", "50 mg once")) > 95);
});
