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

const examples = () => fetch("examples.json").then((r) => r.json());
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const chars = (text) => Array.from(text); // Python counts characters; JavaScript counts some emoji as two
const page = document.body.dataset.page;
const say = (error, fallback) => {
  if (error instanceof UserError) return error.message;
  console.error(error);
  return fallback;
};

// --- shared pieces --------------------------------------------------------------------------

$("#menu").addEventListener("click", (e) => e.currentTarget.setAttribute("aria-expanded", String(e.currentTarget.getAttribute("aria-expanded") !== "true")));

// Shows text with marked parts. A span is { start, end, tone, id }; where spans overlap, the strongest tone wins.
const TONES = ["duty", "kept", "unsure", "warn", "when", "catch", "bad"];
function paint(text, spans, onpick) {
  const all = chars(text);
  const cuts = [...new Set([0, all.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((a, b) => a - b);
  const paper = h("div", { class: "paper", tabindex: "0", role: "region" });
  for (let i = 0; i + 1 < cuts.length; i++) {
    const piece = all.slice(cuts[i], cuts[i + 1]).join("");
    const over = spans.filter((s) => s.start <= cuts[i] && s.end >= cuts[i + 1]);
    if (!over.length) { paper.append(piece); continue; }
    const tones = over.map((s) => s.tone).filter(Boolean).sort((a, b) => TONES.indexOf(b) - TONES.indexOf(a));
    const smallest = [...over].sort((a, b) => a.end - a.start - (b.end - b.start))[0];
    paper.append(h("mark", { class: tones[0] ?? "", "data-ids": over.map((s) => ` ${s.id} `).join(""), onclick: () => onpick(smallest.id) }, piece));
  }
  return paper;
}

function point(root, id) {
  let first;
  $$(".paper mark", root).forEach((m) => {
    const on = m.dataset.ids.includes(` ${id} `);
    m.classList.toggle("on", on);
    if (on) first ??= m;
  });
  $$(".paper", root).forEach((paper) => {
    const mark = $("mark.on", paper);
    if (mark && paper.scrollHeight > paper.clientHeight + 1) paper.scrollTop += mark.getBoundingClientRect().top - paper.getBoundingClientRect().top - paper.clientHeight / 3;
  });
  return first;
}

const inView = (node) => { const r = node.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; };
const bring = (node) => { if (node && !inView(node)) node.scrollIntoView({ block: "center" }); };

// The sentence or line around a span, with the span marked.
function quoted(text, span, tone) {
  const all = chars(text);
  let from = span.start, to = span.end;
  const stop = (i) => all[i] === "\n" || (/[.!?]/.test(all[i]) && /\s/.test(all[i + 1] ?? " "));
  while (from > 0 && !stop(from - 1) && span.start - from < 160) from--;
  if (!/[.!?\n]/.test(all[to - 1] ?? "")) while (to < all.length && !stop(to) && to - span.end < 160) to++;
  if (all[to] && all[to] !== "\n" && stop(to)) to++;
  const before = all.slice(from, span.start).join("").trimStart(), after = all.slice(span.end, to).join("").trimEnd();
  return [before, before || after ? h("mark", { class: tone }, span.text) : span.text, after];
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

const verdict = (tone, title, ...body) => h("div", { class: "verdict " + tone }, h("h2", { tabindex: "-1" }, title), body.map((b) => (typeof b === "string" ? h("p", {}, b) : b)));

function reveal(root) {
  const heading = $("h1, h2", root);
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

// --- read a document ------------------------------------------------------------------------

const utc = (iso) => new Date(iso + "T00:00:00Z");
const show = (iso, options) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(utc(iso));
const isoDate = (year, month, day) => {
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return !Number.isNaN(utc(iso).getTime()) && utc(iso).toISOString().startsWith(iso) ? iso : null;
};
const today = () => { const d = new Date(); return isoDate(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
function away(iso) {
  const days = Math.round((utc(iso) - utc(today())) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return days > 0 ? `in ${days} days` : `${plural(-days, "day")} ago`;
}

function deadline(item, text, id, pick, changed) {
  const leaf = h("div", { class: "leaf blank", "aria-hidden": "true" }), due = h("p", { class: "due", role: "status" });
  const entry = { date: null, item };
  const set = (iso) => {
    entry.date = iso;
    leaf.className = iso ? "leaf" : "leaf blank";
    leaf.replaceChildren(...(iso ? [h("span", {}, show(iso, { month: "short" })), h("b", {}, show(iso, { day: "numeric" })), h("span", {}, show(iso, { year: "numeric" }))] : [h("b", {}, "?")]));
    const weekend = iso && [0, 6].includes(utc(iso).getUTCDay());
    due.textContent = iso ? `${show(iso, { dateStyle: "full" })}, ${away(iso)}.${weekend ? " It's a weekend, so ask if the deadline moves." : ""}` : "";
    due.classList.toggle("late", Boolean(iso) && iso < today());
    due.hidden = !iso;
    changed();
  };
  let ask1 = null;
  if (item.type === "date" && !item.year) {
    ask1 = h("label", { class: "ask" }, "Which year?", h("input", { type: "number", min: "2000", max: "2100", inputmode: "numeric", oninput: (e) => set(/^\d{4}$/.test(e.target.value) ? isoDate(e.target.value, item.month, item.day) : null) }));
  } else if (item.type === "countdown" && item.unit === "hour") {
    ask1 = h("p", { class: "small" }, `Counted in hours (${item.count}), so work it out from the exact time.`);
  } else if (item.type === "countdown") {
    ask1 = h("label", { class: "ask" }, `${item.direction === "before" ? "Counts back from" : "Counts from"}: ${item.event ?? "which day?"}`, h("input", { type: "date", min: "1950-01-01", max: "2100-12-31", onchange: async (e) => {
      const value = e.target.value;
      if (!value) return set(null);
      const answer = await ask("due", { event: value, count: item.count, unit: item.unit, direction: item.direction });
      if (e.target.value === value) set(answer.date);
    } }));
  }
  const li = h("li", { "data-item": id }, leaf, h("div", { class: "body" }, h("button", { type: "button", class: "quote", onclick: () => pick(id) }, quoted(text, item.fact, "when")), ask1, due));
  return { li, entry, begin: () => set(item.type === "date" && item.year ? isoDate(item.year, item.month, item.day) : null) };
}

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function readView(name, text, [card, traps], again) {
  const root = h("div"), entries = [], spans = [];
  let next = 0;
  const pick = (id) => bring(point(root, id));
  const back = (id) => { point(root, id); const li = $(`[data-item="${id}"]`, root); bring(li); $("button.quote", li)?.focus({ preventScroll: true }); };
  const add = (span, tone) => { spans.push({ ...span, tone, id: next }); return next++; };

  const calendar = h("button", { type: "button", class: "primary", onclick: async () => {
    const events = entries.filter((e) => e.date).map(({ date, item }) => ({
      date, title: "Deadline: " + (item.quote.text.length > 70 ? item.quote.text.slice(0, 67) + "…" : item.quote.text), notes: item.quote.text }));
    download("deadlines.ics", "text/calendar", (await ask("calendar", { events })).ics);
  } });
  const changed = () => {
    const n = entries.filter((e) => e.date).length;
    calendar.hidden = !n;
    calendar.textContent = `Add ${plural(n, "deadline")} to my calendar`;
  };
  const when = card.deadlines.map((item) => {
    const made = deadline(item, text, add(item.fact, "when"), pick, changed);
    entries.push(made.entry);
    made.begin();
    return made.li;
  });
  changed();

  const timed = new Set(card.deadlines.map((d) => d.quote.start)); // each sentence is listed once
  const line = (item, sign, tone, body) => {
    const id = add(item.quote, tone);
    return h("li", { "data-item": id }, sign, h("div", { class: "body" }, body, h("button", { type: "button", class: "quote", onclick: () => pick(id) }, item.quote.text)));
  };
  const sign = (kind, mark) => h("span", { class: "sign " + kind, "aria-hidden": "true" }, mark);
  const must = card.must.filter((i) => !timed.has(i.quote.start)).map((i) => line(i, h("input", { type: "checkbox", "aria-label": "Done: " + i.quote.text }), "duty"));
  const not = card.must_not.map((i) => line(i, sign("no", "×"), "duty"));
  const grouped = Object.values(traps.reduce((all, t) => { (all[t.title] ??= { ...t, found: [] }).found.push(t); return all; }, {}));
  const watch = grouped.map((t) => {
    const ids = t.found.map((f) => add(f.hit, "catch"));
    return h("li", { "data-item": ids[0] }, sign("catch", "!"), h("div", { class: "body" }, h("div", {}, h("h3", {}, t.title), h("p", { class: "small" }, t.why)),
      t.found.map((f, i) => h("button", { type: "button", class: "quote", "data-item": ids[i], onclick: () => pick(ids[i]) }, quoted(text, f.hit, "catch")))));
  });
  const warned = new Set(traps.map((t) => t.quote.start));
  const others = (items) => items.filter((i) => !timed.has(i.quote.start) && !warned.has(i.quote.start)).map((i) => line(i, sign("", "–"), ""));
  const fails = others(card.consequences), may = others(card.may);

  const section = (title, items, ...extra) => items.length > 0 && h("section", {}, h("h2", {}, title), h("ul", { class: "items" }, items), extra);
  const found = [
    section("Deadlines", when, h("p", { class: "small" }, "Counted from the day after the date you enter. Public holidays are not included, and local law may count differently.")),
    section("Watch out for", watch), section("What you have to do", must), section("What you must not do", not), section("If something goes wrong", fails), section("What is allowed", may),
  ].filter(Boolean);
  const counts = [when.length && plural(when.length, "deadline"), watch.length && plural(watch.length, "clause") + " to watch out for", must.length + not.length && plural(must.length + not.length, "other rule")].filter(Boolean);
  const title = counts.length > 1 ? counts.slice(0, -1).join(", ") + " and " + counts.at(-1) : counts[0] ?? (found.length ? "No deadlines or risky clauses found" : "Nothing found");
  const spoken = () => [
    ["Deadlines.", card.deadlines.map((d) => d.quote.text)], ["Watch out for.", traps.map((t) => `${t.title}. ${t.quote.text}`)],
    ["You have to.", card.must.map((i) => i.quote.text)], ["You must not.", card.must_not.map((i) => i.quote.text)],
  ].filter(([, list]) => list.length).flat(2);

  const paper = paint(text, spans.filter((s) => s.end > s.start), back);
  paper.setAttribute("aria-label", "Your document, with what we found marked");
  root.append(
    h("div", { class: "desk-head band" }, h("p", {}, name), h("h1", {}, title), h("p", {}, "Select any line to see it in the document. The list can miss things, so read the document too."),
      h("div", { class: "row" }, calendar, found.length > 0 && h("button", { type: "button", onclick: () => print() }, "Print the list"), found.length > 0 && readAloud(spoken), h("button", { type: "button", onclick: again }, "Open another document"))),
    h("div", { class: "desk band" }, h("div", { class: "found" }, found.length ? found : h("p", {}, "We found no deadlines, rules or risky wording that we recognize. That doesn't mean there are none.")),
      h("div", { class: "sheet" }, h("h2", {}, "Your document"), paper)));
  return root;
}

// Some browsers send text to a server to speak it. Only voices on the device are used.
const localVoice = () => {
  const voices = (window.speechSynthesis?.getVoices() ?? []).filter((v) => v.localService && v.lang.startsWith("en"));
  return voices.find((v) => v.default) ?? voices[0];
};

function readAloud(lines) {
  if (!window.speechSynthesis) return null;
  const button = h("button", { type: "button", onclick: () => {
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
    const voice = localVoice();
    if (!voice) { button.textContent = "No voice on this device"; return; }
    const parts = lines().map((line) => Object.assign(new SpeechSynthesisUtterance(line), { voice, lang: voice.lang }));
    const done = () => { button.textContent = "Read it aloud"; };
    parts.at(-1).onend = done;
    parts.forEach((p) => { p.onerror = done; speechSynthesis.speak(p); });
    button.textContent = "Stop reading";
  } }, "Read it aloud");
  return button;
}

function setUpHome() {
  window.speechSynthesis?.getVoices(); // browsers load the list in the background
  const home = $("#home"), desk = $("#desk"), note = $("#start-note"), file = $("#file"), dialog = $("#paste"), area = $("#paste-text");
  const goHome = () => { window.speechSynthesis?.cancel(); desk.hidden = true; desk.replaceChildren(); home.hidden = false; scrollTo(0, 0); };
  let busy = false;
  const open = async (name, getText) => {
    if (busy) return;
    busy = true;
    note.textContent = "Opening your document. The first time takes a few seconds.";
    try {
      const text = (await getText()).replace(/\r\n?/g, "\n").trim();
      if (!text) throw new UserError("This document is empty.");
      const answer = await ask("read", { text });
      desk.replaceChildren(readView(name, text, answer, () => history.back()));
      if (!history.state?.open) history.pushState({ open: true }, "");
      home.hidden = true;
      desk.hidden = false;
      scrollTo(0, 0);
      reveal(desk);
      note.textContent = "";
    } catch (error) {
      note.textContent = say(error, "Something went wrong and nothing was read. Reload the page and try again.");
      note.scrollIntoView({ block: "center" });
    } finally {
      busy = false;
    }
  };
  if (history.state?.open) history.replaceState(null, ""); // after a reload the document is gone
  addEventListener("popstate", () => { if (!history.state?.open) goHome(); });
  // Fetch the reader only once someone shows interest, so other visitors don't download 12 MB.
  $(".start").addEventListener("pointerover", () => start().catch(() => {}), { once: true });
  $("#open-file").addEventListener("click", () => { start().catch(() => {}); file.click(); });
  file.addEventListener("change", () => { const [f] = file.files; if (f) open(f.name, () => readFile(f)); file.value = ""; });
  $("#open-paste").addEventListener("click", () => { start().catch(() => {}); $("#paste-note").textContent = ""; dialog.showModal(); area.focus(); });
  $("form", dialog).addEventListener("submit", (e) => {
    if (e.submitter?.value !== "read") return;
    if (area.value.trim()) { const text = area.value; area.value = ""; open("Pasted text", async () => text); return; }
    e.preventDefault();
    $("#paste-note").textContent = "Paste some text first.";
    area.focus();
  });
  $$("[data-sample]").forEach((b) => b.addEventListener("click", async () => {
    const sample = (await examples()).documents[b.dataset.sample];
    open("Sample: " + sample.name, async () => sample.text);
  }));
  const files = (e) => e.dataTransfer?.types.includes("Files");
  addEventListener("dragover", (e) => { if (files(e)) { e.preventDefault(); document.body.classList.add("drop"); } });
  addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("drop"); });
  addEventListener("drop", (e) => {
    document.body.classList.remove("drop");
    if (!files(e)) return;
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f) open(f.name, () => readFile(f));
  });
}

// --- compare and check: two documents -------------------------------------------------------

function buildSlot(box) {
  const { field, label } = box.dataset;
  const note = h("p", { role: "status" });
  const area = h("textarea", { id: field, name: field, spellcheck: "false", placeholder: "Paste the text here, or drop a PDF" });
  const picker = h("input", { type: "file", accept: ".pdf,.txt,.md,application/pdf,text/plain", hidden: true });
  const load = async (file) => {
    if (!file) return;
    note.textContent = `Opening ${file.name}…`;
    try {
      area.value = await readFile(file);
      area.dispatchEvent(new Event("input", { bubbles: true }));
      note.textContent = file.name;
    } catch (error) {
      note.textContent = say(error, "This file could not be read. Try pasting the text.");
    }
  };
  picker.addEventListener("change", () => { load(picker.files[0]); picker.value = ""; });
  box.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); box.classList.add("over"); } });
  box.addEventListener("dragleave", (e) => { if (!box.contains(e.relatedTarget)) box.classList.remove("over"); });
  box.addEventListener("drop", (e) => {
    box.classList.remove("over");
    if (e.dataTransfer.files.length) { e.preventDefault(); load(e.dataTransfer.files[0]); }
  });
  area.addEventListener("input", () => { note.textContent = ""; });
  box.append(h("label", { for: field }, label), area, picker,
    h("div", { class: "slot-foot" }, h("button", { type: "button", "aria-label": `Open a PDF for: ${label}`, onclick: () => picker.click() }, "Open a PDF"), note));
  return { area, note };
}

async function working(button, result, job) {
  if (button.disabled) return;
  const label = button.textContent;
  button.disabled = true;
  button.textContent = "Working…";
  try {
    await job();
  } catch (error) {
    result.replaceChildren(h("div", { class: "verdict bad", role: "alert" }, h("p", {}, say(error, "Something went wrong and nothing was checked. Reload the page and try again."))));
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

function setUpTool(render) {
  const form = $("#tool"), result = $("#result"), button = $(".primary", form), clear = $("[data-clear]", form);
  const slots = $$(".slot", form).map(buildSlot);
  let asked = 0;
  const reset = () => { asked++; result.replaceChildren(); clear.hidden = !slots.some((s) => s.area.value); };
  form.addEventListener("focusin", () => start().catch(() => {}), { once: true });
  form.addEventListener("input", reset); // an old answer must not sit next to new text
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const empty = slots.find((s) => !s.area.value.trim());
    if (empty) { empty.note.textContent = "Add this document first."; empty.area.focus(); return; }
    const mine = ++asked;
    await working(button, result, async () => {
      const values = Object.fromEntries(slots.map((s) => [s.area.name, s.area.value]));
      const answer = await ask(form.dataset.action, values);
      if (mine !== asked) return;
      result.replaceChildren(render(answer, values));
      reveal(result);
      result.scrollIntoView({ block: "start" });
    });
  });
  $("[data-example]", form).addEventListener("click", async () => {
    const sample = (await examples())[form.dataset.action];
    slots.forEach((s) => { s.area.value = sample[s.area.name]; s.note.textContent = "Sample"; });
    reset();
    form.requestSubmit();
  });
  clear.addEventListener("click", () => { slots.forEach((s) => { s.area.value = ""; s.note.textContent = ""; }); reset(); slots[0].area.focus(); });
}

// Marks the words that differ between two sentences.
function words(before, after) {
  const a = before.split(/(\s+)/), b = after.split(/(\s+)/);
  if (a.length * b.length > 400_000) return [h("del", {}, before), " ", h("ins", {}, after)];
  const best = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = a[i] === b[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const runs = [];
  const push = (kind, word) => { if (runs.at(-1)?.kind === kind) runs.at(-1).text += word; else runs.push({ kind, text: word }); };
  let i = 0, j = 0, gone = "", came = "";
  const flush = () => { if (gone.trim()) push("del", gone); if (gone.trim() && came.trim()) push("", " "); if (came) push(came.trim() ? "ins" : "", came); gone = came = ""; };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      if (/\s/.test(a[i]) && (gone || came) && !(a[i + 1] === b[j + 1])) { gone += a[i++]; came += b[j++]; continue; } // keep changed neighbours together
      flush(); push("", a[i]); i++; j++;
    } else if (j >= b.length || (i < a.length && best[i + 1][j] >= best[i][j + 1])) gone += a[i++];
    else came += b[j++];
  }
  flush();
  return runs.map((r) => (r.kind ? h(r.kind, {}, r.text) : r.text));
}

