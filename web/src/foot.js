// The capsule at the bottom of the page. It closes as you reach it. Press it and it opens, and the grains pile up on the shelf.
// One canvas, and it only runs while something is moving and on screen.

import { $ } from "./dom.js";
import { still } from "./motion.js";

const COLOURS = ["#ffd83d", "#ffffff", "#ff8a5c", "#ffb3c5", "#35c784"],
  ALL = 130,
  FEW = 16;

export function foot(box) {
  const canvas = $("canvas", box),
    pen = canvas.getContext("2d"),
    capsule = $(".capsule", box),
    button = $(".one", box);
  let grains = [],
    width = 0,
    height = 0,
    running = false,
    seen = false,
    calm = 0,
    open = true,
    finger = null,
    widest = 12;

  function size() {
    const r = canvas.getBoundingClientRect(),
      dpr = Math.min(devicePixelRatio, r.width > 900 ? 1.5 : 2);
    if (r.width === width && r.height === height) return;
    [width, height] = [r.width, r.height];
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const g of grains) {
      g.x = Math.min(g.x, width - g.r);
      g.y = g.oy = Math.min(g.y, height - g.r);
    }
    wake();
  }
  function pour(n) {
    const c = canvas.getBoundingClientRect(),
      a = button.getBoundingClientRect(),
      all = capsule.getBoundingClientRect(),
      tall = all.height > all.width;
    const x = tall ? all.left + all.width / 2 - c.left : a.right - c.left,
      y = tall ? a.bottom - c.top : all.top + all.height * 0.7 - c.top,
      spread = tall ? all.width * 0.36 : 10;
    const big = Math.min(1.7, Math.max(1, width / 760));
    widest = Math.max(widest, big * 12);
    for (let i = 0; i < n; i++) {
      const gx = x + (Math.random() - 0.5) * 2 * spread,
        gy = y - Math.random() * (tall ? 10 : all.height * 0.5);
      grains.push({
        x: gx,
        y: gy,
        ox: gx - (Math.random() - 0.5) * 9,
        oy: gy - Math.random() * 3,
        r: big * (6 + Math.random() * 6),
        c: COLOURS[i % COLOURS.length],
      });
    }
    wake();
  }
  function step() {
    let moving = 0;
    for (const g of grains) {
      const vx = Math.max(-26, Math.min(26, (g.x - g.ox) * 0.992)),
        vy = Math.max(-26, Math.min(26, (g.y - g.oy) * 0.992));
      g.ox = g.x;
      g.oy = g.y;
      g.x += vx;
      g.y += vy + 0.42;
      if (finger) {
        const dx = g.x - finger.x,
          dy = g.y - finger.y,
          d = Math.hypot(dx, dy) || 1;
        if (d < 46) {
          g.x += (dx / d) * (46 - d) * 0.35;
          g.y += (dy / d) * (46 - d) * 0.35;
        }
      }
    }
    // Left to right, so each grain only looks at the few beside it.
    grains.sort((a, b) => a.x - b.x);
    for (let turn = 0; turn < 3; turn++) {
      for (let i = 0; i < grains.length; i++) {
        const a = grains[i];
        for (let j = i + 1; j < grains.length; j++) {
          const b = grains[j],
            dx = b.x - a.x,
            dy = b.y - a.y,
            need = a.r + b.r;
          if (dx > a.r + widest + 6) break;
          if (dx > need || dx < -need || dy > need || dy < -need) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 >= need * need || !d2) continue;
          const d = Math.sqrt(d2),
            push = ((need - d) / d) * 0.5;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
        if (a.x < a.r) a.x = a.r;
        else if (a.x > width - a.r) a.x = width - a.r;
        if (open && a.y > height - a.r) {
          a.y = height - a.r;
          a.ox += (a.x - a.ox) * 0.25;
        }
      }
    }
    for (const g of grains) if (Math.abs(g.x - g.ox) + Math.abs(g.y - g.oy) > 0.5) moving++;
    if (!open) grains = grains.filter((g) => g.y < height + 40);
    return moving;
  }
  function draw() {
    pen.clearRect(0, 0, width, height);
    for (const c of COLOURS) {
      pen.fillStyle = c;
      pen.beginPath();
      for (const g of grains)
        if (g.c === c) {
          pen.moveTo(g.x + g.r, g.y);
          pen.arc(g.x, g.y, g.r, 0, 7);
        }
      pen.fill();
    }
  }
  let last = 0,
    owed = 0;
  function frame(t) {
    if (!seen || document.hidden) {
      running = false;
      return;
    }
    owed = Math.min(owed + (t - (last || t)), 34);
    last = t; // the same speed on every screen
    let moving = grains.length;
    while (owed >= 16) {
      moving = step();
      owed -= 16.6;
    }
    draw();
    finger = null;
    calm = moving > 2 ? 0 : calm + 1;
    if (calm > 25 || !grains.length) {
      running = false;
      last = 0;
      return;
    }
    requestAnimationFrame(frame);
  }
  function wake() {
    calm = 0;
    if (running || !seen || !grains.length) return;
    running = true;
    last = 0;
    requestAnimationFrame(frame);
  }

  button.addEventListener("click", () => {
    const spill = !box.classList.contains("spilt");
    box.classList.toggle("spilt", spill);
    button.setAttribute("aria-expanded", String(spill));
    button.setAttribute("aria-label", spill ? "TLDRx. Close the capsule" : "TLDRx. Open the capsule");
    open = spill;
    if (still()) {
      grains = [];
      draw();
      return;
    }
    if (spill) pour(ALL - grains.length);
    else wake(); // closing takes the shelf away and the grains drop out of sight
  });
  box.addEventListener("pointermove", (e) => {
    if (!grains.length || still()) return;
    const r = canvas.getBoundingClientRect();
    finger = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (finger.y > height - 260) wake();
  });
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen) {
      size();
      wake();
    }
  }).observe(box);
  // The first time it closes, a few get away.
  const first = new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting && !still()) {
        first.disconnect();
        setTimeout(() => {
          if (!grains.length) pour(FEW);
        }, 250);
      }
    },
    { threshold: 0.6 },
  );
  first.observe($(".shelf", box));
}
