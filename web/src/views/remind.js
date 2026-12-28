import * as store from "../store.js";
import { h, icon, many, showTime } from "../dom.js";
import { toast } from "../motion.js";
import { today } from "../schedule.js";
import { reminders } from "../calendar.js";
import { download } from "../share.js";
import { chips } from "../medform.js";

export default async function () {
  const who = store.person(),
    meds = store.active().filter((m) => m.plan && m.plan.kind !== "prn"),
    times = [...new Set(meds.flatMap((m) => m.plan.times.map((t) => t.at)))].sort();
  let early = 0,
    hide = store.settings().private;
  const save = () => {
    store.set({ private: hide }, { quiet: true });
    download(
      "tldrx-reminders.ics",
      reminders(meds, today(), { hide, early, who: store.people().length > 1 ? who.name : "" }),
      "text/calendar",
    );
    toast("Open the file to add it to your calendar");
  };
  return {
    title: "Reminders",
    node: h(
      "div",
      { class: "page narrow" },
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, "Reminders"),
        h("p", {}, "Your own calendar rings at each time, even when TLDRx is closed."),
      ),
      meds.length
        ? h(
            "div",
            { class: "panel" },
            h("p", {}, `${many(meds.length, "medicine")}, at ${times.map(showTime).join(", ")}.`),
            chips(
              "Ring",
              [
                [0, "On time"],
                [10, "10 min early"],
                [30, "30 min early"],
              ],
              early,
              (v) => (early = v),
            ),
            h(
              "label",
              { class: "switch" },
              h("input", { type: "checkbox", checked: hide, onchange: (e) => (hide = e.target.checked) }),
              h("span", {}, "Hide the names. The alert only says “Medicine time”."),
            ),
            h(
              "button",
              { class: "main", type: "button", onclick: save },
              icon("calendar"),
              "Get the calendar file",
            ),
          )
        : h("p", { class: "note" }, "Add a medicine with set times first."),
      h(
        "section",
        { class: "plain" },
        h("h2", {}, "How to add it"),
        h(
          "ul",
          { class: "steps" },
          h(
            "li",
            {},
            h("b", {}, "iPhone: "),
            "open the file and tap Add All. Pick a calendar of its own, named Medicines, so it's easy to remove later.",
          ),
          h(
            "li",
            {},
            h("b", {}, "Android: "),
            "open the file with your calendar app. If Google Calendar won't take it, import it at calendar.google.com on a computer, under Settings, Import.",
          ),
          h("li", {}, h("b", {}, "Computer: "), "open it in Outlook or Apple Calendar."),
        ),
      ),
      h(
        "section",
        { class: "plain" },
        h("h2", {}, "Good to know"),
        h(
          "p",
          {},
          "The calendar doesn't follow later changes. When a medicine changes, delete the old events and add a new file. Some calendars, Google's among them, use their own alert time instead of ours, so test it with the first dose.",
        ),
      ),
    ),
  };
}
