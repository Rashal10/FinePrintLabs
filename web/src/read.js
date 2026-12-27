// The result of reading one document.
import { ask } from "./engine.js";
import { $, $$, h, icon, chars, plural, paint, point, bring, quoted, calm, utc, show, isoDate, today, setLeaf } from "./dom.js";
import { replies, openReply } from "./reply.js";

const TRAP_ICONS = {
  "Renews by itself": "loop", "Cancelling has a deadline": "clock", "It can be ended early": "door", "Money you will not get back": "lost", "Fee or penalty": "coin",
  "They can change the terms": "pencil", "Limits on going to court": "scales", "You give up a right": "flag", "They limit what they owe you": "shield",
  "You may have to cover their losses": "weight", "Payments taken by themselves": "card", "Your information may be shared": "eye", "The number and the word disagree": "differ",
};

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
    setLeaf(leaf, iso);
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

// --- the most urgent thing, said first ---

const theirs = (words) => words.replace(/\bus\b/g, "them").replace(/\bour\b/g, "their").replace(/\bwe\b/g, "they"); // the document says "us"; we are not them
const nice = (iso) => show(iso, { month: "long", day: "numeric", year: "numeric" });

function urgent(entries, traps) {
  const renews = traps.find((t) => t.title === "Renews by itself");
  const mine = entries.filter((e) => e.item.action && e.item.who !== "them" && !(e.date && e.date < today()));
  const days = (e) => (e.date ? Math.round((utc(e.date) - utc(today())) / 86_400_000) : null);
  const rank = (e) => {
    if (e.date && days(e) <= 30) return days(e) - 100;
    if (e.item.topic === "leave" && renews) return 0;
    if (e.item.topic === "pay") return 1;
    if (e.date) return 2 + days(e) / 1e5;
    return e.item.unit === "hour" ? 5 : 4;
  };
  const top = mine.sort((a, b) => rank(a) - rank(b))[0];
  if (!top) return null;
  const { item, date } = top, length = item.type === "countdown" && plural(item.count, item.unit);
  const when = date ? `by ${nice(date)}` : item.type === "date" ? `by ${item.fact.text}` : item.direction === "before" ? `at least ${length} before ${theirs(item.event ?? "the date")}` : `within ${length}${item.event ? " of " + theirs(item.event) : ""}`;
  return { entry: top, title: `${theirs(item.action)} ${when}`, why: item.topic === "leave" && renews ? renews.quote.text : null };
}

// --- what it costs, as a receipt ---

const money = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);
const EVERY = { day: 365, week: 52, month: 12, quarter: 4, year: 1 };

function receipt(costs, name, pickCost) {
  if (!costs.length) return null;
  const regular = costs.filter((c) => c.when === "regular"), once = costs.filter((c) => c.when === "once"), dollars = costs.every((c) => c.text.includes("$"));
  const span = (c) => (c.to ? `first ${plural(c.to, "month")}` : c.from > 1 ? `from month ${c.from}` : "");
  const row = (c, amount) => [h("dt", {}, h("button", { type: "button", class: "quote", onclick: () => pickCost(c) }, [c.label || (c.when === "back" ? "Money back" : "Payment"), span(c)].filter(Boolean).join(", "))), h("dd", {}, amount)];
  const part = (title, list, label) => list.length > 0 && [title && h("p", {}, title), h("dl", {}, list.map((c) => row(c, label(c))))];
  // Only add up when there is one price, possibly in steps. Two prices may be the same rent said twice.
  const steps = regular.filter((c) => c.every === "month"), phased = steps.length === 2 && steps[0].to && steps[1].from === steps[0].to + 1;
  const start = once.filter((c) => /set-?up|joining|activation|enrol|sign-?up|admin/i.test(c.label));
  let total = null;
  if (dollars && regular.length && (regular.length === 1 && !regular[0].to || (phased && regular.length === 2))) {
    const year = phased ? steps[0].amount * Math.min(12, steps[0].to) + steps[1].amount * Math.max(0, 12 - steps[0].to) : regular[0].amount * EVERY[regular[0].every];
    total = [h("p", { class: "total" }, h("span", {}, "First year"), h("b", {}, money(year + start.reduce((t, c) => t + c.amount, 0)))),
      h("p", { class: "small" }, `Regular payments${start.length ? " plus " + start.map((c) => c.label.toLowerCase()).join(" and ") : ""}. Tax and the rest of this list are extra.`)];
  }
  return h("section", {}, h("h2", {}, "What it costs"), h("div", { class: "receipt-hold" }, h("div", { class: "receipt big-receipt" }, h("p", {}, name),
    part("", regular, (c) => `${c.text} a ${c.every}`), part("", once, (c) => c.text), total,
    part("Only if something happens", costs.filter((c) => c.when === "if"), (c) => c.text), part("They may pay you", costs.filter((c) => c.when === "back"), (c) => c.text), part("Limits", costs.filter((c) => c.when === "limit"), (c) => c.text))));
}

// --- the page ---

