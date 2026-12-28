import * as store from "./store.js";
import { $, face, h, icon, many } from "./dom.js";
import { arrive, sheet, toast, turn } from "./motion.js";
import { names, setCountry } from "./names.js";
import { leaflets } from "./safety.js";

const TABS = { today: "Today", meds: "Medicines", check: "Check", card: "Card", more: "More" };
// The other screens, and the tab each one belongs to.
const UNDER = {
  meds: ["med", "add", "edit", "paper"],
  more: ["ask", "visits", "diary", "doctor", "summary", "people", "backup", "settings", "remind", "about"],
  today: ["start", "get"],
};
const PARENT = Object.fromEntries(
  Object.entries(UNDER).flatMap(([tab, names]) => names.map((n) => [n, tab])),
);
const isTab = (name) => Object.hasOwn(TABS, name),
  isScreen = (name) => isTab(name) || Object.hasOwn(PARENT, name),
  isBare = (name) => name === "start" || name === "get";
// The builder adds the version to this address.
const file = (v) => `./views/${v}.js`;

const main = $("#main"),
  nav = $("#nav"),
  top = $("#top");
let now = { name: null, view: null },
  seen = [],
  turnNo = 0;

export const go = (path, { replace = false } = {}) => {
  if (replace) {
    history.replaceState(null, "", "#/" + path);
    show();
  } else location.hash = "#/" + path;
};
export const back = (to = "today") => (seen.length > 1 ? history.back() : go(to, { replace: true }));

const parts = () =>
  location.hash
    .replace(/^#\/?/, "")
    .split("/")
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });

/** Which way the new page comes in. */
function direction(name, key) {
  if (now.name === null) return null;
  if (seen.at(-2) === key) return "back";
  if (isTab(name)) return isTab(now.name) ? "tab" : "back";
  return "deeper";
}

async function show() {
  let [name, ...rest] = parts();
  const mine = ++turnNo;
  if (!isScreen(name)) name = "today";
  if (!store.settings().country && !["start", "get", "about"].includes(name)) {
    sessionStorage.setItem("next", location.hash);
    return go("start", { replace: true });
  }
  const key = [name, ...rest].join("/"),
    kind = direction(name, key);
  if (seen.at(-2) === key) seen.pop();
  else if (seen.at(-1) !== key) seen.push(key);
  let page;
  try {
    const { default: build } = await screen(name);
    if (mine !== turnNo) return;
    page = await build({ rest, go, back, refresh: () => draw(name, rest) });
  } catch (error) {
    console.error(error);
    page = {
      title: "Something went wrong",
      node: h(
        "section",
        { class: "empty" },
        h("h1", {}, "This page didn't open"),
        h("p", {}, "Your medicines are still saved. Check your connection and try again."),
        h("button", { class: "main", type: "button", onclick: () => location.reload() }, "Try again"),
      ),
    };
  }
  if (mine !== turnNo) return;
  const change = () => {
    place(name, page);
    scrollTo(0, 0);
  };
  if (kind) turn(kind, change);
  else {
    change();
    arrive([...page.node.children]);
  }
  if (kind) main.focus({ preventScroll: true });
}
function place(name, page) {
  now.view?.leave?.();
  now = { name, view: page };
  main.className = "view-" + name;
  main.replaceChildren(page.node);
  document.title = (page.title ? page.title + " · " : "") + "TLDRx";
  bars(name, page);
}
// A phone on a weak signal can lose one file, so it gets a second try before the person sees an error.
async function screen(name) {
  const from = file(name === "edit" ? "add" : name);
  try {
    return await import(from);
  } catch {
    await new Promise((r) => setTimeout(r, 700));
    return import(from + "&again");
  }
}
/** Builds the page that is open again, in place. */
async function draw(name, rest) {
  const mine = turnNo,
    { default: build } = await screen(name),
    page = await build({ rest, go, back, refresh: () => draw(name, rest) });
  if (mine !== turnNo) return;
  const y = scrollY;
  place(name, page);
  scrollTo(0, y);
}

