import * as store from "../store.js";
import { fullDay, h, icon, longWord, many, svg } from "../dom.js";
import { arrive, still, toast } from "../motion.js";
import { names, spoken } from "../names.js";
import { leafletDate, leaflets, linkTo, safety } from "../safety.js";
import { today } from "../schedule.js";
import { pill } from "../pill.js";

const LEVEL = {
  4: "On the list of most serious pairs",
  3: "The leaflet says not to take these together",
  2: "The leaflet warns about this pair",
  1: "The leaflet mentions this pair",
};

export default async function () {
  const box = h(
    "div",
    { class: "page safety" },
    h("div", { class: "page-head" }, h("h1", {}, "Safety check")),
    h("p", { class: "loading" }, "Opening the leaflets…"),
  );
  const draw = (first) => {
    const who = store.person(),
      meds = store.active();
    if (!meds.length)
      return box.replaceChildren(
        h(
          "div",
          { class: "page-head" },
          h("h1", {}, "Safety check"),
          h(
            "p",
            {},
            "Add your medicines first. Then we look for the same ingredient twice, your allergies, and warnings about each pair.",
          ),
        ),
        h(
          "div",
          { class: "row" },
          h("a", { class: "main", href: "#/paper" }, icon("camera"), "Read a paper"),
          h("a", { class: "quiet", href: "#/add" }, "Type one in"),
        ),
      );
    const { doubles, allergy, clashes, unchecked } = safety(meds, who.allergies),
      big = clashes.filter((c) => c.level > 1),
      small = clashes.filter((c) => c.level === 1),
      total = doubles.length + allergy.length + big.length;
    const ask = (text) =>
      h(
        "button",
        {
          class: "quiet small",
          type: "button",
          onclick: (e) => {
            const mine = store.list("question", who.id);
            if (!mine.some((q) => q.text === text))
              store.put(
                { id: store.newId(), type: "question", person: who.id, text, day: today(), done: false },
                { quiet: true },
              );
            e.currentTarget.replaceChildren(icon("tick"), "On your question list");
            toast("Added to your questions");
          },
        },
        icon("question"),
        "Ask about this",
      );
    const pair = (a, b) =>
      h(
        "span",
        { class: "pair" },
        pill(a.look, { size: 40 }),
        h("i", { "aria-hidden": "true" }),
        pill(b.look, { size: 40 }),
      );
    const quote = (s) =>
      h(
        "blockquote",
        { class: "quote" },
        h("p", {}, s.quote),
        h(
          "small",
          {},
          `US leaflet for ${s.from}, ${fullDay(leafletDate(s.date))}. `,
          h("a", { href: linkTo(s.id), target: "_blank", rel: "noopener noreferrer" }, "Read it"),
        ),
      );
    const clash = (c, i) =>
      h(
        "article",
        { class: "finding level-" + c.level, id: "c-" + i },
        h(
          "header",
          {},
          pair(c.a, c.b),
          h("div", {}, h("h3", {}, `${c.a.name} and ${c.b.name}`), h("p", {}, LEVEL[c.level])),
        ),
        c.says.length
          ? c.says.slice(0, 2).map(quote)
          : h(
              "p",
              { class: "quote" },
              `Experts listed ${spoken(c.x)} with ${spoken(c.y)} among the most serious pairs. Our leaflets for them don't have a sentence we can show. `,
              h(
                "a",
                {
                  href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3422823",
                  target: "_blank",
                  rel: "noopener noreferrer",
                },
                "See the list",
              ),
            ),
        ask(`Is it OK to take ${c.a.name} and ${c.b.name} together?`),
      );
    const parts = [
      h(
        "div",
        { class: "page-head" },
        h(
          "h1",
          {},
          total
            ? `${many(total, "thing")} to ask about`
            : small.length
              ? `${many(small.length, "pair")} mentioned in the leaflets`
              : "Nothing found in our leaflets",
        ),
        h(
          "p",
          {},
          total
            ? "Don't stop a medicine because of this page. Your doctor may have chosen the mix on purpose, so ask."
            : small.length
              ? "No strong warning, but the leaflets name them together. Your pharmacist can tell you if it matters for you."
              : "That isn't a full check. Your pharmacist can do one.",
        ),
      ),
      threads(meds, big, doubles, first),
      allergy.length > 0 &&
        h(
          "section",
          {},
          h("h2", {}, "Allergies"),
          allergy.map((x) =>
            h(
              "article",
              { class: "finding level-4" },
              h(
                "header",
                {},
                pill(x.med.look, { size: 48 }),
                h(
                  "div",
                  {},
                  h("h3", {}, `${x.med.name} and your ${x.allergy.name} allergy`),
                  h(
                    "p",
                    {},
                    x.why === "same"
                      ? `${x.med.name} contains ${x.ingredient}.`
                      : x.why === "family"
                        ? `${x.ingredient} belongs to the same family: ${x.group}.`
                        : `${x.ingredient} is related (${x.group}). Some people react to both.`,
                  ),
                ),
              ),
              h("p", { class: "urgent" }, "Call your doctor or pharmacist before the next dose."),
              ask(`I'm allergic to ${x.allergy.name}. Can I take ${x.med.name}?`),
            ),
          ),
        ),
      doubles.length > 0 &&
        h(
          "section",
          {},
          h("h2", {}, "Same ingredient twice"),
          doubles.map((d) =>
            h(
              "article",
              { class: "finding level-3" },
              h(
                "header",
                {},
                pair(d.a, d.b),
                h(
                  "div",
                  {},
                  h("h3", {}, `${d.a.name} and ${d.b.name}`),
                  h("p", {}, `Both contain ${d.shared.join(" and ")}, so the amounts add up.`),
                ),
              ),
              ask(`${d.a.name} and ${d.b.name} both contain ${d.shared.join(" and ")}. Should I take both?`),
            ),
          ),
        ),
      big.length > 0 && h("section", {}, h("h2", {}, "Medicines that may clash"), big.map(clash)),
      small.length > 0 &&
        h(
          "details",
          { class: "fold", open: !total },
          h("summary", {}, `Also mentioned (${small.length})`),
          h("p", { class: "hint" }, "The leaflets name these pairs without a strong warning."),
          small.map((c, i) => clash(c, big.length + i)),
        ),
      unchecked.length > 0 &&
        h(
          "section",
          { class: "unchecked" },
          h("h2", {}, "Not checked"),
          h("p", {}, "We have no official leaflet for these, so ask your pharmacist about them."),
          h(
            "ul",
            { class: "list" },
            unchecked.map(({ med, missing }) =>
              h(
                "li",
                { class: "line" },
                pill(med.look, { size: 36 }),
                h(
                  "a",
                  { href: "#/med/" + med.id },
                  h("b", {}, med.name),
                  h(
                    "small",
                    {},
                    missing.length ? `No leaflet for ${missing.join(", ")}` : "We don't know what's in it",
                  ),
                ),
                icon("next"),
              ),
            ),
          ),
        ),
      !who.allergies.length &&
        h(
          "p",
          { class: "note" },
          "No allergies are saved. ",
          h("a", { href: "#/people/" + who.id }, "Add them"),
          " so we can check for those too.",
        ),
      h(
        "p",
        { class: "hint" },
        "This compares the text of official US leaflets, and it doesn't know about food, alcohol, your kidneys, your age or pregnancy.",
      ),
    ].filter(Boolean);
    box.replaceChildren(...parts);
    if (first) arrive(parts.slice(2));
  };
  const ready = Promise.all([names(), leaflets()]).then(
    () => draw(true),
    () =>
      box.replaceChildren(
        h(
          "div",
          { class: "page-head" },
          h("h1", {}, "The leaflets didn't load"),
          h("p", {}, "Connect to the internet once and open this page again. After that it works offline."),
        ),
      ),
  );
  await Promise.race([ready, new Promise((r) => setTimeout(r, 120))]);
  return { title: "Safety check", node: box };
}

