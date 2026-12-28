import * as store from "../store.js";
import { h, icon, longDay, shortMonth, showTime } from "../dom.js";
import { nudge, sheet, shuffle, toast } from "../motion.js";
import { today } from "../schedule.js";
import { visitFile } from "../calendar.js";
import { download } from "../share.js";

const inCalendar = (visits) =>
  download("tldrx-visits.ics", visitFile(visits, store.settings().private), "text/calendar");

export default async function () {
  const list = h("div", { class: "med-list" }),
    old = h("div", {});
  const edit = (v) => {
    const field = (id, label, props) => {
      const input = h("input", { id, autocomplete: "off", ...props });
      return [h("div", { class: "field" }, h("label", { for: id }, label), input), input];
    };
    const [a, title] = field("v-title", "What is it?", {
        type: "text",
        value: v?.title ?? "",
        placeholder: "Blood test",
      }),
      [b, day] = field("v-day", "Day", { type: "date", value: v?.day ?? "" }),
      [c, time] = field("v-time", "Time, if you know it", { type: "time", value: v?.time ?? "" }),
      [d, place] = field("v-place", "Where", { type: "text", value: v?.place ?? "" }),
      note = h("textarea", { id: "v-note", rows: 2 }, v?.note ?? ""),
      error = h("p", { class: "error", role: "alert" });
    sheet(v ? "Change visit" : "Add a visit", (close) =>
      h(
        "form",
        {
          novalidate: true,
          onsubmit: async (e) => {
            e.preventDefault();
            if (!title.value.trim()) {
              error.textContent = "Say what it is.";
              return nudge(title);
            }
            if (!day.value) {
              error.textContent = "Pick the day.";
              return nudge(day);
            }
            await store.put({
              ...v,
              id: v?.id ?? store.newId(),
              type: "visit",
              person: store.person().id,
              title: title.value.trim(),
              day: day.value,
              time: time.value || null,
              place: place.value.trim(),
              note: note.value.trim(),
            });
            close();
          },
        },
        a,
        h("div", { class: "two" }, b, c),
        d,
        h("div", { class: "field" }, h("label", { for: "v-note" }, "Note"), note),
        error,
        h(
          "div",
          { class: "row end" },
          v &&
            h(
              "button",
              {
                class: "quiet",
                type: "button",
                onclick: async () => {
                  await store.save([], [v.id]);
                  close();
                  toast("Visit deleted", () => store.put(v));
                },
              },
              "Delete",
            ),
          h("button", { class: "main", type: "submit" }, "Save"),
        ),
      ),
    );
  };
  const card = (v) =>
    h(
      "article",
      { class: "visit", "data-key": v.id },
      h(
        "div",
        { class: "leaf", "aria-hidden": "true" },
        h("small", {}, shortMonth(v.day)),
        h("b", {}, String(+v.day.slice(8))),
      ),
      h(
        "div",
        {},
        h("h2", {}, v.title),
        h("p", {}, [longDay(v.day), v.time && showTime(v.time)].filter(Boolean).join(", ")),
        v.place && h("p", {}, v.place),
        v.note && h("small", {}, v.note),
      ),
      h(
        "div",
        { class: "row" },
        v.day >= today() &&
          h(
            "button",
            { class: "quiet small", type: "button", onclick: () => inCalendar([v]) },
            icon("calendar"),
            "Add to calendar",
          ),
        h("button", { class: "quiet small", type: "button", onclick: () => edit(v) }, "Change"),
      ),
    );
  const draw = () => {
    const all = store
        .list("visit", store.person().id)
        .sort((a, b) => (a.day + (a.time ?? "")).localeCompare(b.day + (b.time ?? ""))),
      next = all.filter((v) => v.day >= today()),
      gone = all.filter((v) => v.day < today()).reverse();
    shuffle(list, () =>
      list.replaceChildren(
        ...(next.length ? next.map(card) : [h("p", { class: "nothing" }, "Nothing planned.")]),
      ),
    );
    old.replaceChildren(
      ...(gone.length
        ? [h("details", { class: "fold" }, h("summary", {}, `Past (${gone.length})`), gone.map(card))]
        : []),
    );
  };
  draw();
  return {
    title: "Visits and tests",
    update: draw,
    node: h(
      "div",
      { class: "page narrow" },
      h("div", { class: "page-head" }, h("h1", {}, "Visits and tests")),
      h(
        "div",
        { class: "row" },
        h("button", { class: "main", type: "button", onclick: () => edit() }, icon("plus"), "Add a visit"),
      ),
      list,
      old,
    ),
  };
}
