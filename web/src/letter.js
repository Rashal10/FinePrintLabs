// The letter on the home page: clauses explain themselves, notes can be moved, and the pen can be picked up.
import { $, $$, calm, later } from "./dom.js";

const NEEDED = 0.42; // how much of a clause must be marked before it counts

export function setUpLetter(scene) {
  const letter = $("#letter", scene), pen = $("#pen", scene), tip = $("#tip", scene), ink = $("#ink", scene), arrow = $("#arrow", scene), sign = $("#sign", scene), stamp = $("#stamp", scene);
  const tally = $("#tally"), play = $("#play"), reveal = $("#show-all"), clauses = $$("[data-catch]", letter), notes = $$(".note", scene);
  const noteOf = (clause) => notes.find((n) => n.dataset.for === clause.dataset.catch), clauseOf = (note) => clauses.find((c) => c.dataset.catch === note.dataset.for);
  let lit = null, hunting = false, strokes = [], stroke = null, found = new Set(), began = 0, rest = null, playing = 0;

  // --- point at a clause: its note comes forward, with an arrow between them ---

  const light = (clause) => {
    if (hunting || scene.classList.contains("playing")) return;
    lit = clause;
    scene.classList.toggle("lit", Boolean(clause));
    clauses.forEach((c) => c.classList.toggle("on", c === clause));
    notes.forEach((n) => n.classList.toggle("on", clause && n === noteOf(clause)));
    drawArrow();
  };
  const drawArrow = () => {
    const path = $("path", arrow);
    if (!lit) { path.setAttribute("d", ""); return; }
    const box = scene.getBoundingClientRect(), from = [...lit.getClientRects()].at(-1), to = noteOf(lit).getBoundingClientRect();
    const a = { x: from.left + from.width / 2, y: from.top + from.height / 2 }, b = { x: to.left + to.width / 2, y: to.top + to.height / 2 };
    const edge = (p, q, w, hgt) => { const dx = q.x - p.x, dy = q.y - p.y, t = Math.min(w / Math.abs(dx || 1), hgt / Math.abs(dy || 1), 1); return { x: p.x + dx * t, y: p.y + dy * t }; };
    const s = edge(a, b, from.width / 2 + 4, from.height / 2 + 4), e = edge(b, a, to.width / 2 + 9, to.height / 2 + 9), far = Math.hypot(e.x - s.x, e.y - s.y);
    if (far < 26 || (b.x - a.x) * (e.x - s.x) + (b.y - a.y) * (e.y - s.y) < 0) { path.setAttribute("d", ""); return; }
    const bend = Math.min(34, far / 3), mx = (s.x + e.x) / 2 + ((s.y - e.y) / far) * bend, my = (s.y + e.y) / 2 + ((e.x - s.x) / far) * bend, turn = Math.atan2(e.y - my, e.x - mx);
    const at = (x, y) => `${(x - box.left).toFixed(1)} ${(y - box.top).toFixed(1)}`, wing = (d) => at(e.x - 11 * Math.cos(turn + d), e.y - 11 * Math.sin(turn + d));
    path.setAttribute("d", `M${at(s.x, s.y)} Q${at(mx, my)} ${at(e.x, e.y)} M${wing(0.5)} L${at(e.x, e.y)} L${wing(-0.5)}`);
  };
  for (const clause of clauses) {
    clause.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && light(clause));
    clause.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && light(null));
    clause.addEventListener("click", () => light(clause));
    clause.addEventListener("focus", () => light(clause));
    clause.addEventListener("blur", () => light(null));
    clause.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); light(clause); } });
  }

  addEventListener("pointerdown", (e) => { if (lit && !e.target.closest?.("[data-catch], .note")) light(null); });

  // --- notes can be picked up and stuck somewhere else ---

  for (const note of notes) {
    let grip = null, at = { x: 0, y: 0 };
    note.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && light(clauseOf(note)));
    note.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && !grip && light(null));
    note.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.button || hunting) return;
      grip = { x: e.clientX - at.x, y: e.clientY - at.y, last: e.clientX };
      note.setPointerCapture(e.pointerId);
      note.classList.add("held");
    });
    note.addEventListener("pointermove", (e) => {
      if (!grip) return;
      at = { x: e.clientX - grip.x, y: e.clientY - grip.y };
      note.style.translate = `${at.x}px ${at.y}px`;
      note.style.setProperty("--swing", `${Math.max(-14, Math.min(14, (e.clientX - grip.last) * 1.3))}deg`);
      grip.last = e.clientX;
      drawArrow();
    });
    const drop = () => { grip = null; note.classList.remove("held"); note.style.removeProperty("--swing"); };
    note.addEventListener("pointerup", drop);
    note.addEventListener("pointercancel", drop);
    note.addEventListener("transitionend", () => lit && drawArrow());
    note.home = () => { at = { x: 0, y: 0 }; note.style.translate = ""; };
  }

  // --- the pages lean with the mouse ---

  scene.addEventListener("pointermove", (e) => {
    if (hunting || calm.matches || e.pointerType === "touch" || scene.classList.contains("playing")) return;
    const box = scene.getBoundingClientRect();
    scene.style.setProperty("--x", ((e.clientX - box.left) / box.width - 0.5).toFixed(3));
    scene.style.setProperty("--y", ((e.clientY - box.top) / box.height - 0.5).toFixed(3));
    if (lit) drawArrow();
  });
  const level = () => { scene.style.setProperty("--x", 0); scene.style.setProperty("--y", 0); };
  scene.addEventListener("pointerleave", level);

  // --- the pen reads the letter once, when it comes into view ---

  const tipAt = () => { const r = tip.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const move = (from, to, turn, duration, easing) => pen.animate([{ translate: `${from.x}px ${from.y}px`, rotate: `${from.turn}deg` }, { translate: `${to.x}px ${to.y}px`, rotate: `${turn}deg` }], { duration, easing, fill: "forwards" }).finished;
  async function read() {
    const run = ++playing;
    const zero = tipAt();
    let at = { x: 0, y: 0, turn: 0 };
    const go = async (x, y, turn, duration, easing) => { const to = { x: x - zero.x, y: y - zero.y }; await move(at, to, turn, duration, easing); at = { ...to, turn }; };
    for (const clause of clauses) {
      for (const [i, r] of [...clause.getClientRects()].entries()) {
        await go(r.left, r.bottom - 4, 62, i ? 90 : 300, "ease-in-out");
        if (run !== playing) return;
        const sweep = 160 + r.width * 1.1;
        if (!i) clause.animate([{ backgroundSize: "0% 100%" }, { backgroundSize: "100% 100%" }], { duration: sweep, easing: "linear", fill: "forwards" });
        await go(r.right, r.bottom - 4, 62, sweep, "linear");
        if (run !== playing) return;
      }
      noteOf(clause).classList.add("up");
    }
    await go(zero.x, zero.y, 0, 520, "cubic-bezier(.3,1.3,.5,1)");
    if (run === playing) settle();
  }
  function settle() {
    playing++;
    scene.classList.remove("playing");
    clauses.forEach((c) => c.getAnimations().forEach((a) => a.cancel()));
    pen.getAnimations().forEach((a) => a.cancel());
    notes.forEach((n) => n.classList.remove("up"));
  }
  if (!calm.matches) {
    scene.classList.add("playing");
    const seen = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      await document.fonts.ready;
      await later(350);
      if (scene.classList.contains("playing") && !hunting) {
        const run = playing + 1;
        read().catch(() => settle());
        setTimeout(() => playing === run && settle(), 7000); // don't keep people on slow devices waiting
      }
    }, { threshold: 0.35 });
    seen.observe(scene);
    letter.addEventListener("pointerdown", () => scene.classList.contains("playing") && settle());
  }

  // --- find the catches yourself ---

  const c2d = ink.getContext("2d");
  const redraw = () => {
    c2d.clearRect(0, 0, ink.width, ink.height);
    for (const s of strokes) {
      c2d.globalAlpha = s.alpha;
      c2d.beginPath();
      s.points.forEach((p, i) => c2d[i ? "lineTo" : "moveTo"](p.x, p.y));
      c2d.stroke();
    }
  };
  const count = () => { tally.textContent = found.size ? `${found.size} of ${clauses.length} found. Keep going.` : `Mark the ${clauses.length} parts that could cost you money.`; };

  function begin() {
    if (scene.classList.contains("playing")) settle();
    light(null);
    level();
    rest = null;
    hunting = true;
    found = new Set();
    strokes = [];
    began = performance.now();
    notes.forEach((n) => { n.home(); n.classList.remove("up"); });
    clauses.forEach((c) => { c.classList.remove("caught"); c.tabIndex = -1; });
    stamp.hidden = true;
    scene.classList.remove("won");
    scene.classList.add("hunting");
    const scale = devicePixelRatio || 1;
    ink.width = letter.clientWidth * scale;
    ink.height = letter.clientHeight * scale;
    c2d.scale(scale, scale);
    Object.assign(c2d, { lineWidth: 24, lineCap: "butt", lineJoin: "round", strokeStyle: "#ffe45c" });
    play.textContent = "Put the pen down";
    reveal.hidden = false;
    count();
  }
  function end(message = "There are 4 catches in this contract.") {
    hunting = false;
    stroke = null;
    pen.style.translate = "";
    strokes = [];
    redraw();
    scene.classList.remove("hunting");
    clauses.forEach((c) => { c.classList.remove("caught"); c.tabIndex = 0; });
    notes.forEach((n) => n.classList.remove("up"));
    tally.textContent = message;
    play.textContent = scene.classList.contains("won") ? "Play again" : "Find them yourself";
    reveal.hidden = true;
  }
  function win(all) {
    scene.classList.add("won");
    if (all) {
      const seconds = Math.max(1, Math.round((performance.now() - began) / 1000));
      end(`You found all 4 in ${seconds} seconds. Now try your own document.`);
      stamp.hidden = false;
      $("#open-file").classList.add("nudge");
    } else end("These are the 4 catches. Hover or tap one to see why.");
  }
  const mark = (x, y) => {
    for (const dy of [0, -9, 9]) {
      const clause = document.elementsFromPoint(x, y + dy).find((n) => n.dataset?.catch);
      if (!clause || found.has(clause)) continue;
      const rects = [...clause.getClientRects()], i = rects.findIndex((r) => x >= r.left - 1 && x <= r.right + 1 && y + dy >= r.top - 3 && y + dy <= r.bottom + 3);
      if (i < 0) continue;
      stroke.hits[clause.dataset.catch] ??= new Set();
      const hits = stroke.hits[clause.dataset.catch].add(i + ":" + Math.floor((x - rects[i].left) / 8));
      if (hits.size * 8 >= NEEDED * rects.reduce((t, r) => t + r.width, 0)) {
        found.add(clause);
        stroke.keep = true;
        clause.classList.add("caught");
        noteOf(clause).classList.add("up");
        count();
      }
      return;
    }
  };
  const carry = (e) => {
    if (!hunting) return;
    const box = scene.getBoundingClientRect();
    if (!rest) { pen.style.translate = "0 0"; const t = tipAt(); rest = { x: t.x - box.left, y: t.y - box.top }; } // measured from the scene, so scrolling doesn't matter
    pen.style.translate = `${e.clientX - box.left - rest.x}px ${e.clientY - box.top - rest.y}px`;
  };
  scene.addEventListener("pointermove", carry);
  ink.addEventListener("pointerdown", (e) => {
    ink.setPointerCapture(e.pointerId);
    carry(e);
    stroke = { points: [{ x: e.offsetX, y: e.offsetY }], hits: {}, alpha: 1, last: { x: e.clientX, y: e.clientY } };
    strokes.push(stroke);
  });
  ink.addEventListener("pointermove", (e) => {
    if (!stroke) return;
    stroke.points.push({ x: e.offsetX, y: e.offsetY });
    const { last } = stroke, steps = Math.max(1, Math.ceil(Math.hypot(e.clientX - last.x, e.clientY - last.y) / 6));
    for (let i = 1; i <= steps; i++) mark(last.x + ((e.clientX - last.x) * i) / steps, last.y + ((e.clientY - last.y) * i) / steps);
    stroke.last = { x: e.clientX, y: e.clientY };
    redraw();
  });
  const lift = () => {
    if (!stroke) return;
    const done = stroke;
    stroke = null;
    if (found.size === clauses.length) { setTimeout(() => hunting && win(true), 500); return; }
    if (done.keep) return;
    const fade = () => { done.alpha -= 0.06; if (done.alpha <= 0) strokes = strokes.filter((s) => s !== done); redraw(); if (done.alpha > 0) requestAnimationFrame(fade); };
    setTimeout(fade, 350); // nothing hidden here
  };
  ink.addEventListener("pointerup", lift);
  ink.addEventListener("pointercancel", lift);
  pen.addEventListener("click", () => !hunting && begin());
  play.addEventListener("click", () => (hunting ? end() : begin()));
  reveal.addEventListener("click", () => { win(false); clauses[0].focus({ preventScroll: true }); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && hunting) end(); });

  // --- the signature line answers back ---

  const label = $("span", sign);
  let signing = false;
  sign.addEventListener("click", async () => {
    if (signing || hunting) return;
    signing = true;
    sign.classList.add("signing");
    await later(calm.matches ? 0 : 1050);
    sign.classList.add("struck");
    label.textContent = "Not yet! Read the pink parts first.";
    light(clauses[1]);
    await later(4200);
    light(null);
    sign.classList.remove("signing", "struck");
    label.textContent = "Member signature";
    signing = false;
  });
}