/** The medicines that may clash, one under the other, with a thread between each pair. */
function threads(meds, clashes, doubles, first) {
  const links = [...clashes.map((c) => [c.a, c.b, c.level]), ...doubles.map((d) => [d.a, d.b, 3])],
    linked = new Set(links.flatMap(([a, b]) => [a.id, b.id]));
  const rows = meds.filter((m) => linked.has(m.id));
  if (rows.length < 2 || rows.length > 16) return null;
  const at = (m) => rows.findIndex((r) => r.id === m.id) + 0.5;
  const lines = links.map(([a, b, level]) => {
    const [y1, y2] = [at(a), at(b)].sort((x, y) => x - y),
      out = 100 - 118 * Math.min(1, 0.45 + (0.55 * (y2 - y1)) / rows.length);
    return svg("path", {
      d: `M100 ${y1}C${out} ${y1} ${out} ${y2} 100 ${y2}`,
      class: "thread level-" + level,
    });
  });
  const pic = h(
    "div",
    { class: "ring", role: "img", "aria-label": links.map(([a, b]) => `${a.name} and ${b.name}`).join("; ") },
    svg("svg", { viewBox: `0 0 100 ${rows.length}`, preserveAspectRatio: "none" }, ...lines),
    rows.map((m) =>
      h("span", { class: "knot" }, pill(m.look, { size: 44 }), h("b", { class: longWord(m.name) }, m.name)),
    ),
  );
  if (first && !still())
    pic.firstChild.animate([{ clipPath: "inset(-4px 0 100% 0)" }, { clipPath: "inset(-4px 0 -4px 0)" }], {
      duration: 800,
      delay: 250,
      easing: "cubic-bezier(.77, 0, .175, 1)",
      fill: "backwards",
    }); // the threads run down the list
  return pic;
}
