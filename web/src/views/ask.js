import * as store from "../store.js";
import { h, icon, shortDay } from "../dom.js";
import { shuffle, toast } from "../motion.js";
import { today } from "../schedule.js";

export default async function () {
  const list = h("ul", { class: "ticks" }),
    input = h("input", {
      type: "text",
      id: "q-new",
      placeholder: "Can I take this with grapefruit?",
      autocomplete: "off",
    }),
    none = h(
      "p",
      { class: "nothing" },
      "No questions yet. The safety check and “What changed?” add them here too.",
    );
  const draw = () => {
    const all = store
      .list("question", store.person().id)
      .sort((a, b) => a.done - b.done || b.day.localeCompare(a.day));
    none.hidden = all.length > 0;
    shuffle(list, () =>
      list.replaceChildren(
        ...all.map((q) =>
          h(
            "li",
            { "data-key": q.id, class: q.done ? "done" : null },
            h(
              "label",
              {},
              h("input", {
                type: "checkbox",
                checked: q.done,
                onchange: (e) => store.put({ ...q, done: e.target.checked }),
              }),
              h("span", {}, q.text),
            ),
            h(
              "button",
              {
                class: "round",
                type: "button",
                "aria-label": "Delete this question",
                onclick: () => {
                  store.save([], [q.id]);
                  toast("Question deleted", () => store.put(q));
                },
              },
              icon("bin"),
            ),
            q.done &&
              h("input", {
                class: "answer",
                type: "text",
                value: q.answer ?? "",
                placeholder: "What did they say?",
                "aria-label": "The answer",
                onchange: (e) => store.put({ ...store.get(q.id), answer: e.target.value }, { quiet: true }),
              }),
            h("small", {}, shortDay(q.day)),
          ),
        ),
      ),
    );
  };
  draw();
  return {
    title: "Questions",
    update: draw,
    node: h(
      "div",
      { class: "page narrow" },
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, "Questions to ask"),
        h("p", {}, "Tick them off when you have an answer. They're printed on the doctor's page."),
      ),
      h(
        "form",
        {
          class: "form-row grow",
          onsubmit: (e) => {
            e.preventDefault();
            const text = input.value.trim();
            if (!text) return input.focus();
            store.put({
              id: store.newId(),
              type: "question",
              person: store.person().id,
              text,
              day: today(),
              done: false,
            });
            input.value = "";
          },
        },
        h("label", { class: "sr", for: "q-new" }, "New question"),
        input,
        h("button", { class: "main", type: "submit" }, "Add"),
      ),
      list,
      none,
      h("a", { class: "quiet", href: "#/doctor" }, icon("print"), "Doctor's page"),
    ),
  };
}
