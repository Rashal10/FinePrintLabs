// "Try to fool it", and the honest results.
import { $, h, marked } from "./dom.js";
import { check } from "./check.js";
import { PATIENTS } from "./patients.js";

const TRICKS = [["Add a zero", "10 units", "100 units"], ["Use the old dose", "1,000 mg", "500 mg"], ["Restart a stopped medicine", "Glipizide was stopped.", "Take glipizide."], ["Once instead of twice", "twice a day", "once a day"], ["Leave one out", " Keep taking lisinopril 10 mg once a day.", ""], ["Swap two names", null]];

export function setUpSneak() {
  const p = PATIENTS[2], area = $("#mine"), under = $(".under-text"), call = $("#call"), list = $("#caught"), plain = (t) => t.replace(/\s+/g, " ").trim();
  $("#sneak .note .text").textContent = p.note;
  const swap = (t) => t.replace(/metformin|lisinopril/g, (m) => (m === "metformin" ? "lisinopril" : "metformin"));
  const set = (text) => { area.value = text; show(); };
  $(".tricks").append(...TRICKS.map(([name, a, b]) => h("button", { type: "button", onclick: () => set(a === null ? swap(p.right) : p.right.replace(a, b)) }, name)), h("button", { type: "button", class: "main", onclick: () => set(p.right) }, "Start again"));
  function show() {
    const text = area.value, { issues } = check(p.note, text), same = plain(text) === plain(p.right);
    under.replaceChildren(...marked(text, issues.flatMap((x, i) => (x.summary ? [[...x.summary, i]] : []))), "\n");
    area.style.height = "auto";
    area.style.height = area.scrollHeight + 4 + "px";
    const words = same ? "Every detail matches the note. Go on, change something." : issues.length ? (issues.length === 1 ? "Caught." : `Caught ${issues.length} things.`) : "It didn’t object. If your version is wrong now, you fooled it.";
    if (call.textContent !== words) call.textContent = words;
    list.replaceChildren(...issues.map((x) => h("li", {}, h("b", {}, x.title + ". "), x.text)));
  }
  area.addEventListener("input", show);
  new ResizeObserver(show).observe($(".pad"));
  set(p.right);
}

export async function setUpLimits() {
  try {
    const r = await (await fetch("results.json")).json(), board = $(".board");
    $("#score-line").textContent = `We tried ${r.notes} new notes after the rules were finished, with ${r.planted} planted mistakes, one at a time. TLDRx caught ${r.caught}. The word score gave a typical wrong summary ${r.middle_word_score} out of 100.`;
    board.append(...Array.from({ length: r.planted }, (_, i) => h("i", { class: i < r.caught ? null : "miss" })));
    board.setAttribute("aria-label", `${r.caught} of ${r.planted} planted mistakes caught`);
    $("#missed").append(...r.missed.map((m) => h("li", {}, `“${m.was}” became `, h("s", {}, `“${m.became}”`))));
    $("#alarm-line").textContent = `It also questions summaries that are right: ${r.wrongly_questioned} of ${r.correct_summaries} in the same test.`;
  } catch (error) { console.error(error); }
}
