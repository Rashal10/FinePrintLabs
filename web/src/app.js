import { start, ask, readFile, ACCEPT } from "./engine.js";
import { $, $$, h, examples, plural, say, paint, point, bring, quoted, copyButton, verdict, reveal } from "./dom.js";
import { setUpHome } from "./home.js";

const page = document.body.dataset.page;

// Save the site on the device, so it opens without internet.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch((error) => console.warn("Offline use is not available", error));
  const everything = () => navigator.serviceWorker.ready.then((r) => r.active.postMessage("everything"));
  if (matchMedia("(display-mode: standalone)").matches) everything();
  addEventListener("appinstalled", everything);
  addEventListener("beforeinstallprompt", (e) => {
    const button = $("#install");
    if (!button) return;
    e.preventDefault();
    button.hidden = false;
    button.onclick = () => { button.hidden = true; e.prompt(); };
  });
}
$("#menu").addEventListener("click", (e) => e.currentTarget.setAttribute("aria-expanded", String(e.currentTarget.getAttribute("aria-expanded") !== "true")));

// --- compare and check: two documents -------------------------------------------------------

function buildSlot(box) {
  const { field, label } = box.dataset;
  const note = h("p", { role: "status" });
  const area = h("textarea", { id: field, name: field, spellcheck: "false", placeholder: "Paste the text here, or drop a file" });
  const picker = h("input", { type: "file", accept: ACCEPT, hidden: true });
  const load = async (file) => {
    if (!file) return;
    note.textContent = `Opening ${file.name}…`;
    try {
      const got = await readFile(file, ({ page, pages, share }) => { note.textContent = `Reading the picture, ${Math.round((100 * (page + share)) / pages)}%`; });
      area.value = got.text;
      area.dispatchEvent(new Event("input", { bubbles: true }));
      note.textContent = got.pictures ? "Check the words below. Photos can be misread." : file.name;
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
    h("div", { class: "slot-foot" }, h("button", { type: "button", "aria-label": `Open a file for: ${label}`, onclick: () => picker.click() }, "Open a file"), note));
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
const CLAUSES = { "Renewal Term": "How the contract is renewed or extended", "Notice Period To Terminate Renewal": "The deadline to stop a renewal", "Termination For Convenience": "Ending it early without a reason", "Cap On Liability": "Limits on what they owe you", "Liquidated Damages": "Penalties and termination fees" };
const VALUES = ["period_changed", "unit_changed", "date_shifted", "amount_times_10", "amount_nudged", "percent_changed"];


async function setUpAccuracy() {
  const box = $("#scores");
  try {
    const { rounds, contracts } = await (await fetch("accuracy.json")).json();
    const sum = (kinds) => rounds.reduce((t, r) => kinds.reduce((u, k) => ({ caught: u.caught + (r.by_kind[k]?.caught ?? 0), total: u.total + (r.by_kind[k]?.total ?? 0) }), t), { caught: 0, total: 0 });
    const values = sum(VALUES), nots = sum(["negation_added", "negation_dropped"]), pairs = rounds.reduce((t, r) => t + r.pairs, 0), alarms = rounds.reduce((t, r) => t + r.false_alarms, 0);
    const bar = (label, { caught, total }) => {
      const fill = h("span");
      fill.style.width = (100 * caught) / total + "%";
      return h("div", {}, h("span", {}, label), h("i", { class: caught / total < 0.95 ? "low" : "", "aria-hidden": "true" }, fill), h("em", {}, `${caught} of ${total}`));
    };
    const clauses = Object.entries(contracts.clauses), extra = clauses.reduce((t, [, c]) => [t[0] + c.marked_without_label, t[1] + c.without_label], [0, 0]), all = clauses.reduce((t, [, c]) => ({ caught: t.caught + c.found, total: t.total + c.present }), { caught: 0, total: 0 });
    box.append(
      h("h2", {}, "Read a document"),
      h("p", { class: "lead intro" }, `Lawyers marked the important clauses in ${contracts.contracts} real contracts. FactLocker found ${all.caught} of the ${all.total} we looked for.`),
      h("div", { class: "bars" }, clauses.map(([name, c]) => bar(CLAUSES[name], { caught: c.found, total: c.present }))),
      h("ul", { class: "facts" }, [
        "These are contracts between businesses. Leases, letters and phone plans may do better or worse, and we haven't measured them.",
        "“Found” means it pointed at the right sentence.",
        `It also marks too much. Where the lawyers marked no such clause, it still pointed at something ${extra[0]} of ${extra[1]} times. Most of those counts come from the two rows where any deadline counts as a match.`,
        "We haven't measured how often it misses a deadline or reads a photo wrong.",
        `The contracts were scored once. ${contracts.left_out_too_long} others were too long for the site.`,
      ].map((t) => h("li", {}, t))),
      h("p", { class: "small" }, "The contracts come from CUAD by The Atticus Project, shared under CC BY 4.0."),
      h("h2", { class: "sub" }, "Check a summary"),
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
        "We haven't measured “Compare versions” yet.",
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
