// Reads text from photos and scans with Tesseract, on this page. The picture is never sent anywhere.
// It reads a few lines at a time, so the page can show where it is.

const LONGEST = 2500, LINES = 4;
let ready;

export function startPhotoReader() {
  ready ??= load().catch((error) => { ready = undefined; throw error; });
  return ready;
}

async function load() {
  const base = new URL("vendor/", import.meta.url).href;
  const [data] = await Promise.all([
    fetch(base + "eng.traineddata.gz").then(async (r) => {
      if (!r.ok) throw new Error("The photo reader's data is missing");
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes[0] !== 31 || bytes[1] !== 139) return bytes; // the server already unpacked it
      return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    }),
    globalThis.TesseractCore ?? new Promise((done, fail) => {
      const script = document.createElement("script");
      Object.assign(script, { src: base + "tesseract-core.js", onload: done, onerror: () => fail(new Error("The photo reader is missing")) });
      document.head.append(script);
    }),
  ]);
  const core = await globalThis.TesseractCore({ locateFile: () => base + "tesseract-core.wasm", print() {}, printErr() {} });
  core.FS.writeFile("eng.traineddata", data);
  const api = new core.TessBaseAPI();
  if (api.Init(null, "eng", 1) !== 0) throw new Error("The photo reader did not start");
  api.SetVariable("user_defined_dpi", "300");
  return { core, api };
}

// Lets the browser draw before the next piece of work. Hidden tabs draw nothing, so it never waits long.
const pause = () => new Promise((done) => { const late = setTimeout(done, 80); requestAnimationFrame(() => setTimeout(() => { clearTimeout(late); done(); }, 0)); });

