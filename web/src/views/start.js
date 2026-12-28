import * as store from "../store.js";
import { h, icon } from "../dom.js";
import { chips } from "../medform.js";

export const COLOURS = ["green", "blue", "coral", "purple", "yellow"];
export const newPerson = (name, order = store.people().length) => ({
  id: store.newId(),
  type: "person",
  name: name.trim() || "Me",
  order,
  colour: COLOURS[order % COLOURS.length],
  allergies: [],
  conditions: [],
  blood: "",
  contacts: [],
  born: "",
});

/** A first guess from the clock and the language. The person can change it. */
export const guessCountry = () =>
  /Calcutta|Kolkata/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ||
  /^hi|-IN$/.test(navigator.language)
    ? "IN"
    : "US";

export default async function ({ go }) {
  let country = guessCountry(),
    who = "Me";
  const name = h("input", {
      type: "text",
      id: "s-name",
      autocomplete: "off",
      autocapitalize: "words",
      placeholder: "Mum",
      maxlength: 24,
    }),
    other = h("div", { class: "field", hidden: true }, h("label", { for: "s-name" }, "Their name"), name);
  const form = h(
    "form",
    {
      class: "start-form",
      onsubmit: async (e) => {
        e.preventDefault();
        const person = newPerson(who === "Me" ? "Me" : name.value);
        await store.save([person, { ...store.settings(), country, person: person.id }]);
        const next = sessionStorage.getItem("next");
        sessionStorage.removeItem("next");
        go(next && !/start|today/.test(next) ? next.replace(/^#\//, "") : "today", { replace: true });
      },
    },
    chips(
      "Where do you live?",
      [
        ["US", "United States"],
        ["IN", "India"],
      ],
      country,
      (v) => (country = v),
    ),
    h("p", { class: "hint" }, "This sets medicine names, dates and the emergency number."),
    chips(
      "Whose medicines are these?",
      [
        ["Me", "Mine"],
        ["Other", "Someone I look after"],
      ],
      who,
      (v) => {
        who = v;
        other.hidden = v === "Me";
        name.required = v !== "Me";
        if (v !== "Me") name.focus();
      },
    ),
    other,
    h("button", { class: "main big", type: "submit" }, "Start"),
  );
  return {
    title: "Start",
    node: h(
      "section",
      { class: "start" },
      h("img", { src: "icon.svg", width: 64, height: 64, alt: "" }),
      h("h1", {}, "Two quick questions"),
      form,
      h(
        "p",
        { class: "privacy" },
        icon("lock"),
        "Everything stays on this device. No account, and nobody else can see it.",
      ),
    ),
  };
}
