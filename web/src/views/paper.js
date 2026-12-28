// A paper becomes a medicine list in three steps: read it, check each line, see what changed.
// Nothing is saved until the last button, and anything we weren't sure about has to be looked at first.

import * as store from "../store.js";
import { $$, fullDay, h, icon, many, marked } from "../dom.js";
import { breath, EASE, arrive, light, nudge, roll, sheet, still, toast } from "../motion.js";
import { ACCEPT, Oops, readFile } from "../files.js";
import { find, names, spoken } from "../names.js";
import { FAMILIES } from "../safety.js";
import { readPaper, toPlan } from "../parse.js";
import { compare, questions } from "../compare.js";
import { addDays, change, often, today } from "../schedule.js";
import { lookFor, pill } from "../pill.js";
import { FOOD, amount, cap, medForm, timesLine } from "../medform.js";

const WHY = {
  name: "We don't know this name. Check it against the pack.",
  strength: "We're not sure about the strength. Check it against the pack.",
  often: "The paper isn't clear about when to take it.",
  more: "There's more in this line than we could read. Compare it with the paper.",
  status: "The paper says to pause this one, not to stop it for good.",
  photo: "A number in this line was hard to read. Compare it with the paper.",
};
const UNDER = {
  stopped: {
    ask: "This line is below a “stop” line. Is this one stopped too?",
    take: "No, I take this",
    other: "Yes, stopped",
  },
  before: {
    ask: "This line is below your older medicines. Do you take it now?",
    take: "Yes, I take this",
    other: "No, that's old",
  },
};
const SECTIONS = {
  changed: ["Changed", "edit"],
  new: ["New", "plus"],
  stopped: ["Stopped", "close"],
  missing: ["Not mentioned", "question"],
  same: ["Same as before", "tick"],
};
/** One line about a medicine in the comparison. */
function about({ kind, old, now }) {
  if (kind === "missing") return "The new paper doesn't mention it. That doesn't mean stop. Ask first.";
  if (kind === "stopped")
    return old ? "The paper says to stop this one." : "The paper says to stop this. It wasn't on your list.";
  if (kind === "new") return [now.strength, often(now.plan)].filter(Boolean).join(" · ");
  if (kind === "same")
    return [now.strength || old.strength, often(now.plan ?? old.plan)].filter(Boolean).join(" · ");
  return null;
}

