import * as store from "../store.js";
import { dayLetter, h, icon, shortDay, showTime, svg } from "../dom.js";
import { arrive, nudge, still, toast } from "../motion.js";
import { chips } from "../medform.js";
import { addDays, clock, daysBetween, today } from "../schedule.js";

const field = (name, label, min, max, step = 1) => ({ name, label, min, max, step });
export const kinds = () => {
  const india = store.settings().country === "IN";
  return {
    pressure: {
      title: "Blood pressure",
      unit: "mmHg",
      fields: [
        field("top", "Upper", 50, 280),
        field("low", "Lower", 25, 180),
        { ...field("pulse", "Pulse", 25, 240), optional: true },
      ],
      show: (v) => `${v.top}/${v.low}${v.pulse ? `, pulse ${v.pulse}` : ""}`,
      lines: ["top", "low"],
    },
    sugar: {
      title: "Blood sugar",
      unit: "mg/dL",
      fields: [field("value", "mg/dL", 10, 900)],
      when: ["Before food", "After food", "Bedtime", "Random"],
      show: (v) => `${v.value} mg/dL`,
      lines: ["value"],
    },
    weight: {
      title: "Weight",
      unit: india ? "kg" : "lb",
      fields: [field("value", india ? "kg" : "lb", 1, 1000, 0.1)],
      show: (v) => `${v.value} ${v.unit ?? (india ? "kg" : "lb")}`,
      lines: ["value"],
    },
    pain: {
      title: "Pain",
      unit: "0 to 10",
      fields: [field("value", "0 is none, 10 is the worst", 0, 10)],
      show: (v) => `${v.value} of 10`,
      lines: ["value"],
    },
    note: { title: "How I feel", fields: [], show: (v) => v.text, lines: [] },
  };
};

export default async function ({ rest }) {
  const KINDS = kinds();
  let kind = [rest[0], sessionStorage.getItem("diary")].find((k) => KINDS[k]) ?? "pressure";
  const form = h("div", {}),
    chart = h("div", {}),
    log = h("ul", { class: "log" });
  const pick = (k) => {
    kind = k;
    sessionStorage.setItem("diary", k);
    drawForm();
    draw(true);
  };
  function drawForm() {
    const K = KINDS[kind],
      inputs = K.fields.map((f) =>
        h("input", {
          type: "number",
          id: "d-" + f.name,
          min: f.min,
          max: f.max,
          step: f.step,
          inputmode: "decimal",
        }),
      ),
      note = h("textarea", {
        id: "d-note",
        rows: kind === "note" ? 3 : 1,
        placeholder: kind === "note" ? "Dizzy after lunch, slept badly" : "",
      }),
      day = h("input", { type: "date", id: "d-day", value: today(), max: today() }),
      time = h("input", { type: "time", id: "d-time", value: clock() }),
      error = h("p", { class: "error", role: "alert" });
    let when = K.when?.[0];
    form.replaceChildren(
      h(
        "form",
        {
          class: "panel",
          novalidate: true,
          onsubmit: async (e) => {
            e.preventDefault();
            const values = {};
            for (const [i, f] of K.fields.entries()) {
              const raw = inputs[i].value;
              if (raw === "" && f.optional) continue;
              if (raw === "" || +raw < f.min || +raw > f.max) {
                error.textContent =
                  raw === ""
                    ? "Type the number from the device."
                    : `That looks like a typing mistake. It should be between ${f.min} and ${f.max}.`;
                return nudge(inputs[i]);
              }
              values[f.name] = +raw;
            }
            if (kind === "pressure" && values.low >= values.top) {
              error.textContent = "The upper number should be the bigger one.";
              return nudge(inputs[0]);
            }
            if (kind === "note") {
              if (!note.value.trim()) {
                error.textContent = "Write a few words first.";
                return nudge(note);
              }
              values.text = note.value.trim();
            }
            if (day.value > today()) {
              error.textContent = "That day hasn't come yet.";
              return nudge(day);
            }
            if (when) values.when = when;
            if (kind === "weight") values.unit = K.unit;
            await store.put({
              id: store.newId(),
              type: "entry",
              person: store.person().id,
              kind,
              day: day.value || today(),
              time: time.value || clock(),
              values,
              note: kind === "note" ? "" : note.value.trim(),
            });
            drawForm();
            toast("Saved in your diary");
          },
        },
        K.fields.length > 0 &&
          h(
            "div",
            { class: "numbers" },
            K.fields.map((f, i) =>
              h(
                "div",
                { class: "field" },
                h("label", { for: "d-" + f.name }, f.label + (f.optional ? " (optional)" : "")),
                inputs[i],
              ),
            ),
          ),
        K.when &&
          chips(
            "When",
            K.when.map((w) => [w, w]),
            when,
            (v) => (when = v),
          ),
        h(
          "div",
          { class: "field" },
          h("label", { for: "d-note" }, kind === "note" ? "What did you notice?" : "Note (optional)"),
          note,
        ),
        h(
          "div",
          { class: "two" },
          h("div", { class: "field" }, h("label", { for: "d-day" }, "Day"), day),
          h("div", { class: "field" }, h("label", { for: "d-time" }, "Time"), time),
        ),
        error,
        h("button", { class: "main", type: "submit" }, "Save"),
      ),
    );
  }
  const all = () =>
    store
      .list("entry", store.person().id)
      .filter((e) => e.kind === kind)
      .sort((a, b) => (b.day + b.time).localeCompare(a.day + a.time));
  function draw(animate) {
    const K = KINDS[kind],
      items = all();
    const recent = items.filter(
      (e) => e.day >= addDays(today(), -90) && (kind !== "weight" || (e.values.unit ?? K.unit) === K.unit),
    );
    chart.replaceChildren((K.lines.length && plot(recent.reverse(), K)) || "");
    log.replaceChildren(
      ...items.slice(0, 60).map((e) =>
        h(
          "li",
          {},
          h(
            "div",
            {},
            h("b", {}, K.show(e.values)),
            h(
              "small",
              {},
              [`${dayLetter(e.day)} ${shortDay(e.day)}, ${showTime(e.time)}`, e.values.when, e.note]
                .filter(Boolean)
                .join(" · "),
            ),
          ),
          h(
            "button",
            {
              class: "round",
              type: "button",
              "aria-label": "Delete this entry",
              onclick: async () => {
                await store.save([], [e.id]);
                toast("Entry deleted", () => store.put(e));
              },
            },
            icon("bin"),
          ),
        ),
      ),
    );
    if (!items.length) log.replaceChildren(h("li", { class: "nothing" }, "Nothing here yet."));
    if (animate) arrive([form, chart, log]);
  }
  drawForm();
  draw(false);
  return {
    title: "Diary",
    update: () => draw(false),
    node: h(
      "div",
      { class: "page narrow" },
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, "Diary"),
        h(
          "p",
          {},
          "Your own numbers and notes, ready for the next visit. We don't judge them. Your doctor does.",
        ),
      ),
      chips(
        "What to write down",
        Object.entries(KINDS).map(([k, v]) => [k, v.title]),
        kind,
        pick,
      ),
      form,
      chart,
      log,
    ),
  };
}

