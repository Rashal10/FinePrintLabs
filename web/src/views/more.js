import * as store from "../store.js";
import { h, icon, shortDay } from "../dom.js";

export default async function () {
  const who = store.person().id,
    asks = store.list("question", who).filter((q) => !q.done).length,
    last = store.settings().lastBackup;
  const item = (to, i, title, text) =>
    h(
      "a",
      { class: "row-link", href: "#/" + to },
      icon(i),
      h("span", {}, h("b", {}, title), text && h("small", {}, text)),
      icon("next"),
    );
  const group = (title, ...items) =>
    h("section", { class: "plain" }, h("h2", {}, title), h("div", { class: "list" }, items));
  return {
    title: "More",
    node: h(
      "div",
      { class: "page narrow" },
      h("div", { class: "page-head" }, h("h1", {}, "More")),
      group(
        "For the next visit",
        item("doctor", "print", "Doctor's page", "Your list, changes and missed doses, ready to print"),
        item("ask", "question", "Questions to ask", asks ? `${asks} open` : null),
        item("visits", "calendar", "Visits and tests"),
        item("diary", "chart", "Diary", "Blood pressure, sugar, weight, pain and notes"),
      ),
      group(
        "Papers",
        item("paper", "camera", "Read a paper"),
        item("summary", "search", "Check a summary", "Compare a plain-words summary with the original"),
      ),
      group(
        "This app",
        item("remind", "bell", "Reminders", "Put your times in the phone's calendar"),
        item("people", "people", "People"),
        item(
          "backup",
          "lock",
          "Backup and sharing",
          last ? `Last backup ${shortDay(last)}` : "Not backed up yet",
        ),
        item("settings", "gear", "Settings"),
        item("about", "warn", "About TLDRx", "Where the information comes from"),
      ),
    ),
  };
}
