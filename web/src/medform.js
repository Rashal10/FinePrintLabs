// The form for one medicine: used when typing one in, editing one, and confirming one read from a paper.

import * as store from "./store.js";
import { $, count, h, showTime } from "./dom.js";
import { nudge, roll, unfold } from "./motion.js";
import { find, names, spoken, strengthsOf, suggest } from "./names.js";
import { change, everyHours, often, today } from "./schedule.js";
import { COLOURS, SHAPES, lookFor, pill } from "./pill.js";

const HOW = [
  ["1", "Once a day"],
  ["2", "Twice a day"],
  ["3", "3 times a day"],
  ["4", "4 times a day"],
  ["prn", "When needed"],
  ["hours", "Every few hours"],
  ["days", "Certain days"],
  ["every", "Every few days"],
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const FOOD = { before: "Before food", after: "After food", with: "With food" };
const UNIT = {
  tablet: ["tablet", "tablets"],
  capsule: ["capsule", "capsules"],
  liquid: ["ml", "ml"],
  drops: ["drop", "drops"],
  inhaler: ["puff", "puffs"],
  injection: ["unit", "units"],
  cream: ["application", "applications"],
  patch: ["patch", "patches"],
  sachet: ["sachet", "sachets"],
};
const EACH = { ml: UNIT.liquid, units: UNIT.injection, teaspoons: ["teaspoon", "teaspoons"] };
/** The word after the number: "tablet", "puffs", "ml". */
export function unit(med, n) {
  const [one, more] = med.each
    ? (EACH[med.each] ?? [med.each, med.each])
    : (UNIT[med.look?.shape] ?? UNIT.tablet);
  return n <= 1 ? one : more;
}
export const amount = (med, n) => `${count(n)} ${unit(med, n)}`;

/** A row of choices where one can be on. Works with a mouse, a finger and the arrow keys. */
export function chips(
  label,
  options,
  value,
  onpick,
  { name = "c" + Math.random().toString(36).slice(2) } = {},
) {
  return h(
    "fieldset",
    { class: "chips" },
    h("legend", {}, label),
    h(
      "div",
      {},
      options.map(([v, text]) =>
        h(
          "label",
          {},
          h("input", { type: "radio", name, value: v, checked: v === value, onchange: () => onpick(v) }),
          h("span", {}, text),
        ),
      ),
    ),
  );
}

/** Returns { node, focus(), read() }. read() gives the finished medicine, or null when something is missing. */
export function medForm(draft, { compact = false } = {}) {
  const slots = store.settings().slots,
    d = {
      ingredients: [],
      strength: "",
      plan: null,
      look: null,
      note: "",
      left: null,
      ...structuredClone(draft),
    };
  let entry = d.name ? find(d.name) : null,
    own = !!draft.look,
    from = d.plan?.from ?? today();
  let kind = kindOf(d.plan),
    times = d.plan?.times?.map((t) => ({ ...t })) ?? [],
    days = d.plan?.days ?? [],
    every = d.plan?.every ?? 2,
    hours = 8;

  const name = h("input", {
    type: "text",
    id: "m-name",
    value: d.name ?? "",
    autocomplete: "off",
    autocapitalize: "words",
    spellcheck: "false",
    role: "combobox",
    "aria-expanded": "false",
    "aria-controls": "m-list",
    "aria-autocomplete": "list",
    placeholder:
      store.settings().country === "IN" ? "Crocin, metformin, Telma…" : "Tylenol, metformin, lisinopril…",
  });
  const options = h("ul", { id: "m-list", class: "options", role: "listbox", hidden: true }),
    what = h("div", { class: "what", "aria-live": "polite" }),
    nameError = h("p", { class: "error", role: "alert" });
  let at = -1,
    shown = [];
  const close = () => {
    options.hidden = true;
    at = -1;
    name.setAttribute("aria-expanded", "false");
    name.removeAttribute("aria-activedescendant");
  };
  const choose = (e) => {
    entry = e;
    name.value =
      e.kind === "ingredient" ? cap(spoken(e.ingredients.length === 1 ? e.ingredients[0] : e.name)) : e.name;
    d.ingredients = e.ingredients;
    close();
    known();
  };
  name.addEventListener("input", async () => {
    entry = null;
    nameError.textContent = "";
    await names().catch(() => {});
    shown = suggest(name.value);
    entry = find(name.value);
    d.ingredients = entry?.ingredients ?? [];
    at = -1;
    options.replaceChildren(
      ...shown.map((e, i) =>
        h(
          "li",
          {
            role: "option",
            id: "m-o" + i,
            "aria-selected": "false",
            onpointerdown: (ev) => {
              ev.preventDefault();
              choose(e);
            },
          },
          h("b", {}, e.kind === "ingredient" ? cap(e.name) : e.name),
          h(
            "small",
            {},
            e.kind === "brand" || e.ingredients.join() !== e.name.toLowerCase()
              ? e.ingredients.map(spoken).join(" + ")
              : "",
          ),
        ),
      ),
    );
    options.hidden = !shown.length;
    name.setAttribute("aria-expanded", String(!!shown.length));
    known();
  });
  name.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !options.hidden) {
      e.stopPropagation();
      e.preventDefault();
      return close();
    }
    if (options.hidden || !["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "Enter") return at >= 0 ? choose(shown[at]) : close();
    at = (at + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length;
    [...options.children].forEach((o, i) => o.setAttribute("aria-selected", String(i === at)));
    name.setAttribute("aria-activedescendant", "m-o" + at);
    options.children[at].scrollIntoView({ block: "nearest" });
  });
  name.addEventListener("blur", () => setTimeout(close, 100));

  // A name we don't know can still be saved. The ingredients on the pack let us check it anyway.
  const inside = h("input", {
    type: "text",
    id: "m-inside",
    value: !entry && d.ingredients.length ? d.ingredients.map(spoken).join(", ") : "",
    placeholder: "For example: ibuprofen, paracetamol",
    autocomplete: "off",
  });
  inside.addEventListener("input", () => {
    d.ingredients = parts(inside.value);
    note();
  });
  const note = () => {
    const ok = parts(inside.value).filter((i) => find(i)),
      all = parts(inside.value);
    insideNote.textContent = !all.length
      ? "Leave this empty if you can't find it. We'll save the medicine but can't check it."
      : ok.length === all.length
        ? `Found: ${ok.map(spoken).join(", ")}`
        : `We don't know ${all.filter((i) => !find(i)).join(", ")}. Check the spelling.`;
  };
  const insideNote = h("small", {});
  const parts = (t) =>
    t
      .split(/,|\+|\band\b|&/)
      .map((s) => s.trim())
      .filter(Boolean)
      .flatMap((s) => find(s)?.ingredients ?? [s.toLowerCase()]);
  const unknown = h(
    "div",
    { class: "field ask", hidden: true },
    h("label", { for: "m-inside" }, "What does the pack say is inside?"),
    inside,
    insideNote,
  );
  function known() {
    const typed = name.value.trim(),
      unsure = typed.length > 2 && !entry;
    what.textContent =
      entry && (entry.kind === "brand" || spoken(entry.ingredients[0]) !== typed.toLowerCase())
        ? `Contains ${entry.ingredients.map(spoken).join(" + ")}`
        : "";
    if (unknown.hidden === unsure) unfold(unknown, unsure);
    if (unsure) note();
    // Same brand name, different medicine in the other country: show both and let the person look at the pack.
    if (entry?.other)
      what.replaceChildren(
        h("span", {}, "This name means different medicines in the US and India. What does your pack say?"),
        h(
          "span",
          { class: "row" },
          [entry, entry.other].map((e) =>
            h(
              "button",
              {
                type: "button",
                class: "quiet small",
                onclick: () => {
                  d.ingredients = e.ingredients;
                  what.textContent = `Contains ${e.ingredients.map(spoken).join(" + ")}`;
                },
              },
              e.ingredients.map(spoken).join(" + "),
            ),
          ),
        ),
      );
    strengths();
    if (!own) {
      d.look = lookFor(name.value || "x", d.form);
      looks();
    }
  }

  const strength = h("input", {
      type: "text",
      id: "m-strength",
      value: d.strength ?? "",
      placeholder: "500 mg",
      autocomplete: "off",
    }),
    usual = h("div", { class: "usual" }),
    strengthNote = h("small", { class: "hint" });
  const strengths = () => {
    const list = strengthsOf(entry);
    usual.replaceChildren(
      ...list.slice(0, 8).map((s) =>
        h(
          "button",
          {
            type: "button",
            "aria-pressed": String(s.replace(",", "") === strength.value.replace(",", "")),
            onclick: () => {
              strength.value = s;
              strengths();
            },
          },
          s,
        ),
      ),
    );
    odd();
  };
  const odd = () => {
    const list = strengthsOf(entry),
      v = strength.value.replace(/,|\s/g, "").toLowerCase(),
      bare = /^\d[\d.]*$/.test(v);
    strengthNote.textContent = bare
      ? "Add the unit from the pack, such as mg or mcg."
      : list.length &&
          v &&
          /^[\d.]+(mg|mcg|units)$/.test(v) &&
          !list.some((s) => s.replace(/,|\s/g, "").toLowerCase() === v)
        ? "This isn't one of the usual US strengths. Check it against the pack."
        : "";
  };
  strength.addEventListener("input", strengths);

  const timesBox = h("div", { class: "times" }),
    extra = h("div", {}),
    whenError = h("p", { class: "error", role: "alert" });
  const defaults = {
    1: ["morning"],
    2: ["morning", "night"],
    3: ["morning", "noon", "night"],
    4: ["morning", "noon", "evening", "night"],
  };
  const n0 = () => times[0]?.n ?? (d.each === "units" ? 10 : d.each === "ml" ? 5 : 1);
  function pick(k) {
    whenError.textContent = "";
    kind = k;
    const n = n0();
    if (defaults[k]) times = defaults[k].map((s) => ({ at: slots[s], n }));
    else if (k === "hours") times = everyHours(hours, slots.morning, n);
    else if (["days", "every", "prn"].includes(k))
      times = times.length === 1 ? times : [{ at: slots.morning, n }];
    drawTimes();
  }
  function stepper(t) {
    const show = h("b", { "aria-live": "polite" }),
      label = h("small", {}),
      least = d.each === "ml" || d.each === "units" ? 1 : 0.5,
      set = (v, up) => {
        t.n = Math.min(d.each ? 200 : 20, Math.max(least, v));
        roll(show, count(t.n), up);
        label.textContent = unit(d, t.n);
      };
    // Whole steps, except around a half tablet.
    const step = (more) => {
      if (d.each) return least;
      return t.n % 1 || (more ? t.n < 1 : t.n <= 1) ? 0.5 : 1;
    };
    set(t.n);
    return h(
      "span",
      { class: "stepper", role: "group", "aria-label": "How much" },
      h(
        "button",
        {
          type: "button",
          "aria-label": "Less",
          onclick: () => set(t.n - step(false), false),
        },
        "−",
      ),
      show,
      label,
      h(
        "button",
        {
          type: "button",
          "aria-label": "More",
          onclick: () => set(t.n + step(true), true),
        },
        "+",
      ),
    );
  }
  function drawTimes() {
    timesBox.replaceChildren(
      ...times.map((t, i) =>
        h(
          "div",
          { class: "time" },
          kind === "prn"
            ? h("span", {}, "Each time")
            : h("input", {
                type: "time",
                value: t.at,
                "aria-label": `Time ${i + 1}`,
                onchange: (e) => {
                  if (e.target.value) t.at = e.target.value;
                },
              }),
          stepper(t),
        ),
      ),
    );
    extra.replaceChildren(
      ...(kind === "hours"
        ? [
            chips(
              "Every",
              [
                [4, "4 hours"],
                [6, "6 hours"],
                [8, "8 hours"],
                [12, "12 hours"],
              ],
              hours,
              (v) => {
                hours = v;
                pick("hours");
              },
            ),
          ]
        : kind === "days"
          ? [
              h(
                "fieldset",
                { class: "chips days" },
                h("legend", {}, "Which days"),
                h(
                  "div",
                  {},
                  DAYS.map((x, i) =>
                    h(
                      "label",
                      {},
                      h("input", {
                        type: "checkbox",
                        checked: days.includes(i),
                        onchange: (e) => {
                          days = e.target.checked ? [...days, i].sort() : days.filter((y) => y !== i);
                          whenError.textContent = "";
                        },
                      }),
                      h("span", {}, x),
                    ),
                  ),
                ),
              ),
            ]
          : kind === "every"
            ? [
                chips(
                  "How often",
                  [
                    [2, "Every other day"],
                    [7, "Once a week"],
                    [14, "Every 2 weeks"],
                    [30, "Every 30 days"],
                  ],
                  every,
                  (v) => (every = v),
                ),
              ]
            : []),
    );
  }
  const start = h("input", { type: "date", id: "m-from", value: from }),
    until = h("input", { type: "date", id: "m-until", value: d.plan?.until ?? "" });
  let food = d.plan?.food ?? "";

  const lookBox = h("div", { class: "looks" });
  d.look ??= lookFor(d.name ?? "x", d.form);
  function looks() {
    const both = d.look.shape === "capsule",
      dots = (k, label) =>
        h(
          "fieldset",
          { class: "dots" },
          h("legend", {}, label),
          h(
            "div",
            {},
            Object.keys(COLOURS).map((c) =>
              h(
                "label",
                {},
                h("input", {
                  type: "radio",
                  name: "m-" + k,
                  checked: d.look[k] === c,
                  "aria-label": c,
                  onchange: () => {
                    own = true;
                    d.look = { ...d.look, [k]: c };
                    show();
                  },
                }),
                h("span", { vars: { "--dot": COLOURS[c][0] } }),
              ),
            ),
          ),
        );
    const big = h("div", { class: "preview" }, pill(d.look, { size: 88 })),
      show = () => {
        big.replaceChildren(pill(d.look, { size: 88 }));
      };
    lookBox.replaceChildren(
      big,
      h(
        "div",
        {},
        chips("Shape", Object.entries(SHAPES), d.look.shape, (v) => {
          own = true;
          d.look = { ...d.look, shape: v };
          looks();
          drawTimes();
        }),
        dots("colour", "Colour"),
        both && dots("second", "Second colour"),
      ),
    );
  }
  const memo = h(
      "textarea",
      { id: "m-note", rows: 2, placeholder: "Dr Rao said to take it with water" },
      d.note ?? "",
    ),
    left = h("input", {
      type: "number",
      id: "m-left",
      min: 0,
      max: 9999,
      step: "any",
      inputmode: "decimal",
      value: d.left ?? "",
      placeholder: "30",
    });
  const field = (id, label, control, ...more) =>
    h("div", { class: "field" }, h("label", { for: id }, label), control, ...more);

  const node = h(
    "div",
    { class: "med-form" },
    h(
      "div",
      { class: "field combo" },
      h("label", { for: "m-name" }, "Name on the pack"),
      name,
      options,
      what,
      nameError,
    ),
    unknown,
    field("m-strength", "Strength", strength, usual, strengthNote),
    h("div", { class: "when-box" }, chips("How often", HOW, kind, pick), extra, timesBox, whenError),
    h(
      "details",
      { class: "more-box", open: !compact && !!(d.note || d.left != null || d.plan?.until || food) },
      h("summary", {}, "Food, dates, look and pack size"),
      chips(
        "With food?",
        [
          ["", "Doesn't matter"],
          ["before", "Before"],
          ["with", "With"],
          ["after", "After"],
        ],
        food,
        (v) => (food = v),
      ),
      h(
        "div",
        { class: "two" },
        field("m-from", "First day", start),
        field("m-until", "Last day, if it ends", until),
      ),
      field(
        "m-left",
        "How many are left in the pack?",
        left,
        h("small", {}, "We'll count down and warn you a week before it runs out."),
      ),
      lookBox,
      field("m-note", "Note to yourself", memo),
    ),
  );

  names()
    .then(() => {
      entry = d.name ? find(d.name) : entry;
      if (entry && !d.ingredients.length) d.ingredients = entry.ingredients;
      if (name.value) known();
    })
    .catch(() => {});
  looks();
  if (kind) drawTimes();

  return {
    node,
    focus: () => name.focus(),
    /** The finished medicine, or null after pointing at what is missing. */
    read() {
      const title = name.value.trim();
      if (!title) {
        nameError.textContent = "Type the name from the pack.";
        nudge(name);
        return null;
      }
      if (!kind) {
        whenError.textContent =
          "Choose how often. If you don't know yet, pick “When needed” and change it later.";
        nudge($(".when-box input", node));
        return null;
      }
      if (kind === "days" && !days.length) {
        whenError.textContent = "Pick at least one day.";
        nudge($(".days input", node));
        return null;
      }
      if (until.value && until.value < start.value) {
        whenError.textContent = "The last day is before the first day.";
        nudge(until);
        return null;
      }
      if (new Set(times.map((t) => t.at)).size < times.length) {
        whenError.textContent = "Two of the times are the same. Change one of them.";
        nudge($(".time input", node));
        return null;
      }
      const plan = {
        kind: kind === "prn" ? "prn" : "daily",
        times: [...times].sort((a, b) => a.at.localeCompare(b.at)),
        from: start.value || today(),
        ...(until.value ? { until: until.value } : {}),
        ...(kind === "days" ? { days } : kind === "every" ? { every } : {}),
        ...(food ? { food } : {}),
        ...(kind === "prn" && d.plan?.gap ? { gap: d.plan.gap } : {}),
      };
      return {
        name: title,
        ingredients: d.ingredients.length ? d.ingredients : (entry?.ingredients ?? []),
        strength: strength.value.trim(),
        plan,
        look: d.look,
        each: d.each ?? null,
        note: memo.value.trim(),
        left: left.value === "" ? null : Math.max(0, +left.value),
      };
    },
  };
}
function kindOf(plan) {
  if (!plan) return null;
  if (plan.kind === "prn") return "prn";
  if (plan.days?.length) return "days";
  if (plan.every > 1) return "every";
  return plan.times.length <= 4 ? String(plan.times.length) : "hours";
}
export const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** Saves a new medicine, or changes one from today on while the past stays as it was. */
export function saveMed(values, old, more = {}) {
  if (!old)
    return store.put({
      id: store.newId(),
      type: "med",
      person: store.person().id,
      added: values.plan?.from && values.plan.from < today() ? values.plan.from : today(),
      past: [],
      ...values,
      ...more,
    });
  const same =
    JSON.stringify([old.name, old.strength, old.plan]) ===
    JSON.stringify([values.name, values.strength, values.plan]);
  return store.put(same ? { ...old, ...values, ...more } : { ...change(old, today(), values), ...more });
}
export const summaryLine = (m) => [m.strength, often(m.plan)].filter(Boolean).join(" · ");
export const timesLine = (plan) =>
  !plan
    ? "No times set"
    : plan.kind === "prn"
      ? "When needed"
      : plan.times.map((t) => showTime(t.at)).join(", ");