function renderVersions(changes) {
  const root = h("div");
  if (!changes.length) { root.append(verdict("ok", "Nothing changed", "Both versions have the same sentences, apart from spacing and order.")); return root; }
  const card = (c) => h("li", {}, h("h3", {}, { changed: "Changed", added: "New", removed: "Removed" }[c.type]),
    h("p", { class: "quote" }, c.type === "changed" ? words(c.old.text, c.new.text) : h(c.type === "added" ? "ins" : "del", {}, (c.new ?? c.old).text)));
  const main = changes.filter((c) => c.matters), rest = changes.filter((c) => !c.matters);
  const group = (title, note, items) => items.length > 0 && h("section", { class: "group" }, h("h2", {}, title), note && h("p", { class: "small" }, note), h("ul", { class: "changes" }, items.map(card)));
  root.append(verdict(main.length ? "warn" : "", main.length ? `${plural(main.length, "change")} to amounts, dates or rules` : "No amount, date or rule seems to have changed",
    rest.length ? `${plural(rest.length, "other sentence")} also changed. ${rest.length === 1 ? "It is" : "They are"} listed below.` : "Every other sentence is the same."));
  root.append(...[group("Amounts, dates and rules", "", main), group("Other changes", "Read these too. A promise that was taken out often has no number in it.", rest)].filter(Boolean));
  return root;
}

