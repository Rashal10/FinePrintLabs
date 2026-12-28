// Three checks: the same ingredient twice, allergies, and medicines whose official leaflets warn about each other.
// It never says "safe". It says what it found, what it could not check, and where each sentence comes from.

import { groupsOf, spoken } from "./names.js";

let book, loading;
export const leaflets = () =>
  (loading ??= fetch("data/leaflets.json")
    .then((r) => {
      if (!r.ok) throw new Error("The leaflets are missing");
      return r.json();
    })
    .then(useLeaflets)
    .catch((e) => {
      loading = undefined;
      throw e;
    }));
export const useLeaflets = (data) => (book = data);
export const leaflet = (ingredient) => book?.leaflets[ingredient] ?? null;
export const linkTo = (id) => `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${id}`;
export const leafletDate = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

const isSerious = (a, b) =>
  book.serious.pairs.some(([x, y]) => (x.includes(a) && y.includes(b)) || (x.includes(b) && y.includes(a)));

/** What two ingredients' leaflets say about each other, strongest first. */
export function between(a, b) {
  const out = [];
  for (const [from, to] of [
    [a, b],
    [b, a],
  ]) {
    const hit = book.pairs[from]?.[to];
    if (!hit) continue;
    const [level, i, group] = hit,
      [quote, id, date] = book.texts[i];
    out.push({ level, quote, id, date, from, to, group: group ?? null });
  }
  return out.sort((x, y) => y.level - x.level);
}

/** meds: [{ id, name, ingredients }]; allergies: [{ name, ingredients?, group? }] */
export function safety(meds, allergies = []) {
  const doubles = [],
    allergy = [],
    clashes = [],
    unchecked = [];
  for (const m of meds) {
    const missing = m.ingredients.filter((i) => !leaflet(i));
    if (!m.ingredients.length || missing.length) unchecked.push({ med: m, missing: missing.map(spoken) });
  }
  for (const [i, a] of meds.entries())
    for (const b of meds.slice(i + 1)) {
      const shared = a.ingredients.filter((x) => b.ingredients.includes(x));
      if (shared.length) doubles.push({ a, b, shared: shared.map(spoken) });
      let best = null;
      for (const x of a.ingredients)
        for (const y of b.ingredients) {
          if (x === y) continue;
          const says = between(x, y),
            serious = isSerious(x, y);
          if (!says.length && !serious) continue;
          const level = serious ? 4 : says[0].level;
          if (!best || level > best.level) best = { a, b, x, y, level, serious, says };
        }
      if (best) clashes.push(best);
    }
  for (const al of allergies)
    for (const m of meds) {
      const own = m.ingredients.find((i) => al.ingredients?.includes(i));
      if (own) {
        allergy.push({ med: m, allergy: al, why: "same", ingredient: spoken(own) });
        continue;
      }
      const groups = new Set(
        [
          ...(al.group ? [al.group] : []),
          ...(al.ingredients ?? []).flatMap((i) => groupsOf(i).map((g) => g.id)),
        ].filter((g) => ALLERGY.includes(g)),
      );
      const kin = m.ingredients
        .flatMap((i) => groupsOf(i).map((g) => ({ ...g, i })))
        .find(
          (g) =>
            groups.has(g.id) ||
            (g.id === "cephalosporin" && groups.has("penicillin")) ||
            (g.id === "penicillin" && groups.has("cephalosporin")),
        );
      if (kin)
        allergy.push({
          med: m,
          allergy: al,
          why: groups.has(kin.id) ? "family" : "cousin",
          group: kin.name,
          ingredient: spoken(kin.i),
        });
    }
  clashes.sort((p, q) => q.level - p.level || p.a.name.localeCompare(q.a.name));
  return { doubles, allergy, clashes, unchecked, checked: meds.length - unchecked.length };
}
// Families where being allergic to one member matters for the others.
const ALLERGY = [
  "penicillin",
  "cephalosporin",
  "sulfa",
  "nsaid",
  "macrolide",
  "quinolone",
  "tetracycline",
  "opioid",
  "statin",
  "acei",
  "azole",
  "ppi",
  "insulin",
];
export const FAMILIES = {
  penicillin: "Penicillins",
  cephalosporin: "Cephalosporins",
  sulfa: "Sulfa antibiotics",
  nsaid: "Aspirin and NSAID painkillers",
  macrolide: "Macrolide antibiotics",
  quinolone: "Quinolone antibiotics",
  tetracycline: "Tetracyclines",
  opioid: "Opioid painkillers",
};
