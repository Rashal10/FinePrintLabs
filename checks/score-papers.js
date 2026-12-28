// Scores the paper reader:  node checks/score-papers.js
import { setCountry, SLOTS } from "./load.js";
import { readPaper, toPlan } from "../web/src/parse.js";
import { sameStrength } from "../web/src/compare.js";
import { perDay } from "../web/src/schedule.js";
const { PAPERS } = await import(process.argv[2] ?? "./papers.js");

const total = { medicines: 0, found: 0, right: 0, asks: 0, wrong: 0, missed: 0, unknownName: 0, extra: 0 }, notes = [];
for (const [n, [country, text, expected]] of PAPERS.entries()) {
  setCountry(country);
  const left = readPaper(text, { country }).meds.filter((m) => m.status !== "before"), who = (m) => [...(m.entry?.ingredients ?? [])].sort().join("+");
  for (const line of expected) {
    const [name, strength, often] = line.split("|"), key = name.split("+").sort().join("+");
    total.medicines++;
    const at = left.findIndex((m) => name[0] === "?" ? m.line.toLowerCase().includes(name.slice(1).toLowerCase()) && (!m.entry || m.name.toLowerCase().startsWith(name.slice(1, 5).toLowerCase())) : who(m) === key || who(m).split("+").some((x) => x.startsWith(key + " ")) || key === "insulin" && who(m).startsWith("insulin"));
    if (at < 0) { total.missed++; notes.push(`${n + 1} missed: ${line}`); continue; }
    const [m] = left.splice(at, 1), plan = toPlan(m.often, m.amount && !m.each ? m.amount : null, SLOTS, "2026-01-01");
    total.found++;
    if (often === "stop") { if (m.status === "stopped") total.right++; else { total.wrong++; notes.push(`${n + 1} WRONG not stopped: ${line}`); } continue; }
    const got = m.status === "stopped" ? "stop" : plan?.kind === "prn" ? "prn" : plan ? String(+perDay({ ...plan, times: plan.times.map((t) => ({ ...t, n: Array.isArray(m.often.slots?.[0]) ? t.n : 1 })) }).toFixed(3)) : "";
    const bad = [], ask = [];
    if (m.strength && !sameStrength(m.strength, strength)) (m.unsure.includes("strength") || m.unsure.includes("more") ? ask : bad).push(`strength ${m.strength}`); else if (!m.strength && strength) ask.push("no strength");
    if (got && got !== often) (m.unsure.includes("often") || m.unsure.includes("more") ? ask : bad).push(`often ${got}`); else if (!got && often) ask.push("no times");
    if (bad.length) { total.wrong++; notes.push(`${n + 1} WRONG ${bad}: ${line}   <- ${m.line}`); } else if (ask.length || m.unsure.length) { total.asks++; if (ask.length) notes.push(`${n + 1} asks (${ask}): ${line}`); } else total.right++;
  }
  for (const m of left) { const asked = !m.entry && m.unsure.includes("name"); total[asked ? "unknownName" : "extra"]++; notes.push(`${n + 1} ${asked ? "unknown name" : "extra"}: ${m.name} ${m.strength ?? ""} [${m.status}] <- ${m.line.slice(0, 70)}`); }
}
console.log(total);
if (process.argv.includes("-v")) console.log(notes.join("\n"));
