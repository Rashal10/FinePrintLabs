import { start, ask, readFile, UserError } from "./engine.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// Builds elements from plain text only, so nothing in a pasted document can run as code.
function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "class") node.className = value;
    else if (key in node && typeof value !== "string") node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat(9).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

const examples = fetch("examples.json").then((r) => r.json());
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const chars = (text) => Array.from(text); // Python counts characters; JavaScript counts some emoji as two

const KINDS = {
  date: "Date", duration: "Period", time: "Time", money: "Amount", percent: "Percentage", reference: "Reference",
  contact: "Contact", number: "Number", obligation: "Rule", party: "Who", condition: "Condition",
};

// --- pages ---------------------------------------------------------------------------------

const pages = $$("main > section");

function showPage(focus) {
  const page = pages.find((p) => "#" + p.id === location.hash) ?? pages[0];
  window.speechSynthesis?.cancel();
  pages.forEach((p) => { p.hidden = p !== page; });
  $$("nav a").forEach((a) => {
    if (a.hash === "#" + page.id) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  document.title = $("h1", page).textContent + " – FactLock";
  if (page.id === "accuracy") showAccuracy();
  else warmUp();
  if (focus) { scrollTo({ top: 0, behavior: "instant" }); $("h1", page).focus({ preventScroll: true }); }
}

let warming = false;
async function warmUp() {
  if (warming) return;
  warming = true;
  const status = $("#engine");
  status.textContent = "Loading the checker. The first visit downloads about 12 MB. You can paste your text meanwhile.";
  try {
    await start();
    status.textContent = "";
  } catch (error) {
    console.error(error);
    status.textContent = "The checker did not load. Check your connection and reload the page.";
    warming = false;
  }
}

// --- text boxes ----------------------------------------------------------------------------

function buildField(box) {
  const { field, label } = box.dataset;
  const id = `${box.closest("section").id}-${field}`;
  const note = h("p", { class: "field-note", role: "status", id: id + "-note" });
  const area = h("textarea", { id, name: field, rows: "11", spellcheck: "false", "aria-describedby": id + "-note" });
  const picker = h("input", { type: "file", accept: ".pdf,.txt,.md,application/pdf,text/plain", hidden: true });
  const load = async (file) => {
    if (!file) return;
    note.textContent = `Reading ${file.name}…`;
    try {
      area.value = await readFile(file);
      area.dispatchEvent(new Event("input", { bubbles: true }));
      note.textContent = `Loaded ${file.name}. Check that the text looks right.`;
    } catch (error) {
      if (!(error instanceof UserError)) console.error(error);
      note.textContent = error instanceof UserError ? error.message : "This file could not be read. Try pasting the text.";
    }
  };
  picker.addEventListener("change", () => { load(picker.files[0]); picker.value = ""; });
  area.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); area.classList.add("over"); } });
  area.addEventListener("dragleave", () => area.classList.remove("over"));
  area.addEventListener("drop", (e) => {
    area.classList.remove("over");
    if (e.dataTransfer.files.length) { e.preventDefault(); load(e.dataTransfer.files[0]); }
  });
  area.addEventListener("input", () => { note.textContent = ""; });
  box.append(
    h("div", { class: "field-top" }, h("label", { for: id }, label),
      h("button", { type: "button", class: "link", "aria-label": `Open a PDF or text file for: ${label}`, onclick: () => picker.click() }, "Open a PDF or text file")),
    area, picker, note);
}

function setUpTool(id, action, render) {
  const section = $("#" + id), form = $("form", section), result = $(".result", section), button = $("button.primary", form);
  const areas = $$("textarea", form);
  const read = () => Object.fromEntries(areas.map((a) => [a.name, a.value]));
  const reset = () => { window.speechSynthesis?.cancel(); result.replaceChildren(); };
  let asked = 0;
  form.addEventListener("input", () => { asked++; reset(); }); // an old answer must not sit next to new text
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const empty = areas.find((a) => !a.value.trim());
    if (empty) {
      $(`#${empty.id}-note`).textContent = "Paste some text here first.";
      empty.focus();
      return;
    }
    const mine = ++asked;
    await working(button, result, async () => {
      const values = read();
      const answer = await ask(action, values);
      if (mine === asked) show(result, render(answer, values));
    });
  });
  $("[data-example]", form).addEventListener("click", async () => {
    const example = (await examples)[id];
    areas.forEach((a) => { a.value = example[a.name]; });
    form.requestSubmit();
  });
  $("[data-clear]", form).addEventListener("click", () => {
    asked++;
    areas.forEach((a) => { a.value = ""; $(`#${a.id}-note`).textContent = ""; });
    reset();
    areas[0].focus();
  });
}

