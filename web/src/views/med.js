import * as store from "../store.js";
import { count, fullDay, h, icon, longWord, shortDay } from "../dom.js";
import { confirm, sheet, toast } from "../motion.js";
import { often, today } from "../schedule.js";
import { spoken } from "../names.js";
import { pill } from "../pill.js";
import { timesLine } from "../medform.js";
import { FOOD, amount } from "./today.js";
import { leaflet, leafletDate, leaflets, linkTo } from "../safety.js";

const PARTS = [["uses", "What it's for"], ["important", "Most important to know"], ["box", "Boxed warning", "Written for doctors"], ["warn", "Warnings"], ["how", "How to take it"], ["missed", "If you miss a dose"], ["avoid", "What to avoid"], ["not", "Who should not take it", "Written for doctors"], ["effects", "Side effects"], ["keep", "How to store it"]];

export default async function ({ rest, go, back }) {
  const med = store.get(rest[0]);
  if (!med) return { title: "Not found", node: h("section", { class: "empty" }, h("h1", {}, "This medicine isn't here"), h("a", { class: "main", href: "#/meds" }, "All medicines")) };
  const info = h("div", { class: "leaflets" }, h("p", { class: "loading" }, "Opening the leaflet…"));
  leaflets().then(() => info.replaceChildren(...sheetsFor(med)), () => info.replaceChildren(h("p", { class: "note" }, "The leaflets couldn't load. Check your connection and open this page again.")));

  const fact = (i, a, b) => h("li", {}, icon(i), h("span", {}, h("b", {}, a), b && h("small", {}, b)));
  const past = [...(med.past ?? [])].reverse(), changes = past.map((v, i) => { const next = past[i - 1] ?? med; return h("li", {}, h("b", {}, shortDay(after(v.until))), h("span", {}, diff(v, next))); });
  const node = h("article", { class: "page narrow med" }, h("header", { class: "med-top" + (longWord(med.name) ? " long" : "") }, h("span", { class: "med-pill", "data-pill": med.id }, pill(med.look, { size: 104 })), h("div", {}, h("h1", {}, med.name), h("p", {}, [med.strength, med.ingredients.map(spoken).join(" + ").toLowerCase() !== med.name.toLowerCase() && med.ingredients.map(spoken).join(" + ")].filter(Boolean).join(" · ")))),
    med.stoppedOn && h("p", { class: "note" }, `Stopped on ${fullDay(med.stoppedOn)}.`),
    h("ul", { class: "facts" }, fact("bell", often(med.plan), med.plan && med.plan.kind !== "prn" ? timesLine(med.plan) : null), med.plan && fact("meds", amount(med, med.plan.times[0].n), "each time"), med.plan?.food && fact("food", FOOD[med.plan.food]), med.plan?.until && fact("calendar", `Until ${fullDay(med.plan.until)}`), med.left != null && fact("box", `${count(med.left)} left`, "in the pack")),
    med.note && h("p", { class: "note" }, med.note),
    h("div", { class: "row" }, h("a", { class: "main", href: "#/edit/" + med.id }, icon("edit"), "Change"), med.left != null && !med.stoppedOn && h("button", { class: "quiet", type: "button", onclick: refill }, icon("box"), "New pack"), med.stoppedOn ? h("button", { class: "quiet", type: "button", onclick: () => { store.put({ ...med, stoppedOn: null }); toast(`${med.name} is back on the list`); go("meds"); } }, "Take it again") : h("button", { class: "quiet", type: "button", onclick: stop }, "Stop")),
    info,
    changes.length > 0 && h("section", { class: "plain" }, h("h2", {}, "Changes"), h("ul", { class: "changes" }, changes)),
    med.source && h("section", { class: "plain" }, h("h2", {}, "Where it came from"), h("blockquote", { class: "quote" }, h("p", {}, med.source.line), h("small", {}, `Read from a paper on ${fullDay(med.source.day)}`))),
    h("button", { class: "text-link danger-text", type: "button", onclick: erase }, "Delete this medicine and its history"));

  function refill() {
    const input = h("input", { type: "number", min: 1, max: 9999, inputmode: "numeric", id: "refill", value: "30" });
    sheet("New pack", (close) => h("form", { onsubmit: (e) => { e.preventDefault(); const old = med.left ?? 0; store.put({ ...store.get(med.id), left: old + Math.max(0, +input.value || 0) }); close(); toast(`${count(old + +input.value)} left now`); } }, h("div", { class: "field" }, h("label", { for: "refill" }, "How many are in it?"), input), h("button", { class: "main", type: "submit" }, "Add to pack")), { onclose: () => dispatchEvent(new HashChangeEvent("hashchange")) });
  }
  async function stop() {
    if (!(await confirm(`Stop ${med.name}?`, "Only stop a medicine if your doctor or pharmacist told you to. It moves to your stopped list, and its history is kept.", "It was stopped", { danger: false }))) return;
    await store.put({ ...store.get(med.id), stoppedOn: today() });
    toast(`${med.name} stopped`, () => store.put({ ...store.get(med.id), stoppedOn: null }));
    back("meds");
  }
  async function erase() {
    if (!(await confirm(`Delete ${med.name}?`, "This also deletes every dose you marked for it. It can't be undone. If you just don't take it any more, choose Stop instead.", "Delete"))) return;
    await store.save([], [med.id, ...store.list("dose", med.person).filter((d) => d.med === med.id).map((d) => d.id)]);
    toast(`${med.name} deleted`);
    back("meds");
  }
  return { title: med.name, node };
}
const after = (day) => new Date(Date.parse(day + "T12:00Z") + 864e5).toISOString().slice(0, 10);
export const diff = (a, b) => [a.name !== b.name && `${a.name} → ${b.name}`, a.strength !== b.strength && `${a.strength || "no strength"} → ${b.strength || "no strength"}`, often(a.plan) !== often(b.plan) && `${often(a.plan)} → ${often(b.plan)}`].filter(Boolean).join(", ") || "Times or amount changed";

function sheetsFor(med) {
  if (!med.ingredients.length) return [h("p", { class: "note" }, "We don't know what's in this medicine, so there is no leaflet here and it isn't part of the safety check. You can add what the pack says under Change.")];
  return med.ingredients.map((i) => {
    const l = leaflet(i);
    if (!l) return h("section", { class: "plain" }, h("h2", {}, spoken(i)), h("p", { class: "note" }, `No official leaflet here for ${spoken(i)}, so it isn't checked either. Read the leaflet in the pack or ask your pharmacist.`));
    return h("section", { class: "plain leaflet" }, h("h2", {}, med.ingredients.length > 1 ? `About ${spoken(i)}` : "From the official leaflet"), h("p", { class: "source" }, `US leaflet for ${i}, ${l.by}, ${fullDay(leafletDate(l.date))}. `, h("a", { href: linkTo(l.id), target: "_blank", rel: "noopener noreferrer" }, "Read all of it")),
      PARTS.filter(([k]) => l[k]).map(([k, title, doctor], n) => h("details", { class: "fold", open: n === 0 }, h("summary", {}, title), ...points(l[k]), (doctor || `plain_${k}` in l) && h("small", {}, "This part of the leaflet is written for doctors."))));
  });
}
/** Leaflets come as one long text. The words stay the same; "•" becomes a real list. */
function points(text) {
  const [first, ...rest] = text.split(/\s*•\s*/).map((t) => t.trim());
  return [first && h("p", {}, first), rest.length > 0 && h("ul", { class: "points" }, rest.filter(Boolean).map((t) => h("li", {}, t)))].filter(Boolean);
}
