import * as store from "../store.js";
import {
  count,
  dayLetter,
  h,
  icon,
  longDay,
  longWord,
  many,
  shortDay,
  showTime,
  weekdayName,
} from "../dom.js";
import { EASE, arrive, fly, roll, sheet, still, toast } from "../motion.js";
import { SLOTS, addDays, clock, dosesOn, isDay, minutes, runsOut, slotOf, today } from "../schedule.js";
import { FOOD, amount } from "../medform.js";
import { mark, prnDoses, stateOf, takeNow } from "../doses.js";
import { pill } from "../pill.js";
import { sky } from "../sky.js";
import { leaflet, leaflets, linkTo } from "../safety.js";

/** "Today", "Yesterday", or the weekday. */
function dayTitle(day) {
  const now = today();
  if (day === now) return "Today";
  if (day === addDays(now, 1)) return "Tomorrow";
  if (day === addDays(now, -1)) return "Yesterday";
  return weekdayName(day);
}

export default async function ({ rest }) {
  let day = isDay(rest[0]) ? rest[0] : today(),
    follow = day === today(),
    drawn = "";
  const who = store.person(),
    heaven = sky();
  const title = h("h1", {}),
    small = h("p", { class: "when" }),
    tally = h("b", { class: "tally" }),
    of = h("span", {}),
    tray = h("div", { class: "tray" }),
    week = h("div", { class: "week", role: "group", "aria-label": "Days" }),
    body = h("div", { class: "day" });
  const hero = h(
    "section",
    { class: "hero" },
    heaven.box,
    h(
      "div",
      { class: "hero-in" },
      small,
      h("div", { class: "head" }, title, heaven.orb),
      h(
        "div",
        { class: "progress" },
        h("p", { class: "tally-line", "aria-live": "polite" }, tally, of),
        tray,
      ),
    ),
    week,
  );
  const node = h("div", { class: "today" }, hero, body);
  const pockets = new Map(); // dose id → its pocket

  const due = () =>
    dosesOn(
      store.meds(who?.id).filter((m) => m.added <= day),
      day,
    );

  function head() {
    const now = today(),
      offset = day === now ? 0 : day < now ? -1 : 1;
    title.textContent = dayTitle(day);
    title.className = title.textContent.length > 6 ? "long" : "";
    small.textContent = longDay(day);
    const m = offset === 0 ? minutes(clock()) : offset < 0 ? 21 * 60 : 7 * 60;
    hero.dataset.phase = heaven.set(m);
    week.replaceChildren(
      ...Array.from({ length: 7 }, (_, i) => addDays(now, i - 3)).map((d) => {
        const all = dosesOn(
            store.meds(who?.id).filter((x) => x.added <= d),
            d,
          ),
          done = all.filter((x) => stateOf(x.id) === "taken").length;
        return h(
          "button",
          {
            type: "button",
            "aria-pressed": String(d === day),
            "aria-label": `${longDay(d)}${all.length ? `, ${done} of ${all.length} taken` : ""}`,
            class: d === now ? "is-today" : null,
            vars: { "--done": all.length ? done / all.length : 0 },
            onclick: () => pick(d),
          },
          h("small", {}, dayLetter(d)),
          h("b", {}, String(+d.slice(8))),
          h("i", { "aria-hidden": "true" }),
        );
      }),
    );
  }
  function tallyUp() {
    const all = due(),
      done = all.filter((d) => stateOf(d.id) === "taken");
    roll(tally, done.length);
    of.textContent = all.length ? ` of ${many(all.length, "dose")} taken` : " doses today";
    if (!all.length) {
      tally.textContent = "No";
      delete tally.dataset.now;
    }
    if (tray.childElementCount !== all.length) tray.replaceChildren(...all.map(() => h("i")));
    return { all, done };
  }
  function pocket(dose) {
    const { med, version } = dose,
      future = day > today(),
      thing = pill(med.look, { size: 58 });
    const foil = h("span", { class: "foil", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i")),
      dome = h(
        "span",
        { class: "dome" },
        h("span", { class: "hole", "aria-hidden": "true" }),
        foil,
        h("span", { class: "inside" }, thing),
      );
    const status = h("span", { class: "status" });
    const button = h(
      "button",
      { type: "button", class: "press", disabled: future, onclick: () => toggle(dose) },
      dome,
    );
    const box = h(
      "li",
      { class: "pocket", "data-key": dose.id },
      button,
      h(
        "button",
        { type: "button", class: "label", onclick: () => details(dose) },
        h("b", { class: longWord(version.name) }, version.name),
        h("span", {}, [version.strength, amount(med, dose.n)].filter(Boolean).join(" · ")),
        status,
      ),
    );
    const set = () => {
      const s = stateOf(dose.id),
        late = !s && day === today() && minutes(clock()) - minutes(dose.time) > 60,
        saved = store.get(dose.id);
      box.dataset.state = s ?? (late ? "late" : "due");
      button.setAttribute("aria-pressed", String(s === "taken"));
      button.setAttribute(
        "aria-label",
        `${version.name}${version.strength ? " " + version.strength : ""}, ${showTime(dose.time)}. ${s === "taken" ? "Taken. Press to undo" : "Mark as taken"}`,
      );
      if (s === "taken") status.textContent = `Taken ${takenAt(saved)}`;
      else if (s === "skipped") status.textContent = "Skipped";
      else status.textContent = (late ? "Was due " : "") + showTime(dose.time);
    };
    set();
    return { box, dome, thing, set, dose };
  }
  const takenAt = (saved) => {
    const t = new Date(saved.at);
    return today(t) === saved.day ? showTime(clock(t)) : shortDay(today(t));
  };

  async function toggle(dose) {
    const p = pockets.get(dose.id);
    if (stateOf(dose.id) === "taken") {
      const from = [...tray.children].find((s) => s.dataset.id === dose.id)?.getBoundingClientRect();
      await mark([dose], null);
      const inside = p.dome.querySelector(".inside");
      inside.style.visibility = "hidden";
      await fly(p.thing, from, p.thing.getBoundingClientRect(), { turn: -300, time: 520 });
      inside.style.visibility = "";
      return;
    }
    pop([p]);
  }
  /** Pushes pills through the foil. The dose is saved first; the show comes after, and can be cut short. */
  async function pop(list) {
    const from = list.map((p) => p.thing.getBoundingClientRect()),
      before = list.map((p) => stateOf(p.dose.id)),
      hold = new Set(list.map((p) => p.dose.id));
    flying = hold;
    navigator.vibrate?.(12);
    const saved = mark(
      list.map((p) => p.dose),
      "taken",
    );
    await Promise.resolve();
    list.forEach((p, i) =>
      setTimeout(async () => {
        const slot = [...tray.children].find((s) => s.dataset.id === p.dose.id);
        if (!still())
          p.dome.animate(
            [
              { transform: "scale(1)" },
              { transform: "scale(.9)", offset: 0.35 },
              { transform: "scale(1.03)", offset: 0.7 },
              { transform: "scale(1)" },
            ],
            { duration: 300, easing: "ease-out" },
          );
        await fly(p.thing, from[i], slot?.getBoundingClientRect());
        hold.delete(p.dose.id);
        if (slot && slot.dataset.id === p.dose.id && !slot.firstChild) {
          slot.replaceChildren(pill(p.dose.med.look, { size: 26 }));
          if (!still())
            slot.animate(
              [{ transform: "scale(1.5)" }, { transform: "scale(.9)" }, { transform: "scale(1)" }],
              { duration: 260, easing: EASE.out },
            );
        }
      }, i * 90),
    );
    await saved;
    toast(list.length === 1 ? `${list[0].dose.version.name} taken` : `${list.length} medicines taken`, () =>
      mark(
        list.map((p) => p.dose),
        before[0],
      ),
    );
  }
  let flying = new Set();

  function strips(all) {
    pockets.clear();
    const now = minutes(clock()),
      isToday = day === today();
    return SLOTS.map(([id, label]) => {
      const mine = all.filter((d) => slotOf(d.time) === id);
      if (!mine.length) return null;
      const items = mine.map((d) => {
          const p = pocket(d);
          pockets.set(d.id, p);
          return p;
        }),
        times = [...new Set(mine.map((d) => showTime(d.time)))];
      const takeAll = h(
        "button",
        { type: "button", class: "take-all", onclick: () => pop(items.filter((p) => !stateOf(p.dose.id))) },
        icon("tick"),
        "Take all",
      );
      const strip = h(
        "section",
        { class: "strip", "aria-label": label, "data-slot": id },
        h("header", {}, h("h2", {}, label), h("span", {}, times.join(", ")), takeAll),
        h(
          "ul",
          { class: "pockets" },
          items.map((p) => p.box),
        ),
      );
      strip.set = () => {
        items.forEach((p) => p.set());
        const open = items.filter((p) => !stateOf(p.dose.id)).length;
        takeAll.hidden = open < 2 || day > today();
        const soon = isToday && mine.some((d) => !stateOf(d.id) && minutes(d.time) - now <= 60);
        if (!open) strip.dataset.state = "done";
        else strip.dataset.state = soon ? "now" : "later";
      };
      strip.set();
      return strip;
    }).filter(Boolean);
  }
  function prn() {
    const list = store.active(who.id).filter((m) => m.plan?.kind === "prn");
    if (!list.length || day !== today()) return null;
    return h(
      "section",
      { class: "plain" },
      h("h2", {}, "When needed"),
      h(
        "ul",
        { class: "list" },
        list.map((m) => {
          const taken = prnDoses(m),
            last = taken[0],
            recent = taken.filter((d) => Date.now() - Date.parse(d.at) < 864e5).length,
            n = m.plan.times[0]?.n ?? 1;
          return h(
            "li",
            { class: "line wrap" },
            pill(m.look, { size: 40 }),
            h(
              "a",
              { href: "#/med/" + m.id },
              h("b", { class: longWord(m.name) }, m.name),
              h(
                "small",
                {},
                last
                  ? `Last taken ${ago(last.at)}${recent > 1 ? `, ${recent} times in 24 hours` : ""}${m.plan.gap ? `. The paper says every ${m.plan.gap} hours at most` : ""}`
                  : [m.strength, m.plan.gap && `every ${m.plan.gap} hours at most`]
                      .filter(Boolean)
                      .join(" · ") || "Not taken yet",
              ),
            ),
            h(
              "button",
              {
                type: "button",
                class: "quiet",
                onclick: async () => toast(`${m.name} taken`, await takeNow(m, n)),
              },
              n === 1 ? "Take one" : `Take ${amount(m, n)}`,
            ),
          );
        }),
      ),
    );
  }
  function notes() {
    const soon = store
        .active(who.id)
        .map((m) => [m, runsOut(m, today(), m.left, (id) => stateOf(id) === "taken")])
        .filter(([, d]) => d && d <= addDays(today(), 7)),
      visits = store
        .list("visit", who.id)
        .filter((v) => v.day && v.day >= today() && v.day <= addDays(today(), 7))
        .sort((a, b) => a.day.localeCompare(b.day)),
      unset = store.active(who.id).filter((m) => !m.plan);
    if (day !== today() || (!soon.length && !visits.length && !unset.length)) return null;
    return h(
      "section",
      { class: "plain" },
      h("h2", {}, "Coming up"),
      h(
        "ul",
        { class: "list" },
        unset.map((m) =>
          h(
            "li",
            { class: "line" },
            icon("warn"),
            h(
              "a",
              { href: "#/edit/" + m.id },
              h("b", {}, `${m.name} has no times yet`),
              h("small", {}, "Set when to take it"),
            ),
            icon("next"),
          ),
        ),
        soon.map(([m, d]) =>
          h(
            "li",
            { class: "line" },
            icon("box"),
            h(
              "a",
              { href: "#/med/" + m.id },
              h(
                "b",
                {},
                m.left > 0
                  ? `${m.name} runs out ${d > addDays(today(), 1) ? shortDay(d) : dayTitle(d).toLowerCase()}`
                  : `${m.name} has run out`,
              ),
              h("small", {}, `${count(m.left)} left`),
            ),
            icon("next"),
          ),
        ),
        visits.map((v) =>
          h(
            "li",
            { class: "line" },
            icon("calendar"),
            h(
              "a",
              { href: "#/visits" },
              h("b", {}, v.title),
              h("small", {}, [longDay(v.day), v.time && showTime(v.time)].filter(Boolean).join(", ")),
            ),
            icon("next"),
          ),
        ),
      ),
    );
  }
  function finished(all, done) {
    if (day !== today() || !all.length || all.some((d) => !stateOf(d.id))) return null;
    const next = dosesOn(store.active(who.id), addDays(day, 1))[0],
      skipped = all.length - done.length;
    return h(
      "section",
      { class: "finished" },
      h("i", { class: "seal", "aria-hidden": "true" }, icon("tick")),
      h(
        "div",
        {},
        h("h2", {}, "Done for today"),
        h(
          "p",
          {},
          [
            skipped ? `${done.length} taken, ${skipped} skipped.` : "Everything is taken.",
            next ? `Next: ${next.version.name} tomorrow at ${showTime(next.time)}.` : "",
          ]
            .filter(Boolean)
            .join(" "),
        ),
      ),
    );
  }

  let list = [],
    extra = h("div", { class: "extra" }),
    end = h("div");
  function draw(animate) {
    head();
    const { all, done } = tallyUp(),
      shape = [
        day,
        ...all.map((d) => d.id + d.n + d.version.name + d.version.strength + JSON.stringify(d.med.look)),
      ].join();
    fillTray(done);
    if (!store.meds(who?.id).length) {
      drawn = "";
      body.replaceChildren(empty());
      return;
    }
    if (shape !== drawn) {
      drawn = shape;
      list = strips(all);
      body.replaceChildren(
        end,
        ...list,
        all.length
          ? ""
          : h(
              "p",
              { class: "nothing" },
              store.meds(who.id).every((m) => day < m.added)
                ? "TLDRx wasn't in use yet."
                : "Nothing to take at a set time.",
            ),
        extra,
      );
      if (animate) arrive([...list, extra]);
    } else list.forEach((s) => s.set());
    const seal = finished(all, done),
      had = end.firstChild;
    if (!!seal !== !!had || (seal && had.textContent !== seal.textContent)) {
      end.replaceChildren(...(seal ? [seal] : []));
      if (seal && !had && !still() && !animate)
        seal.animate(
          [
            { opacity: 0, transform: "perspective(900px) rotateX(-70deg)" },
            { opacity: 1, transform: "perspective(900px) rotateX(0)" },
          ],
          { duration: 620, delay: 500, easing: EASE.out, fill: "backwards" },
        );
    }
    extra.replaceChildren(...[prn(), notes()].filter(Boolean));
  }
  function fillTray(done) {
    const order = done
      .map((d) => store.get(d.id))
      .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
    [...tray.children].forEach((slot, i) => {
      const id = order[i]?.id ?? "";
      if (slot.dataset.id === id) return;
      slot.dataset.id = id;
      slot.replaceChildren(
        ...(id && !flying.has(id) ? [pill(store.get(order[i].med)?.look, { size: 26 })] : []),
      );
    });
  }
  const empty = () =>
    h(
      "section",
      { class: "empty" },
      h(
        "div",
        { class: "empty-pack", "aria-hidden": "true" },
        ["round", "capsule", "oval"].map((shape, i) =>
          pill({ shape, colour: ["yellow", "blue", "pink"][i], second: "white" }, { size: 64 }),
        ),
      ),
      h("h2", {}, `Add ${who.name === "Me" ? "your" : who.name + "'s"} medicines`),
      h("p", {}, "Photograph a hospital paper or prescription, or type them in."),
      h(
        "div",
        { class: "row center" },
        h("a", { class: "main", href: "#/paper" }, icon("camera"), "Read a paper"),
        h("a", { class: "quiet", href: "#/add" }, icon("type"), "Type it in"),
      ),
    );

  function pick(d) {
    if (d === day) return;
    const way = d > day ? 1 : -1;
    day = d;
    follow = d === today();
    draw(false);
    if (!still())
      body.animate(
        [
          { opacity: 0, transform: `translateX(${28 * way}px)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: 300, easing: EASE.out },
      );
  }

  function details(dose) {
    const { med, version } = dose,
      s = stateOf(dose.id),
      future = day > today();
    sheet(version.name, (close) => {
      const act = (state, at) => {
        close();
        mark([dose], state, at);
      };
      const time = h("input", {
          type: "time",
          value: s === "taken" ? clock(new Date(store.get(dose.id).at)) : clock(),
          "aria-label": "Time taken",
        }),
        missedBox = h("div", {});
      if (!future && s !== "taken") missedText(med).then((n) => n && missedBox.append(n));
      return [
        h(
          "div",
          { class: "dose-top" },
          pill(med.look, { size: 72 }),
          h(
            "p",
            {},
            h("b", {}, [version.strength, amount(med, dose.n)].filter(Boolean).join(" · ")),
            h("br"),
            `${longDay(dose.day)}, ${showTime(dose.time)}`,
            version.plan?.food && h("br"),
            version.plan?.food && FOOD[version.plan.food],
          ),
        ),
        med.note && h("p", { class: "note" }, med.note),
        !future &&
          h(
            "div",
            { class: "form-row" },
            h("label", { class: "inline" }, "Taken at", time),
            h(
              "button",
              {
                class: "main",
                type: "button",
                onclick: () => act("taken", new Date(`${dose.day}T${time.value || clock()}`).toISOString()),
              },
              s === "taken" ? "Change time" : "Taken",
            ),
          ),
        !future &&
          h(
            "div",
            { class: "row" },
            s !== "skipped" &&
              h(
                "button",
                { class: "quiet", type: "button", onclick: () => act("skipped") },
                icon("skip"),
                "Skipped",
              ),
            s &&
              h(
                "button",
                { class: "quiet", type: "button", onclick: () => act(null) },
                icon("undo"),
                "Clear",
              ),
          ),
        missedBox,
        h(
          "a",
          { class: "text-link", href: "#/med/" + med.id, onclick: () => close() },
          "About this medicine",
        ),
      ];
    });
  }

  draw(false);
  const timer = setInterval(() => {
      if (follow && day !== today()) day = today();
      draw(false);
    }, 60_000),
    wake = () => !document.hidden && draw(false);
  document.addEventListener("visibilitychange", wake);
  return {
    title: "Today",
    node,
    update: () => draw(false),
    leave: () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    },
  };
}
function ago(at) {
  const m = Math.round((Date.now() - Date.parse(at)) / 6e4);
  if (m < 1) return "just now";
  if (m < 60) return many(m, "minute") + " ago";
  if (m < 1440)
    return many(Math.floor(m / 60), "hour") + (m % 60 >= 5 && m < 720 ? ` ${m % 60} min` : "") + " ago";
  return shortDay(today(new Date(at)));
}
/** The leaflet's own words about a missed dose. If it says nothing, we say so. */
async function missedText(med) {
  try {
    await leaflets();
  } catch {
    return null;
  }
  const found = med.ingredients.map((i) => [i, leaflet(i)]).find(([, l]) => l?.missed),
    only = med.ingredients.length === 1;
  if (!found || !only)
    return h(
      "p",
      { class: "note" },
      h("b", {}, "Missed it? "),
      "The leaflets we have don't say what to do for this medicine. Ask your pharmacist, and don't take a double dose to catch up unless they say so.",
    );
  return h(
    "blockquote",
    { class: "quote" },
    h("b", {}, "If you missed it, the US leaflet says"),
    h("p", {}, found[1].missed),
    h("a", { href: linkTo(found[1].id), target: "_blank", rel: "noopener noreferrer" }, "Read the leaflet"),
  );
}
