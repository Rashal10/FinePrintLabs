// node checks/score.js [--save]   Plants one mistake at a time in summaries of new made-up notes and counts how many are caught.
import { writeFileSync } from "node:fs";
import { check, wordScore } from "../web/src/check.js";
import { NOTES } from "./new-notes.js";

const missed = [], alarms = [], scores = [];
let caught = 0, total = 0, clean = 0;
for (const { note, right, wrong } of NOTES) {
  const before = check(note, right).issues.map((i) => i.kind + i.title);
  if (before.length) alarms.push({ summary: right, said: check(note, right).issues.map((i) => i.title) }); else clean++;
  for (const [a, b] of wrong) {
    if (!right.includes(a)) throw new Error(`“${a}” is not in: ${right}`);
    const text = right.replace(a, b), fresh = check(note, text).issues.filter((i) => !before.includes(i.kind + i.title));
    total++;
    scores.push(wordScore(right, text));
    if (fresh.length) caught++; else missed.push({ was: a || "(nothing)", became: b || "(left out)" });
  }
}
scores.sort((a, b) => a - b);
const result = { notes: NOTES.length, planted: total, caught, correct_summaries: NOTES.length, wrongly_questioned: alarms.length, middle_word_score: Math.round(scores[scores.length >> 1]), missed, alarms };
console.log(JSON.stringify(result, null, 1));
if (process.argv.includes("--save")) writeFileSync(new URL("../web/results.json", import.meta.url), JSON.stringify(result, null, 1) + "\n");