const toneOf = (f) => (f.alarm ? (f.experimental ? "warn" : "bad") : f.status === "kept" ? "kept" : "unsure");
const plain = (message) => message.replaceAll("rewrite", "summary");

function renderCheck({ findings, verdict: outcome }, { source, rewrite }) {
  const root = h("div");
  const select = (id, fromPaper) => {
    point(root, id);
    const item = $(`[data-finding="${id}"]`, root);
    $$("[data-finding]", root).forEach((b) => b.setAttribute("aria-pressed", String(b === item)));
    if (fromPaper) { const fold = item.closest("details"); if (fold) fold.open = true; bring(item); } else bring($(".pair", root));
  };
  const card = (f, id) => h("li", { class: "one" }, h("button", { type: "button", class: "finding", "aria-pressed": "false", "data-finding": String(id), onclick: () => select(id) },
    h("strong", {}, plain(f.message)),
    f.source && h("span", { class: "quote" }, h("span", { class: "who" }, "Original"), quoted(source, f.source, toneOf(f))),
    f.rewrite && h("span", { class: "quote" }, h("span", { class: "who" }, "Summary"), quoted(rewrite, f.rewrite, toneOf(f)))));
  const group = (title, note, test, folded) => {
    const items = findings.map((f, id) => test(f) && card(f, id)).filter(Boolean);
    if (!items.length) return null;
    const list = h("ul", { class: "items" }, items);
    return folded ? h("details", { class: "group" }, h("summary", {}, `${title} (${items.length})`), list) : h("section", { class: "group" }, h("h2", {}, title), note && h("p", { class: "small" }, note), list);
  };
  const isBad = (f) => f.alarm && !f.experimental, isDoubt = (f) => f.alarm && f.experimental, isUnsure = (f) => !f.alarm && f.status !== "kept";
  const bad = findings.filter(isBad), doubt = findings.filter(isDoubt), unsure = findings.filter(isUnsure);
  const also = [doubt.length && plural(doubt.length, "rule") + " to compare yourself", unsure.length && plural(unsure.length, "part") + " we couldn't match"].filter(Boolean).join(" and ");
  const more = `There ${doubt.length + unsure.length === 1 ? "is" : "are"} also ${also}.`;
  const head = {
    problems: () => verdict("bad", plural(bad.length, "mistake") + " in the summary", also ? more : "Everything else we could check matches."),
    warnings: () => verdict("warn", "The amounts and dates match, the rules may not", `There ${doubt.length + unsure.length === 1 ? "is" : "are"} ${also}.`),
    review: () => verdict("", "No mistakes found, but we couldn't check everything", `There ${unsure.length === 1 ? "is" : "are"} ${also}.`),
    clear: () => verdict("ok", "No mistakes found", "Every fact we recognized matches. That's not a guarantee: a changed “not”, or “at least” turned into “at most”, is easy to miss."),
    empty: () => verdict("", "Nothing to compare", "We found no amounts, dates or rules in these texts."),
  }[outcome]();
  if (bad.length || doubt.length) head.append(h("div", { class: "row" }, copyButton("Copy the list of corrections", () => corrections([...bad, ...doubt], source, rewrite))));
  const sheet = (title, text, side) => {
    const spans = findings.map((f, id) => ({ id, tone: f.experimental && f.status === "kept" ? "" : toneOf(f), ...f[side] })).filter((s) => s.end > s.start);
    const paper = paint(text, spans, (id) => select(id, true));
    paper.setAttribute("aria-label", title);
    return h("div", {}, h("h3", {}, title), paper);
  };
  root.append(head, h("div", { class: "pair" }, sheet("Original", source, "source"), sheet("Summary", rewrite, "rewrite")), ...[
    group("Doesn't match", "Select one to see it in both documents.", isBad),
    group("Compare these yourself", "Our checks on “must”, “may” and “not” are still often wrong.", isDoubt),
    group("Couldn't match", "These may be fine. We just couldn't tell.", isUnsure),
    group("Matches", "", (f) => f.status === "kept", true),
  ].filter(Boolean));
  return root;
}

