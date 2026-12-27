// Runs the FactLock Python package inside the page.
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
    fetch("factlock.zip").then((r) => { if (!r.ok) throw new Error("factlock.zip is missing"); return r.arrayBuffer(); }),
    loadPdfReader(),
  ]);
  python.unpackArchive(files, "zip");
  return python.runPython("from factlock.api import run; run");
}

export async function ask(action, payload) {
  const run = await start();
  await new Promise((done) => setTimeout(done, 30)); // let the page show "Working" first
  const answer = JSON.parse(run(action, JSON.stringify(payload)));
  if (answer?.error) throw new UserError(answer.error);
  return answer;
}

export class UserError extends Error {}

export async function readFile(file) {
  if (file.size > 20_000_000) throw new UserError("This file is too big. The limit is 20 MB.");
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") return readPdf(file);
  if (/\.(txt|md)$/i.test(file.name) || file.type.startsWith("text/")) return (await file.text()).trim();
  throw new UserError("Only PDF and plain text files work here. For other files, copy and paste the text.");
}

async function loadPdfReader() {
  globalThis.pdfjsWorker ??= await import("./vendor/pdf.worker.min.mjs"); // on the page itself, for the same reason
  return import("./vendor/pdf.min.mjs");
}

async function readPdf(file) {
  const pdfjs = await loadPdfReader();
  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  } catch (error) {
    throw new UserError(error.name === "PasswordException" ? "This PDF has a password. Save a copy without one, or paste the text." : "This PDF could not be opened. Try pasting the text.");
  }
  try {
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent();
      let text = "", last = null;
      for (const item of items) {
        const y = item.transform?.[5], size = item.height || 10;
        if (item.str && last !== null && last - y > size * 1.8) text += "\n"; // a gap between lines is a new paragraph
        text += item.str + (item.hasEOL ? "\n" : "");
        if (item.str) last = y;
      }
      pages.push(text.trim());
    }
    const text = pages.filter(Boolean).join("\n\n");
    if (text.length < 20) throw new UserError("No text found in this PDF. It is probably a scan or photo, which this tool can't read.");
    return text;
  } finally {
    pdf.destroy?.();
  }
}