function draw(source, angle = 0) {
  const scale = Math.min(LONGEST / Math.max(source.width, source.height), 2.5);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const c = canvas.getContext("2d", { willReadFrequently: true });
  c.fillStyle = "#fff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.translate(canvas.width / 2, canvas.height / 2);
  c.rotate(angle);
  c.imageSmoothingQuality = "high";
  c.drawImage(source, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
  return canvas;
}

// Evens out shadows: each patch of paper is brightened to white, using the bright pixels around it.
function flatten(canvas) {
  const { width, height } = canvas, rgba = canvas.getContext("2d").getImageData(0, 0, width, height).data;
  const grey = new Uint8Array(width * height);
  for (let i = 0, j = 0; j < grey.length; i += 4, j++) grey[j] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
  const size = 40, across = Math.ceil(width / size), down = Math.ceil(height / size), paper = new Float32Array(across * down), counts = new Uint16Array(256);
  for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) {
    counts.fill(0);
    let n = 0;
    for (let v = y * size; v < Math.min(height, (y + 1) * size); v += 2) for (let u = x * size; u < Math.min(width, (x + 1) * size); u += 2) { counts[grey[v * width + u]]++; n++; }
    let level = 255, left = n * 0.15;
    while (level > 0 && (left -= counts[level]) > 0) level--;
    paper[y * across + x] = Math.max(level, 50);
  }
  const at = (x, y) => paper[Math.min(down - 1, Math.max(0, y)) * across + Math.min(across - 1, Math.max(0, x))];
  const smooth = paper.map((_, i) => { const x = i % across, y = (i / across) | 0; let t = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) t += at(x + u, y + v); return t / 9; });
  const head = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`), out = new Uint8Array(head.length + grey.length);
  out.set(head);
  for (let y = 0; y < height; y++) {
    const fy = Math.max(0, Math.min(down - 1, y / size - 0.5)), y0 = fy | 0, y1 = Math.min(down - 1, y0 + 1), wy = fy - y0;
    for (let x = 0; x < width; x++) {
      const fx = Math.max(0, Math.min(across - 1, x / size - 0.5)), x0 = fx | 0, x1 = Math.min(across - 1, x0 + 1), wx = fx - x0;
      const light = (smooth[y0 * across + x0] * (1 - wx) + smooth[y0 * across + x1] * wx) * (1 - wy) + (smooth[y1 * across + x0] * (1 - wx) + smooth[y1 * across + x1] * wx) * wy;
      out[head.length + y * width + x] = Math.min(255, (grey[y * width + x] / light) * 262);
    }
  }
  return out;
}

function load1({ core, api }, canvas) {
  core.FS.writeFile("/input", flatten(canvas));
  if (api.SetImageFile(1, 0) === 1) throw new Error("The picture could not be read");
}

// Groups the lines found on the page into small chunks. A wide gap or a new block starts a new paragraph.
function layout({ core, api }, canvas) {
  const it = api.AnalyseLayout(), chunks = [];
  if (!it || !core.getPointer(it)) return chunks; // a blank page
  const lines = [];
  it.Begin();
  do {
    const p = new core.pointerHelper(), found = it.BoundingBox(core.RIL_TEXTLINE ?? 2, p.i32("x0"), p.i32("y0"), p.i32("x1"), p.i32("y1")), b = p.get();
    if (found && b.x1 - b.x0 > 12 && b.y1 - b.y0 > 8) lines.push({ ...b, block: it.IsAtBeginningOf(core.RIL_BLOCK ?? 0) });
  } while (it.Next(core.RIL_TEXTLINE ?? 2));
  core.destroy?.(it);
  const heights = lines.map((l) => l.y1 - l.y0).sort((a, b) => a - b), usual = heights[heights.length >> 1] ?? 0;
  let chunk = null, last = null;
  for (const line of lines) {
    if (line.y1 - line.y0 > usual * 6) continue; // a picture or a shadow, not a line of text
    const apart = !last || line.block || line.y0 - last.y1 > usual * 0.85 || line.y0 < last.y0;
    if (!chunk || apart || chunk.n >= LINES) { chunk = { ...line, n: 0, fresh: apart }; chunks.push(chunk); }
    Object.assign(chunk, { x0: Math.min(chunk.x0, line.x0), y0: Math.min(chunk.y0, line.y0), x1: Math.max(chunk.x1, line.x1), y1: Math.max(chunk.y1, line.y1), n: chunk.n + 1 });
    last = line;
  }
  const edge = Math.round(usual * 0.3);
  return chunks.map((c) => ({ ...c, x0: Math.max(0, c.x0 - edge), y0: Math.max(0, c.y0 - edge), x1: Math.min(canvas.width, c.x1 + edge), y1: Math.min(canvas.height, c.y1 + edge) }));
}

// Puts sentences that run over several lines back together. A short line keeps its break.
function flow(lines) {
  const longest = Math.max(...lines.map((l) => l.words.length));
  let text = "";
  lines.forEach(({ words, fresh }, i) => {
    const before = lines[i - 1]?.words;
    text += i === 0 ? words : fresh ? "\n\n" + words : before.length < longest * 0.72 ? "\n" + words : /[a-z]-$/.test(before) && /^[a-z]/.test(words) ? words : " " + words;
  });
  return text;
}

/** Reads one picture. `watch` hears about the canvas first, then about every part: { canvas, box, text, share }. */
export async function readPicture(source, watch = () => {}, stopped = () => false) {
  const reader = await startPhotoReader(), { core, api } = reader;
  let canvas = draw(source);
  await watch({ canvas, share: 0 });
  await pause();
  api.SetPageSegMode(3);
  load1(reader, canvas);
  api.FindLines();
  const tilt = api.GetGradient?.() ?? 0;
  if (Math.abs(tilt) > 0.004 && Math.abs(tilt) < 0.5) {
    canvas = draw(source, tilt);
    await watch({ canvas, share: 0 });
    load1(reader, canvas);
  }
  const chunks = layout(reader, canvas), unsure = [], lines = [];
  let text = "", sum = 0, words = 0;
  api.SetPageSegMode(6);
  for (const [i, box] of chunks.entries()) {
    if (stopped()) return null;
    await watch({ canvas, box, share: i / chunks.length });
    await pause();
    api.SetRectangle(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    api.Recognize(null);
    const rows = [], weak = [];
    let row = [], total = 0, n = 0;
    for (const line of api.GetTSVText(0).split("\n")) {
      const cells = line.split("\t");
      if (cells[0] === "4" && row.length) { rows.push(row.join(" ")); row = []; }
      if (cells[0] !== "5" || !cells[11]?.trim()) continue;
      const sure = Number(cells[10]);
      if (sure < 20 && !/[a-z0-9]{2}/i.test(cells[11])) continue; // specks and creases
      row.push(cells[11]);
      total += sure;
      n++;
      if (sure < (/\d/.test(cells[11]) ? 82 : 60)) weak.push(cells[11]); // a wrong digit does more harm than a wrong letter
    }
    if (row.length) rows.push(row.join(" "));
    if (!n || total / n < 35) continue;
    rows.forEach((words, k) => lines.push({ words, fresh: box.fresh && k === 0 }));
    text = flow(lines);
    unsure.push(...weak);
    sum += total;
    words += n;
    await watch({ canvas, box, text, share: (i + 1) / chunks.length });
  }
  return { text, unsure, sure: words ? sum / words : 0, words, canvas };
}
