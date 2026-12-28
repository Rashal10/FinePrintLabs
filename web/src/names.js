// Finds medicines by any of their names. The list comes from RxNorm and from Indian makers and is part of the site,
// so what someone types is never sent anywhere.

let list, loading;
export const names = () =>
  (loading ??= fetch("data/names.json")
    .then((r) => {
      if (!r.ok) throw new Error("The medicine list is missing");
      return r.json();
    })
    .then(use)
    .catch((e) => {
      loading = undefined;
      throw e;
    }));

const key = (s) =>
  s
    .toLowerCase()
    .replace(/[®™.]/g, "")
    .replace(/[\s-]+/g, " ")
    .trim();
// What people in India call medicines that have another name in the US.
const LOCAL = {
  acetaminophen: "paracetamol",
  albuterol: "salbutamol",
  levalbuterol: "levosalbutamol",
  rifampin: "rifampicin",
  glyburide: "glibenclamide",
  acyclovir: "aciclovir",
  epinephrine: "adrenaline",
  meperidine: "pethidine",
  cyclosporine: "ciclosporin",
};
const TIDY = {
  "vitamin b12": "vitamin B12",
  "vitamin b6": "vitamin B6",
  "vitamin d": "vitamin D",
  cholecalciferol: "vitamin D3",
  mefenamate: "mefenamic acid",
  "insulin, regular, human": "regular insulin",
  "insulin aspart, human": "insulin aspart",
  "insulin glulisine, human": "insulin glulisine",
  mecobalamin: "methylcobalamin",
};
let country = "US";
export const setCountry = (c) => {
  if (c === country) return;
  country = c;
  if (list) use(list.data);
};
/** An ingredient the way people here say it. */
export const spoken = (ingredient) =>
  TIDY[ingredient] ?? (country === "IN" ? LOCAL[ingredient] : null) ?? ingredient;

export function use(data) {
  const map = new Map(),
    put = (name, entry) => {
      const k = key(name);
      if (k && !map.has(k)) map.set(k, entry);
    };
  for (const n of [...data.ingredients, "isosorbide mononitrate", "insulin"])
    put(n, { name: n, ingredients: [n.toLowerCase()], kind: "ingredient" });
  for (const [other, n] of Object.entries(data.same))
    put(other, { name: other, ingredients: n.split(" + "), kind: "ingredient" });
  const [first, second] = country === "IN" ? ["in", "us"] : ["us", "in"];
  for (const c of [first, second])
    for (const [b, i] of Object.entries(data[c])) {
      const old = map.get(key(b));
      if (old?.kind === "brand" && old.ingredients.join() !== i.join())
        old.other = { name: b, ingredients: i, kind: "brand", country: c };
      else put(b, { name: b, ingredients: i, kind: "brand", country: c });
    }
  // An ingredient sold in India that RxNorm doesn't have is still a name worth knowing.
  for (const i of new Set(Object.values(data.in).flat()))
    put(i, { name: i, ingredients: [i], kind: "ingredient" });
  return (list = {
    data,
    map,
    strengths: data.strengths,
    groups: data.groups,
    all: [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    date: data.date,
  });
}

export const find = (text) => list?.map.get(key(text)) ?? null;
export const strengthsOf = (entry) =>
  (entry?.ingredients.length === 1 && list.strengths[entry.ingredients[0]]) || [];
export const groupsOf = (ingredient) =>
  Object.entries(list?.groups ?? {})
    .filter(([, g]) => g.in.includes(ingredient))
    .map(([id, g]) => ({ id, name: g.name, in: g.in }));

/** Names that start with what was typed, then names where a later word does. Well-known ones first. */
export function suggest(text, most = 7) {
  const q = key(text);
  if (q.length < 2 || !list) return [];
  const score = ([k, e]) =>
    (k === q ? 0 : k.startsWith(q) ? 1 : 3) +
    (e.kind === "brand"
      ? e.country === (country === "IN" ? "in" : "us")
        ? 0.2
        : 0.8
      : list.strengths[e.ingredients[0]] || LOCAL[e.ingredients[0]]
        ? 0
        : 0.7) +
    k.length / 100;
  const hits = list.all.filter(([k]) => k.startsWith(q) || k.includes(" " + q));
  return hits
    .map((h) => [score(h), h[1]])
    .sort((a, b) => a[0] - b[0])
    .slice(0, most)
    .map(([, e]) => e);
}

/** For words a camera misread: the closest name, only if it is very close and there is just one. */
export function closest(word) {
  const q = key(word);
  if (q.length < 6 || !list) return null;
  const allow = q.length > 9 ? 2 : 1,
    hits = new Map();
  for (const [k, e] of list.all)
    if (Math.abs(k.length - q.length) <= allow && (k[0] === q[0] || k[1] === q[1]) && near(k, q, allow))
      hits.set(e.ingredients.join(), e);
  return hits.size === 1 ? [...hits.values()][0] : null;
}
function near(a, b, most) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    if (Math.min(...next) > most) return false;
    row = next;
  }
  return row[b.length] <= most;
}

// Salts written after a name: "metoprolol succinate" is metoprolol.
const SALTS =
  "succinate|tartrate|hydrochloride|hcl|maleate|besylate|besilate|mesylate|fumarate|phosphate|sulfate|sulphate|acetate|citrate|calcium|sodium|medoxomil|bisulfate|trihydrate|monohydrate|propionate|furoate";
const AFTER_NAME = new RegExp(`^(?:[\\s-]+(?:${SALTS})\\b)+`, "i");
const SALT = new RegExp(
  `^(?:${SALTS}|potassium|magnesium|carbonate|chloride|bromide|nitrate|gluconate|lactate|oxalate|disodium)$`,
  "i",
);
export const isSalt = (word) => SALT.test(word);
/** All medicine names in a line of text: [{ entry, at, end, text }]. The longest name wins. */
export function scan(text) {
  const words = [...text.matchAll(/[A-Za-z][A-Za-z0-9'’]*|\d+(?:\.\d+)?/g)],
    out = [];
  for (let i = 0; i < words.length; i++) {
    if (/^\d/.test(words[i][0])) continue;
    for (let n = Math.min(5, words.length - i); n > 0; n--) {
      const at = words[i].index,
        last = words[i + n - 1],
        end = last.index + last[0].length,
        piece = text.slice(at, end);
      if (/[\n;:()]|, /.test(piece) && !/^insulin, /i.test(piece)) continue;
      const entry = list.map.get(key(piece));
      if (!entry || (n === 1 && isSalt(piece))) continue;
      const salts = AFTER_NAME.exec(text.slice(end));
      out.push({
        entry,
        at,
        end: end + (entry.kind === "ingredient" && salts ? salts[0].length : 0),
        text: piece,
      });
      i += n - 1;
      break;
    }
  }
  return out;
}
