import * as store from "../store.js";
import { fullDay, h, icon, many } from "../dom.js";
import { confirm, nudge, sheet, toast } from "../motion.js";
import { download, isLocked, lock, toLink, unlock } from "../share.js";
import { today } from "../schedule.js";
import { qrPicture } from "./card.js";

export default async function ({ go }) {
  const pass = h("input", { type: "password", id: "b-pass", autocomplete: "new-password", minlength: 8 }),
    again = h("input", { type: "password", id: "b-again", autocomplete: "new-password" }),
    error = h("p", { class: "error", role: "alert" }),
    file = h("input", {
      type: "file",
      class: "sr",
      accept: ".tldrx,.json,application/json",
      onchange: () => file.files[0] && bring(file.files[0]),
    });
  const last = store.settings().lastBackup;
  const make = h(
    "form",
    {
      class: "panel",
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        if (pass.value.length < 8) {
          error.textContent = "Use at least 8 characters.";
          return nudge(pass);
        }
        if (pass.value !== again.value) {
          error.textContent = "The two passwords don't match.";
          return nudge(again);
        }
        error.textContent = "";
        const button = make.querySelector("[type=submit]");
        button.disabled = true;
        try {
          const locked = await lock(store.everything(), pass.value);
          download(`tldrx-${today()}.tldrx`, locked, "application/json");
          await store.set({ lastBackup: today() });
        } finally {
          button.disabled = false;
        }
        pass.value = again.value = "";
        toast("Backup saved to your downloads");
      },
    },
    h("h2", {}, "Make a backup"),
    h(
      "p",
      {},
      "One file with everything, locked with your password. Keep it somewhere safe, or send it to your new phone.",
    ),
    h(
      "div",
      { class: "two" },
      h("div", { class: "field" }, h("label", { for: "b-pass" }, "Password"), pass),
      h("div", { class: "field" }, h("label", { for: "b-again" }, "Same password again"), again),
    ),
    error,
    h("p", { class: "hint" }, "Nobody can open the file without the password, and we can't reset it."),
    h("button", { class: "main", type: "submit" }, icon("lock"), "Save the backup"),
  );

  async function bring(f) {
    const text = await f.text();
    file.value = "";
    if (!isLocked(text))
      return unlock(text, "")
        .then(ask)
        .catch((e) => toast(e.message));
    const input = h("input", { type: "password", id: "r-pass", autocomplete: "off" }),
      wrong = h("p", { class: "error", role: "alert" });
    sheet("Open the backup", (close) =>
      h(
        "form",
        {
          onsubmit: async (e) => {
            e.preventDefault();
            const b = e.currentTarget.querySelector("[type=submit]");
            b.disabled = true;
            try {
              const data = await unlock(text, input.value);
              store.checkBackup(data);
              close();
              await ask(data);
            } catch (x) {
              wrong.textContent = x.message;
              b.disabled = false;
              nudge(input);
            }
          },
        },
        h("div", { class: "field" }, h("label", { for: "r-pass" }, "Password for this backup"), input),
        wrong,
        h("button", { class: "main", type: "submit" }, "Open"),
      ),
    );
  }
  async function ask(data) {
    const has = store.checkBackup(data);
    if (
      !(await confirm(
        "Replace what's here?",
        `The backup from ${fullDay(has.saved.slice(0, 10))} has ${many(has.people, "person", "people")} and ${many(has.meds, "medicine")}. It replaces everything in this app now.`,
        "Replace",
      ))
    )
      return;
    await store.restore(data);
    toast("Backup restored");
    go("today");
  }
  async function code() {
    const who = store.person(),
      data = {
        v: 1,
        name: who.name,
        allergies: who.allergies,
        meds: store.active().map(({ name, ingredients, strength, plan, look, each, note }) => ({
          name,
          ingredients,
          strength,
          plan,
          look,
          each,
          note,
        })),
      };
    const link = await toLink(data, location.href.split("#")[0]),
      pic = link.length < 1300 ? qrPicture(link, "Code with the medicine list") : null;
    sheet(
      `Share ${who.name === "Me" ? "my" : who.name + "'s"} list`,
      h(
        "div",
        { class: "qr-box" },
        pic ?? h("p", { class: "note" }, "This list is too long for one code. Use a backup file instead."),
        h(
          "p",
          {},
          "Scan it with another phone's camera. The list opens there as a copy, and later changes don't follow.",
        ),
        h(
          "p",
          { class: "hint" },
          "The list is inside the code itself and isn't sent to us. Anyone who scans it can read it, so only show it to people you trust.",
        ),
      ),
    );
  }
  return {
    title: "Backup and sharing",
    node: h(
      "div",
      { class: "page narrow" },
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, "Backup and sharing"),
        h(
          "p",
          {},
          last
            ? `Last backup: ${fullDay(last)}.`
            : "Your list is only on this device. If you lose it, a backup is the only way back.",
        ),
      ),
      make,
      h(
        "section",
        { class: "plain" },
        h("h2", {}, "Bring a backup back"),
        h("label", { class: "quiet" }, icon("paper"), "Choose the file", file),
      ),
      h(
        "section",
        { class: "plain" },
        h("h2", {}, "Copy the list to another phone"),
        h("p", {}, "Quick for a short list. History, diary and visits aren't included."),
        h(
          "button",
          { class: "quiet", type: "button", onclick: code, disabled: !store.active().length },
          icon("qr"),
          "Show the code",
        ),
      ),
    ),
  };
}
