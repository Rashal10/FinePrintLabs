import { start, ask, readFile, readPictures, UserError } from "./engine.js";
import { $, $$, h, examples, plural, say, reveal, calm, utc, show, setLeaf, bring, glide, smoothly, retitle } from "./dom.js";
import { readView } from "./read.js";
import { setUpLetter } from "./letter.js";

export function setUpHome() {
  const home = $("#home"), desk = $("#desk"), note = $("#start-note"), file = $("#file"), camera = $("#camera"), dialog = $("#paste"), area = $("#paste-text");
  let busy = false, job = 0;

  // Moves between the home page and a document. The example letter turns into the document where the browser can do that.
  const swap = async (change) => {
    if (!document.startViewTransition || calm.matches || document.hidden) return change();
    const moving = document.startViewTransition(change);
    moving.finished.catch(() => {});
    moving.ready.catch(() => {});
    await moving.updateCallbackDone;
  };
  const put = (view, plain) => (plain ? (change) => change() : swap)(() => {
    desk.replaceChildren(view);
    if (!history.state?.open) history.pushState({ open: true }, "");
    home.hidden = true;
    desk.hidden = false;
    scrollTo(0, 0);
  });
  const goHome = () => { job++; busy = false; $$("dialog[open]").forEach((d) => d.close()); return swap(() => { desk.hidden = true; desk.replaceChildren(); home.hidden = false; scrollTo(0, 0); }); };

  const tell = (text, busy = false) => smoothly(note.parentElement, () => { note.textContent = text; note.classList.toggle("busy", busy); });

  const read = async (name, raw) => {
    const text = raw.replace(/\r\n?/g, "\n").trim();
    if (!text) throw new UserError("This document is empty.");
    const answer = await ask("read", { text });
    await put(readView(name, text, answer, () => history.back()));
    reveal(desk);
  };
  const open = async (name, get) => {
    if (busy) return;
    busy = true;
    const mine = ++job;
    tell("Opening your document. The first time takes a few seconds.", true);
    try {
      const scan = scanView(name, () => mine === job);
      const got = await get(scan.watch);
      if (mine !== job || !got) return;
      if (got.pictures) await scan.finish(got, (text) => read(name, text));
      else await read(name, got.text);
      tell("");
    } catch (error) {
      if (mine !== job) return;
      if (!desk.hidden) history.back();
      await goHome();
      tell(say(error, "Something went wrong and nothing was read. Reload the page and try again."));
      bring(note);
    } finally {
      if (mine === job) busy = false;
    }
  };

  // --- photos and scans: watch it read, then check the words ---

  function scanView(name, current) {
    const stage = h("div", { class: "stage" }), area = h("textarea", { id: "scan-text", spellcheck: "true", readOnly: true }), heading = h("h1", {}, "Reading your photo"), info = h("p", { class: "why", role: "status" }, "This happens on your device. The first photo needs a 6 MB download.");
    const bar = h("i"), actions = h("div", { class: "row" }), doubts = h("div", { class: "doubts" }), pens = [];
    let shown = false, before = "", pageNow = 0, lastText = "";
    const view = h("div", {}, h("div", { class: "desk-head band" }, h("p", {}, name), heading, info, h("div", { class: "bar", "aria-hidden": "true" }, bar), actions),
      h("div", { class: "scan band" }, stage, h("div", {}, h("label", { for: "scan-text" }, "The words in it"), area, doubts)));
    const watch = ({ canvas, box, text, share, page, pages }) => {
      if (!current()) return;
      if (!shown) { shown = true; view.classList.add("opening"); put(view, true); }
      if (page !== pageNow) { pageNow = page; before = area.value ? area.value + "\n\n" : ""; }
      let frame = stage.children[page];
      if (!frame) { frame = h("div", { class: "frame" }, h("span", { class: "marker" })); while (stage.children.length < page) stage.append(h("div", { class: "frame" })); stage.append(frame); }
      if (pens[page] !== canvas) { $("canvas", frame)?.remove(); frame.prepend(canvas); pens[page] = canvas; }
      if (box) {
        const marker = $(".marker", frame), pc = (n, of) => (100 * n) / of + "%";
        const was = marker.getBoundingClientRect(), old = frame.getBoundingClientRect();
        Object.assign(marker.style, { left: pc(box.x0, canvas.width), top: pc(box.y0, canvas.height), width: pc(box.x1 - box.x0, canvas.width), height: pc(box.y1 - box.y0, canvas.height) });
        const now = marker.getBoundingClientRect(), slide = { x: was.left - old.left - (now.left - frame.getBoundingClientRect().left), y: was.top - old.top - (now.top - frame.getBoundingClientRect().top) };
        // Only the position is animated: the browser can do that by itself while the reader keeps the page busy.
        if (was.width && !calm.matches) marker.animate([{ transform: `translate(${slide.x}px, ${slide.y}px)` }, { transform: "none" }], { duration: 340, easing: "cubic-bezier(.3, 0, .1, 1)" });
        if (stage.scrollHeight > stage.clientHeight + 4) stage.scrollTo({ top: marker.offsetTop + frame.offsetTop - stage.clientHeight / 3, behavior: calm.matches ? "instant" : "smooth" });
      }
      if (text !== undefined && text !== lastText) { lastText = text; area.value = before + text; area.scrollTop = area.scrollHeight; }
      bar.style.transform = `scaleX(${(page + share) / pages})`;
    };
    watch.stopped = () => !current();
    const finish = async (got, next) => {
      if (!shown) { shown = true; put(view, true); }
      $$(".marker", stage).forEach((m) => { m.hidden = true; });
      area.value = got.text;
      area.readOnly = false;
      glide(stage, () => 0);
      area.scrollTop = 0;
      const good = got.text.trim().length > 20 && got.sure > 60;
      retitle(heading, good ? "Check the words" : "We couldn't read this well");
      info.textContent = good ? "Photos can be misread. Compare the dates and amounts with the picture, then fix anything that's wrong." : "Try a sharper photo in good light, with the page flat and the right way up.";
      smoothly(doubts, () => doubts.replaceChildren(...(got.unsure.length && good ? [h("p", {}, "Look at these first. We weren't sure:"), h("div", { class: "row" }, got.unsure.slice(0, 14).map((word) => h("button", { type: "button", onclick: () => {
        const at = area.value.indexOf(word);
        if (at < 0) return;
        area.focus();
        area.setSelectionRange(at, at + word.length);
        area.scrollTop = (area.scrollHeight * at) / area.value.length - area.clientHeight / 2;
      } }, word)))] : [])));
      const go = h("button", { type: "button", class: "primary", onclick: async () => {
        go.disabled = true;
        try { await next(area.value); } catch (error) { info.textContent = say(error, "Something went wrong. Reload the page and try again."); go.disabled = false; }
      } }, "The words are right, read it");
      const turn = got.pictures.length === 1 && h("button", { type: "button", onclick: () => {
        const [p] = got.pictures, canvas = Object.assign(document.createElement("canvas"), { width: p.height, height: p.width }), c = canvas.getContext("2d");
        c.translate(canvas.width, 0);
        c.rotate(Math.PI / 2);
        c.drawImage(p, 0, 0);
        busy = false;
        open(name, (watch) => readPictures([canvas], watch));
      } }, "Turn the photo");
      smoothly(heading.parentElement, () => { bar.parentElement.hidden = true; actions.replaceChildren(...[go, turn, h("button", { type: "button", onclick: () => history.back() }, "Use another photo")].filter(Boolean)); });
      if (!good && !got.text.trim()) go.hidden = true;
      reveal(desk);
    };
    return { watch, finish };
  }

  const openFiles = (list) => {
    const files = [...list].slice(0, 20);
    if (!files.length) return;
    const name = files.length > 1 ? plural(files.length, "photo") : files[0].name;
    open(name, async (watch) => {
      if (files.length === 1) return readFile(files[0], watch);
      if (!files.every((f) => f.type.startsWith("image/"))) throw new UserError("Open one document at a time. You can pick several photos if they are pages of the same letter.");
      let pictures;
      try { pictures = await Promise.all(files.map((f) => createImageBitmap(f))); } catch { throw new UserError("One of these photos could not be opened. Try JPG or PNG."); }
      return readPictures(pictures, watch);
    });
  };

  if (history.state?.open) history.replaceState(null, ""); // after a reload the document is gone
  addEventListener("popstate", () => { if (!history.state?.open) goHome(); });
  // Fetch the reader only once someone shows interest, so other visitors don't download 12 MB.
  const warm = () => start().catch(() => {});
  $(".start").addEventListener("pointerover", warm, { once: true });
  $("#open-file").addEventListener("click", () => { warm(); file.click(); });
  $$("[data-open]").forEach((b) => b.addEventListener("click", () => { warm(); file.click(); }));
  $("#open-camera").addEventListener("click", () => { warm(); camera.click(); });
  for (const input of [file, camera]) input.addEventListener("change", () => { openFiles(input.files); input.value = ""; });
  $("#try-photo").addEventListener("click", () => open("Sample photo", async (watch) => readPictures([await createImageBitmap(await (await fetch("sample-photo.jpg")).blob())], watch)));
  $("#open-paste").addEventListener("click", () => { warm(); $("#paste-note").textContent = ""; dialog.showModal(); area.focus(); });
  $("form", dialog).addEventListener("submit", (e) => {
    if (e.submitter?.value !== "read") return;
    if (area.value.trim()) { const text = area.value; area.value = ""; open("Pasted text", async () => ({ text })); return; }
    e.preventDefault();
    $("#paste-note").textContent = "Paste some text first.";
    area.focus();
  });
  $$("[data-sample]").forEach((b) => b.addEventListener("click", async () => {
    const sample = (await examples()).documents[b.dataset.sample];
    open("Sample: " + sample.name, async () => ({ text: sample.text }));
  }));
  const files = (e) => e.dataTransfer?.types.includes("Files");
  addEventListener("dragover", (e) => { if (files(e)) { e.preventDefault(); document.body.classList.add("drop"); } });
  addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("drop"); });
  addEventListener("drop", (e) => {
    document.body.classList.remove("drop");
    if (!files(e)) return;
    e.preventDefault();
    openFiles(e.dataTransfer.files);
  });

  // --- the parts of the home page you can try ---

  setUpLetter($("#scene"));
  $("#try-date").addEventListener("change", (e) => {
    if (!e.target.value) return;
    const day = utc(e.target.value);
    day.setUTCDate(day.getUTCDate() - 60);
    const iso = day.toISOString().slice(0, 10);
    setLeaf($("#try-leaf"), iso);
    $("#try-due").textContent = show(iso, { dateStyle: "full" });
  });
  const clause = $("#try-clause"), mean = $("#try-mean"), original = [...clause.childNodes];
  mean.addEventListener("click", () => {
    const on = mean.getAttribute("aria-pressed") !== "true";
    mean.setAttribute("aria-pressed", String(on));
    retitle(mean, on ? "Show the clause" : "What does this mean?");
    smoothly(clause, () => clause.replaceChildren(...(on ? ["They can raise the price or cut the hours whenever they like, and they don't have to tell you first."] : original)));
    if (!calm.matches) clause.animate([{ opacity: 0, translate: "0 .5rem" }, { opacity: 1, translate: "0" }], { duration: 260, easing: "ease-out" });
  });
  const slide = $("#swap-at"), set = () => $("#swap").style.setProperty("--at", slide.value + "%");
  let touched = false;
  slide.addEventListener("input", () => { touched = true; set(); });
  set();
  if (!calm.matches) { // shows once that it can be dragged
    slide.value = 100;
    set();
    new IntersectionObserver(([entry], seen) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      const began = performance.now(), step = (now) => {
        const t = Math.min(1, Math.max(0, now - began - 400) / 1900), ease = t * t * (3 - 2 * t);
        if (touched) return;
        slide.value = 100 - 62 * ease;
        set();
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.6 }).observe(slide);
  }
  const net = $("#net"), online = () => { net.textContent = navigator.onLine ? "" : "You're offline now. Go on, open something."; };
  addEventListener("online", online);
  addEventListener("offline", online);
  online();
}
