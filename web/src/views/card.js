import * as store from "../store.js";
import { fullDay, h, icon, svg } from "../dom.js";
import { sheet, still, toast } from "../motion.js";
import { spoken } from "../names.js";
import { often, today } from "../schedule.js";
import { download } from "../share.js";
import { qr } from "../qr.js";

const HELP = {
  US: { main: "911", poison: ["Poison Help", "1-800-222-1222"] },
  IN: { main: "112", ambulance: ["Ambulance", "108"], poison: ["Poison helpline", "1800 116 117"] },
};
const inside = (m) => {
  const i = m.ingredients.map(spoken).join(" + ");
  return i && i.toLowerCase() !== m.name.toLowerCase() ? ` (${i})` : "";
};

function cardText(who, meds) {
  return [
    `EMERGENCY CARD: ${who.name}`,
    who.born && `Born ${fullDay(who.born)}`,
    who.blood && `Blood group ${who.blood}`,
    `ALLERGIES: ${who.allergies.map((a) => a.name).join(", ") || (who.noAllergies ? "none known" : "not filled in")}`,
    who.conditions.length && `Conditions: ${who.conditions.join(", ")}`,
    `MEDICINES: ${meds.map((m) => `${m.name}${inside(m)}${m.strength ? " " + m.strength : ""}, ${often(m.plan).toLowerCase()}`).join("; ") || "none"}`,
    ...who.contacts.map((c) => `Call ${c.name}${c.who ? ` (${c.who})` : ""}: ${c.phone}`),
    `Updated ${fullDay(today())}`,
  ]
    .filter(Boolean)
    .join("\n");
}
/** Draws a QR code as one path, so it stays sharp at any size. */
export function qrPicture(text, label) {
  const code = qr(text, "M") ?? qr(text, "L");
  if (!code || code.size > 105) return null; // denser than this, phones struggle to read it
  let d = "";
  for (let y = 0; y < code.size; y++)
    for (let x = 0; x < code.size; x++) if (code.dark(x, y)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return svg(
    "svg",
    {
      viewBox: `0 0 ${code.size + 8} ${code.size + 8}`,
      class: "qr",
      role: "img",
      "aria-label": label,
      "shape-rendering": "crispEdges",
    },
    svg("path", { d }),
  );
}

export default async function () {
  const box = h("div", { class: "page" });
  let flipped = false,
    addCode = () => {};
  const draw = () => {
    const who = store.person(),
      meds = store.active(),
      text = cardText(who, meds),
      help = HELP[store.settings().country] ?? HELP.US;
    const line = (k, v, cls) => h("div", { class: cls }, h("dt", {}, k), h("dd", {}, v));
    const allergies =
      who.allergies.map((a) => a.name).join(", ") || (who.noAllergies ? "None known" : "Not filled in");
    const front = h(
      "div",
      { class: "side front" },
      h("header", {}, h("b", {}, "Emergency card"), icon("card")),
      h("h2", {}, who.name === "Me" ? "Add your name" : who.name),
      h(
        "dl",
        {},
        line("Allergies", allergies, "alert"),
        who.blood && line("Blood group", who.blood),
        who.born && line("Born", fullDay(who.born)),
        who.conditions.length > 0 && line("Conditions", who.conditions.join(", ")),
      ),
      who.contacts[0] &&
        h(
          "p",
          { class: "call" },
          icon("phone"),
          h(
            "span",
            {},
            `${who.contacts[0].name}${who.contacts[0].who ? `, ${who.contacts[0].who}` : ""}`,
            h("br"),
            h("b", {}, who.contacts[0].phone),
          ),
        ),
    );
    const rear = h(
      "div",
      { class: "side back" },
      h("header", {}, h("b", {}, "Medicines"), h("small", {}, fullDay(today()))),
      meds.length
        ? h(
            "ul",
            {},
            meds.map((m) =>
              h(
                "li",
                {},
                h("b", {}, m.name),
                ` ${[m.strength, often(m.plan).toLowerCase()].filter(Boolean).join(", ")}`,
                inside(m) && h("small", {}, inside(m).slice(2, -1)),
              ),
            ),
          )
        : h("p", {}, "No medicines saved."),
    );
    const card = h("div", { class: "id-card" + (flipped ? " flipped" : "") }, front, rear),
      holder = h("div", { class: "card-stage" }, card);
    const set = () => {
      front.inert = flipped;
      rear.inert = !flipped;
      turn.lastChild.textContent = flipped ? "Show the front" : "Show the medicines";
    };
    const turn = h(
      "button",
      {
        class: "main",
        type: "button",
        onclick: () => {
          flipped = !flipped;
          card.classList.add("turning");
          card.classList.toggle("flipped", flipped);
          setTimeout(() => card.classList.remove("turning"), 760);
          set();
        },
      },
      icon("undo"),
      "",
    );
    // The card leans a little towards the finger or mouse.
    let frame;
    holder.addEventListener("pointermove", (e) => {
      if (still() || frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        const r = holder.getBoundingClientRect(),
          x = (e.clientX - r.left) / r.width - 0.5,
          y = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty("--tx", `${(-y * 10).toFixed(2)}deg`);
        card.style.setProperty("--ty", `${(x * 14).toFixed(2)}deg`);
      });
    });
    holder.addEventListener("pointerleave", () =>
      ["--tx", "--ty"].forEach((k) => card.style.removeProperty(k)),
    );
    const showQr = () => {
      const pic = qrPicture(text, "Code with the emergency card");
      sheet(
        "Scan to read the card",
        h(
          "div",
          { class: "qr-box" },
          pic ??
            h(
              "p",
              { class: "note" },
              "There's too much on this card for one code. Print it or save the picture instead.",
            ),
          pic && h("p", {}, "It opens as plain text on any phone, even without internet."),
          h(
            "p",
            { class: "hint" },
            "Anyone who scans it can read the medicines, allergies and phone numbers.",
          ),
        ),
      );
    };
    const paper = h(
      "section",
      { class: "wallet", "aria-hidden": "true" },
      front.cloneNode(true),
      rear.cloneNode(true),
    );
    // The printed code takes a moment to work out, so it waits until the page has arrived.
    addCode = () => {
      if (!paper.querySelector(".qr")) paper.append(qrPicture(text, "") ?? "");
    };
    setTimeout(addCode, 600);
    set();
    const missing = [
      who.name === "Me" && "name",
      !who.allergies.length && !who.noAllergies && "allergies",
      !who.contacts.length && "someone to call",
    ].filter(Boolean);
    box.replaceChildren(
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, "Emergency card"),
        h("p", {}, "For an ambulance crew, a new doctor or a pharmacy."),
      ),
      holder,
      h(
        "div",
        { class: "row center" },
        turn,
        h("a", { class: "quiet", href: "#/people/" + who.id }, icon("edit"), "Fill in"),
      ),
      (missing.length > 0 && h("p", { class: "note" }, `Still missing: ${missing.join(", ")}.`)) || "",
      h(
        "section",
        { class: "plain" },
        h("h2", {}, "Keep it with you"),
        h(
          "div",
          { class: "tiles" },
          tile("print", "Print for a wallet", () => window.print()),
          tile("phone", "Lock screen picture", () => lockScreen(who, meds, text)),
          tile("qr", "Show a code", showQr),
        ),
        h(
          "p",
          { class: "hint" },
          "Anyone holding your phone or card can read it. Make a new one when your medicines change.",
        ),
      ),
      h(
        "section",
        { class: "plain" },
        h("h2", {}, "In an emergency"),
        h(
          "div",
          { class: "row" },
          h("a", { class: "danger", href: "tel:" + help.main }, icon("phone"), `Call ${help.main}`),
          Object.values(help)
            .filter(Array.isArray)
            .map(([label, n]) =>
              h("a", { class: "quiet", href: "tel:" + n.replace(/\D/g, "") }, `${label} ${n}`),
            ),
        ),
      ),
      paper,
    );
  };
  draw();
  const print = () => addCode();
  addEventListener("beforeprint", print);
  return {
    title: "Emergency card",
    update: draw,
    leave: () => removeEventListener("beforeprint", print),
    node: box,
  };
}
const tile = (i, text, onclick) =>
  h("button", { class: "tile", type: "button", onclick }, icon(i), h("span", {}, text));

