import * as store from "../store.js";
import { count, fullDay, h, icon, many, shortDay, showTime } from "../dom.js";
import { spoken } from "../names.js";
import { addDays, dosesOn, often, today } from "../schedule.js";
import { missed } from "../doses.js";
import { FOOD, amount, chips, timesLine } from "../medform.js";
import { diff } from "./med.js";
import { kinds, plot } from "./diary.js";

export default async function () {
  let days = 30;
  const page = h("article", { class: "sheet-paper" });
  const draw = () => {
    const who = store.person(),
      to = today(),
      from = addDays(to, -days + 1),
      meds = store.active(),
      all = store.meds();
    const changed = all
      .flatMap((m) => [
        ...(m.added >= from && !m.past?.length
          ? [[m.added, `${m.name}${m.strength ? " " + m.strength : ""} was added`]]
          : []),
        ...(m.stoppedOn && m.stoppedOn >= from ? [[m.stoppedOn, `${m.name} was stopped`]] : []),
        ...(m.past ?? [])
          .map((v, i, past) => [addDays(v.until, 1), `${m.name}: ${diff(v, past[i + 1] ?? m)}`])
          .filter(([d]) => d >= from),
      ])
      .sort((a, b) => b[0].localeCompare(a[0]));
    const by = new Map();
    for (const d of missed(who.id, from, to)) by.set(d.med.id, [...(by.get(d.med.id) ?? []), d]);
    const due = (m) => {
      let n = 0;
      for (let d = m.added > from ? m.added : from; d <= to; d = addDays(d, 1)) n += dosesOn([m], d).length;
      return n;
    };
    const needed = store
      .active()
      .filter((m) => m.plan?.kind === "prn")
      .map((m) => [m, store.list("dose", who.id).filter((d) => d.med === m.id && d.prn && d.day >= from)])
      .filter(([, l]) => l.length);
    const asks = store.list("question", who.id).filter((q) => !q.done),
      entries = store
        .list("entry", who.id)
        .filter((e) => e.day >= from)
        .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time)),
      K = kinds();
    page.replaceChildren(
      ...[
        h(
          "header",
          {},
          h(
            "div",
            {},
            h("h2", { class: "name" }, who.name === "Me" ? "My medicines" : who.name),
            h(
              "p",
              {},
              [who.born && `Born ${fullDay(who.born)}`, who.blood && `Blood group ${who.blood}`]
                .filter(Boolean)
                .join(" · "),
            ),
          ),
          h("p", {}, fullDay(to)),
        ),
        h(
          "p",
          { class: "allergy-line" },
          h("b", {}, "Allergies: "),
          who.allergies.map((a) => a.name).join(", ") || (who.noAllergies ? "None known" : "Not filled in"),
        ),
        who.conditions.length > 0 && h("p", {}, h("b", {}, "Conditions: "), who.conditions.join(", ")),
        h(
          "section",
          {},
          h("h2", {}, "Medicines now"),
          meds.length
            ? h(
                "table",
                {},
                h(
                  "thead",
                  {},
                  h(
                    "tr",
                    {},
                    ["Medicine", "Strength", "How much", "When"].map((t) => h("th", { scope: "col" }, t)),
                  ),
                ),
                h(
                  "tbody",
                  {},
                  meds.map((m) =>
                    h(
                      "tr",
                      {},
                      h(
                        "th",
                        { scope: "row" },
                        m.name,
                        m.ingredients.length > 0 &&
                          m.ingredients.map(spoken).join(" + ").toLowerCase() !== m.name.toLowerCase() &&
                          h("small", {}, m.ingredients.map(spoken).join(" + ")),
                      ),
                      h("td", {}, m.strength || "Not known"),
                      h(
                        "td",
                        {},
                        m.plan ? [...new Set(m.plan.times.map((t) => amount(m, t.n)))].join(", ") : "",
                      ),
                      h(
                        "td",
                        {},
                        often(m.plan),
                        m.plan && m.plan.kind !== "prn" && h("small", {}, timesLine(m.plan)),
                        m.plan?.food && h("small", {}, FOOD[m.plan.food]),
                      ),
                    ),
                  ),
                ),
              )
            : h("p", {}, "None saved."),
        ),
        asks.length > 0 &&
          h(
            "section",
            {},
            h("h2", {}, "Questions"),
            h(
              "ol",
              {},
              asks.map((q) => h("li", {}, q.text)),
            ),
          ),
        changed.length > 0 &&
          h(
            "section",
            {},
            h("h2", {}, "Recent changes"),
            h(
              "ul",
              {},
              changed.map(([d, t]) => h("li", {}, h("b", {}, shortDay(d)), ` ${t}`)),
            ),
          ),
        h(
          "section",
          {},
          h("h2", {}, `Doses not marked as taken, last ${days} days`),
          by.size
            ? h(
                "ul",
                {},
                [...by.values()].map((l) =>
                  h(
                    "li",
                    {},
                    h("b", {}, l[0].med.name),
                    ` ${l.length} of ${due(l[0].med)}`,
                    h(
                      "small",
                      {},
                      l
                        .slice(0, 8)
                        .map(
                          (d) =>
                            `${shortDay(d.day)} ${showTime(d.time)}${d.state === "skipped" ? " (skipped)" : ""}`,
                        )
                        .join(", ") + (l.length > 8 ? ` and ${l.length - 8} more` : ""),
                    ),
                  ),
                ),
              )
            : h("p", {}, meds.length ? "None." : "No medicines saved."),
          h("p", { class: "hint" }, "A dose can be taken and not marked."),
        ),
        needed.length > 0 &&
          h(
            "section",
            {},
            h("h2", {}, "Taken when needed"),
            h(
              "ul",
              {},
              needed.map(([m, l]) =>
                h(
                  "li",
                  {},
                  h("b", {}, m.name),
                  ` ${many(l.length, "time")}, ${count(l.reduce((s, d) => s + d.n, 0))} in all`,
                ),
              ),
            ),
          ),
        Object.entries(K).map(([k, v]) => {
          const l = entries.filter((e) => e.kind === k);
          if (!l.length) return null;
          return h(
            "section",
            {},
            h("h2", {}, v.title),
            v.lines.length && l.length > 2 ? plot(l, v, { animate: false }) : null,
            h(
              "p",
              { class: "entries" },
              l
                .slice(-24)
                .map(
                  (e) =>
                    `${shortDay(e.day)}: ${v.show(e.values)}${e.values.when ? ` (${e.values.when.toLowerCase()})` : ""}`,
                )
                .join("; "),
            ),
          );
        }),
        h("footer", {}, "Written down by the patient or carer in TLDRx. Not a medical record."),
      ]
        .flat()
        .filter(Boolean),
    );
  };
  draw();
  return {
    title: "Doctor's page",
    update: draw,
    node: h(
      "div",
      { class: "page" },
      h(
        "div",
        { class: "page-head no-print" },
        h("h1", {}, "Doctor's page"),
        h(
          "p",
          {},
          "Everything a doctor asks about, on one page. Print it, or choose “Save as PDF” in the print window.",
        ),
      ),
      h(
        "div",
        { class: "row no-print" },
        h(
          "button",
          { class: "main", type: "button", onclick: () => window.print() },
          icon("print"),
          "Print or save",
        ),
        chips(
          "Show the last",
          [
            [7, "7 days"],
            [30, "30 days"],
            [90, "90 days"],
          ],
          days,
          (v) => {
            days = v;
            draw();
          },
        ),
      ),
      page,
    ),
  };
}
