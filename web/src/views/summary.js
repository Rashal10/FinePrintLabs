import * as store from "../store.js";
import { $$, h, icon, many, marked } from "../dom.js";
import { arrive, nudge, still } from "../motion.js";
import { check } from "../check.js";

export default async function () {
  const papers = store.list("paper", store.person().id).sort((a, b) => b.day.localeCompare(a.day));
  const note = h("textarea", { id: "s-note", rows: 9, placeholder: "Paste the doctor's text" }),
    sum = h("textarea", { id: "s-sum", rows: 9, placeholder: "Paste the short version" }),
    error = h("p", { class: "error", role: "alert" }),
    out = h("div", { "aria-live": "polite" });
  if (papers[0]) note.value = papers[0].text;
  const run = (e) => {
    e.preventDefault();
    for (const [box, what] of [
      [note, "original"],
      [sum, "summary"],
    ])
      if (box.value.trim().length < 10) {
        error.textContent = `Paste the ${what} first.`;
        return nudge(box);
      }
    error.textContent = "";
    const { issues } = check(note.value, sum.value),
      at = (key) => issues.flatMap((x, i) => (x[key] ? [[...x[key], i]] : []));
    const view = h(
      "div",
      { class: "sides" },
      h("div", {}, h("h3", {}, "Summary"), h("p", { class: "text" }, marked(sum.value, at("summary")))),
      h("div", {}, h("h3", {}, "Original"), h("p", { class: "text" }, marked(note.value, at("note")))),
    );
    const light = (i) => {
      $$("mark", view).forEach((m) => m.classList.toggle("on", m.dataset.i === String(i)));
      list.childNodes.forEach((b, n) => b.firstChild.setAttribute("aria-pressed", String(n === i)));
      $$("mark.on", view).forEach((m) => {
        const box = m.closest(".text");
        box.scrollTo({
          top: m.offsetTop - box.offsetTop - box.clientHeight / 2,
          behavior: still() ? "auto" : "smooth",
        });
      });
    };
    const list = h(
      "ul",
      { class: "issues" },
      issues.map((x, i) =>
        h(
          "li",
          {},
          h(
            "button",
            { type: "button", "aria-pressed": "false", onclick: () => light(i) },
            icon("warn"),
            h("span", {}, h("b", {}, x.title), h("small", {}, x.text)),
          ),
        ),
      ),
    );
    out.replaceChildren(
      h(
        "h2",
        {},
        issues.length ? `${many(issues.length, "difference")} to check` : "We found no differences",
      ),
      h(
        "p",
        { class: "hint" },
        issues.length
          ? "Tap one to see both places. The original is what counts."
          : "That isn't proof that the summary is right. This check follows fixed rules and misses some mistakes, so read both yourself.",
      ),
      list,
      view,
    );
    arrive([...out.children, ...list.children]);
    out.scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" });
  };
  return {
    title: "Check a summary",
    node: h(
      "div",
      { class: "page" },
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, "Check a summary"),
        h(
          "p",
          {},
          "Someone, or some app, made your doctor's text shorter. See if the doses, times and “stop” words survived.",
        ),
      ),
      h(
        "form",
        { novalidate: true, onsubmit: run },
        h(
          "div",
          { class: "two" },
          h("div", { class: "field" }, h("label", { for: "s-note" }, "The original"), note),
          h("div", { class: "field" }, h("label", { for: "s-sum" }, "The summary"), sum),
        ),
        error,
        h("button", { class: "main", type: "submit" }, "Compare"),
      ),
      out,
    ),
  };
}