function corrections(findings, source, rewrite) {
  const around = (text, span) => quoted(text, span, "").map((part) => part.textContent ?? part).join("").trim();
  return "This summary may not match the original on these points. Please check and correct them.\n\n" + findings.map((f, i) => [`${i + 1}. ${plain(f.message)}`,
    f.source && "   Original: " + around(source, f.source), f.rewrite && "   Summary: " + around(rewrite, f.rewrite)].filter(Boolean).join("\n")).join("\n\n") + "\n";
}

// --- accuracy -------------------------------------------------------------------------------

const ERRORS = {
  period_changed: "A period changed (30 days to 60 days)", unit_changed: "A unit changed (days to weeks)", date_shifted: "A date moved",
  amount_times_10: "An amount ten times too big", amount_nudged: "An amount slightly off", percent_changed: "A percentage changed", values_swapped: "Two values swapped",
  invented_fact: "An invented fee", limit_flipped: "“At least” and “at most” flipped", negation_added: "A “not” added", negation_dropped: "A “not” removed",
  must_became_may: "“Must” became “may”", exception_dropped: "An exception left out", parties_swapped: "“You” and “we” swapped",
};
const VALUES = ["period_changed", "unit_changed", "date_shifted", "amount_times_10", "amount_nudged", "percent_changed"];


