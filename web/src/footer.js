// The footer: a page of fine print. A highlighter runs over it, and the marked words fly together into our name.
// Pointing at GitHub, Privacy or the up button turns the same words into the GitHub logo, a padlock or an arrow.
// Moving over the letters pushes them aside. Holding pulls every word in, letting go blows them apart, and the dial locks them again.
import { $, h, calm, glide } from "./dom.js";

const YELLOW = "#ffd92e", DARK = "#191813";
const INKS = ["#4d493b", YELLOW, "#fff6c2", "#ffc3b3", "#c9d5ff"]; // fine print, marked, touched, and the two other highlighter colours
const PRINT = 0, MARKED = 1, TOUCHED = 2;
const { PI, abs, cos, exp, floor, hypot, max, min, random, sin } = Math;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

export async function setUpFooter() {
  const box = $("#swarm"), up = $("#up"), github = $("#github"), lock = $(".foot .lock");
  let launch = () => {};
  up.addEventListener("click", (e) => {
    e.preventDefault();
    launch();
    glide(document.scrollingElement, () => 0).then(() => { if (scrollY < 5) $(".site .brand").focus({ preventScroll: true }); });
  });
  if (calm.matches) return; // the plain name stays
  await document.fonts.load("900 100px 'Schibsted Grotesk'");
  const canvas = h("canvas", { "aria-hidden": "true" }), button = h("button", { type: "button", "aria-label": "Scatter the letters" });
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = 0, height = 0, scale = 1, words = [], dial, bands, spots = {}, wanted = "name", shape = "name", flying = false;
  let stage = "waiting", clock = 0, pulse = 9, shake = 0, seen = false, frame = 0, last = 0;
  const mouse = { x: -999, y: -999, vx: 0, vy: 0, held: 0, down: false };

  // --- where every word goes ---------------------------------------------------------------

  function layOut() {
    width = box.clientWidth; height = box.clientHeight; scale = min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const lines = width < 620 ? ["Fact", "Locker"] : ["FactLocker"];
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const font = (size) => `900 ${size}px "Schibsted Grotesk", sans-serif`;
    const track = -0.03;
    probe.font = font(100);
    const lengths = lines.map((text) => [...text].reduce((sum, c) => sum + probe.measureText(c).width / 100 + track, -track)); // for letters 1px tall
    const size = min((width * 0.92) / max(...lengths), (height * 0.8) / (lines.length * 0.86));
    probe.canvas.width = width; probe.canvas.height = height;
    probe.font = font(size);
    const step = size * 0.86, top = (height - step * lines.length) / 2 + step * 0.88;
    lines.forEach((text, row) => {
      let x = (width - lengths[row] * size) / 2;
      const y = top + row * step;
      [...text].forEach((c, i) => {
        const advance = probe.measureText(c).width;
        if (c === "o") { // the dial takes the place of the o
          const m = probe.measureText(c);
          dial = { x: x + advance / 2, y: y + (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2, r: (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 2, turn: dial?.turn ?? 0, spin: 0 };
        } else probe.fillText(c, x, y);
        x += advance + track * size;
      });
    });

    // Fill the letters with short bars, like lines of tiny text.
    const pitch = max(2.6, size / 58), thick = pitch * 0.72;
    const fill = () => {
    const pixels = probe.getImageData(0, 0, width, height).data, homes = [];
    for (let y = pitch / 2; y < height; y += pitch) {
      const row = floor(y) * width;
      for (let x = 0; x < width; x++) {
        if (pixels[(row + x) * 4 + 3] < 128) continue;
        let end = x;
        while (end < width && pixels[(row + end) * 4 + 3] >= 128) end++;
        while (x < end) {
          let w = pitch * (1.4 + random() * 3);
          if (end - x - w < pitch * 1.6) w = end - x;
          homes.push([x + w / 2, y, w]);
          x += w + pitch * 0.32;
        }
        x = end;
      }
    }
    return homes;
    };
    const homes = fill();

    // The other two pictures, sized so that the same words fill them.
    const picture = (path, box, tall) => {
      let side = min(height, width) * 0.6, bars = [];
      for (let i = 0; i < 2; i++) {
        probe.setTransform(1, 0, 0, 1, 0, 0);
        probe.clearRect(0, 0, width, height);
        probe.setTransform(side / box, 0, 0, side / box, (width - side) / 2, (height - side) / 2);
        probe.fill(path);
        bars = fill();
        if (i === 0) side = min(tall * min(height, width), side * Math.sqrt(homes.length / max(1, bars.length)));
      }
      probe.setTransform(1, 0, 0, 1, 0, 0);
      return bars.sort(() => random() - 0.5);
    };
    spots = { github: picture(new Path2D($("path", github).getAttribute("d")), 16, 0.92), lock: picture(new Path2D("M4 10.500H20V22.500H4ZM12 13.400a2.100 2.100 0 0 0-1 3.950V20h2v-2.650a2.100 2.100 0 0 0-1-3.950ZM6.200 10.500V7.300a5.800 5.800 0 0 1 11.600 0V10.500H15V7.300a3 3 0 0 0-6 0V10.500Z"), 24, 0.98), up: picture(new Path2D("M12 1L22 11.500H16.200V23H7.800V11.500H2Z"), 24, 0.96) };

    // Spread the same bars out as a page of fine print.
    for (let i = homes.length - 1; i > 0; i--) { const j = floor(random() * (i + 1)); [homes[i], homes[j]] = [homes[j], homes[i]]; }
    const edge = max(18, width * 0.04), inside = width - edge * 2, total = homes.reduce((sum, [, , w]) => sum + w * 1.45, 0);
    const rows = max(6, Math.ceil(total / (inside * 0.93))), gap = (height * 0.86) / rows;
    let px = edge, row = 0;
    words = homes.map(([hx, hy, w]) => {
      const space = w * 0.45;
      if (px + w > width - edge - (row % 5 === 4 ? inside * 0.35 : 0) && row < rows - 1) { row++; px = edge; }
      const word = { hx, hy, w, nx: hx, ny: hy, nw: w, tw: w, t: thick, px: px + w / 2, py: height * 0.07 + (row + 0.5) * gap, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, ink: PRINT, heat: 0, go: Infinity, far: hypot(hx - dial.x, hy - dial.y) / width };
      word.x = word.px; word.y = word.py; px += w + space;
      return word;
    });
    shape = "name"; dial.size = 1;
    bands = max(3, Math.round(height / 150));
    if (stage === "locked") for (const p of words) { p.x = p.hx; p.y = p.hy; p.ink = MARKED; p.go = 0; }
    else { stage = "waiting"; clock = 0; }
  }

  // --- what happens ------------------------------------------------------------------------

  /** Where the highlighter is: down the page in bands, left to right and back. */
  function penAt(t) {
    const along = min(t / 1.9, 0.9999) * bands, band = floor(along), part = ease(along - band);
    const reach = 90, x = -reach + (width + reach * 2) * (band % 2 ? 1 - part : part);
    return { x, y: ((band + 0.5) * height) / bands, band, back: band % 2 === 1 };
  }

  /** Gives every word its place in another picture. */
  function become(next) {
    if (next === shape) return;
    shape = next; dial.spin = 16;
    const places = spots[next], cx = width / 2, cy = height / 2;
    words.forEach((p, i) => {
      if (places) [p.hx, p.hy, p.tw] = places[i % places.length]; else { p.hx = p.nx; p.hy = p.ny; p.tw = p.nw; }
      p.vx += (cy - p.y) * 2.4 + (random() - 0.5) * 420; p.vy += (p.x - cx) * 1.1 + (random() - 0.5) * 420; // a swirl on the way
      p.vy = max(-900, min(900, p.vy)); p.va = (random() - 0.5) * 16; p.go = clock + random() * 0.16;
    });
  }

  function blast(x, y, power) {
    if (shape !== "name") become("name");
    flying = false;
    stage = "loose"; clock = 0; shake = 7 * power; dial.spin = 26 * power;
    for (const p of words) {
      const dx = p.x - x, dy = p.y - y, d = hypot(dx, dy) + 12, push = ((420 + random() * 1100) * power) / (0.55 + d / 420), turn = random() * PI * 2;
      p.vx += (dx / d) * push + cos(turn) * push * 0.45; p.vy += (dy / d) * push + sin(turn) * push * 0.45 - 160;
      p.va = (random() - 0.5) * 26;
      p.ink = random() < 0.6 ? MARKED : random() < 0.5 ? 3 : 4;
      p.go = 0.75 + p.far * 1.1 + random() * 0.25;
    }
  }

  function move(dt) {
    if (stage === "locked") become(wanted);
    clock += dt; pulse += dt; shake *= exp(-9 * dt);
    if (stage === "waiting") return;
    const pen = stage === "marking" && penAt(clock), pull = mouse.down && stage !== "marking";
    if (pull) mouse.held = min(mouse.held + dt, 1.2);
    let busy = 0;
    for (const p of words) {
      if (pen && p.ink === PRINT && floor((p.py / height) * bands) <= pen.band && (floor((p.py / height) * bands) < pen.band || (pen.back ? p.px > pen.x : p.px < pen.x))) {
        p.ink = MARKED; p.go = clock + 0.22 + random() * 0.35; p.va = (random() - 0.5) * 14; p.vy -= 60 + random() * 160;
      }
      if (pull) { // everything circles into the pointer
        const dx = mouse.x - p.x, dy = mouse.y - p.y, d = hypot(dx, dy) + 30, k = 1500 + 3600 * mouse.held;
        p.vx += ((dx * k) / d - (dy * k * 0.55) / d) * dt; p.vy += ((dy * k) / d + (dx * k * 0.55) / d) * dt;
        const slow = exp(-3.2 * dt); p.vx *= slow; p.vy *= slow; p.va += (random() - 0.5) * 60 * dt; busy++;
      } else if (clock >= p.go) { // home, with a small overshoot
        const k = 92, c = 12.5;
        p.vx += ((p.hx - p.x) * k - p.vx * c) * dt; p.vy += ((p.hy - p.y) * k - p.vy * c) * dt;
        p.va += (-p.a * 120 - p.va * 14) * dt;
        if (abs(p.hx - p.x) + abs(p.hy - p.y) > 1.2 || abs(p.vx) + abs(p.vy) > 8) busy++; else if (p.ink > TOUCHED) p.ink = MARKED;
      } else if (p.ink !== PRINT) {
        if (stage === "loose") {
          p.vy += 620 * dt; const slow = exp(-1.1 * dt); p.vx *= slow; p.vy *= slow;
          if ((p.x < 0 && p.vx < 0) || (p.x > width && p.vx > 0)) p.vx *= -0.6;
          if ((!flying && p.y < 0 && p.vy < 0) || (p.y > height - 4 && p.vy > 0)) { p.vy *= -0.5; p.vx *= 0.8; }
        } else { const slow = exp(-5 * dt); p.vx *= slow; p.vy *= slow; }
        busy++;
      } else busy++;
      if (!pull && p.ink !== PRINT) { // the pointer pushes words aside
        const dx = p.x - mouse.x, dy = p.y - mouse.y, reach = min(105, width * 0.16), d = hypot(dx, dy);
        if (d < reach) {
          const near = 1 - d / reach, push = near * near * 5200 * dt;
          p.vx += (dx / (d + 1)) * push + mouse.vx * near * 2.6 * dt; p.vy += (dy / (d + 1)) * push + mouse.vy * near * 2.6 * dt;
          p.va += (random() - 0.5) * 50 * near * dt * 10; p.heat = max(p.heat, near * 1.3);
        }
      }
      p.heat = max(0, p.heat - 1.9 * dt); p.w += (p.tw - p.w) * min(1, 9 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.a = (p.a + p.va * dt) % PI;
    }
    mouse.vx *= exp(-10 * dt); mouse.vy *= exp(-10 * dt);

    dial.size += ((shape === "name" ? 1 : 0) - dial.size) * min(1, 11 * dt);

    // The dial spins while words are loose, then turns to its mark and locks.
    if (pull) dial.spin += 34 * dt;
    if (stage === "locked" || busy > words.length * 0.12) dial.spin *= exp(-(stage === "locked" ? 2.4 : 0.7) * dt);
    else if (clock > 0.9) { stage = "locked"; pulse = 0; shake = 4; dial.spin = 0; dial.turn = 0; }
    if (stage === "marking" || stage === "loose") dial.spin = max(dial.spin, 7);
    if (stage === "locked" && !pull) dial.spin -= sin(dial.turn) * 12 * dt; // swings back upright
    dial.turn += dial.spin * dt;
    return busy > 0 || pulse < 1.4 || shake > 0.1 || abs(dial.spin) > 0.02 || abs(sin(dial.turn)) > 0.01 || abs(dial.size - (shape === "name" ? 1 : 0)) > 0.01 || words.some((p) => p.heat > 0);
  }

  // --- drawing -----------------------------------------------------------------------------

  function draw() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const sx = (random() - 0.5) * shake, sy = (random() - 0.5) * shake, ring = pulse * width * 0.95;
    const groups = INKS.map(() => []);
    for (const p of words) {
      const wave = pulse < 1.4 && abs(p.far * width - ring) < 34;
      groups[p.ink !== PRINT && (wave || p.heat > 0.25) ? TOUCHED : p.ink].push(p);
    }
    groups.forEach((group, i) => {
      ctx.fillStyle = INKS[i];
      for (const p of group) {
        if (abs(p.a) < 0.02) { ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.fillRect(p.x - p.w / 2 + sx, p.y - p.t / 2 + sy, p.w, p.t); continue; }
        const c = cos(p.a) * scale, s = sin(p.a) * scale;
        ctx.setTransform(c, s, -s, c, (p.x + sx) * scale, (p.y + sy) * scale);
        ctx.fillRect(-p.w / 2, -p.t / 2, p.w, p.t);
      }
    });
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (stage !== "waiting") drawDial(sx, sy);
    if (stage === "marking") drawPen();
  }

  function drawDial(sx, sy) {
    const grow = stage === "marking" ? min(1, max(0, (clock - 0.3) / 0.5)) : 1, pop = 1 + 1.7 * (1 - grow) * grow, r = dial.r * dial.size * grow * pop * (pulse < 0.3 ? 1 + 0.12 * (1 - pulse / 0.3) : 1);
    if (r < 1) return;
    ctx.save();
    ctx.translate(dial.x + sx, dial.y + sy);
    ctx.fillStyle = pulse < 0.12 ? "#fff" : YELLOW;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, PI * 2); ctx.fill();
    ctx.rotate(dial.turn);
    ctx.strokeStyle = DARK; ctx.lineCap = "round";
    for (let i = 0; i < 24; i++) {
      const long = i % 6 === 0;
      ctx.lineWidth = r * (long ? 0.07 : 0.035);
      ctx.beginPath(); ctx.moveTo(0, -r * 0.88); ctx.lineTo(0, -r * (long ? 0.68 : 0.76)); ctx.stroke();
      ctx.rotate(PI / 12);
    }
    ctx.fillStyle = DARK; ctx.beginPath(); ctx.arc(0, 0, r * 0.52, 0, PI * 2); ctx.fill();
    ctx.fillStyle = YELLOW; ctx.beginPath(); ctx.roundRect(-r * 0.09, -r * 0.42, r * 0.18, r * 0.84, r * 0.09); ctx.fill();
    ctx.restore();
  }

  function drawPen() {
    if (clock > 1.95) return;
    const { x, y, back } = penAt(clock), tall = height / bands, long = min(230, width * 0.55);
    const from = back ? min(width, x + width * 0.5) : max(0, x - width * 0.5), glow = ctx.createLinearGradient(from, 0, x, 0);
    glow.addColorStop(0, "#ffd92e00"); glow.addColorStop(1, "#ffd92e66");
    ctx.fillStyle = glow; ctx.fillRect(min(from, x), y - tall / 2, abs(x - from), tall);
    ctx.save();
    ctx.translate(x, y + tall * 0.2); ctx.rotate(-0.62);
    ctx.fillStyle = YELLOW; ctx.beginPath(); ctx.moveTo(-4, -11); ctx.lineTo(24, -15); ctx.lineTo(24, 15); ctx.lineTo(4, 11); ctx.fill();
    ctx.fillStyle = "#f5f2e6"; ctx.beginPath(); ctx.roundRect(22, -20, 30, 40, 5); ctx.fill();
    ctx.fillStyle = YELLOW; ctx.beginPath(); ctx.roundRect(50, -25, long, 50, [6, 14, 14, 6]); ctx.fill();
    ctx.fillStyle = DARK; ctx.fillRect(long * 0.42, -25, 9, 50);
    ctx.restore();
  }

  // --- running, only while it is on screen and something moves -----------------------------

  function tick(now) {
    frame = 0;
    let dt = min((now - last) / 1000, 0.05), more = false;
    last = now;
    for (; dt > 0; dt -= 1 / 60) more = move(min(dt, 1 / 60));
    draw();
    if (more && seen) wake(true);
  }
  function wake(going) {
    if (frame || !seen || stage === "waiting") return;
    if (!going) last = performance.now() - 16;
    frame = requestAnimationFrame(tick);
  }

  box.append(canvas, button);
  box.classList.add("on");
  layOut(); draw();
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (entry.intersectionRatio > 0.45 && stage === "waiting") { stage = "marking"; clock = 0; }
    wake();
  }, { threshold: [0, 0.5] }).observe(box);
  let size = `${width} ${height}`;
  new ResizeObserver(() => {
    const now = `${box.clientWidth} ${box.clientHeight}`;
    if (now === size) return;
    size = now;
    if (stage !== "waiting") stage = "locked";
    layOut(); draw(); wake();
  }).observe(box);

  const place = (e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, dt = max(8, e.timeStamp - (mouse.at ?? 0)) / 1000;
    if (mouse.x > -900 && dt < 0.2) { mouse.vx = (x - mouse.x) / dt; mouse.vy = (y - mouse.y) / dt; }
    Object.assign(mouse, { x, y, at: e.timeStamp });
  };
  const leave = () => { Object.assign(mouse, { x: -999, y: -999, vx: 0, vy: 0, down: false, held: 0 }); wake(); };
  button.addEventListener("pointermove", (e) => { place(e); wake(); });
  button.addEventListener("pointerdown", (e) => { if (e.button || stage === "marking") return; place(e); mouse.down = true; mouse.held = 0; wake(); });
  button.addEventListener("pointerleave", leave);
  button.addEventListener("pointercancel", leave);
  button.addEventListener("contextmenu", (e) => { if (mouse.down) e.preventDefault(); });
  button.addEventListener("click", (e) => {
    if (stage === "marking" || stage === "waiting") return;
    const typed = e.detail === 0;
    blast(typed ? dial.x : mouse.x, typed ? dial.y : mouse.y, 0.8 + mouse.held * 0.7);
    mouse.down = false; mouse.held = 0;
    if (e.pointerType === "touch") Object.assign(mouse, { x: -999, y: -999 });
    wake();
  });
  for (const [link, name] of [[github, "github"], [lock, "lock"], [up, "up"]]) {
    const turn = (to) => { wanted = to; wake(); };
    link.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") turn(name); });
    link.addEventListener("pointerleave", () => { if (document.activeElement !== link || !link.matches(":focus-visible")) turn("name"); });
    link.addEventListener("focus", () => { if (link.matches(":focus-visible")) turn(name); });
    link.addEventListener("blur", () => turn("name"));
  }
  launch = () => { // the arrow takes off with the page
    wanted = "name";
    if (stage !== "locked") return;
    blast(width / 2, height * 1.5, 0.5);
    flying = true;
    for (const p of words) { p.vx = (random() - 0.5) * 260; p.vy = -700 - random() * 1300; p.ink = MARKED; p.go += 0.4; }
    wake();
  };
  let scrolled = scrollY;
  addEventListener("scroll", () => { // scrolling turns the dial
    if (stage === "locked" && seen) { dial.spin = max(-14, min(14, dial.spin + (scrollY - scrolled) * 0.05)); wake(); }
    scrolled = scrollY;
  }, { passive: true });
}
