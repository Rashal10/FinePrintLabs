import { start, ask, readFile, ACCEPT } from "./engine.js";
import { $, $$, h, examples, plural, say, paint, point, bring, quoted, copyButton, verdict, reveal, calm, later, glide, smoothly, fold } from "./dom.js";
import { setUpHome } from "./home.js";
import { setUpFooter } from "./footer.js";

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

function setUpTool(render) {
  const form = $("#tool"), result = $("#result"), button = $(".primary", form), sample = $("[data-example]", form), clear = $("[data-clear]", form), label = button.textContent;
  const slots = $$(".slot", form).map(buildSlot);
  let asked = 0;
  const reset = () => { asked++; fold(result); clear.hidden = !slots.some((s) => s.area.value); };
  const busy = (on) => {
    if (on) button.style.minWidth = button.offsetWidth + "px"; // the row must not shift when the label changes
    button.disabled = sample.disabled = on;
    button.textContent = on ? "Working…" : label;
    form.setAttribute("aria-busy", String(on)); // the highlighter runs over both documents
  };
  // The answer opens below the documents while the page glides down to it, then its parts come in one after another.
  const present = (view) => {
    view.classList.add("arriving");
    $$(".verdict, .pair > div, .group > h2, .changes > li, .items > li", view).slice(0, 14).forEach((part, i) => { part.style.animationDelay = 160 + i * 70 + "ms"; });
    $$("ins, del, .paper mark", view).slice(0, 60).forEach((part, i) => { part.style.animationDelay = Math.min(620 + i * 70, 2400) + "ms"; });
    setTimeout(() => view.classList.remove("arriving"), 3400);
    smoothly(result, () => result.replaceChildren(view), 620);
    reveal(result);
    const page = document.scrollingElement;
    glide(page, () => page.scrollTop + result.getBoundingClientRect().top + 24);
  };
  for (const interest of ["focusin", "pointerover"]) form.addEventListener(interest, () => start().catch(() => {}), { once: true }); // so it is ready before the first click
  form.addEventListener("input", reset); // an old answer must not sit next to new text
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const empty = slots.find((s) => !s.area.value.trim());
    if (empty) { empty.note.textContent = "Add this document first."; empty.area.focus({ preventScroll: true }); bring(empty.area); return; }
    const mine = ++asked;
    busy(true);
    try {
      const values = Object.fromEntries(slots.map((s) => [s.area.name, s.area.value]));
      const [answer] = await Promise.all([ask(form.dataset.action, values), later(calm.matches ? 0 : 700)]); // long enough to see that something happens
      if (mine === asked) present(render(answer, values));
    } catch (error) {
      const text = say(error, "Something went wrong and nothing was checked. Reload the page and try again.");
      if (mine === asked) present(h("div", {}, h("div", { class: "verdict bad", role: "alert" }, h("h2", {}, "That didn't work"), h("p", {}, text))));
    } finally {
      busy(false);
    }
  });
  sample.addEventListener("click", async () => {
    const texts = (await examples())[form.dataset.action];
    slots.forEach((s, i) => {
      s.area.value = texts[s.area.name];
      s.area.scrollTop = 0;
      s.note.textContent = "Sample";
      if (!calm.matches) s.area.animate([{ clipPath: "inset(0 0 100% 0)", opacity: 0.3 }, { clipPath: "inset(0)", opacity: 1 }], { duration: 480, delay: i * 110, easing: "cubic-bezier(.3, 0, .2, 1)", fill: "backwards" });
    });
    reset();
    form.requestSubmit();
  });
  clear.addEventListener("click", () => { slots.forEach((s) => { s.area.value = ""; s.note.textContent = ""; }); reset(); slots[0].area.focus({ preventScroll: true }); bring(slots[0].area); });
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

({ index: setUpHome, compare: () => setUpTool(renderVersions), check: () => setUpTool(renderCheck) })[page]?.();
setUpFooter();
