// Opens PDFs, Word files, photos and plain text on this device. Files are read here and never uploaded.

export class Oops extends Error {}
export const ACCEPT = ".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,application/pdf,image/*,text/plain";
const MOST_PAGES = 12;

/** → { text, photo, unsure, skipped }, or null when stopped. `watch` hears about the page being read: { picture, box, share, page, pages }. */
export async function readFile(file, watch = () => {}, stop) {
  if (file.size > 30_000_000) throw new Oops("This file is too big. The limit is 30 MB.");
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") return readPdf(file, watch, stop);
  if (/\.docx$/i.test(file.name)) return { text: await readWord(file), unsure: [] };
  if (/\.doc$/i.test(file.name))
    throw new Oops(
      "This is an old kind of Word file. Open it in Word, save it as .docx or PDF, and try again.",
    );
  if (file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    let picture;
    try {
      picture = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      throw new Oops(
        "Your browser can't open this kind of picture. Try a JPG or PNG, or take a screenshot of it.",
      );
    }
    return readPictures([picture], watch, stop);
  }
  if (/\.(txt|md)$/i.test(file.name) || file.type.startsWith("text/"))
    return { text: (await file.text()).trim(), unsure: [] };
  throw new Oops(
    "Only photos, PDF, Word and plain text files work here. For anything else, copy and paste the words.",
  );
}

const NO_READER =
  "The photo reader couldn't start. Check your connection the first time, or type the medicines in.";
let worker;
const endWorker = () => {
  worker?.terminate();
  worker = null;
};
function readPictures(pictures, watch, stop, texts = []) {
  if (stop?.aborted) return null;
  worker ??= new Worker(new URL("./photo-worker.js", import.meta.url));
  return new Promise((done, fail) => {
    const pages = [...texts],
      unsure = [];
    let i = -1;
    const end = (f, value) => {
      if (worker) worker.onmessage = worker.onerror = null;
      stop?.removeEventListener("abort", quit);
      f(value);
    };
    const quit = () => {
      endWorker();
      end(done, null);
    };
    const broken = () => {
      endWorker();
      end(fail, new Oops(NO_READER));
    };
    const next = () => {
      do i++;
      while (i < pictures.length && !pictures[i]);
      if (i >= pictures.length)
        return end(done, {
          text: pages.filter(Boolean).join("\n\n"),
          photo: true,
          unsure: [...new Set(unsure)],
        });
      watch({ picture: pictures[i], page: i, pages: pictures.length, share: 0 });
      createImageBitmap(pictures[i])
        .then((copy) => worker?.postMessage({ picture: copy }, [copy]))
        .catch(broken);
    };
    worker.onmessage = ({ data }) => {
      if (data.error) return end(fail, new Oops(NO_READER));
      if (!data.done) return watch({ ...data, page: i, pages: pictures.length });
      pages[i] = data.text;
      unsure.push(...data.unsure);
      next();
    };
    worker.onerror = broken;
    stop?.addEventListener("abort", quit, { once: true });
    next();
  });
}

