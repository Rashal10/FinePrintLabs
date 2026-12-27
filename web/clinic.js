// The five patients: guess, check, and see what each mistake would mean.
import { $, calm, h, marked, svg } from "./dom.js";
import { check, rate } from "./check.js";
import { PATIENTS, spoiled } from "./patients.js";

const versus = (bad, good) => h("div", { class: "versus" }, h("div", { class: "bad" }, h("strong", {}, "The summary"), ...bad), h("div", {}, h("strong", {}, "The note"), ...good));

function heap(issue) {
  const unit = Math.min(issue.a, issue.b), n = [issue.a / unit, issue.b / unit];
  if (n.some((v) => v > 40 || Math.abs(v - Math.round(v)) > 0.01)) return null;
  const pile = (v) => h("div", { class: "heap" }, Array.from({ length: Math.round(v) }, () => h("i")));
  return [versus([pile(n[0])], [pile(n[1])]), h("p", { class: "fine" }, `Each dot stands for ${unit.toLocaleString("en")} ${issue.unit}.`)];
}
function clock(perDay) {
  const n = Math.max(1, Math.round(perDay)), strip = h("div", { class: "clock" });
  for (let i = 0; i < n; i++) { const dot = h("i"); dot.style.left = `${((n === 1 ? 20 : (n > 3 ? 24 / n / 2 : 8) + (i * 24) / n) / 24) * 100 % 100}%`; strip.append(dot); }
  return [strip, h("p", {}, rate(perDay))];
}
const month = (n, total) => h("div", { class: "month" }, Array.from({ length: total }, (_, i) => h("i", { class: i < n ? "f" : null }, String(i + 1))));
function bottle(taking) {
  const art = svg("svg", { viewBox: "0 0 104 120", "aria-hidden": "true" }, svg("rect", { x: 26, y: 6, width: 52, height: 20, rx: 5, fill: "#08211d" }), svg("path", { d: "M32 26h40v10c10 4 14 10 14 20v48a10 10 0 0 1-10 10H28a10 10 0 0 1-10-10V56c0-10 4-16 14-20z", fill: "#ff7a4d" }), svg("rect", { x: 18, y: 60, width: 68, height: 34, fill: "#fcfefd" }), svg("path", { d: "M28 71h34M28 82h22", stroke: "#08211d", "stroke-width": 4, "stroke-linecap": "round" }));
  if (!taking) art.append(svg("path", { d: "M10 14 94 110M94 14 10 110", stroke: "#08211d", "stroke-width": 9, "stroke-linecap": "round" }));
  return art;
}
function legs(side) { // seen from the front, so the patient's left is on our right
  const art = svg("svg", { viewBox: "0 0 104 120", "aria-hidden": "true" });
  for (const [x, s] of [[30, "right"], [74, "left"]]) art.append(svg("path", { d: `M${x} 4v104${s === "left" ? "h14" : "h-14"}`, stroke: "#9cc7b9", "stroke-width": 24, "stroke-linejoin": "round", "stroke-linecap": "round", fill: "none" }), ...(s === side ? [svg("circle", { cx: x, cy: 54, r: 17, fill: "#ff7a4d", stroke: "#08211d", "stroke-width": 4 })] : []));
  return art;
}

function picture(issue, note, summary) {
  const { kind, a, b } = issue, words = (text, span) => (span ? h("q", {}, text.slice(...span)) : h("p", {}, "Nothing about this"));
  if (kind === "dose" && a && b) { const pile = heap(issue); if (pile) return pile; }
  if (kind === "often" && a >= 1 && b >= 1) return [versus(clock(a), clock(b)), h("p", { class: "fine" }, "One day, from midnight to midnight.")];
  if ((kind === "lasts" || kind === "time") && Math.max(a, b) <= 35) { const total = Math.ceil(Math.max(a, b) / 7) * 7; return [versus([month(a, total)], [month(b, total)])]; }
  if (kind === "status" && b !== "allergy") { const on = (s) => s === "active"; return [versus([bottle(on(a)), h("p", {}, on(a) ? "Take it" : "Don’t take it")], [bottle(on(b)), h("p", {}, on(b) ? "Take it" : "Don’t take it")])]; }
  if (kind === "side" && issue.name === "knee") return [versus([legs(a), h("p", {}, `${a} knee`)], [legs(b), h("p", {}, `${b} knee`)])];
  return [versus([words(summary, issue.summary)], [words(note, issue.note)])];
}