async function working(button, result, job) {
  if (button.disabled) return;
  const label = button.textContent;
  button.disabled = true;
  button.textContent = "Working…";
  try {
    await job();
  } catch (error) {
    if (!(error instanceof UserError)) console.error(error);
    result.replaceChildren(h("p", { class: "notice bad", role: "alert" },
      error instanceof UserError ? error.message : "Something went wrong and nothing was checked. Reload the page and try again."));
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

function show(result, nodes) {
  result.replaceChildren(...nodes.filter(Boolean));
  const heading = $("h2", result);
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  result.scrollIntoView({ block: "start" });
}

const verdict = (tone, title, ...body) => h("div", { class: "verdict " + tone }, h("h2", {}, title), body.map((b) => (typeof b === "string" ? h("p", {}, b) : b)));

// The sentence or line around a span, with the span in bold.
function quote(who, text, span) {
  const all = chars(text);
  let from = span.start, to = span.end;
  const stop = (i) => all[i] === "\n" || (/[.!?]/.test(all[i]) && /\s/.test(all[i + 1] ?? " "));
  while (from > 0 && !stop(from - 1) && span.start - from < 160) from--;
  if (!/[.!?\n]/.test(all[to - 1] ?? "")) while (to < all.length && !stop(to) && to - span.end < 160) to++;
  if (all[to] && all[to] !== "\n" && stop(to)) to++;
  const before = all.slice(from, span.start).join("").trimStart(), after = all.slice(span.end, to).join("").trimEnd();
  return h("span", { class: "quote" }, who && h("span", { class: "who" }, who), before, before || after ? h("b", {}, span.text) : span.text, after);
}

// --- check a summary -----------------------------------------------------------------------

function toneOf(f) {
  if (f.alarm) return f.experimental ? "warn" : "bad";
  return f.status === "kept" ? "kept" : "unsure";
}

function marked(text, findings, side, select) {
  const all = chars(text), spans = findings.map((f, id) => ({ id, tone: toneOf(f), value: !f.experimental, ...f[side] })).filter((s) => s.end > s.start);
  const cuts = [...new Set([0, all.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((a, b) => a - b);
  const rank = ["kept", "unsure", "warn", "bad"];
  const sheet = h("div", { class: "sheet", tabindex: "0", role: "region", "aria-label": side === "source" ? "The original, with matches marked" : "The rewrite, with matches marked" });
  for (let i = 0; i + 1 < cuts.length; i++) {
    const piece = all.slice(cuts[i], cuts[i + 1]).join("");
    const over = spans.filter((s) => s.start <= cuts[i] && s.end >= cuts[i + 1]);
    if (!over.length) { sheet.append(piece); continue; }
    // Whole matching sentences are left unmarked; only the facts inside them are.
    const shown = over.filter((s) => s.value || s.tone !== "kept");
    const tone = shown.map((s) => s.tone).sort((a, b) => rank.indexOf(b) - rank.indexOf(a))[0] ?? "";
    const smallest = [...over].sort((a, b) => a.end - a.start - (b.end - b.start))[0];
    sheet.append(h("mark", { class: tone, "data-ids": over.map((s) => ` ${s.id} `).join(""), onclick: () => select(smallest.id) }, piece));
  }
  return sheet;
}

function renderCheck(report, { source, rewrite }) {
  const { findings } = report;
  const root = h("div");
  const select = (id, fromList) => {
    $$("[data-finding]", root).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.finding === String(id))));
    $$("mark", root).forEach((m) => m.classList.toggle("on", m.dataset.ids.includes(` ${id} `)));
    $$(".pair .sheet", root).forEach((sheet) => {
      const mark = $("mark.on", sheet);
      if (mark) sheet.scrollTop = mark.offsetTop - sheet.offsetTop - sheet.clientHeight / 3;
    });
    if (!fromList) {
      const item = $(`[data-finding="${id}"]`, root);
      item.closest("details")?.setAttribute("open", "");
      item.scrollIntoView({ block: "nearest" });
    }
  };
  const card = (f, id) => h("li", {}, h("button", { type: "button", class: "item", "aria-pressed": "false", "data-finding": String(id), onclick: () => select(id, true) },
    h("span", { class: "tag " + { bad: "bad", warn: "warn", kept: "ok", unsure: "" }[toneOf(f)] }, KINDS[f.kind] ?? f.kind), h("strong", {}, f.message),
    f.source && quote("Original:", source, f.source), f.rewrite && quote("Rewrite:", rewrite, f.rewrite)));
  const group = (title, note, test, folded) => {
    const items = findings.map((f, id) => test(f) && card(f, id)).filter(Boolean);
    if (!items.length) return null;
    const list = h("ul", { class: "list" }, items);
    if (folded) return h("details", {}, h("summary", {}, `${title} (${items.length})`), note && h("p", { class: "small" }, note), list);
    return [h("h2", {}, `${title} (${items.length})`), note && h("p", { class: "small" }, note), list];
  };

  const problems = findings.filter((f) => f.alarm && !f.experimental), doubts = findings.filter((f) => f.alarm && f.experimental);
  const unsure = findings.filter((f) => !f.alarm && f.status !== "kept");
  const also = [doubts.length && plural(doubts.length, "rule") + " to check yourself", unsure.length && plural(unsure.length, "thing") + " we could not verify"].filter(Boolean).join(" and ");
  const head = {
    problems: () => verdict("bad", `${plural(problems.length, "fact does", "facts do")} not match`, also ? `There ${doubts.length + unsure.length === 1 ? "is" : "are"} also ${also}.` : "Everything else we could check matches."),
    warnings: () => verdict("warn", "The rules may have changed", `Amounts and dates match, but there ${doubts.length + unsure.length === 1 ? "is" : "are"} ${also}.`),
    review: () => verdict("", "Some parts could not be verified", `We found no wrong fact, but there ${unsure.length === 1 ? "is" : "are"} ${also}.`),
    clear: () => verdict("ok", "No difference found", "Every fact we recognized matches. That is not proof that the rewrite is right: this checker misses things, above all a changed “not” or an “at least” that became “at most”."),
    empty: () => verdict("", "Nothing to check", "We found no amounts, dates or rules in these texts."),
  }[report.verdict]();
  if (problems.length || doubts.length) {
    head.append(h("div", { class: "actions" }, copyButton("Copy a correction request for the AI", () => correctionRequest([...problems, ...doubts], source, rewrite))));
  }
  root.append(head, h("div", { class: "pair" },
    h("div", { class: "field" }, h("h2", {}, "Original"), marked(source, findings, "source", select)),
    h("div", { class: "field" }, h("h2", {}, "Rewrite"), marked(rewrite, findings, "rewrite", select))));
  root.append(...[
    group("Does not match", "Select one to see it in both texts.", (f) => f.alarm && !f.experimental),
    group("Check these yourself", "Experimental. In our tests these checks on “must”, “may” and “not” were often wrong, in both directions.", (f) => f.alarm && f.experimental),
    group("Not verified", "We could not match these. They may be fine.", (f) => !f.alarm && f.status !== "kept"),
    group("Matches", null, (f) => f.status === "kept", true),
  ].flat().filter(Boolean));
  return [root];
}

function correctionRequest(findings, source, rewrite) {
  const lines = findings.map((f, i) => [`${i + 1}. ${f.message}`,
    f.source && "   Original: " + quote("", source, f.source).textContent.trim(),
    f.rewrite && "   Your text: " + quote("", rewrite, f.rewrite).textContent.trim()].filter(Boolean).join("\n"));
  return `Your rewrite may not match the original on these points. Check each one against the original, correct what is wrong, and change nothing else.\n\n${lines.join("\n\n")}\n`;
}

function copyButton(label, text) {
  const button = h("button", { type: "button", onclick: async () => {
    try {
      await navigator.clipboard.writeText(text());
      button.textContent = "Copied";
    } catch {
      button.textContent = "Your browser blocked copying";
    }
    setTimeout(() => { button.textContent = label; }, 2500);
  } }, label);
  return button;
}

// --- what must I do ------------------------------------------------------------------------

const longDate = (iso) => new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));
const isoDate = (year, month, day) => {
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = new Date(iso + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
};

function deadlineCard(item, index, changed) {
  const out = h("output"), li = h("li", { class: "item deadline" });
  const entry = { date: null, item };
  const finish = (iso, weekend) => {
    entry.date = iso;
    out.textContent = !iso ? "" : `${item.type === "countdown" && item.direction === "before" ? "On or before" : "By"} ${longDate(iso)}.${weekend ? " That is a weekend, so ask whether the deadline moves." : ""}`;
    changed();
  };
  const weekend = (iso) => [0, 6].includes(new Date(iso + "T00:00:00Z").getUTCDay());
  let control = null, id = `deadline-${index}`;
  if (item.type === "date") {
    if (item.year) finish(isoDate(item.year, item.month, item.day), weekend(isoDate(item.year, item.month, item.day) ?? "2000-01-03"));
    else {
      control = h("div", {}, h("label", { for: id }, "Which year?"), h("input", { id, type: "number", min: "2000", max: "2100", inputmode: "numeric", oninput: (e) => {
        const iso = /^\d{4}$/.test(e.target.value) ? isoDate(e.target.value, item.month, item.day) : null;
        finish(iso, iso && weekend(iso));
      } }));
    }
  } else if (item.unit === "hour") {
    control = h("p", { class: "small" }, `This is counted in hours (${item.count}), so work it out from the exact time.`);
  } else {
    const label = item.event ? `Date of: ${item.event}` : "Which day does it count from?";
    control = h("div", {}, h("label", { for: id }, label), h("input", { id, type: "date", min: "1950-01-01", max: "2100-12-31", oninput: async (e) => {
      const value = e.target.value;
      if (!value) return finish(null);
      const due = await ask("due", { event: value, count: item.count, unit: item.unit, direction: item.direction });
      if (e.target.value === value) finish(due.date, due.weekend);
    } }));
  }
  li.append(h("div", {}, quote("", item.text, item.fact)), control ?? "", out);
  return { li, entry };
}

function renderRead([card, traps], { text }) {
  const entries = [];
  const save = h("button", { type: "button", onclick: async () => {
    const events = entries.filter((e) => e.date).map(({ date, item }) => ({
      date, title: "Deadline: " + (item.quote.text.length > 70 ? item.quote.text.slice(0, 67) + "…" : item.quote.text), notes: item.quote.text }));
    const { ics } = await ask("calendar", { events });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    h("a", { href: url, download: "deadlines.ics" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } });
  const refresh = () => {
    const n = entries.filter((e) => e.date).length;
    save.hidden = !n;
    save.textContent = `Add ${plural(n, "date")} to my calendar`;
  };
  const deadlines = card.deadlines.map((item, i) => {
    const { li, entry } = deadlineCard({ ...item, text }, i, refresh);
    entries.push(entry);
    return li;
  });
  refresh();
  const quotes = (title, items) => (items.length ? [h("h2", {}, title), h("ul", { class: "list" }, items.map((i) => h("li", { class: "item" }, h("span", { class: "quote" }, i.quote.text))))] : []);
  const total = card.must.length + card.must_not.length + deadlines.length + traps.length + card.may.length + card.consequences.length;
  if (!total) return [verdict("", "Nothing found", "We found no duties, deadlines or risky wording. Read the document yourself to be sure.")];

  const said = () => [
    ["Deadlines.", card.deadlines.map((d) => d.quote.text)], ["You must.", card.must.map((i) => i.quote.text)], ["Not allowed.", card.must_not.map((i) => i.quote.text)],
    ["If you don't.", card.consequences.map((i) => i.quote.text)], ["Watch out for.", traps.map((t) => `${t.title}. ${t.quote.text}`)],
  ].filter(([, list]) => list.length).flat(2);
  return [
    verdict("", `${plural(deadlines.length, "deadline")}, ${plural(card.must.length + card.must_not.length, "rule")}, ${plural(traps.length, "warning")}`,
      "These are quotes from your document, not a rewrite. The list can miss things, so read the document too.",
      h("div", { class: "actions" }, readAloud(said), h("button", { type: "button", onclick: () => print() }, "Print this"))),
    ...(deadlines.length ? [h("h2", {}, "Deadlines"), h("ul", { class: "list" }, deadlines),
      h("p", { class: "small" }, "We count from the day after the date you enter, and we don't know about public holidays. Your document or local law may count differently."), save] : []),
    ...quotes("Required", card.must), ...quotes("Not allowed", card.must_not), ...quotes("If something goes wrong", card.consequences),
    ...(traps.length ? [h("h2", {}, "Watch out for"), h("ul", { class: "list" }, traps.map((t) => h("li", { class: "item" },
      h("span", { class: "tag warn" }, t.title), t.why, quote("", text, t.hit))))] : []),
    ...quotes("Allowed", card.may),
  ];
}

// Some browsers send text to a server to speak it. Only voices on the device are used.
const localVoice = () => {
  const voices = (window.speechSynthesis?.getVoices() ?? []).filter((v) => v.localService && v.lang.startsWith("en"));
  return voices.find((v) => v.default) ?? voices[0];
};
window.speechSynthesis?.getVoices(); // browsers load the list in the background

function readAloud(lines) {
  if (!window.speechSynthesis) return null;
  const button = h("button", { type: "button", onclick: () => {
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
    const voice = localVoice();
    if (!voice) { button.textContent = "No voice installed on this device"; return; }
    const parts = lines().map((line) => Object.assign(new SpeechSynthesisUtterance(line), { voice, lang: voice.lang }));
    const done = () => { button.textContent = "Read aloud"; };
    parts.at(-1).onend = done;
    parts.forEach((p) => { p.onerror = done; speechSynthesis.speak(p); });
    button.textContent = "Stop reading";
  } }, "Read aloud");
  return button;
}

// --- what changed --------------------------------------------------------------------------

function renderVersions(changes) {
  if (!changes.length) return [verdict("ok", "No differences found", "The sentences are the same, apart from spacing and order.")];
  const name = { changed: ["Changed", "warn"], added: ["New", "ok"], removed: ["Removed", "bad"] };
  const card = (c) => h("li", { class: "item" }, h("span", { class: "tag " + name[c.type][1] }, name[c.type][0]), h("strong", {}, c.details.join(" ")),
    c.old && h("span", { class: "quote" }, h("span", { class: "who" }, "Old:"), c.type === "removed" ? h("span", { class: "old" }, c.old.text) : c.old.text),
    c.new && h("span", { class: "quote" }, h("span", { class: "who" }, "New:"), c.new.text));
  const main = changes.filter((c) => c.matters), rest = changes.filter((c) => !c.matters);
  return [
    verdict(main.length ? "warn" : "", main.length ? `${plural(main.length, "change")} to amounts, dates or rules` : "No amount, date or rule seems to have changed",
      rest.length ? `${plural(rest.length, "other sentence is", "other sentences are")} different too. Read ${rest.length === 1 ? "it" : "them"} as well: removed promises often have no number in them.` : "Every other sentence is the same."),
    ...(main.length ? [h("h2", {}, "Amounts, dates and rules"), h("ul", { class: "list" }, main.map(card))] : []),
    ...(rest.length ? [h("h2", {}, "Other differences"), h("ul", { class: "list" }, rest.map(card))] : []),
  ];
}

// --- game ----------------------------------------------------------------------------------

async function setUpGame() {
  const passages = (await examples).game, section = $("#game"), form = $("form", section), result = $(".result", section);
  const pick = $("#game-pick"), box = $("#game-text"), score = { caught: 0, unsure: 0, missed: 0 };
  pick.append(...passages.map((p, i) => h("option", { value: String(i) }, p.title)));
  const now = () => passages[pick.value];
  const reset = () => { $("#game-source").textContent = now().source; box.value = now().rewrite; result.replaceChildren(); };
  let planted = null, last = "";
  const judge = async () => {
    const text = box.value;
    if (text.trim() === now().rewrite.trim()) {
      result.replaceChildren(h("p", { class: "notice", role: "alert" }, "This rewrite is still correct. Change an amount, a date or a rule first."));
      return;
    }
    const report = await ask("check", { source: now().source, rewrite: text });
    const alarms = report.findings.filter((f) => f.alarm && !f.experimental), doubts = report.findings.filter((f) => !(f.alarm && !f.experimental) && f.status !== "kept");
    const outcome = alarms.length ? "caught" : doubts.length ? "unsure" : "missed";
    if (text !== last) score[outcome]++;
    last = text;
    $("#game-score").textContent = `Caught ${score.caught}, unsure ${score.unsure}, noticed nothing ${score.missed}`;
    const what = planted?.text === text ? h("p", {}, planted.before ? `We changed “${planted.before}” to “${planted.after}”.` : `We added: “${planted.after}”`) : null;
    const seen = (list) => h("ul", {}, list.slice(0, 5).map((f) => h("li", {}, f.message)));
    show(result, [{
      caught: () => verdict("ok", "Caught", what, seen(alarms)),
      unsure: () => verdict("warn", "Not fooled, but not sure", what, "It would ask the reader to check this part themselves.", seen(doubts)),
      missed: () => verdict("bad", planted?.text === text ? "It missed this one" : "It noticed nothing", what, planted?.text === text ? "This is a real miss." : "If your edit changes what someone must do, pay or when, you fooled it. If it still means the same thing, the checker was right.",
        h("div", { class: "actions" }, copyButton("Copy it as a test case", () => JSON.stringify({ source: now().source, rewrite: text })),
          h("a", { href: "https://github.com/Rashal10/LanguageSystemsLab/issues", rel: "noopener" }, "Report it on GitHub"))),
    }[outcome]()]);
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); working($("button.primary", form), result, judge); });
  box.addEventListener("input", () => result.replaceChildren());
  pick.addEventListener("change", reset);
  $("#game-reset").addEventListener("click", reset);
  $("#game-plant").addEventListener("click", (e) => working(e.target, result, async () => {
    const options = await ask("plant", now());
    planted = options[Math.floor(Math.random() * options.length)];
    box.value = planted.text;
    await judge();
  }));
  reset();
}

// --- accuracy ------------------------------------------------------------------------------

const ERRORS = {
  period_changed: "A period changed (30 days to 60 days)", unit_changed: "A unit changed (days to weeks)", date_shifted: "A date moved",
  amount_times_10: "An amount ten times too big", amount_nudged: "An amount slightly off", percent_changed: "A percentage changed", values_swapped: "Two values swapped",
  invented_fact: "An invented fee", limit_flipped: "“At least” and “at most” flipped", negation_added: "A “not” added", negation_dropped: "A “not” removed",
  must_became_may: "“Must” became “may”", exception_dropped: "An exception left out", parties_swapped: "“You” and “we” swapped",
};
const VALUES = ["period_changed", "unit_changed", "date_shifted", "amount_times_10", "amount_nudged", "percent_changed"];

let accuracyShown = false;
async function showAccuracy() {
  if (accuracyShown) return;
  accuracyShown = true;
  const result = $("#accuracy .result");
  let rounds;
  try {
    ({ rounds } = await (await fetch("accuracy.json")).json());
  } catch (error) {
    console.error(error);
    accuracyShown = false;
    result.replaceChildren(h("p", { class: "notice bad", role: "alert" }, "The results did not load. Reload the page."));
    return;
  }
  const sum = (round, kinds) => kinds.reduce((t, k) => ({ caught: t.caught + (round.by_kind[k]?.caught ?? 0), total: t.total + (round.by_kind[k]?.total ?? 0) }), { caught: 0, total: 0 });
  const cell = ({ caught, total }) => {
    if (!total) return h("td", {}, "Not tested");
    const fill = h("i", { class: caught / total < 0.95 ? "low" : "" });
    fill.style.width = (100 * caught) / total + "%";
    return h("td", {}, `${caught} of ${total}`, h("span", { class: "bar", "aria-hidden": "true" }, fill));
  };
  const row = (label, cells) => h("tr", {}, h("th", { scope: "row" }, label), cells);
  const head = (...names) => h("thead", {}, h("tr", {}, names.map((n) => h("th", { scope: "col" }, n))));
  const rate = (n, total) => h("td", {}, `${n} of ${total} (${((100 * n) / total).toFixed(1)}%)`);
  const all = Object.keys(ERRORS);
  const cols = rounds.map((_, i) => `Test ${i + 1}`);
  result.replaceChildren(
    h("h2", {}, "Did it pass?"),
    h("p", { class: "small" }, "Our bar was at least 95% of errors caught and false alarms on at most 10% of good rewrites."),
    h("div", { class: "scroll" }, h("table", {}, head("Check", "Result", ...cols), h("tbody", {},
      row("Changed amounts, dates, periods and percentages", [h("td", {}, "Passed"), ...rounds.map((r) => cell(sum(r, VALUES)))]),
      row("Good rewrites with a false alarm on a value", [h("td", {}, "Passed"), ...rounds.map((r) => rate(r.false_alarms_values, r.pairs))]),
      row("“At least” and “at most” flipped", [h("td", {}, "Failed: about half are missed"), ...rounds.map((r) => cell(sum(r, ["limit_flipped"])))]),
      row("A wrong “not”", [h("td", {}, "Failed: labelled experimental"), ...rounds.map((r) => cell(sum(r, ["negation_added", "negation_dropped"])))]),
      row("Good rewrites with any false alarm", [h("td", {}, "Failed: labelled experimental"), ...rounds.map((r) => rate(r.false_alarms, r.pairs))]),
      row("All planted errors", [h("td", {}, "Below the bar"), ...rounds.map((r) => cell(sum(r, all)))])))),
    h("h2", {}, "Every kind of error"),
    h("div", { class: "scroll" }, h("table", {}, head("Planted error", ...cols), h("tbody", {}, all.map((k) => row(ERRORS[k], rounds.map((r) => cell(sum(r, [k])))))))),
    h("h2", {}, "Read these numbers with care"),
    h("ul", {}, [
      "The texts are US federal regulations picked at random. Your letter may be harder.",
      "The rules were frozen before each test, and each test was scored once. A few small fixes were made after test 2, so today's version differs slightly from the one tested.",
      "An AI wrote both the rules and the rewrites. No person has checked the pairs yet.",
      "Very few amounts were tested: six in total, all in test 2.",
    ].map((t) => h("li", {}, t))),
    h("h2", {}, "Every error it missed"),
    h("p", { class: "small" }, "Some of these were marked “not verified”. None were reported as a mistake."),
    ...rounds.map((r, i) => h("details", {}, h("summary", {}, `Test ${i + 1}: ${plural(r.misses.length, "miss", "misses")}`), h("ul", { class: "list" }, r.misses.map((m) =>
      h("li", { class: "item" }, h("span", { class: "tag" }, ERRORS[m.kind] ?? m.kind), h("strong", {}, `“${m.before}” became “${m.after}”`), h("span", { class: "quote" }, h("span", { class: "who" }, "Correct rewrite:"), m.rewrite)))))),
  );
}

// --- start ---------------------------------------------------------------------------------

$$("[data-field]").forEach(buildField);
setUpTool("check", "check", renderCheck);
setUpTool("read", "read", renderRead);
setUpTool("versions", "versions", renderVersions);
setUpGame();
addEventListener("hashchange", () => { if (pages.some((p) => "#" + p.id === location.hash) || !location.hash) showPage(true); });
showPage(false);