/** A picture sized for a phone's lock screen, with room for the clock at the top. */
async function lockScreen(who, meds, text) {
  const W = 1170,
    H = 2532,
    canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    c = canvas.getContext("2d"),
    font = (size, w = 700) => (c.font = `${w} ${size}px Anek, system-ui, sans-serif`);
  await document.fonts.load("700 40px Anek").catch(() => {});
  c.fillStyle = "#07463e";
  c.fillRect(0, 0, W, H);
  c.fillStyle = "#fcfefd";
  c.beginPath();
  c.roundRect(70, 780, W - 140, 1330, 60);
  c.fill();
  let y = 830;
  // Each line first moves down by its own height, so big and small text never overlap.
  const write = (t, size, colour, w, most = 3) => {
    font(size, w);
    c.fillStyle = colour;
    const lines = [];
    for (const word of String(t).split(" "))
      if (lines.length && c.measureText(`${lines.at(-1)} ${word}`).width <= W - 280)
        lines[lines.length - 1] += ` ${word}`;
      else lines.push(word);
    lines
      .slice(0, most)
      .forEach((l, i) =>
        c.fillText(i === most - 1 && lines.length > most ? l + " …" : l, 140, (y += size * 1.22)),
      );
    return lines.length <= most;
  };
  write("EMERGENCY CARD", 40, "#00694a", 800);
  write(who.name, 84, "#08211d", 800, 1);
  y += 34;
  write("ALLERGIES", 36, "#b3340c", 800);
  let whole = write(
    who.allergies.map((a) => a.name).join(", ") || (who.noAllergies ? "None known" : "Not filled in"),
    56,
    "#08211d",
    700,
    3,
  );
  y += 26;
  if (who.blood) {
    write(`Blood group ${who.blood}`, 48, "#08211d", 600);
    y += 22;
  }
  if (who.contacts[0]) {
    write("CALL", 36, "#45605a", 800);
    write(`${who.contacts[0].name} ${who.contacts[0].phone}`, 52, "#08211d", 700, 2);
    y += 26;
  }
  write("MEDICINES", 36, "#45605a", 800);
  const code = qr(text, "M"),
    room = Math.max(1, Math.min(6, Math.floor(((code ? 1690 : 2060) - y) / 52)));
  meds.slice(0, room).forEach((m) => {
    whole = write(`${m.name}${m.strength ? " " + m.strength : ""}`, 42, "#08211d", 600, 1) && whole;
  });
  if (meds.length > room) {
    write(`and ${meds.length - room} more`, 38, "#45605a", 600);
    whole = false;
  }
  if (code && code.size <= 105) {
    const s = Math.floor(380 / (code.size + 8)),
      side = s * (code.size + 8),
      x0 = W - 110 - side,
      y0 = 2080 - side;
    c.fillStyle = "#fff";
    c.fillRect(x0, y0, side, side);
    c.fillStyle = "#000";
    for (let a = 0; a < code.size; a++)
      for (let b = 0; b < code.size; b++)
        if (code.dark(b, a)) c.fillRect(x0 + (b + 4) * s, y0 + (a + 4) * s, s, s);
  }
  canvas.toBlob((blob) => {
    if (!blob) return toast("The picture couldn't be made. Print the card instead.");
    download("emergency-card.png", blob);
    toast(
      whole
        ? "Picture saved. Set it as your lock screen in the phone's settings."
        : "Picture saved. Not everything fits, so carry the printed card too.",
    );
  });
}
