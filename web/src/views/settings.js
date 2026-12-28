import * as store from "../store.js";
import { h, icon } from "../dom.js";
import { confirm } from "../motion.js";
import { chips } from "../medform.js";

export default async function () {
  const s = store.settings(),
    SLOT = { morning: "Morning", noon: "Midday", evening: "Evening", night: "Night" };
  const wipe = async () => {
    if (
      !(await confirm(
        "Delete everything?",
        "This removes every person, medicine, dose, diary entry and question from this device. It can't be undone, and we have no copy.",
        "Delete everything",
      ))
    )
      return;
    await store.wipe();
    sessionStorage.clear();
    for (const name of await caches.keys()) await caches.delete(name);
    location.replace("./?home");
  };
  return {
    title: "Settings",
    node: h(
      "div",
      { class: "page narrow" },
      h("div", { class: "page-head" }, h("h1", {}, "Settings")),
      chips(
        "Colours",
        [
          ["auto", "Same as my phone"],
          ["light", "Light"],
          ["dark", "Dark"],
        ],
        s.theme,
        (theme) => store.set({ theme }),
      ),
      chips(
        "Text size",
        [
          [false, "Normal"],
          [true, "Large"],
        ],
        s.big,
        (big) => store.set({ big }),
      ),
      chips(
        "Country",
        [
          ["US", "United States"],
          ["IN", "India"],
        ],
        s.country,
        (country) => store.set({ country }),
      ),
      h(
        "section",
        { class: "plain" },
        h("h2", {}, "Your usual times"),
        h("p", { class: "hint" }, "Used when you add a medicine. Ones you already have keep their times."),
        h(
          "div",
          { class: "slots" },
          Object.entries(SLOT).map(([k, label]) =>
            h(
              "div",
              { class: "field" },
              h("label", { for: "t-" + k }, label),
              h("input", {
                type: "time",
                id: "t-" + k,
                value: s.slots[k],
                onchange: (e) =>
                  e.target.value && store.set({ slots: { ...store.settings().slots, [k]: e.target.value } }),
              }),
            ),
          ),
        ),
      ),
      h(
        "section",
        { class: "plain" },
        h("h2", {}, "Your data"),
        h(
          "p",
          {},
          "Everything is stored in this browser on this device. There's no account and no tracking.",
        ),
        h(
          "div",
          { class: "row" },
          h("a", { class: "quiet", href: "#/backup" }, icon("lock"), "Make a backup"),
          h("button", { class: "danger", type: "button", onclick: wipe }, icon("bin"), "Delete everything"),
        ),
      ),
    ),
  };
}
