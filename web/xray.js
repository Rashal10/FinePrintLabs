// The home page X-ray: the summary is on paper, the note is on film right behind it, and the plate is a window onto the film.
import { $, calm, h, loop, svg } from "./dom.js";

// [summary, note] where the two differ
const LINES = [["Start warfarin ", ["50 mg", "5 mg"], " once a day."], [["Keep", "Stop"], " taking aspirin."], ["Metoprolol 25 mg ", ["once", "twice"], " a day."], ["Blood test in ", ["3 weeks", "3 days"], "."]];
const RING = "M12 60C2 22 40 4 104 6c62 2 92 20 88 50-4 32-60 42-108 38C38 90 6 78 14 44 20 22 52 8 96 10";

const layer = (rings) => LINES.map((line) => h("p", {}, line.map((part) => typeof part === "string" ? part
  : h("span", { class: "swap" }, h("b", { class: "s" }, part[0]), h("b", { class: "n" }, part[1]), rings ? svg("svg", { class: "ring", viewBox: "0 0 200 100", preserveAspectRatio: "none" }, svg("path", { d: RING, pathLength: 1 })) : null))));

function ribs() {
  const art = svg("svg", { class: "ribs", viewBox: "0 0 1000 520", preserveAspectRatio: "xMidYMid slice" });
  const line = (d, width, opacity) => art.append(svg("path", { d, fill: "none", stroke: "#8fbede", "stroke-width": width, opacity, "stroke-linecap": "round" }));
  for (let i = 0; i < 9; i++) {
    const y = 20 + i * 56, w = 250 + 130 * Math.sin(((i + 1) / 10) * Math.PI);
    for (const s of [-1, 1]) for (const [width, o] of [[26, 0.1], [15, 0.16]]) line(`M${500 + s * 26} ${y}C${500 + s * w * 0.6} ${y - 46} ${500 + s * w} ${y + 10} ${500 + s * w * 0.98} ${y + 74}S${500 + s * w * 0.55} ${y + 128} ${500 + s * w * 0.3} ${y + 118}`, width, o);
    art.append(svg("rect", { x: 480, y: y - 20, width: 40, height: 40, rx: 11, fill: "#8fbede", opacity: 0.2 }));
  }
  return art;
}

export function setUpXray() {
  const stage = $("#stage"), sheet = $(".sheet", stage), film = $(".film", stage), plate = $(".plate", stage), found = $("#found"), whole = $("#whole");
  sheet.append(...layer(true));
  film.append(ribs(), ...layer(false));
  const wrong = [...sheet.querySelectorAll(".swap")];
  let box, size, spots, x = 0, y = 0, toX = 0, toY = 0, touched = false, clock = 0, hits = 0;

  const place = () => {
    const [w, t] = size, left = x - w / 2, top = y - t / 2;
    plate.style.transform = `translate(${left}px, ${top}px)`;
    if (!stage.classList.contains("whole")) film.style.clipPath = `inset(${top}px ${box.width - left - w}px ${box.height - top - t}px ${left}px round 14px)`;
    spots.forEach(([sx, sy], i) => { if ((touched || i === 0) && !wrong[i].classList.contains("hit") && Math.abs(sx - x) < w / 2 - 6 && Math.abs(sy - y) < t / 2) hit(i); });
  };
  const hit = (i) => {
    wrong[i].classList.add("hit");
    hits++;
    found.textContent = hits < wrong.length ? `${hits} of ${wrong.length} found. Keep looking.` : "All 4 found. Would you have caught them in a quick read?";
  };
  const measure = () => {
    box = stage.getBoundingClientRect();
    size = [Math.min(340, box.width * 0.56), Math.min(190, Math.max(120, box.height * 0.36))];
    plate.style.width = size[0] + "px";
    plate.style.height = size[1] + "px";
    spots = wrong.map((e) => { const r = e.getBoundingClientRect(); return [r.x - box.x + r.width / 2, r.y - box.y + r.height / 2]; });
    if (!touched) { x = toX = box.width * 0.72; y = toY = box.height * 0.3; }
    place();
  };
  const wake = loop(stage, (dt) => {
    if (!touched && !calm.matches) { // drifts over the first mistake so people see what it does
      clock += dt;
      const [sx, sy] = spots[0], t = Math.min(1, Math.max(0, clock - 0.5) / 1.6), ease = t * t * (3 - 2 * t);
      toX = box.width * 0.86 + (sx - box.width * 0.86) * ease + Math.sin(clock * 0.9) * 14;
      toY = box.height * 0.62 + (sy - box.height * 0.62) * ease + Math.cos(clock * 0.7) * 8;
    }
    const pull = calm.matches ? 1 : 1 - Math.exp(-dt * 16);
    x += (toX - x) * pull;
    y += (toY - y) * pull;
    place();
    return !touched || Math.hypot(toX - x, toY - y) > 0.3;
  });
  const go = (nx, ny) => { touched = true; toX = Math.min(box.width, Math.max(0, nx)); toY = Math.min(box.height, Math.max(0, ny)); wake(); };
  const follow = (e) => { box = stage.getBoundingClientRect(); go(e.clientX - box.x, e.clientY - box.y - (e.pointerType === "touch" ? 40 : 0)); };
  stage.addEventListener("pointermove", follow);
  stage.addEventListener("pointerdown", follow);
  stage.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    go(toX + step[0] * 60, toY + step[1] * 40);
  });
  whole.addEventListener("click", () => {
    const on = !stage.classList.contains("whole");
    stage.classList.toggle("whole", on);
    whole.setAttribute("aria-pressed", on);
    whole.textContent = on ? "Back to the summary" : "X-ray the whole page";
    if (on) { film.style.clipPath = "inset(0px 0px 0px 0px round 10px)"; wrong.forEach((e, i) => { if (!e.classList.contains("hit")) hit(i); }); } else place();
  });
  new ResizeObserver(measure).observe(stage);
  document.fonts.ready.then(measure);
}
