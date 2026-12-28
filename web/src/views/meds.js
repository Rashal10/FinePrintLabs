import * as store from "../store.js";
import { count, h, icon, longWord, shortDay } from "../dom.js";
import { shuffle } from "../motion.js";
import { runsOut, today } from "../schedule.js";
import { stateOf } from "../doses.js";
import { pill } from "../pill.js";
import { summaryLine, timesLine } from "../medform.js";

export default async function () {
  const box = h("div", { class: "med-list" }),
    old = h("div", {}),
    title = h("h1", {});
  const card = (m) => {
    const out = runsOut(m, today(), m.left, (id) => stateOf(id) === "taken");
    return h(
      "a",
      { class: "med-card", href: "#/med/" + m.id, "data-key": m.id },
      h("span", { class: "med-pill", "data-pill": m.id }, pill(m.look, { size: 56 })),
      h(
        "span",
        { class: "med-text" },
        h("b", { class: longWord(m.name) }, m.name),
        h("span", {}, m.stoppedOn ? `Stopped ${shortDay(m.stoppedOn)}` : summaryLine(m)),
        !m.stoppedOn &&
          (m.left != null || m.plan?.kind !== "prn") &&
          h(
            "small",
            {},
            m.left != null
              ? `${timesLine(m.plan)} · ${count(m.left)} left${out ? `, until ${shortDay(out)}` : ""}`
              : timesLine(m.plan),
          ),
      ),
      icon("next"),
    );
  };
  const draw = () => {
    const all = store.meds(),
      now = all.filter((m) => !m.stoppedOn),
      gone = all.filter((m) => m.stoppedOn);
    title.textContent = now.length ? "Medicines" : "No medicines yet";
    shuffle(box, () => box.replaceChildren(...now.map(card)));
    old.replaceChildren(
      ...(gone.length
        ? [
            h(
              "details",
              { class: "fold" },
              h("summary", {}, `Stopped (${gone.length})`),
              h("div", { class: "med-list" }, gone.map(card)),
            ),
          ]
        : []),
    );
  };
  draw();
  return {
    title: "Medicines",
    update: draw,
    node: h(
      "div",
      { class: "page" },
      h("div", { class: "page-head" }, title),
      h(
        "div",
        { class: "row adders" },
        h("a", { class: "main", href: "#/paper" }, icon("camera"), "Read a paper"),
        h("a", { class: "quiet", href: "#/add" }, icon("plus"), "Type one in"),
      ),
      box,
      old,
    ),
  };
}
