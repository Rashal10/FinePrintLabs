import * as store from "../store.js";
import { h, icon } from "../dom.js";
import { nudge, toast } from "../motion.js";
import { fromLink } from "../share.js";
import { isDay, today } from "../schedule.js";
import { pill } from "../pill.js";
import { chips, summaryLine } from "../medform.js";
import { guessCountry, newPerson } from "./start.js";

/** Someone shared a list as a code. It's shown first and only saved when asked. */
export default async function ({ rest, go }) {
  let data;
  try {
    data = await fromLink(rest[0] ?? "");
  } catch (e) {
    return {
      title: "Shared list",
      node: h(
        "section",
        { class: "empty" },
        h("h1", {}, "This code didn't work"),
        h("p", {}, e.message),
        h("a", { class: "main", href: "#/today" }, "Open TLDRx"),
      ),
    };
  }
  const people = store.people(),
    title = String(data.name ?? "Me").slice(0, 40),
    name = h("input", {
      type: "text",
      id: "g-name",
      value: title === "Me" ? "" : title,
      placeholder: "Mum",
      maxlength: 40,
    }),
    error = h("p", { class: "error", role: "alert" }),
    field = h("div", { class: "field" }, h("label", { for: "g-name" }, "Whose list is this?"), name, error);
  let country = store.settings().country ?? guessCountry();
  const text = (v, n = 80) => String(v ?? "").slice(0, n),
    clean = data.meds.slice(0, 60).map((m) => ({
      name: text(m.name),
      ingredients: m.ingredients.map((i) => text(i)),
      strength: text(m.strength, 40),
      plan: goodPlan(m.plan),
      look:
        m.look && typeof m.look === "object"
          ? {
              shape: text(m.look.shape, 20),
              colour: text(m.look.colour, 20),
              second: text(m.look.second, 20),
            }
          : null,
      each: m.each ? text(m.each, 20) : null,
      note: text(m.note, 400),
      left: null,
    }));
  return {
    title: "Shared list",
    node: h(
      "section",
      { class: "page narrow" },
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, "A shared medicine list"),
        h("p", {}, "This is a copy. Check it against the packs before you use it."),
      ),
      h(
        "ul",
        { class: "list" },
        clean.map((m) =>
          h(
            "li",
            { class: "line" },
            pill(m.look, { size: 40 }),
            h("span", {}, h("b", {}, m.name), h("small", {}, summaryLine(m))),
          ),
        ),
      ),
      field,
      !people.length &&
        chips(
          "Where do you live?",
          [
            ["US", "United States"],
            ["IN", "India"],
          ],
          country,
          (v) => (country = v),
        ),
      h(
        "div",
        { class: "row" },
        h(
          "button",
          {
            class: "main big",
            type: "button",
            onclick: async () => {
              if (!name.value.trim()) {
                error.textContent = "Type a name.";
                return nudge(name);
              }
              const person = {
                ...newPerson(name.value),
                allergies: (Array.isArray(data.allergies) ? data.allergies : [])
                  .filter((a) => typeof a?.name === "string")
                  .slice(0, 30)
                  .map((a) => ({
                    name: text(a.name),
                    ingredients: Array.isArray(a.ingredients) ? a.ingredients.map((i) => text(i)) : [],
                    ...(a.group ? { group: text(a.group, 20) } : {}),
                  })),
              };
              await store.save([
                person,
                { ...store.settings(), country, person: person.id },
                ...clean.map((m) => ({
                  id: store.newId(),
                  type: "med",
                  person: person.id,
                  added: today(),
                  past: [],
                  ...m,
                  plan: m.plan && { ...m.plan, from: m.plan.every > 1 ? m.plan.from : today() },
                })),
              ]);
              toast(`${person.name}'s list was added`);
              go("today", { replace: true });
            },
          },
          icon("plus"),
          "Save as a new person",
        ),
        people.length > 0 && h("a", { class: "quiet", href: "#/today" }, "No thanks"),
      ),
    ),
  };
}
/** Only a plan with sensible times gets in; anything else is left for the person to fill in. */
function goodPlan(p) {
  if (
    !p ||
    !["daily", "prn"].includes(p.kind) ||
    !Array.isArray(p.times) ||
    !p.times.length ||
    p.times.length > 12 ||
    !p.times.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t?.at) && t.n > 0 && t.n <= 200)
  )
    return null;
  return {
    kind: p.kind,
    times: p.times.map((t) => ({ at: t.at, n: +t.n })),
    from: isDay(p.from) ? p.from : today(),
    ...(isDay(p.until) ? { until: p.until } : {}),
    ...(Array.isArray(p.days) ? { days: p.days.filter((d) => Number.isInteger(d) && d >= 0 && d < 7) } : {}),
    ...(p.every > 1 && p.every < 400 ? { every: Math.round(p.every) } : {}),
    ...(p.kind === "prn" && p.gap > 0 && p.gap <= 72 ? { gap: +p.gap } : {}),
    ...(["before", "after", "with"].includes(p.food) ? { food: p.food } : {}),
  };
}
