// Slide the dose, tablets pour into the tray, and the usual word score hardly moves.
import { $, calm, loop } from "./dom.js";
import { check, wordScore } from "./check.js";
import { PATIENTS } from "./patients.js";

export function setUpPour() {
  const canvas = $("#pills"), tray = canvas.parentElement, pen = canvas.getContext("2d"), slider = $("#dose"), rosa = PATIENTS[0], count = $(".count", tray), ours = $("#ours");
  let w = 0, t = 0, R = 26, want = 1, quiet = 0;
  const pills = [];
  const drop = () => pills.push({ x: w * (0.3 + Math.random() * 0.4), y: -R - Math.random() * 30, vx: (Math.random() - 0.5) * 160, vy: 120, turn: Math.random() * 6 });

  function step(dt) {
    let speed = 0;
    for (const p of pills) { p.vy += 1700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.turn += (p.vx / R) * dt; }
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < pills.length; i++) for (let j = i + 1; j < pills.length; j++) {
        const a = pills[i], b = pills[j], dx = b.x - a.x || 0.01, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= 2 * R || !d) continue;
        const nx = dx / d, ny = dy / d, gap = (2 * R - d) / 2, v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        a.x -= nx * gap; a.y -= ny * gap; b.x += nx * gap; b.y += ny * gap;
        if (v < 0) { const j2 = v * 0.6; a.vx += j2 * nx; a.vy += j2 * ny; b.vx -= j2 * nx; b.vy -= j2 * ny; }
      }
      for (const p of pills) {
        if (p.y > t - R) { p.y = t - R; if (p.vy > 0) p.vy *= -0.25; p.vx *= 0.95; }
        if (p.x < R) { p.x = R; p.vx = Math.abs(p.vx) * 0.3; } else if (p.x > w - R) { p.x = w - R; p.vx = -Math.abs(p.vx) * 0.3; }
      }
    }
    for (const p of pills) { p.vx *= 0.99; speed = Math.max(speed, Math.abs(p.vx), Math.abs(p.vy)); }
    return speed;
  }
  function draw() {
    pen.clearRect(0, 0, w, t);
    pills.forEach((p, i) => {
      pen.save();
      pen.translate(p.x, p.y);
      pen.fillStyle = "#00000059";
      pen.beginPath(); pen.arc(0, 4, R, 0, 7); pen.fill();
      pen.fillStyle = i ? "#ff7a4d" : "#fcfefd"; // the first tablet is the dose in the note
      pen.beginPath(); pen.arc(0, 0, R - 1, 0, 7); pen.fill();
      pen.rotate(p.turn);
      pen.strokeStyle = "#08211d66"; pen.lineWidth = 3;
      pen.beginPath(); pen.moveTo(-R * 0.68, 0); pen.lineTo(R * 0.68, 0); pen.stroke();
      pen.restore();
    });
  }
  let wait = 0;
  const wake = loop(tray, (dt) => {
    if (!w) return true;
    wait -= dt;
    if (pills.length < want && wait <= 0) { drop(); wait = 0.045; }
    const speed = step(dt / 2) && step(dt / 2);
    draw();
    quiet = speed < 45 && pills.length === want ? quiet + 1 : 0;
    return quiet < 30;
  });
  const settle = () => { while (pills.length < want) { drop(); for (let i = 0; i < 12; i++) step(0.016); } for (let i = 0; i < 160; i++) step(0.016); draw(); };

  function show() {
    want = +slider.value;
    const mg = want * 5, text = rosa.right.replace("warfarin 5 mg", `warfarin ${mg} mg`);
    $("#mg").textContent = mg + " mg";
    slider.setAttribute("aria-valuetext", mg + " milligrams");
    $("#rouge").textContent = Math.round(wordScore(rosa.right, text));
    ours.textContent = check(rosa.note, text).issues.length ? `${want} times the dose in the note` : "Matches the note";
    count.textContent = `${want} ${want === 1 ? "tablet" : "tablets"} a day`;
    pills.length = Math.min(pills.length, want);
    quiet = 0;
    if (calm.matches && w) settle(); else wake();
  }
  new ResizeObserver(() => {
    w = tray.clientWidth; t = tray.clientHeight;
    R = Math.min(30, Math.sqrt((w * t) / 40) * 0.36);
    const scale = Math.min(2, devicePixelRatio);
    canvas.width = w * scale; canvas.height = t * scale;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    quiet = 0;
    if (calm.matches) settle(); else wake();
  }).observe(tray);
  slider.addEventListener("input", show);
  show();
}