/** Numbers over time. One or two lines, each labelled at its end, with no "good" or "bad" zones. */
export function plot(items, K, { animate = true } = {}) {
  if (items.length < 2) return null;
  const W = 640,
    H = 240,
    L = 46,
    R = 74,
    T = 16,
    B = 32,
    first = items[0].day,
    span = Math.max(1, daysBetween(first, items.at(-1).day)),
    at = (e) => daysBetween(first, e.day) + (+e.time.slice(0, 2) * 60 + +e.time.slice(3)) / 1440,
    whole = Math.max(span + 1, 1);
  const values = items.flatMap((e) => K.lines.map((k) => e.values[k])),
    low = Math.min(...values),
    high = Math.max(...values),
    step = [0.5, 1, 2, 5, 10, 20, 50, 100].find((s) => (high - low) / s <= 4) ?? 200,
    a = Math.floor(low / step) * step - (low === high ? step : 0),
    b = Math.max(Math.ceil(high / step) * step, a + step);
  const X = (e) => L + (at(e) / whole) * (W - L - R),
    Y = (v) => T + (1 - (v - a) / (b - a)) * (H - T - B),
    ticks = Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step);
  const names = { top: "Upper", low: "Lower", value: "" };
  const pic = svg(
    "svg",
    {
      viewBox: `0 0 ${W} ${H}`,
      class: "plot",
      role: "img",
      "aria-label": `${K.title}: from ${low} to ${high} between ${shortDay(first)} and ${shortDay(items.at(-1).day)}`,
    },
    ...ticks.map((t) => svg("path", { d: `M${L} ${Y(t)}H${W - R}`, class: "grid" })),
    ...ticks.map((t) => svg("text", { x: L - 8, y: Y(t) + 4, "text-anchor": "end" }, String(+t.toFixed(1)))),
    svg("text", { x: L, y: H - 8 }, shortDay(first)),
    svg("text", { x: W - R, y: H - 8, "text-anchor": "end" }, shortDay(items.at(-1).day)),
    ...K.lines.flatMap((k, n) => {
      const line = svg("path", {
          d: "M" + items.map((e) => `${X(e).toFixed(1)} ${Y(e.values[k]).toFixed(1)}`).join("L"),
          class: "line l" + n,
          pathLength: 1,
        }),
        last = items.at(-1);
      if (animate && !still())
        line.animate(
          [
            { strokeDasharray: "1 1", strokeDashoffset: 1 },
            { strokeDasharray: "1 1", strokeDashoffset: 0 },
          ],
          { duration: 800, easing: "cubic-bezier(.77, 0, .175, 1)" },
        );
      return [
        line,
        ...items.map((e) =>
          svg(
            "circle",
            { cx: X(e), cy: Y(e.values[k]), r: items.length > 40 ? 2 : 4, class: "dot l" + n },
            svg("title", {}, `${shortDay(e.day)}: ${K.show(e.values)}`),
          ),
        ),
        svg(
          "text",
          { x: X(last) + 10, y: Y(last.values[k]) + 5, class: "end" },
          `${names[k]} ${last.values[k]}`.trim(),
        ),
      ];
    }),
  );
  return h("figure", { class: "chart" }, h("figcaption", {}, `${K.title}, ${K.unit}`), pic);
}