export function setUpPatients() {
  const root = $("#patients"), bands = $(".bands", root), note = $(".note .text", root), summary = $(".summary .text", root), verdict = $("#verdict"), button = $("#check"), proof = $(".proof", root), finds = $(".finds", root), why = $(".why", root), path = $(".thread path", root), desk = $(".desk", root), beam = $(".beam", root);
  let now = 0, text = "", issues = [], active = -1, run = 0;
  const words = (t, at) => t.split(/(\s+)/).filter(Boolean).map((w) => { const e = /\S/.test(w) ? h("span", { class: "w", "data-at": at }, w) : w; at += w.length; return e; });

  bands.append(...PATIENTS.map((p, i) => h("button", { type: "button", "aria-pressed": "false", onclick: () => open(i) }, h("b", {}, `${p.name}, ${p.age}`), h("span", {}, p.why), h("i", { "aria-hidden": "true" }))));

  function open(i) {
    now = i; run++;
    [...bands.children].forEach((b, n) => b.setAttribute("aria-pressed", n === i));
    text = spoiled(PATIENTS[i]);
    issues = []; active = -1;
    note.textContent = PATIENTS[i].note;
    summary.classList.remove("done");
    summary.replaceChildren(...words(text, 0));
    verdict.textContent = "";
    proof.hidden = true;
    button.hidden = false;
    path.style.strokeDashoffset = 1;
    beam.getAnimations().forEach((a) => a.cancel());
  }

  summary.addEventListener("click", (e) => {
    const mark = e.target.closest("mark"), word = e.target.closest(".w");
    if (mark) select(+mark.dataset.i);
    else if (word && !summary.classList.contains("done")) {
      word.classList.toggle("doubt");
      const n = summary.querySelectorAll(".doubt").length;
      verdict.textContent = n ? `${n} ${n === 1 ? "word" : "words"} marked.` : "";
    }
  });
  note.addEventListener("click", (e) => { const mark = e.target.closest("mark"); if (mark) select(+mark.dataset.i); });

  button.addEventListener("click", async () => {
    const mine = ++run, doubts = [...summary.querySelectorAll(".doubt")].map((w) => +w.dataset.at);
    issues = check(PATIENTS[now].note, text).issues;
    button.hidden = true;
    summary.classList.add("done");
    if (!calm.matches) {
      verdict.textContent = "Checking…";
      const height = $(".summary", root).offsetHeight;
      await Promise.race([beam.animate([{ opacity: 1, translate: "0 -5rem" }, { opacity: 1, translate: `0 ${height}px` }], { duration: 850, easing: "ease-in-out" }).finished.catch(() => {}), new Promise((r) => setTimeout(r, 1200))]);
      if (mine !== run) return;
    }
    const got = issues.filter((i) => i.summary && doubts.some((at) => at + 1 > i.summary[0] - 1 && at < i.summary[1])).length, n = issues.length;
    summary.replaceChildren(...marked(text, issues.flatMap((x, i) => (x.summary ? [[...x.summary, i]] : []))));
    note.replaceChildren(...marked(PATIENTS[now].note, issues.flatMap((x, i) => (x.note ? [[...x.note, i]] : []))));
    verdict.textContent = !n ? (doubts.length ? "This one is right. Doubting it was still a good habit." : "This one is right. Every detail we can check matches.")
      : got === n ? `You spotted all ${n}. Nicely done.` : doubts.length ? `You spotted ${got} of ${n}.` : `${n} ${n === 1 ? "mistake" : "mistakes"} in this summary.`;
    proof.hidden = !n;
    finds.replaceChildren(...issues.map((x, i) => h("button", { type: "button", "aria-pressed": "false", onclick: () => select(i) }, x.title)));
    if (n) select(0);
  });

  function select(i) {
    active = i;
    const x = issues[i];
    [...finds.children].forEach((b, n) => b.setAttribute("aria-pressed", n === i));
    for (const m of root.querySelectorAll("mark")) m.classList.toggle("on", +m.dataset.i === i);
    why.replaceChildren(h("div", {}, h("h3", {}, x.title), h("p", {}, x.text)), ...picture(x, PATIENTS[now].note, text));
    if (!calm.matches) why.querySelectorAll(".heap i, .month i.f, .clock i").forEach((e, n) => e.animate([{ scale: 0 }, { scale: 1.15, offset: 0.7 }, { scale: 1 }], { duration: 300, delay: n * 28, fill: "backwards" }));
    thread(true);
  }

  function thread(draw) {
    const a = $(`.summary mark[data-i="${active}"]`, root), b = $(`.note mark[data-i="${active}"]`, root);
    if (!a || !b) { path.style.strokeDashoffset = 1; return; }
    const o = desk.getBoundingClientRect(), p = a.getClientRects()[0], q = [...b.getClientRects()].at(-1);
    const x1 = p.right - o.left, x2 = p.left - o.left, y1 = p.bottom - o.top + 1, x4 = q.left - o.left, y2 = q.bottom - o.top + 1; // runs under the words, not through them
    let d;
    if ($(".summary", root).getBoundingClientRect().top < $(".note", root).getBoundingClientRect().bottom) { // side by side
      const from = $(".summary", root).getBoundingClientRect().left - o.left + 14, to = $(".note", root).getBoundingClientRect().right - o.left - 14, mid = (from + to) / 2;
      d = `M${x1} ${y1}H${from}C${mid} ${y1} ${mid} ${y2} ${to} ${y2}H${x4}`;
    } else {
      const edge = o.width - 7;
      d = `M${x2} ${y1}H${edge - 14}Q${edge} ${y1} ${edge} ${y1 - 14}V${y2 + 14}Q${edge} ${y2} ${edge - 14} ${y2}H${x4}`;
    }
    path.setAttribute("d", d);
    path.style.strokeDashoffset = 0;
    if (draw && !calm.matches) path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 450, easing: "ease-out" });
  }
  new ResizeObserver(() => { if (active >= 0) thread(false); }).observe(desk);
  $("#next").addEventListener("click", () => { open((now + 1) % PATIENTS.length); bands.children[now].scrollIntoView({ block: "nearest", inline: "center" }); });
  open(0);
}