async function readPdf(file, watch, stop) {
  const pdfjs = await import("./vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.min.mjs", import.meta.url).href;
  let pdf;
  try {
    pdf = await pdfjs.getDocument({
      data: await file.arrayBuffer(),
      wasmUrl: new URL("./vendor/", import.meta.url).href,
    }).promise;
  } catch (e) {
    throw new Oops(
      e.name === "PasswordException"
        ? "This PDF has a password. Save a copy without one, or paste the words."
        : "This PDF couldn't be opened. Try pasting the words.",
    );
  }
  try {
    const texts = [];
    for (let n = 1; n <= pdf.numPages; n++)
      texts.push(lines((await (await pdf.getPage(n)).getTextContent()).items));
    const empty = texts.flatMap((t, i) => (t.length < 20 ? [i + 1] : [])),
      some = empty.length < pdf.numPages,
      scans = [];
    // Next to pages with text, an empty page only counts as a scan if it holds a picture.
    for (const n of empty) if (!some || (await hasPicture(pdfjs, await pdf.getPage(n)))) scans.push(n);
    const typed = { text: texts.filter(Boolean).join("\n\n"), unsure: [] };
    if (!scans.length) return typed;
    if (some && scans.length > MOST_PAGES) return { ...typed, skipped: true };
    if (scans.length > MOST_PAGES)
      throw new Oops(
        `This scan has ${scans.length} pages. The limit is ${MOST_PAGES}. Photograph just the medicine page.`,
      );
    const pictures = [];
    for (const n of scans) {
      const page = await pdf.getPage(n),
        size = page.getViewport({ scale: 1 }),
        viewport = page.getViewport({ scale: 2200 / Math.max(size.width, size.height) });
      const canvas = Object.assign(document.createElement("canvas"), {
        width: Math.round(viewport.width),
        height: Math.round(viewport.height),
      });
      await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport }).promise;
      pictures[n - 1] = canvas;
    }
    try {
      return await readPictures(pictures, watch, stop, texts);
    } catch (e) {
      if (some) return { ...typed, skipped: true };
      throw e;
    }
  } finally {
    pdf.loadingTask.destroy();
  }
}
async function hasPicture({ OPS }, page) {
  const { fnArray } = await page.getOperatorList();
  return fnArray.some((op) =>
    [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject].includes(op),
  );
}
/** Words that sit on one line of the page go on one line of text, so a table row stays together. */
export function lines(items) {
  const rows = [];
  for (const item of items) {
    if (!item.str?.trim()) continue;
    const [, , , , x, y] = item.transform,
      size = item.height || 10,
      row = rows.find((r) => Math.abs(r.y - y) < size * 0.45);
    if (row) row.words.push({ x, end: x + (item.width || 0), s: item.str });
    else rows.push({ y, size, words: [{ x, end: x + (item.width || 0), s: item.str }] });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows
    .map((r) =>
      r.words
        .sort((a, b) => a.x - b.x)
        .reduce(
          (t, w, i, all) =>
            t +
            (i && w.x - all[i - 1].end > r.size * 0.12 && !/\s$/.test(t)
              ? w.x - all[i - 1].end > r.size * 1.5
                ? "  "
                : " "
              : "") +
            w.s,
          "",
        ),
    )
    .join("\n")
    .trim();
}

/** A .docx is a zip with XML inside; this reads the one file that holds the words. */
async function readWord(file) {
  const bad = () => new Oops("This Word file couldn't be opened. Copy the words and paste them here.");
  try {
    const bytes = new Uint8Array(await file.arrayBuffer()),
      view = new DataView(bytes.buffer);
    let end = bytes.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw bad();
    for (let i = 0, at = view.getUint32(end + 16, true), n = view.getUint16(end + 10, true); i < n; i++) {
      const length = view.getUint16(at + 28, true),
        name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + length));
      if (name === "word/document.xml") {
        const how = view.getUint16(at + 10, true),
          size = view.getUint32(at + 20, true),
          head = view.getUint32(at + 42, true),
          from = head + 30 + view.getUint16(head + 26, true) + view.getUint16(head + 28, true);
        const packed = bytes.subarray(from, from + size),
          xml =
            how === 0
              ? new TextDecoder().decode(packed)
              : await new Response(
                  new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
                ).text();
        const doc = new DOMParser().parseFromString(xml, "application/xml"),
          W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        const words = (p) =>
          [...p.getElementsByTagNameNS(W, "*")]
            .map((e) =>
              e.localName === "t" ? e.textContent : e.localName === "tab" || e.localName === "br" ? " " : "",
            )
            .join("");
        const walk = (box) =>
          [...box.children].flatMap((e) =>
            e.localName === "p"
              ? [words(e)]
              : e.localName === "tr"
                ? [
                    [...e.children]
                      .filter((c) => c.localName === "tc")
                      .map((c) => [...c.getElementsByTagNameNS(W, "p")].map(words).join(" ").trim())
                      .join("  "),
                  ]
                : walk(e),
          );
        return walk(doc.getElementsByTagNameNS(W, "body")[0])
          .join("\n")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
      }
      at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    throw bad();
  } catch (e) {
    throw e instanceof Oops ? e : bad();
  }
}