async function setUpAccuracy() {
  const box = $("#scores");
  try {
    const { rounds } = await (await fetch("accuracy.json")).json();
    const sum = (kinds) => rounds.reduce((t, r) => kinds.reduce((u, k) => ({ caught: u.caught + (r.by_kind[k]?.caught ?? 0), total: u.total + (r.by_kind[k]?.total ?? 0) }), t), { caught: 0, total: 0 });
    const values = sum(VALUES), nots = sum(["negation_added", "negation_dropped"]), pairs = rounds.reduce((t, r) => t + r.pairs, 0), alarms = rounds.reduce((t, r) => t + r.false_alarms, 0);
    const bar = (label, { caught, total }) => {
      const fill = h("span");
      fill.style.width = (100 * caught) / total + "%";
      return h("div", {}, h("span", {}, label), h("i", { class: caught / total < 0.95 ? "low" : "", "aria-hidden": "true" }, fill), h("em", {}, `${caught} of ${total}`));
    };
    box.append(
      h("div", { class: "figures" },
        h("div", {}, h("b", {}, `${values.caught} of ${values.total}`), h("h3", {}, "changed amounts, dates, periods and percentages caught"), h("p", {}, "You can lean on these checks, but few amounts were tested.")),
        h("div", {}, h("b", {}, `${nots.caught} of ${nots.total}`), h("h3", {}, "wrong “nots” caught"), h("p", {}, "Always compare “must”, “may” and “not” yourself.")),
        h("div", {}, h("b", {}, `${alarms} of ${pairs}`), h("h3", {}, "correct summaries wrongly questioned"), h("p", {}, "Sometimes it marks a sentence that is fine."))),
      h("div", { class: "sub" }, h("h2", {}, "Every kind of mistake we tried"), h("div", { class: "bars" },
        Object.keys(ERRORS).map((k) => [ERRORS[k], sum([k])]).sort((a, b) => b[1].caught / b[1].total - a[1].caught / a[1].total).map(([label, score]) => bar(label, score)))),
      h("div", { class: "sub" }, h("h2", {}, "How we tested"), h("ul", { class: "facts" }, [
        `We used ${pairs} passages of US federal regulations, picked at random. Your documents may be harder or easier.`,
        "Each passage was scored once, after the rules were fixed. Small repairs were made afterwards, so today's version differs slightly.",
        "The test summaries were machine-written and nobody independent has checked them yet.",
        "These results are for “Check a summary”. We haven't measured “Read a document” or “Compare versions” yet.",
      ].map((t) => h("li", {}, t)))));
    $("#misses").append(h("h2", {}, "Every mistake it missed"), rounds.map((r, i) => h("details", { class: "group" }, h("summary", {}, `Round ${i + 1}: ${r.misses.length} missed`), h("ul", { class: "items" }, r.misses.map((m) =>
      h("li", { class: "one" }, h("strong", {}, `“${m.before}” became “${m.after}”`), h("span", { class: "quote" }, h("span", { class: "who" }, "Correct summary"), m.rewrite)))))));
  } catch (error) {
    console.error(error);
    box.replaceChildren(h("p", { class: "alert", role: "alert" }, "The results didn't load. Reload the page."));
  }
  await setUpGame();
}

