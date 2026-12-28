import { test } from "node:test";
import assert from "node:assert/strict";
import { fromLink, lock, toLink, unlock } from "../web/src/share.js";
import { qr } from "../web/src/qr.js";
import { lines } from "../web/src/files.js";
import { checkBackup } from "../web/src/store.js";

const data = {
  app: "tldrx",
  version: 1,
  saved: "2026-12-28T10:00:00Z",
  things: [{ id: "a", type: "med", name: "Crocin दवा", strength: "½ × 650 mg" }],
};
test("a backup comes back exactly the same", async () => {
  const file = await lock(data, "correct horse");
  assert.doesNotMatch(file, /Crocin/);
  assert.deepEqual(await unlock(file, "correct horse"), data);
});
test("a wrong password and a changed file both fail cleanly", async () => {
  const file = JSON.parse(await lock(data, "correct horse"));
  await assert.rejects(unlock(JSON.stringify(file), "correct hors"), /Wrong password/);
  file.body = (file.body[0] === "A" ? "B" : "A") + file.body.slice(1);
  await assert.rejects(unlock(JSON.stringify(file), "correct horse"), /damaged/);
  for (const wrong of ["hello", "null", "[]"])
    await assert.rejects(unlock(wrong, ""), /isn't a TLDRx backup/);
});
test("two backups of the same data look different", async () =>
  assert.notEqual(await lock(data, "correct horse"), await lock(data, "correct horse")));
test("a list survives the trip through a link", async () => {
  const list = {
      v: 1,
      name: "Mum",
      allergies: [],
      meds: [{ name: "Metformin", ingredients: ["metformin"], strength: "500 mg", plan: null }],
    },
    link = await toLink(list, "https://x/app.html");
  assert.ok(link.startsWith("https://x/app.html#/get/"));
  assert.deepEqual(await fromLink(link.split("/get/")[1]), list);
  await assert.rejects(fromLink("abc"), /damaged/);
});
test("QR codes grow with the text and refuse too much", () => {
  assert.equal(qr("Hi").size, 21);
  assert.ok(qr("x".repeat(500)).size > 60);
  assert.equal(qr("x".repeat(4000)), null);
});
test("words on one line of a PDF stay on one line", () => {
  const w = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y], height: 10, width: str.length * 5 });
  assert.equal(
    lines([w("40 mg", 120, 700), w("Furosemide", 20, 701), w("daily", 20, 680)]),
    "Furosemide  40 mg\ndaily",
  );
});
test("a damaged backup is refused before anything is replaced", () => {
  const person = { id: "p", type: "person", name: "Mum", allergies: [], conditions: [], contacts: [] },
    med = { id: "m", type: "med", person: "p", name: "Metformin", ingredients: [], added: "2026-01-01" },
    backup = (...things) => ({ ...data, things });
  assert.equal(checkBackup(backup(person, med)).meds, 1);
  for (const bad of [
    backup(),
    backup(med),
    backup(person, { ...med, ingredients: null }),
    backup(person, { ...med, plan: { kind: "daily" } }),
    backup({ ...person, allergies: undefined }),
    backup(person, { id: "x", type: "constructor" }),
    backup(person, null),
    { ...backup(person), saved: undefined },
  ])
    assert.throws(() => checkBackup(bad), /damaged/);
});
