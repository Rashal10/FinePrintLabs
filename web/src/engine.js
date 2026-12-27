// Runs the FactLocker Python package inside the page.
// It runs on the page itself, not in a worker: a worker would not be covered by this page's connection rules.

let ready;

export function start() {
  ready ??= load().catch((error) => { ready = undefined; throw error; });
  return ready;
}

async function load() {
  const base = new URL("vendor/", import.meta.url).href;
  const { loadPyodide } = await import("./vendor/pyodide.mjs");
  // The PDF reader is loaded now too, so everything keeps working if the connection drops later.
  const [python, files] = await Promise.all([
    loadPyodide({ indexURL: base }),
    fetch("factlocker.zip").then((r) => { if (!r.ok) throw new Error("factlocker.zip is missing"); return r.arrayBuffer(); }),
    loadPdfReader(),
  ]);
  python.unpackArchive(files, "zip");
  return python.runPython("from factlocker.api import run; run");
}

export async function ask(action, payload) {
  const run = await start();
  await new Promise((done) => setTimeout(done, 30)); // let the page show "Working" first
  const answer = JSON.parse(run(action, JSON.stringify(payload)));
  if (answer?.error) throw new UserError(answer.error);
  return answer;
}

export class UserError extends Error {}

export const ACCEPT = ".pdf,.docx,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp,text/plain";
const MOST_PAGES = 20; // a longer scan would keep the page busy for minutes

/** Returns { text, pictures }. `pictures` is only there for photos and scans, whose words need checking. */
export async function readFile(file, watch) {
  if (file.size > 30_000_000) throw new UserError("This file is too big. The limit is 30 MB.");
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") return readPdf(file, watch);
  if (/\.docx$/i.test(file.name)) return ask("word", { file: await base64(file) });
  if (/\.doc$/i.test(file.name)) throw new UserError("This is an old kind of Word file. Open it in Word, save it as .docx or PDF, and try again.");
  if (/\.(txt|md)$/i.test(file.name) || file.type.startsWith("text/")) return { text: (await file.text()).trim() };
  if (file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    let picture;
    try { picture = await createImageBitmap(file); } catch { throw new UserError("Your browser can't open this kind of picture. Try a JPG or PNG, or take a screenshot of it."); }
    return readPictures([picture], watch);
  }
  throw new UserError("Only PDF, Word, photo and plain text files work here. For other files, copy and paste the text.");
}

const base64 = (file) => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result.slice(reader.result.indexOf(",") + 1));
  reader.onerror = () => fail(new UserError("This file could not be read."));
  reader.readAsDataURL(file);
});

export async function readPictures(pictures, watch = () => {}, texts = []) {
  const { readPicture } = await import("./photo.js");
  const pages = [...texts], unsure = [];
  let words = 0, sum = 0;
  for (const [i, picture] of pictures.entries()) {
    if (!picture) continue;
    const page = await readPicture(picture, (event) => watch({ ...event, page: i, pages: pictures.length }), () => watch.stopped?.());
    if (!page) return null;
    pages[i] = page.text;
    unsure.push(...page.unsure);
    words += page.words;
    sum += page.sure * page.words;
  }
  return { text: pages.filter(Boolean).join("\n\n"), pictures, unsure: [...new Set(unsure)], sure: words ? sum / words : 0 };
}

async function loadPdfReader() {
  globalThis.pdfjsWorker ??= await import("./vendor/pdf.worker.min.mjs"); // on the page itself, for the same reason
  return import("./vendor/pdf.min.mjs");
}

async function readPdf(file, watch) {
  const pdfjs = await loadPdfReader();
  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data: await file.arrayBuffer(), wasmUrl: new URL("vendor/", import.meta.url).href }).promise;
  } catch (error) {
    throw new UserError(error.name === "PasswordException" ? "This PDF has a password. Save a copy without one, or paste the text." : "This PDF could not be opened. Try pasting the text.");
  }
  try {
    const texts = [], scans = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n), { items } = await page.getTextContent();
      let text = "", last = null;
      for (const item of items) {
        const y = item.transform?.[5], size = item.height || 10;
        if (item.str && last !== null && last - y > size * 1.8) text += "\n"; // a gap between lines is a new paragraph
        text += item.str + (item.hasEOL ? "\n" : "");
        if (item.str) last = y;
      }
      texts.push(text.trim());
      if (text.trim().length < 20) scans.push(n);
    }
    // A blank page inside a normal PDF is not a scan. Only read pages as pictures when most of them have no text.
    if (scans.length * 2 <= pdf.numPages) return { text: texts.filter(Boolean).join("\n\n") };
    if (scans.length > MOST_PAGES) throw new UserError(`This scan has ${scans.length} pages. The limit for scans is ${MOST_PAGES}, so split it first.`);
    const pictures = [];
    for (const n of scans) pictures[n - 1] = await picture(await pdf.getPage(n));
    return readPictures(pictures, watch, texts);
  } finally {
    pdf.destroy?.();
  }
}

async function picture(page) {
  const size = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: 2200 / Math.max(size.width, size.height) });
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
  await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport }).promise;
  return canvas;
}
