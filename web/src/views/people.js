import * as store from "../store.js";
import { face, h, icon, many } from "../dom.js";
import { confirm, nudge, toast } from "../motion.js";
import { names, suggest } from "../names.js";
import { chips } from "../medform.js";
import { FAMILIES } from "../safety.js";
import { COLOURS, newPerson } from "./start.js";
import { allergyFrom } from "./paper.js";

export default async function ({ rest, go, back }) {
  if (!rest[0])
    return {
      title: "People",
      node: h(
        "div",
        { class: "page narrow" },
        h(
          "div",
          { class: "page-head" },
          h("h1", {}, "People"),
          h("p", {}, "Keep a separate list for everyone you look after."),
        ),
        h(
          "div",
          { class: "list" },
          store
            .people()
            .map((p) =>
              h(
                "a",
                { class: "row-link", href: "#/people/" + p.id },
                face(p, true),
                h(
                  "span",
                  {},
                  h("b", {}, p.name),
                  h("small", {}, many(store.active(p.id).length, "medicine")),
                ),
                icon("next"),
              ),
            ),
        ),
        h("a", { class: "main", href: "#/people/new" }, icon("plus"), "Add a person"),
      ),
    };
  const fresh = rest[0] === "new",
    p = fresh ? newPerson(" ") : store.get(rest[0]);
  if (!p) {
    go("people", { replace: true });
    return { title: "People", node: h("div") };
  }
  names().catch(() => {});
  let colour = p.colour,
    blood = p.blood,
    allergies = [...p.allergies],
    none = !!p.noAllergies,
    contacts = p.contacts.length ? structuredClone(p.contacts) : [{ name: "", who: "", phone: "" }];
  const field = (id, label, control, ...more) =>
    h("div", { class: "field" }, h("label", { for: id }, label), control, ...more);
  const name = h("input", {
      type: "text",
      id: "f-name",
      value: fresh || p.name === "Me" ? "" : p.name,
      placeholder: "Full name for the emergency card",
      autocomplete: "off",
      maxlength: 40,
    }),
    error = h("p", { class: "error", role: "alert" }),
    born = h("input", { type: "date", id: "f-born", value: p.born ?? "" }),
    conditions = h(
      "textarea",
      { id: "f-cond", rows: 2, placeholder: "Diabetes, high blood pressure" },
      p.conditions.join(", "),
    );
  const tags = h("ul", { class: "tags" }),
    add = h("input", {
      type: "text",
      id: "f-all",
      placeholder: "Penicillin, ibuprofen, peanuts…",
      autocomplete: "off",
      list: "f-names",
    }),
    hints = h("datalist", { id: "f-names" }),
    noneBox = h("input", {
      type: "checkbox",
      checked: none,
      onchange: (e) => {
        none = e.target.checked;
      },
    });
  const drawTags = () => {
    tags.replaceChildren(
      ...allergies.map((a, i) =>
        h(
          "li",
          {},
          a.name,
          a.group && h("small", {}, ` and other ${FAMILIES[a.group].toLowerCase()}`),
          h(
            "button",
            {
              type: "button",
              "aria-label": `Remove ${a.name}`,
              onclick: () => {
                allergies.splice(i, 1);
                drawTags();
              },
            },
            icon("close"),
          ),
        ),
      ),
    );
    if (allergies.length) {
      none = false;
      noneBox.checked = false;
    }
    noneBox.disabled = allergies.length > 0;
  };
  const take = () => {
    for (const t of add.value.split(/[,;]/))
      if (t.trim() && !allergies.some((a) => a.name.toLowerCase() === t.trim().toLowerCase()))
        allergies.push(allergyFrom(t));
    add.value = "";
    drawTags();
  };
  add.addEventListener("input", () =>
    hints.replaceChildren(
      ...[
        ...Object.values(FAMILIES).filter((f) => f.toLowerCase().includes(add.value.toLowerCase())),
        ...suggest(add.value, 5).map((e) => e.name),
      ].map((v) => h("option", { value: v })),
    ),
  );
  add.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      take();
    }
  });
  const people = h("div", {}),
    drawContacts = () =>
      people.replaceChildren(
        ...contacts.map((c, i) =>
          h(
            "div",
            { class: "contact" },
            ["name", "who", "phone"].map((k) =>
              h("input", {
                type: k === "phone" ? "tel" : "text",
                value: c[k] ?? "",
                placeholder: { name: "Name", who: "Relationship", phone: "Phone" }[k],
                "aria-label": `Contact ${i + 1}, ${{ name: "name", who: "relationship", phone: "phone" }[k]}`,
                autocomplete: "off",
                oninput: (e) => (c[k] = e.target.value),
              }),
            ),
          ),
        ),
        contacts.length < 3
          ? h(
              "button",
              {
                class: "text-link",
                type: "button",
                onclick: () => {
                  contacts.push({ name: "", who: "", phone: "" });
                  drawContacts();
                },
              },
              "Add another",
            )
          : "",
      );
  drawTags();
  drawContacts();
  const node = h(
    "form",
    {
      class: "page narrow",
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        take();
        if (!name.value.trim() && fresh) {
          error.textContent = "Type a name.";
          return nudge(name);
        }
        const saved = {
          ...p,
          name: name.value.trim() || p.name.trim() || "Me",
          colour,
          blood,
          born: born.value,
          allergies,
          noAllergies: none,
          conditions: conditions.value
            .split(/[,\n]/)
            .map((s) => s.trim())
            .filter(Boolean),
          contacts: contacts
            .filter((c) => c.phone.trim())
            .map((c) => ({ name: c.name.trim(), who: c.who.trim(), phone: c.phone.trim() })),
        };
        await store.save([saved, ...(fresh ? [{ ...store.settings(), person: saved.id }] : [])]);
        toast(fresh ? `${saved.name} added` : "Saved");
        if (fresh) go("today");
        else back("card");
      },
    },
    h(
      "div",
      { class: "page-head" },
      h("h1", {}, fresh ? "Add a person" : p.name === "Me" ? "About you" : `About ${p.name}`),
    ),
    field("f-name", "Name", name, error),
    h(
      "fieldset",
      { class: "dots" },
      h("legend", {}, "Colour"),
      h(
        "div",
        {},
        COLOURS.map((c) =>
          h(
            "label",
            {},
            h("input", {
              type: "radio",
              name: "f-colour",
              checked: c === colour,
              "aria-label": c,
              onchange: () => (colour = c),
            }),
            h("span", { class: "face", "data-colour": c }),
          ),
        ),
      ),
    ),
    h(
      "section",
      { class: "plain" },
      h("h2", {}, "Allergies"),
      tags,
      h(
        "div",
        { class: "form-row grow" },
        h("label", { class: "sr", for: "f-all" }, "Add an allergy"),
        add,
        hints,
        h("button", { class: "quiet", type: "button", onclick: take }, "Add"),
      ),
      h("label", { class: "switch" }, noneBox, h("span", {}, "No known allergies")),
    ),
    h(
      "section",
      { class: "plain" },
      h("h2", {}, "For the emergency card"),
      field("f-born", "Date of birth", born),
      chips(
        "Blood group",
        [["", "Not sure"], ...["A+", "A−", "B+", "B−", "AB+", "AB−", "O+", "O−"].map((b) => [b, b])],
        blood,
        (v) => (blood = v),
      ),
      field("f-cond", "Conditions, separated by commas", conditions),
      h("h3", {}, "Who to call"),
      people,
    ),
    h(
      "div",
      { class: "row sticky" },
      !fresh &&
        store.people().length > 1 &&
        h(
          "button",
          {
            class: "text-link danger-text",
            type: "button",
            onclick: async () => {
              if (
                !(await confirm(
                  `Delete ${p.name}?`,
                  "This deletes their medicines, history, diary and questions. It can't be undone.",
                  "Delete",
                ))
              )
                return;
              await store.removePerson(p.id);
              await store.set({ person: store.people()[0].id });
              go("today");
            },
          },
          "Delete person",
        ),
      h("button", { class: "main big", type: "submit" }, "Save"),
    ),
  );
  return { title: fresh ? "Add a person" : p.name, node };
}
