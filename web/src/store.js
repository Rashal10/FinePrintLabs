// Everything people enter lives in this browser's own database, on this device. Nothing here talks to a server.

const NAME = "tldrx", VERSION = 1;
let db, all = new Map(), listeners = new Set(), queue = Promise.resolve();
const talk = "BroadcastChannel" in globalThis ? new BroadcastChannel("tldrx") : null;

const wrap = (request) => new Promise((done, fail) => { request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error); });

export async function open() {
  const request = indexedDB.open(NAME, VERSION);
  // Each future version gets its own step here, so old data is upgraded and never thrown away.
  request.onupgradeneeded = ({ oldVersion }) => { if (oldVersion < 1) request.result.createObjectStore("things", { keyPath: "id" }); };
  db = await wrap(request);
  db.onversionchange = () => db.close();
  await reload();
  talk?.addEventListener("message", async () => { await reload(); tell(); });
  return settings();
}
async function reload() { all = new Map((await wrap(db.transaction("things").objectStore("things").getAll())).map((t) => [t.id, t])); }

export const watch = (f) => { listeners.add(f); return () => listeners.delete(f); };
const tell = () => listeners.forEach((f) => f());
export const newId = () => crypto.randomUUID().slice(0, 13);
export const get = (id) => all.get(id);
export const list = (type, person) => [...all.values()].filter((t) => t.type === type && (person === undefined || t.person === person));

/** Saves things and removes others in one step: either everything is written or nothing is. */
export function save(put = [], remove = [], { quiet = false } = {}) {
  const before = [...put.map((t) => t.id), ...remove].map((id) => [id, all.get(id)]);
  for (const t of put) all.set(t.id, t);
  for (const id of remove) all.delete(id);
  const job = queue.then(() => new Promise((done, fail) => {
    const tx = db.transaction("things", "readwrite"), box = tx.objectStore("things");
    for (const t of put) box.put(t);
    for (const id of remove) box.delete(id);
    tx.oncomplete = () => { talk?.postMessage("changed"); done(); };
    tx.onabort = tx.onerror = () => { for (const [id, t] of before) if (t) all.set(id, t); else all.delete(id); tell(); fail(tx.error ?? new Error("Not saved")); };
  }));
  queue = job.catch(() => {});
  if (!quiet) tell();
  return job;
}
export const put = (thing, options) => save([thing], [], options);

const START = { id: "settings", type: "settings", country: null, theme: "auto", big: false, person: null, slots: { morning: "08:00", noon: "14:00", evening: "18:00", night: "21:00" }, private: false, lastBackup: null, agreed: false };
export const settings = () => ({ ...START, ...all.get("settings") });
export const set = (changes, options) => put({ ...settings(), ...changes }, options);
export const people = () => list("person").sort((a, b) => a.order - b.order);
export const person = () => get(settings().person) ?? people()[0] ?? null;
export const meds = (who = person()?.id) => list("med", who).sort((a, b) => a.name.localeCompare(b.name));
export const active = (who) => meds(who).filter((m) => !m.stoppedOn);

export async function removePerson(id) { return save([], [...all.values()].filter((t) => t.type !== "settings" && (t.person === id || t.id === id)).map((t) => t.id)); }
export async function wipe() {
  await queue;
  db.close();
  all = new Map();
  await wrap(indexedDB.deleteDatabase(NAME));
  localStorage.clear();
}

export const everything = () => ({ app: "tldrx", version: VERSION, saved: new Date().toISOString(), things: [...all.values()] });
const TYPES = ["settings", "person", "med", "dose", "entry", "visit", "question", "paper"];
/** Checks a backup before anything is replaced. */
export function checkBackup(data) {
  if (data?.app !== "tldrx" || !Array.isArray(data.things)) throw new Error("This isn't a TLDRx backup.");
  if (data.version > VERSION) throw new Error("This backup comes from a newer TLDRx. Reload the page and try again.");
  if (!data.things.every((t) => t && typeof t.id === "string" && TYPES.includes(t.type))) throw new Error("This backup is damaged. Nothing was changed.");
  return { people: data.things.filter((t) => t.type === "person").length, meds: data.things.filter((t) => t.type === "med").length, saved: data.saved };
}
export async function restore(data) {
  checkBackup(data);
  const keep = new Set(data.things.map((t) => t.id));
  await save(data.things, [...all.keys()].filter((id) => !keep.has(id)));
}
/** Asks the browser not to clear our data when space runs low. */
export const keepData = async () => (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false;