export function readView(name, text, answer, again) {
  const { card, traps, costs, sender } = answer, root = h("div"), entries = [], spans = [];
  let next = 0;
  const pick = (id) => bring(point(root, id));
  const back = (id) => { const li = $(`[data-item="${id}"]`, root); point(root, id); if (!li) return; bring(li); $("button.quote", li)?.focus({ preventScroll: true }); };
  const add = (span, tone) => { spans.push({ ...span, tone, id: next }); return next++; };

  const calendar = h("button", { type: "button", class: "primary", onclick: async () => {
    const events = entries.filter((e) => e.date).map(({ date, item }) => ({
      date, title: item.action && item.who !== "them" ? theirs(item.action) : "Deadline: " + (item.quote.text.length > 70 ? item.quote.text.slice(0, 67) + "…" : item.quote.text), notes: item.quote.text }));
    download("deadlines.ics", "text/calendar", (await ask("calendar", { events })).ics);
  } });
  const heading = h("h1", {}), why = h("p", { class: "why" }), jump = h("button", { type: "button" }, "Enter the date");
  let ready = false;
  const changed = () => {
    if (!ready) return;
    const n = entries.filter((e) => e.date).length, first = urgent(entries, traps);
    calendar.hidden = !n;
    calendar.textContent = `Add ${plural(n, "deadline")} to my calendar`;
    heading.textContent = first?.title ?? summary;
    why.replaceChildren(...(first?.why ? ["Miss it and this applies: ", h("q", {}, first.why)] : first ? [summary + "."] : []));
    const asks = first && !first.entry.date && $("input", first.entry.li);
    jump.hidden = !asks;
    jump.className = asks ? "primary" : "";
    calendar.className = asks ? "" : "primary";
    jump.onclick = () => { bring(first.entry.li); $("input", first.entry.li).focus({ preventScroll: true }); };
  };
  const when = card.deadlines.map((item) => {
    const made = deadline(item, text, add(item.fact, "when"), pick, changed);
    made.entry.li = made.li;
    entries.push(made.entry);
    made.begin();
    return made.li;
  });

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
    const ids = t.found.map((f) => add(f.hit, "catch")), button = (f, i) => h("button", { type: "button", class: "quote", "data-item": ids[i], onclick: () => pick(ids[i]) }, quoted(text, f.hit, "catch"));
    return h("li", { "data-item": ids[0] }, sign("catch", icon(TRAP_ICONS[t.title] ?? "eye")), h("div", { class: "body" }, h("div", {}, h("h3", {}, t.title), h("p", { class: "small" }, t.why)),
      t.found.slice(0, 3).map(button), t.found.length > 3 && h("details", { class: "more" }, h("summary", {}, `${t.found.length - 3} more like this`), t.found.slice(3).map((f, i) => button(f, i + 3)))));
  });
  const warned = new Set(traps.map((t) => t.quote.start));
  const others = (items) => items.filter((i) => !timed.has(i.quote.start) && !warned.has(i.quote.start)).map((i) => line(i, sign("", "–"), ""));
  const fails = others(card.consequences), may = others(card.may);
  const priced = new Map(costs.map((c) => [c, add(c.fact, "")]));

  const section = (title, items, ...extra) => items.length > 0 && h("section", {}, h("h2", {}, title), h("ul", { class: "items" }, items), extra);
  const letters = replies(answer, text);
  const found = [
    section("Deadlines", when, h("p", { class: "small" }, "Counted from the day after the date you enter. Public holidays are not included, and local law may count differently.")),
    letters.length > 0 && h("section", { class: "answer" }, h("h2", {}, "Write back"), h("p", { class: "small" }, "Start from a ready letter. You check it, change it and send it yourself."),
      h("div", { class: "letters" }, letters.map((l) => h("button", { type: "button", onclick: () => openReply(l) }, h("strong", {}, l.title), h("span", {}, l.why))))),
    section("Watch out for", watch), receipt(costs, sender ?? name, (c) => pick(priced.get(c))),
    section("What you have to do", must), section("What you must not do", not), section("If something goes wrong", fails), section("What is allowed", may),
  ].filter(Boolean);
  const counts = [when.length && plural(when.length, "deadline"), watch.length && plural(watch.length, "clause") + " to watch out for", must.length + not.length && plural(must.length + not.length, "other rule")].filter(Boolean);
  const summary = counts.length > 1 ? counts.slice(0, -1).join(", ") + " and " + counts.at(-1) : counts[0] ?? (found.length ? "No deadlines or risky clauses found" : "Nothing found");
  const spoken = () => [
    ["Deadlines.", card.deadlines.map((d) => d.quote.text)], ["Watch out for.", traps.map((t) => `${t.title}. ${t.quote.text}`)],
    ["You have to.", card.must.map((i) => i.quote.text)], ["You must not.", card.must_not.map((i) => i.quote.text)],
  ].filter(([, list]) => list.length).flat(2);

  const paper = paint(text, spans.filter((s) => s.end > s.start), back);
  paper.setAttribute("aria-label", "Your document, with what we found marked");
  if (!calm.matches) { // the highlighter runs down the page once
    paper.classList.add("fresh");
    $$("mark.when, mark.catch", paper).forEach((m, i) => { m.style.animationDelay = Math.min(350 + i * 90, 2600) + "ms"; });
    setTimeout(() => paper.classList.remove("fresh"), 3400);
  }
  ready = true;
  changed();
  root.append(
    h("div", { class: "desk-head band" }, h("p", {}, name), heading, why,
      h("div", { class: "row" }, jump, calendar, found.length > 0 && h("button", { type: "button", onclick: () => print() }, "Print the list"), found.length > 0 && readAloud(spoken), h("button", { type: "button", onclick: again }, "Open another document"))),
    h("div", { class: "desk band" }, h("div", { class: "found" }, found.length ? found : h("p", {}, "We found no deadlines, rules or risky wording that we recognize. That doesn't mean there are none."), h("p", { class: "small" }, "The list can miss things, so read the document too.")),
      h("div", { class: "sheet" }, h("h2", {}, "Your document"), paper)));
  return root;
}

// Some browsers send text to a server to speak it. Only voices on the device are used.
const localVoice = () => {
  const voices = (window.speechSynthesis?.getVoices() ?? []).filter((v) => v.localService && v.lang.startsWith("en"));
  return voices.find((v) => v.default) ?? voices[0];
};

export function readAloud(lines) {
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
