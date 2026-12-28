// Backups locked with a password. The key is made on this device and the password is never stored.

const ROUNDS = 600_000;
const b64 = (bytes) => {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
};
const un64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
async function key(password, salt) {
  const raw = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password.normalize("NFKC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS },
    raw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function lock(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(password, salt),
    new TextEncoder().encode(JSON.stringify(data)),
  );
  return JSON.stringify({ app: "tldrx", locked: 1, salt: b64(salt), iv: b64(iv), body: b64(body) });
}
export async function unlock(text, password) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("This isn't a TLDRx backup.");
  }
  if (file?.app !== "tldrx") throw new Error("This isn't a TLDRx backup.");
  if (!file.locked) return file;
  let open;
  try {
    open = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: un64(file.iv) },
      await key(password, un64(file.salt)),
      un64(file.body),
    );
  } catch {
    throw new Error("Wrong password, or the file is damaged. Nothing was changed.");
  }
  return JSON.parse(new TextDecoder().decode(open));
}
export const isLocked = (text) => {
  try {
    return !!JSON.parse(text)?.locked;
  } catch {
    return false;
  }
};

/** A short medicine list as a link another phone can open. The part after # is never sent to a server. */
export async function toLink(data, page) {
  const stream = new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return `${page}#/get/${b64(await new Response(stream).arrayBuffer())
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")}`;
}
export async function fromLink(code) {
  let data;
  try {
    const stream = new Blob([un64(code.replace(/-/g, "+").replace(/_/g, "/"))])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    data = JSON.parse(await new Response(stream).text());
  } catch {}
  if (
    data?.v !== 1 ||
    !Array.isArray(data.meds) ||
    !data.meds.every((m) => typeof m?.name === "string" && Array.isArray(m.ingredients))
  )
    throw new Error("This link is damaged. Ask for a new code.");
  return data;
}
export function download(name, content, type) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