async function setUpGame() {
  const passages = (await examples()).game, form = $("#game"), result = $("#game-result"), pick = $("#game-pick"), box = $("#game-text");
  pick.append(...passages.map((p, i) => h("option", { value: String(i) }, p.title)));
  const now = () => passages[pick.value];
  const reset = () => { $("#game-source").textContent = now().source; box.value = now().rewrite; result.replaceChildren(); };
  let planted = null;
  const judge = async () => {
    const text = box.value;
    if (text.trim() === now().rewrite.trim()) { result.replaceChildren(h("div", { class: "verdict", role: "alert" }, h("p", {}, "This summary is still correct. Change an amount, a date or a rule first."))); return; }
    const { findings } = await ask("check", { source: now().source, rewrite: text });
    const caught = findings.filter((f) => f.alarm && !f.experimental), doubts = findings.filter((f) => !caught.includes(f) && f.status !== "kept"), ours = planted?.text === text;
    const what = ours && h("p", {}, planted.before ? `We changed “${planted.before}” to “${planted.after}”.` : `We added “${planted.after}”`);
    const seen = (list) => h("ul", {}, list.slice(0, 4).map((f) => h("li", {}, plain(f.message))));
    result.replaceChildren(caught.length ? verdict("ok", "Yes, it noticed", what, seen(caught))
      : doubts.length ? verdict("warn", "It wasn't sure", what, "It would ask you to compare this part yourself.", seen(doubts))
        : verdict("bad", "No, it noticed nothing", what, ours ? "This one got past it." : "If your change makes the summary wrong, you fooled it. If the meaning is the same, it was right."));
    reveal(result);
    bring($(".verdict", result));
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); working($(".primary", form), result, judge); });
  box.addEventListener("input", () => result.replaceChildren());
  pick.addEventListener("change", reset);
  $("#game-reset").addEventListener("click", reset);
  $("#game-plant").addEventListener("click", (e) => working(e.currentTarget, result, async () => {
    const options = await ask("plant", now());
    planted = options[Math.floor(Math.random() * options.length)];
    box.value = planted.text;
    await judge();
  }));
  reset();
}

({ index: setUpHome, compare: () => setUpTool(renderVersions), check: () => setUpTool(renderCheck), accuracy: setUpAccuracy })[page]?.();
