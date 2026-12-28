import * as store from "../store.js";
import { h } from "../dom.js";
import { toast } from "../motion.js";
import { medForm, saveMed } from "../medform.js";

export default async function ({ rest, go, back }) {
  const old = rest[0] ? store.get(rest[0]) : null,
    form = medForm(old ?? {});
  const node = h(
    "form",
    {
      class: "page narrow",
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const values = form.read();
        if (!values) return;
        await saveMed(values, old);
        toast(old ? `${values.name} changed` : `${values.name} added`);
        if (old) back("med/" + old.id);
        else go("today");
      },
    },
    h("div", { class: "page-head" }, h("h1", {}, old ? "Change medicine" : "Add a medicine")),
    old &&
      h("p", { class: "hint" }, "Changes count from today. What you already took stays in your history."),
    form.node,
    h(
      "div",
      { class: "row sticky" },
      h("button", { class: "main big", type: "submit" }, old ? "Save changes" : "Add medicine"),
    ),
  );
  if (!old) requestAnimationFrame(() => setTimeout(form.focus, 350));
  return { title: old ? "Change medicine" : "Add a medicine", node };
}