function bars(name, page) {
  const tab = PARENT[name] ?? name,
    bare = isBare(name);
  document.body.classList.toggle("bare", bare);
  if (!nav.firstChild) {
    nav.append(
      h(
        "a",
        { class: "logo", href: "./?home" },
        h("img", { src: "icon.svg", width: 30, height: 30, alt: "" }),
        "TLDRx",
      ),
      h(
        "div",
        { class: "tabs" },
        h("i", { class: "marker", "aria-hidden": "true" }),
        Object.entries(TABS).map(([id, label]) =>
          h("a", { href: "#/" + id, "data-tab": id }, icon(id), h("span", {}, label)),
        ),
      ),
    );
  }
  let at = -1;
  nav.querySelectorAll("[data-tab]").forEach((a, i) => {
    if (a.dataset.tab === tab) {
      a.setAttribute("aria-current", "page");
      at = i;
    } else a.removeAttribute("aria-current");
  });
  nav.style.setProperty("--at", Math.max(at, 0));
  nav.classList.toggle("none", at < 0);
  const who = store.person();
  top.replaceChildren(
    ...[
      !isTab(name) && !bare
        ? h(
            "button",
            { class: "round", type: "button", "aria-label": "Back", onclick: () => back(PARENT[name]) },
            icon("back"),
          )
        : h(
            "a",
            { class: "logo", href: "./?home", "aria-label": "TLDRx home page" },
            h("img", { src: "icon.svg", width: 28, height: 28, alt: "" }),
            h("span", {}, "TLDRx"),
          ),
      !isTab(name) ? h("strong", { class: "top-title" }, page.title ?? "") : null,
      who && !bare
        ? h(
            "button",
            {
              class: "who",
              type: "button",
              "aria-haspopup": "dialog",
              "aria-label": `${who.name}. Change person`,
              onclick: choosePerson,
            },
            face(who),
            h("span", {}, who.name),
          )
        : null,
    ].filter(Boolean),
  );
}
function choosePerson() {
  sheet("Whose medicines?", (close) => [
    h(
      "div",
      { class: "list" },
      store.people().map((p) =>
        h(
          "button",
          {
            class: "row-link",
            type: "button",
            "aria-pressed": String(p.id === store.person().id),
            onclick: async () => {
              await store.set({ person: p.id });
              close();
              show();
            },
          },
          face(p, true),
          h("span", {}, h("b", {}, p.name), h("small", {}, many(store.active(p.id).length, "medicine"))),
          p.id === store.person().id && icon("tick"),
        ),
      ),
    ),
    h(
      "button",
      {
        class: "quiet wide-button",
        type: "button",
        onclick: () => {
          close();
          go("people/new");
        },
      },
      icon("plus"),
      "Add a person",
    ),
  ]);
}

export function look() {
  const s = store.settings(),
    e = document.documentElement,
    keep = (k, v) => {
      try {
        if (v) localStorage.setItem(k, v);
        else localStorage.removeItem(k);
      } catch {}
    };
  if (s.theme === "auto") delete e.dataset.theme;
  else e.dataset.theme = s.theme;
  if (s.big) e.dataset.big = "";
  else delete e.dataset.big;
  e.dataset.country = s.country ?? "US";
  keep("theme", s.theme === "auto" ? "" : s.theme);
  keep("big", s.big ? "1" : "");
  keep("used", store.people().length ? "1" : "");
  setCountry(s.country ?? "US");
}

let queued = false;
store.watch(() => {
  look();
  if (now.view?.update && !queued) {
    queued = true;
    queueMicrotask(() => {
      queued = false;
      now.view.update?.();
    });
  }
});
addEventListener("hashchange", show);
addEventListener("unhandledrejection", (e) => {
  if (!(e.reason instanceof store.NotSaved)) return;
  e.preventDefault();
  toast(e.reason.message);
});

(async () => {
  try {
    await store.open();
  } catch {
    main.replaceChildren(
      h(
        "section",
        { class: "empty" },
        h("h1", {}, "Nothing can be saved here"),
        h(
          "p",
          {},
          "This browser blocks storage, which often happens in private windows. Open TLDRx in a normal window.",
        ),
      ),
    );
    return;
  }
  look();
  await show();
  if (store.people().length) store.keepData();
  // Everything the app needs is fetched once, whole, so no request says which medicines someone takes.
  const rest = () => {
    names().catch(() => {});
    leaflets().catch(() => {});
    for (const name of [...Object.keys(TABS), ...Object.keys(PARENT)])
      if (name !== "edit") import(file(name)).catch(() => {});
  };
  "requestIdleCallback" in window ? requestIdleCallback(rest, { timeout: 2500 }) : setTimeout(rest, 800);
  if ("serviceWorker" in navigator) {
    const had = navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").catch(() => {});
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => had && toast("TLDRx was updated. It takes effect the next time you open it."),
    );
  }
})();