export default async function ({ go }) {
  const node = h("div", { class: "page paper" });
  const step = (...children) => {
    node.replaceChildren(...children);
    if (scrollY) scrollTo(0, 0);
    arrive([...children]);
    breath().then(() => {
      const head = node.querySelector("h1");
      head?.setAttribute("tabindex", "-1");
      head?.focus({ preventScroll: true });
    });
  };
  let leaving = null;
  // Reloading the page would lose a paper that is half checked.
  const unfinished = (e) => e.preventDefault();
  // The first paper is slow because the rules are being set up, so read a line while nothing moves.
  setTimeout(
    () =>
      names()
        .then(() => readPaper("Tab. Dolo 650 mg 1-0-1 x 5 days after food"))
        .catch(() => {}),
    900,
  );

  // Step 1: the paper
  function choose(message, before = "") {
    const text = h("textarea", {
      id: "p-text",
      rows: 7,
      placeholder: "Paste the medicine list, prescription or discharge paper",
      value: before,
    });
    const pick = (props, label, i, cls) => {
      const input = h("input", {
        type: "file",
        class: "sr",
        ...props,
        onchange: () => input.files[0] && open(input.files[0]),
      });
      return h("label", { class: cls }, icon(i), label, input);
    };
    const drop = h(
      "div",
      { class: "drop" },
      h(
        "div",
        { class: "row" },
        pick({ accept: "image/*", capture: "environment" }, "Take a photo", "camera", "main"),
        pick({ accept: ACCEPT }, "Choose a file", "paper", "quiet"),
      ),
      h(
        "p",
        { class: "hint" },
        "A photo, PDF, Word or text file. Lay the paper flat in good light. It's read on this device and never uploaded.",
      ),
    );
    drop.addEventListener("dragover", (e) => {
      e.preventDefault();
      drop.classList.add("over");
    });
    drop.addEventListener("dragleave", () => drop.classList.remove("over"));
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("over");
      if (e.dataTransfer.files[0]) open(e.dataTransfer.files[0]);
    });
    const error = h("p", { class: "error", role: "alert" }, message ?? "");
    step(
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, "Read a paper"),
        h("p", {}, "We find the medicines. You check every line before it's saved."),
      ),
      drop,
      error,
      h(
        "form",
        {
          class: "paste",
          onsubmit: (e) => {
            e.preventDefault();
            if (text.value.trim().length < 5) {
              error.textContent = "Paste some text first.";
              return nudge(text);
            }
            understand({ text: text.value, unsure: [] });
          },
        },
        h("div", { class: "field" }, h("label", { for: "p-text" }, "Or paste the words"), text),
        h("div", { class: "row" }, h("button", { class: "main", type: "submit" }, "Find the medicines")),
      ),
    );
  }

  async function open(file) {
    const stop = new AbortController(),
      canvas = h("canvas", { width: 10, height: 10 }),
      sweep = h("i", { class: "sweep" }),
      pageBox = h("div", { class: "scan", "aria-hidden": "true" }, canvas, sweep),
      said = h("p", { role: "status" }, "Opening the paper…"),
      bar = h("i"),
      found = h("ul", { class: "found", "aria-hidden": "true" });
    step(
      h("div", { class: "page-head" }, h("h1", {}, "Reading your paper"), said),
      h("div", { class: "reading" }, pageBox, found),
      h("div", { class: "bar" }, bar),
      h(
        "button",
        {
          class: "quiet",
          type: "button",
          onclick: () => {
            stop.abort();
            choose();
          },
        },
        "Cancel",
      ),
    );
    pageBox.hidden = true;
    leaving = () => stop.abort();
    try {
      const result = await readFile(
        file,
        (now) => {
          if (now.picture) {
            pageBox.hidden = false;
            const s = Math.min(1, 900 / Math.max(now.picture.width, now.picture.height));
            canvas.width = now.picture.width * s;
            canvas.height = now.picture.height * s;
            canvas.getContext("2d").drawImage(now.picture, 0, 0, canvas.width, canvas.height);
            found.replaceChildren();
            said.textContent =
              now.pages > 1
                ? `Page ${now.page + 1} of ${now.pages}`
                : "This can take half a minute the first time.";
          }
          bar.style.transform = `scaleX(${(now.page + (now.share ?? 0)) / now.pages})`;
          if (now.box) {
            sweep.style.transform = `translateY(${now.box.y * pageBox.clientHeight}px)`;
            sweep.style.opacity = 1;
          }
          if (now.text) lift(now, pageBox, found);
        },
        stop.signal,
      );
      leaving = null;
      if (!result) return;
      if (result.text.trim().length < 5)
        return choose(
          "We couldn't find any words. Try again with more light and the paper flat, or paste the text.",
        );
      await understand(result);
    } catch (e) {
      leaving = null;
      if (!stop.signal.aborted)
        choose(
          e instanceof Oops ? e.message : "This file couldn't be read. Try a photo, or paste the words.",
        );
    }
  }
  /** Each line that was read lifts off the photo and lands in the list beside it. */
  function lift({ text, box }, page, list) {
    const line = text.split("\n").find((l) => l.trim().length > 3);
    if (!line) return;
    const item = h("li", {}, line.trim().slice(0, 46));
    list.prepend(item);
    while (list.children.length > 7) list.lastChild.remove();
    if (still() || light()) return;
    const to = item.getBoundingClientRect(),
      from = page.getBoundingClientRect();
    item.animate(
      [
        {
          opacity: 0,
          transform: `translate(${from.left + box.x * from.width - to.left}px, ${from.top + box.y * from.height - to.top}px) scale(.6)`,
        },
        { opacity: 1, offset: 0.25 },
        { opacity: 1, transform: "none" },
      ],
      { duration: 620, easing: EASE.inOut },
    );
    [...list.children].slice(1).forEach((n) =>
      n.animate([{ transform: `translateY(-${to.height}px)` }, { transform: "none" }], {
        duration: 300,
        easing: EASE.out,
      }),
    );
  }

  // Step 2: check every line
  async function understand({ text, photo, unsure, skipped }) {
    try {
      await names();
    } catch {
      return choose("The medicine list couldn't load. Check your connection the first time.", text);
    }
    await breath();
    const country = store.settings().country,
      paper = readPaper(text, { country }),
      slots = store.settings().slots,
      day = today();
    const weak = new Set(unsure.map((w) => w.toLowerCase().replace(/[.,;:]+$/, "")));
    const items = paper.meds.map((m) => {
      const plan = toPlan(m.often, m.amount, slots, day),
        flags = [...m.unsure];
      if (plan && m.food) plan.food = m.food;
      if (plan && m.lasts) plan.until = addDays(day, m.lasts - 1);
      // Digits the camera was unsure of are never shown as if they were certain.
      if (
        photo &&
        m.line.split(/\s+/).some((w) => /\d/.test(w) && weak.has(w.toLowerCase().replace(/[.,;:]+$/, "")))
      )
        flags.push("photo");
      const name =
        m.entry && m.entry.kind === "ingredient"
          ? cap(m.entry.ingredients.length === 1 ? spoken(m.entry.ingredients[0]) : m.name)
          : cap(m.name);
      return {
        name,
        ingredients: m.entry?.ingredients ?? [],
        strength: m.strength ?? "",
        plan,
        form: m.form,
        each: m.each ?? null,
        look: lookFor(name, m.form),
        status: m.status,
        assumed: m.amount == null && !m.often?.slots?.some(Array.isArray),
        line: m.line,
        under: m.under ?? null,
        near: m.near,
        flags: [...new Set(flags)],
        ok: false,
      };
    });
    await breath();
    const now = items.filter((i) => i.status !== "before"),
      before = items.filter((i) => i.status === "before");
    review(now, before, paper, text, skipped);
  }
  function review(items, before, paper, text, skipped) {
    addEventListener("beforeunload", unfinished);
    const left = h("b", {}),
      done = h(
        "button",
        {
          class: "main big",
          type: "button",
          onclick: () => {
            const open = items.find((i) => !i.ok);
            if (open) return nudge(open.box);
            changes(items, before, paper, text, skipped);
          },
        },
        "Next",
      ),
      list = h("div", { class: "checks" });
    const progress = () => {
      const n = items.filter((i) => !i.ok).length;
      roll(left, n ? `${n} left to check` : "All checked", false);
      done.classList.toggle("waiting", n > 0);
    };
    const draw = (i) => {
      const stopped = i.status === "stopped",
        must = i.flags.filter((f) => f !== "status" && f !== "under"),
        incomplete = !stopped && (!i.plan || must.length > 0 || !i.strength);
      const card = h(
        "article",
        { class: "check-card" + (i.ok ? " ok" : ""), "aria-label": i.name },
        h("blockquote", {}, h("small", {}, "The paper says"), h("p", {}, ...marked(i.line, spot(i)))),
        h(
          "div",
          { class: "check-read" },
          pill(i.look, { size: 52 }),
          h(
            "div",
            {},
            h("h2", {}, i.name),
            stopped
              ? h("p", { class: "stop-word" }, i.flags.includes("status") ? "On hold" : "Stop taking")
              : h(
                  "dl",
                  {},
                  row("Strength", i.strength || null),
                  row(
                    "Take",
                    i.plan
                      ? amount(i, i.plan.times[0].n) +
                          (i.plan.times.some((t) => t.n !== i.plan.times[0].n) ? " (varies)" : "") +
                          (i.assumed ? ". The paper doesn't say how many, so check the pack." : "")
                      : null,
                  ),
                  row(
                    "When",
                    i.plan
                      ? `${often(i.plan)}${i.plan.kind === "prn" ? "" : `, ${timesLine(i.plan)}`}`
                      : null,
                  ),
                  i.plan?.food && row("Food", FOOD[i.plan.food]),
                  i.plan?.until && row("Until", `${fullDay(i.plan.until)}, if you start today`),
                ),
          ),
        ),
        i.flags.length + (!stopped && !i.plan) + (!stopped && !i.strength) > 0 &&
          h(
            "ul",
            { class: "flags" },
            i.flags.map((f) => h("li", {}, icon("warn"), f === "under" ? UNDER[i.under].ask : WHY[f])),
            i.near && h("li", {}, icon("question"), `Could it be ${i.near.name}? Look at the pack.`),
            !stopped &&
              !i.strength &&
              !i.flags.includes("strength") &&
              h("li", {}, icon("warn"), "We didn't find a strength."),
            !stopped &&
              !i.plan &&
              !i.flags.includes("often") &&
              h("li", {}, icon("warn"), "We didn't find when to take it."),
          ),
        h(
          "div",
          { class: "row" },
          i.ok
            ? h(
                "button",
                {
                  class: "quiet done-mark",
                  type: "button",
                  onclick: () => {
                    i.ok = false;
                    swap(i);
                  },
                },
                icon("tick"),
                "Checked",
              )
            : i.under
              ? [
                  h(
                    "button",
                    { class: "main", type: "button", onclick: () => belongs(i, false) },
                    UNDER[i.under].take,
                  ),
                  h(
                    "button",
                    { class: "quiet", type: "button", onclick: () => belongs(i, true) },
                    UNDER[i.under].other,
                  ),
                ]
              : [
                  !incomplete &&
                    h(
                      "button",
                      {
                        class: "main",
                        type: "button",
                        onclick: () => {
                          i.ok = true;
                          swap(i, true);
                        },
                      },
                      icon("tick"),
                      "This is right",
                    ),
                  h(
                    "button",
                    { class: incomplete ? "main" : "quiet", type: "button", onclick: () => edit(i) },
                    icon("edit"),
                    incomplete ? "Check and fill in" : "Change",
                  ),
                ],
          h(
            "button",
            {
              class: "quiet",
              type: "button",
              onclick: () => {
                const at = items.indexOf(i);
                items.splice(at, 1);
                i.box.remove();
                progress();
                toast(`${i.name} left out`, () => {
                  items.splice(at, 0, i);
                  list.insertBefore(i.box, list.children[at] ?? null);
                  progress();
                });
              },
            },
            "Leave out",
          ),
        ),
      );
      return card;
    };
    /** The person says which list a line belongs to. After "I take this" the card still asks for the usual check. */
    const belongs = (i, yes) => {
      const kind = i.under;
      i.under = null;
      i.flags = i.flags.filter((f) => f !== "under");
      if (!yes) return swap(i);
      if (kind === "stopped") {
        i.status = "stopped";
        i.flags = [];
        i.ok = true;
        return swap(i, true);
      }
      items.splice(items.indexOf(i), 1);
      before.push(i);
      i.box.remove();
      progress();
    };
    const swap = (i, next) => {
      const card = draw(i);
      i.box.replaceChildren(card);
      progress();
      if (next) {
        if (!still())
          card.animate([{ transform: "scale(.985)" }, { transform: "none" }], {
            duration: 220,
            easing: EASE.out,
          });
        const open = items.find((x) => !x.ok);
        if (open) open.box.scrollIntoView({ block: "center", behavior: still() ? "auto" : "smooth" });
        else done.focus({ preventScroll: true });
      }
    };
    const edit = (i) => {
      const stays = h("input", { type: "checkbox", checked: true });
      const form = medForm(
        {
          name: i.name,
          ingredients: i.ingredients,
          strength: i.strength,
          plan: i.plan,
          look: i.look,
          each: i.each,
          form: i.form,
        },
        { compact: true },
      );
      sheet(
        "Check this medicine",
        (close) =>
          h(
            "form",
            {
              novalidate: true,
              onsubmit: (e) => {
                e.preventDefault();
                const v = form.read();
                if (!v) return;
                Object.assign(i, v, {
                  ok: true,
                  assumed: false,
                  flags: i.flags.filter((f) => f === "status"),
                });
                if (i.status === "stopped" && !stays.checked) i.status = "now";
                close();
                swap(i, true);
              },
            },
            h("blockquote", { class: "quote" }, h("small", {}, "The paper says"), h("p", {}, i.line)),
            i.status === "stopped" &&
              h("label", { class: "switch" }, stays, h("span", {}, "The paper says to stop this")),
            form.node,
            h(
              "div",
              { class: "row sticky" },
              h("button", { class: "main big", type: "submit" }, "This is right now"),
            ),
          ),
        { wide: true },
      );
    };
    for (const i of items) {
      i.box = h("div", { class: "check-box" }, draw(i));
      list.append(i.box);
    }
    if (!items.length)
      return step(
        h(
          "div",
          { class: "page-head" },
          h("h1", {}, "No medicines found"),
          h("p", {}, "We couldn't find a medicine in this paper. Type them in, or try the words again."),
        ),
        h(
          "div",
          { class: "row" },
          h("a", { class: "main", href: "#/add" }, "Type them in"),
          h(
            "button",
            { class: "quiet", type: "button", onclick: () => choose("", text) },
            "Look at the text",
          ),
        ),
        extras(paper),
      );
    step(
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, `We found ${many(items.length, "medicine")}`),
        h(
          "p",
          {},
          "Hold the paper next to this and check each one. We can misread, so the paper always wins.",
        ),
      ),
      ...(skipped
        ? [h("p", { class: "note" }, "Some pages are pictures we couldn't read. Look at those yourself.")]
        : []),
      list,
      h(
        "p",
        { class: "hint" },
        "Something missing? You can type it in after this. ",
        h(
          "button",
          {
            class: "text-link",
            type: "button",
            onclick: () => sheet("The words we read", h("pre", { class: "raw" }, text)),
          },
          "See all the words we read",
        ),
      ),
      h("div", { class: "row sticky" }, left, done),
    );
    progress();
  }

  // Step 3: what changed
  function changes(items, before, paper, text, skipped) {
    const mine = store.active(),
      old = mine.length ? mine : before,
      rows = compare(old, items),
      keep = new Map(rows.map((r) => [r, true]));
    const card = (r) => {
      const m = r.now ?? r.old,
        line = about(r);
      const toggle =
        r.kind === "stopped" &&
        r.old?.id &&
        h(
          "label",
          { class: "switch" },
          h("input", { type: "checkbox", checked: true, onchange: (e) => keep.set(r, e.target.checked) }),
          h("span", {}, "Move to my stopped list"),
        );
      return h(
        "article",
        { class: "diff " + r.kind },
        pill(r.old?.look ?? m.look ?? lookFor(m.name), { size: 46 }),
        h(
          "div",
          {},
          h("h3", {}, h("span", {}, m.name)),
          line && h("p", {}, line),
          r.what.map((w) =>
            h(
              "p",
              { class: "from-to" },
              h("span", { class: "sr" }, "Before: "),
              h("s", {}, w.from),
              icon("next"),
              h("span", { class: "sr" }, "Now: "),
              h("b", {}, w.to),
            ),
          ),
          toggle,
          (r.kind === "changed" || r.kind === "stopped") &&
            h(
              "details",
              { class: "lines" },
              h("summary", {}, "See both lines"),
              h(
                "p",
                {},
                h("small", {}, "Before"),
                r.old
                  ? (r.old.line ??
                      r.old.source?.line ??
                      [r.old.name, r.old.strength, often(r.old.plan)].filter(Boolean).join(", "))
                  : "Not on the list",
              ),
              h("p", {}, h("small", {}, "New paper"), r.now.line),
            ),
        ),
      );
    };
    const groups = Object.entries(SECTIONS)
      .map(([k, [title, i]]) => {
        const mineRows = rows.filter((r) => r.kind === k);
        return (
          mineRows.length &&
          h(
            "section",
            { class: "group " + k },
            h("h2", {}, icon(i), title, h("span", { class: "badge" }, String(mineRows.length))),
            mineRows.map(card),
          )
        );
      })
      .filter(Boolean);
    const ask = old.length ? [...new Set(questions(rows))] : [],
      picks = new Map(ask.map((q) => [q, true]));
    const asks =
      ask.length > 0 &&
      h(
        "section",
        { class: "group asks" },
        h("h2", {}, icon("question"), "Questions to ask"),
        h(
          "ul",
          { class: "ticks" },
          ask.map((q) =>
            h(
              "li",
              {},
              h(
                "label",
                {},
                h("input", {
                  type: "checkbox",
                  checked: true,
                  onchange: (e) => picks.set(q, e.target.checked),
                }),
                h("span", {}, q),
              ),
            ),
          ),
        ),
      );
    const more = extras(paper);
    const save = h(
      "button",
      {
        class: "main big",
        type: "button",
        onclick: async () => {
          save.disabled = true;
          const put = [],
            person = store.person(),
            day = today(),
            id = store.newId();
          for (const r of rows) {
            const { now, old: was } = r;
            if (!now) continue; // not mentioned: stays exactly as it was
            const source = { line: now.line, day, paper: id },
              mineToo = was?.id ? store.get(was.id) : null;
            if (now.status === "stopped") {
              if (mineToo && keep.get(r)) put.push({ ...mineToo, stoppedOn: day, source });
              continue;
            }
            const values = {
              name: now.name,
              ingredients: now.ingredients.length ? now.ingredients : (mineToo?.ingredients ?? []),
              strength: now.strength || mineToo?.strength || "",
              plan: now.plan ?? mineToo?.plan ?? null,
              each: now.each ?? mineToo?.each ?? null,
              note: now.note || mineToo?.note || "",
              left: now.left ?? mineToo?.left ?? null,
            };
            if (mineToo)
              put.push(
                r.kind === "same"
                  ? { ...mineToo, source }
                  : { ...change(mineToo, day, { ...values, look: mineToo.look }), source },
              );
            else
              put.push({
                id: store.newId(),
                type: "med",
                person: person.id,
                added: day,
                past: [],
                look: now.look,
                ...values,
                source,
              });
          }
          for (const [q, yes] of picks)
            if (yes)
              put.push({ id: store.newId(), type: "question", person: person.id, text: q, day, done: false });
          put.push(...more.collect(person, id));
          put.push({
            id,
            type: "paper",
            person: person.id,
            day,
            paperDay: paper.date,
            text,
            help: paper.help,
          });
          await breath();
          try {
            await store.save(put);
          } finally {
            save.disabled = false;
          }
          store.keepData();
          go("today");
          setTimeout(() => toast("Your list is up to date"), 350);
        },
      },
      old === mine && mine.length ? "Update my list" : "Save my list",
    );
    const top = h(
      "div",
      { class: "page-head" },
      h("h1", {}, old.length ? "What changed?" : "Ready to save"),
      h(
        "p",
        {},
        old.length
          ? `Compared with ${mine.length ? "the list in TLDRx" : "the “before” list on the same paper"}.`
          : "This is your first list, so there's nothing to compare it with yet.",
      ),
    );
    const all = h("div", { class: "groups" }, groups, asks, more);
    step(
      top,
      all,
      h(
        "div",
        { class: "row sticky" },
        h(
          "button",
          { class: "quiet", type: "button", onclick: () => review(items, before, paper, text, skipped) },
          "Back",
        ),
        save,
      ),
    );
    if (old.length) meet(all);
  }
  /** The old and the new list slide together. The words are readable from the first moment; only the cards move. */
  function meet(box) {
    if (still()) return;
    $$(".diff", box)
      .slice(0, 12)
      .forEach((d, i) => {
        const delay = 120 + i * 60,
          slide = (n, frames, duration = 480, more = 0) =>
            n?.animate(frames, { duration, delay: delay + more, easing: EASE.out, fill: "backwards" });
        slide(d, [{ transform: `translateX(${i % 2 ? 46 : -46}px)` }, { transform: "none" }]);
        if (d.matches(".changed"))
          $$(".from-to", d).forEach((p) => {
            slide(p.querySelector("s"), [{ transform: "translateX(18px)" }, { transform: "none" }], 420, 160);
            slide(p.querySelector("b"), [{ transform: "translateY(60%)" }, { transform: "none" }], 420, 220);
          });
        if (d.matches(".stopped")) d.style.setProperty("--wait", delay + 380 + "ms");
      });
    box.classList.add("strike");
  }

  /** Allergies, visits and warnings on the same paper. */
  function extras(paper) {
    const person = store.person(),
      known = new Set(person.allergies.map((a) => a.name.toLowerCase())),
      al = paper.allergies.filter((a) => !known.has(a.toLowerCase())),
      pickA = new Map(al.map((a) => [a, true]));
    const visits = paper.visits.map((v) => ({
      ...v,
      on: true,
      counted: !v.day,
      day: v.day ?? (v.after ? addDays(today(), v.after) : null),
    }));
    const box = h(
      "div",
      { class: "groups" },
      al.length > 0 &&
        h(
          "section",
          { class: "group" },
          h("h2", {}, icon("warn"), "Allergies on the paper"),
          h(
            "ul",
            { class: "ticks" },
            al.map((a) =>
              h(
                "li",
                {},
                h(
                  "label",
                  {},
                  h("input", {
                    type: "checkbox",
                    checked: true,
                    onchange: (e) => pickA.set(a, e.target.checked),
                  }),
                  h("span", {}, `Add ${a} to ${person.name === "Me" ? "my" : person.name + "'s"} allergies`),
                ),
              ),
            ),
          ),
        ),
      visits.length > 0 &&
        h(
          "section",
          { class: "group" },
          h("h2", {}, icon("calendar"), "Visits and tests"),
          h(
            "ul",
            { class: "ticks" },
            visits.map((v, n) =>
              h(
                "li",
                {},
                h(
                  "label",
                  {},
                  h("input", { type: "checkbox", checked: true, onchange: (e) => (v.on = e.target.checked) }),
                  h("span", {}, h("b", {}, v.topic), h("br"), `“${v.line}”`),
                ),
                h(
                  "div",
                  { class: "form-row" },
                  h(
                    "label",
                    { class: "inline" },
                    "Date",
                    h("input", {
                      type: "date",
                      id: "v-" + n,
                      value: v.day ?? "",
                      onchange: (e) => {
                        v.day = e.target.value || null;
                      },
                    }),
                  ),
                  v.unsure &&
                    h(
                      "small",
                      {},
                      v.counted
                        ? "Counted from today. Change it if the paper is older."
                        : v.day
                          ? "Check this date against the paper."
                          : "Pick the date from the paper.",
                    ),
                ),
              ),
            ),
          ),
        ),
      paper.help.length > 0 &&
        h(
          "section",
          { class: "group help" },
          h("h2", {}, icon("phone"), "When to get help"),
          h("p", { class: "hint" }, "Word for word from the paper."),
          h(
            "ul",
            {},
            paper.help.map((l) => h("li", {}, l)),
          ),
        ),
    );
    box.collect = (who, id) => {
      const out = visits
          .filter((v) => v.on && v.day)
          .map((v) => ({
            id: store.newId(),
            type: "visit",
            person: who.id,
            title: v.topic,
            day: v.day,
            time: v.time,
            place: "",
            note: v.line,
            paper: id,
          })),
        add = [...pickA].filter(([, on]) => on).map(([a]) => allergyFrom(a));
      if (add.length) out.push({ ...store.get(who.id), allergies: [...who.allergies, ...add] });
      return out;
    };
    return box;
  }

  choose();
  const leave = () => {
    removeEventListener("beforeunload", unfinished);
    leaving?.();
  };
  return { title: "Read a paper", node, leave };
}
const CALLED = { sulfa: /sul(?:f|ph)(?:a|onamide)/, nsaid: /nsaid|painkiller/ };
/** "Penicillin" is a family as well as a medicine, so relatives are checked too. */
export function allergyFrom(text) {
  const entry = find(text),
    said = text.trim().toLowerCase(),
    family = Object.entries(FAMILIES).find(
      ([id, name]) => (CALLED[id] ?? new RegExp(id)).test(said) || name.toLowerCase() === said,
    )?.[0];
  return {
    name: cap(text.trim()),
    ingredients: entry?.ingredients ?? [],
    ...(family ? { group: family } : {}),
  };
}
/** Where the name and the strength stand in the line, so the eye finds them at once. */
function spot(i) {
  const out = [],
    put = (word) => {
      const at = word ? i.line.toLowerCase().indexOf(word.toLowerCase()) : -1;
      if (at >= 0) out.push([at, at + word.length, 0]);
    };
  put(i.name.split(" ")[0]);
  put(/^[\d.,/]+/.exec(i.strength)?.[0]);
  return out;
}
const row = (k, v) => h("div", {}, h("dt", {}, k), h("dd", { class: v ? null : "blank" }, v ?? "Not found"));
