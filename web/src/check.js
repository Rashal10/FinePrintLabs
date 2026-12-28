// Compares a summary with the clinical note it came from. Fixed rules, no model.
// It looks at medicines (dose, how often, how long, started or stopped), allergies, left and right,
// follow-up times, a few findings, and any other number. Everything else is ignored.

const NAMES = {
  acetaminophen: "paracetamol tylenol",
  albuterol: "salbutamol ventolin proair",
  allopurinol: "",
  alprazolam: "xanax",
  amiodarone: "",
  amitriptyline: "",
  amlodipine: "norvasc",
  amoxicillin: "",
  apixaban: "eliquis",
  aspirin: "",
  atenolol: "",
  atorvastatin: "lipitor",
  azithromycin: "zithromax",
  baclofen: "",
  bisoprolol: "",
  budesonide: "",
  bumetanide: "",
  bupropion: "",
  captopril: "",
  carbamazepine: "",
  carvedilol: "",
  cefalexin: "cephalexin keflex",
  ceftriaxone: "",
  cefuroxime: "",
  cetirizine: "",
  ciprofloxacin: "cipro",
  citalopram: "",
  clarithromycin: "",
  clindamycin: "",
  clonazepam: "",
  clonidine: "",
  clopidogrel: "plavix",
  codeine: "",
  colchicine: "",
  dabigatran: "",
  dapagliflozin: "",
  dexamethasone: "",
  diazepam: "valium",
  diclofenac: "",
  digoxin: "",
  diltiazem: "",
  docusate: "",
  doxycycline: "",
  duloxetine: "",
  empagliflozin: "jardiance",
  enalapril: "",
  enoxaparin: "lovenox clexane",
  escitalopram: "",
  esomeprazole: "",
  famotidine: "",
  ferrous: "",
  fentanyl: "",
  fluconazole: "",
  fluoxetine: "",
  fluticasone: "",
  folic: "",
  furosemide: "lasix frusemide",
  gabapentin: "",
  glargine: "lantus",
  gliclazide: "",
  glipizide: "",
  heparin: "",
  hydralazine: "",
  hydrochlorothiazide: "",
  hydrocodone: "",
  hydrocortisone: "",
  hydromorphone: "",
  ibuprofen: "advil motrin nurofen",
  insulin: "",
  ipratropium: "",
  isosorbide: "",
  labetalol: "",
  lamotrigine: "",
  lansoprazole: "",
  levetiracetam: "keppra",
  levofloxacin: "",
  levothyroxine: "",
  linezolid: "",
  lisinopril: "",
  lithium: "",
  loperamide: "",
  loratadine: "",
  lorazepam: "ativan",
  losartan: "",
  meloxicam: "",
  metformin: "",
  methadone: "",
  methotrexate: "",
  metoclopramide: "",
  metoprolol: "",
  metronidazole: "flagyl",
  mirtazapine: "",
  montelukast: "",
  morphine: "",
  naproxen: "aleve",
  nifedipine: "",
  nitrofurantoin: "",
  nitroglycerin: "",
  olanzapine: "",
  omeprazole: "",
  ondansetron: "zofran",
  oxycodone: "",
  pantoprazole: "",
  penicillin: "",
  phenytoin: "",
  potassium: "",
  pravastatin: "",
  prednisolone: "",
  prednisone: "",
  pregabalin: "",
  propranolol: "",
  quetiapine: "",
  ramipril: "",
  rivaroxaban: "xarelto",
  rosuvastatin: "",
  senna: "",
  sertraline: "",
  simvastatin: "",
  spironolactone: "",
  sulfa: "",
  sumatriptan: "",
  tamsulosin: "",
  ticagrelor: "",
  tramadol: "",
  trazodone: "",
  trimethoprim: "",
  valproate: "",
  valsartan: "",
  vancomycin: "",
  venlafaxine: "",
  verapamil: "",
  warfarin: "coumadin",
  zolpidem: "",
};
const GENERIC = new Map(
  Object.entries(NAMES).flatMap(([g, brands]) => [
    [g, g],
    ...brands
      .split(" ")
      .filter(Boolean)
      .map((b) => [b, g]),
  ]),
);
const DRUG = new RegExp(`\\b(?:insulin glargine|${[...GENERIC.keys()].join("|")})\\b`, "gi");

const WORDS = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fourteen: 14,
  once: 1,
  twice: 2,
};
const N = "(\\d[\\d,]*(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen)";
const num = (s) => WORDS[s.toLowerCase()] ?? parseFloat(s.replace(/,/g, ""));
const DAYS = { day: 1, week: 7, month: 30, year: 365 };

const DOSE = new RegExp(
  `\\b${N}[\\s-]*(mg|milligrams?|mcg|µg|micrograms?|g|grams?|units?|ml|millilitres?|milliliters?|puffs?|tablets?|capsules?|drops?|sprays?)\\b(?!\\s*(?:/|per)\\s*(?:d?l|kg)\\b)`,
  "gi",
);
const UNIT = [
  [/^(mg|milli?grams?)$/i, "mass", 1],
  [/^(mcg|µg|micrograms?)$/i, "mass", 0.001],
  [/^(g|grams?)$/i, "mass", 1000],
  [/^units?$/i, "units", 1],
  [/^(ml|millilit)/i, "volume", 1],
  [/^(puff|spray)/i, "puffs", 1],
  [/^drop/i, "drops", 1],
  [/^(tablet|capsule)/i, "tablets", 1],
];

const OFTEN = [
  [new RegExp(`\\bevery ${N}(?: to ${N})? hours?\\b`, "i"), (m) => 24 / num(m[1])],
  [/\bevery hour\b/i, () => 24],
  [/\bq\s?(\d+)\s?h(?:rs?|ours?)?\b/i, (m) => 24 / +m[1]],
  [/\bevery other day\b|\bon alternate days\b/i, () => 0.5],
  [
    new RegExp(`\\b(once|twice|${N} times) (?:a|per|each|every) week\\b|\\b(once|twice) weekly\\b`, "i"),
    (m) => num((m[1] ?? m[3]).split(" ")[0]) / 7,
  ],
  [/\bweekly\b|\bevery week\b|\beach week\b/i, () => 1 / 7],
  [
    new RegExp(`\\b(once|twice|${N} times)(?:(?: a| per| each| every) day| daily)\\b`, "i"),
    (m) => num(m[1].split(" ")[0]),
  ],
  [
    /\b(?:in the |every |each )?morning and (?:at |in the |every |each )?(?:night|evening|bedtime)\b/i,
    () => 2,
  ],
  [/\b(?:bid|b\.i\.d\.|bd)(?![a-z])/i, () => 2],
  [/\b(?:tid|t\.i\.d\.|tds)(?![a-z])/i, () => 3],
  [/\b(?:qid|q\.i\.d\.|qds)(?![a-z])/i, () => 4],
  [
    /\b(?:qd|qhs|od)\b|\bdaily\b|\b(?:every|each|a|per) (?:day|night|morning|evening)\b|\bnightly\b|\bat (?:night|bedtime)\b|\bin the (?:morning|evening)\b/i,
    () => 1,
  ],
];
const LASTS = new RegExp(
  `\\bfor (?:the next |another |a total of )?${N}[\\s-](?:more )?(day|week|month)s?\\b|\\b${N}[- ](day|week|month) course\\b`,
  "i",
);
const PRN = /\b(?:as|if|when|only when) (?:needed|required)\b|\bprn\b/i;

export const VERBS = new RegExp(
  [
    "(?<active>\\b(?:do not|don't|never) (?:stop|miss|skip)(?: taking)?\\b)",
    "(?<avoid>\\b(?:do not|don't|never|must not|should not|shouldn't|cannot|not to|to not) (?:take|use|have|start|restart|resume|be given|receive)\\b|\\bavoid(?:s|ing)?\\b|\\bstay off\\b|\\bno (?=(?:more )?$))",
    "(?<allergy>\\ballerg(?:ic to|y to|ies to|ies:|y:)|\\breaction to\\b)",
    "(?<stopped>\\b(?:stop(?:ped|ping)?|discontinued?|held|hold|came off|come off|finished|no longer (?:takes?|taking|on|needs?)|used to take)\\b(?: taking| using)?)",
    "(?<on>\\b(?:re)?start(?:ed|ing|s)?\\b|\\bbeg[iau]n\\b|\\bcontinu(?:e|ed|es|ing)\\b|\\bkeep(?:s)? (?:taking|using|on)\\b|\\bstay(?:s)? on\\b|\\btak(?:e|es|ing)\\b|\\bresumed?\\b|\\bprescribed\\b|\\bgiven\\b|\\buses?\\b|\\bincreased?\\b|\\breduced?\\b|\\bdecreased?\\b|\\bchanged?\\b|\\bswitch(?:ed)?\\b|\\bremains? on\\b)",
  ].join("|"),
  "gi",
);
export const AFTER = [
  [
    /^[^.;,]*?\b(?:was|were|is|are|has been|have been|should be|to be)\s+(?:now\s+|then\s+)?(?:stopped|discontinued|held|withheld)\b|^\s*(?:\([^)]*\)\s*)?(?:stopped|discontinued|held)\b/i,
    "stopped",
  ],
  [/^\s*allerg(?:y|ies|ic)\b/i, "allergy"],
  [
    /^[^.;,]*?\b(?:was|were|is|has been|have been)\s+(?:re)?(?:started|continued|increased|reduced|prescribed)\b/i,
    "active",
  ],
];

const BODY =
  "ear|eye|knee|hip|leg|arm|foot|hand|shoulder|lung|kidney|breast|ankle|wrist|elbow|heel|toe|thumb|side|temple|calf|thigh";
const SIDE = new RegExp(`\\b(left|right)[ -](?:(?!left|right)[a-z]+ )?(${BODY})s?\\b`, "gi");
const LATER = new RegExp(`\\b(?:in|within|after) ${N} (day|week|month|year)s?\\b`, "gi");
const TOPICS = [
  ["blood test", /blood test|\binr\b|blood work|\blabs?\b/i],
  ["stitches", /stitches|sutures|staples/i],
  ["scan", /\bscan\b|x-ray|\bmri\b|\bct\b|ultrasound/i],
  [
    "visit",
    /visit|clinic|appointment|follow[- ]?up|\bsee(?:n|s)?\b|review|surgeon|doctor|cardiolog|\bnurse\b|\bgp\b/i,
  ],
];
const FINDINGS = {
  fracture: /\bfractur(?:e|es|ed)\b/gi,
  fever: /\bfever\b/gi,
  bleeding: /\bbleed(?:ing|s)?\b/gi,
  infection: /\binfection\b/gi,
  pneumonia: /\bpneumonia\b/gi,
  stroke: /\bstroke\b/gi,
  "blood clot": /\b(?:blood )?clots?\b/gi,
  pregnant: /\bpregnan(?:t|cy)\b/gi,
  "chest pain": /\bchest pain\b/gi,
  smoker: /\bsmok(?:er|es|ing)\b/gi,
};
const NOALLERGY =
  /\bno (?:known )?(?:drug |medicine |medication )?allerg(?:y|ies)\b|\bnot allergic\b|\bNKDA\b/i;

function sentences(text) {
  const out = [],
    re = /[^\n]+/g;
  for (let line; (line = re.exec(text));) {
    let from = 0;
    for (const cut of [
      ...line[0].matchAll(/(?<=[.!?;])\s+(?=[A-Z0-9])/g),
      { index: line[0].length, 0: "" },
    ]) {
      if (cut.index > from) out.push({ text: line[0].slice(from, cut.index), at: line.index + from });
      from = cut.index + cut[0].length;
    }
  }
  return out;
}

const inside = (at, spans) => spans.some(([a, b]) => at >= a && at < b);

/** Everything the checker understands in one text, with positions. */
export function read(text) {
  const meds = [],
    times = [],
    sides = [],
    findings = [],
    used = [];
  const noAllergy = NOALLERGY.exec(text);
  for (const s of sentences(text)) {
    const span = (m, base = 0) => [s.at + base + m.index, s.at + base + m.index + m[0].length];
    const names = [...s.text.matchAll(DRUG)];
    names.forEach((m, i) => {
      const generic = /glargine/i.test(m[0]) ? "glargine" : GENERIC.get(m[0].toLowerCase());
      const end = m.index + m[0].length,
        start = i ? names[i - 1].index + names[i - 1][0].length : 0;
      if (
        /^\s*(?:level|of \d|was \d|is \d|\d+(?:\.\d+)?\s*(?:mmol|meq))/i.test(s.text.slice(end)) &&
        generic === "potassium"
      )
        return; // a blood result
      const tail = s.text.slice(end, names[i + 1]?.index ?? s.text.length),
        lead = s.text.slice(start, m.index);
      const med = { name: m[0], generic, span: span(m), dose: {}, status: null };
      const doses = [...tail.matchAll(DOSE)].map((d) => [d, end]);
      const before = [...lead.matchAll(DOSE)]
        .filter((d) => /^\s*(?:tablets?\s*)?(?:of\s*)?$/i.test(lead.slice(d.index + d[0].length)))
        .map((d) => [d, start]);
      for (const [d, base] of doses.length ? doses : before) {
        const [, family, scale] = UNIT.find(([re]) => re.test(d[2]));
        const value = { value: num(d[1]) * scale, text: d[0], span: span(d, base) };
        if (med.dose[family]) (med.old ??= []).push({ family, ...med.dose[family] });
        med.dose[family] = value;
        used.push(value.span);
      }
      for (const [re, rate] of OFTEN) {
        const f = re.exec(tail);
        if (f) {
          med.often = { value: rate(f), text: f[0], span: span(f, end) };
          used.push(med.often.span);
          break;
        }
      }
      const lasts = LASTS.exec(tail);
      if (lasts) {
        med.lasts = {
          value: num(lasts[1] ?? lasts[3]) * DAYS[(lasts[2] ?? lasts[4]).toLowerCase()],
          text: lasts[0],
          span: span(lasts, end),
        };
        used.push(med.lasts.span);
      }
      const prn = PRN.exec(tail);
      if (prn) med.prn = { text: prn[0], span: span(prn, end) };
      const after = AFTER.find(([re]) => re.test(tail));
      const verb = [...s.text.slice(0, m.index).matchAll(VERBS)].at(-1);
      if (after) {
        const a = after[0].exec(tail);
        med.status = after[1];
        med.statusSpan = [med.span[0], s.at + end + a[0].length];
      } else if (verb) {
        const kind = Object.keys(verb.groups).find((k) => verb.groups[k]);
        med.status = kind === "on" ? "active" : kind;
        med.statusSpan = [s.at + verb.index, med.span[1]];
        if (med.statusSpan[1] - med.statusSpan[0] > 60) med.statusSpan = med.span;
      }
      meds.push(med);
    });
    for (const m of s.text.matchAll(LATER)) {
      const at = span(m);
      if (inside(at[0], used)) continue;
      const near = TOPICS.map(([name, re]) => [
        name,
        [...s.text.matchAll(new RegExp(re, "gi"))].map((t) => Math.abs(t.index - m.index)),
      ])
        .filter(([, d]) => d.length)
        .sort((a, b) => Math.min(...a[1]) - Math.min(...b[1]))[0];
      times.push({ value: num(m[1]) * DAYS[m[2].toLowerCase()], text: m[0], span: at, topic: near?.[0] });
      used.push(at);
    }
    for (const m of s.text.matchAll(SIDE))
      sides.push({ side: m[1].toLowerCase(), part: m[2].toLowerCase(), text: m[0], span: span(m) });
    for (const [name, re] of Object.entries(FINDINGS))
      for (const m of s.text.matchAll(re)) {
        const lead = s.text
          .slice(0, m.index)
          .split(/[,;]|\bbut\b/)
          .at(-1)
          .split(/\s+/)
          .slice(-6)
          .join(" ");
        if (/\b(?:if|unless|watch for|risk of|in case of|any|prevent|to avoid)\b/i.test(lead + " ")) continue; // a warning, not a finding
        const no =
          /\b(?:no|not|without|denies|never|negative for|ruled out|non)\b/i.test(lead) ||
          /^\s*(?:was |were )?(?:ruled out|excluded)/i.test(s.text.slice(m.index + m[0].length));
        const from = no
          ? s.text
              .slice(0, m.index)
              .search(
                /\b(?:no|not|without|denies|never|negative for)\b(?!.*\b(?:no|not|without|denies|never)\b)/i,
              )
          : m.index;
        findings.push({
          name,
          no,
          text: s.text.slice(Math.max(from, 0), m.index + m[0].length),
          span: [s.at + Math.max(from, 0), s.at + m.index + m[0].length],
        });
      }
  }
  const numbers = [...text.matchAll(/\d[\d,]*(?:\.\d+)?(?:\/\d+)?/g)].map((m) => ({
    value: m[0].replace(/,/g, ""),
    text: m[0],
    span: [m.index, m.index + m[0].length],
  }));
  return {
    meds,
    times,
    sides,
    findings,
    numbers,
    used,
    noAllergy: noAllergy && {
      text: noAllergy[0],
      span: [noAllergy.index, noAllergy.index + noAllergy[0].length],
    },
  };
}

/** What the note ends up saying about each medicine: later sentences win. */
function settle(meds) {
  const all = new Map();
  for (const m of meds) {
    const now = all.get(m.generic) ?? {
      name: m.name,
      generic: m.generic,
      span: m.span,
      dose: {},
      old: [],
      status: null,
    };
    for (const [family, d] of Object.entries(m.dose)) {
      if (now.dose[family] && now.dose[family].value !== d.value)
        now.old.push({ family, ...now.dose[family] });
      now.dose[family] = d;
    }
    now.old.push(...(m.old ?? []));
    for (const k of ["often", "lasts", "prn"]) if (m[k]) now[k] = m[k];
    if (m.status) {
      now.status = m.status;
      now.statusSpan = m.statusSpan;
    }
    all.set(m.generic, now);
  }
  return all;
}

const neat = (n) => String(+n.toFixed(n < 10 ? 1 : 0));
const off = (status) => ["stopped", "avoid", "allergy"].includes(status);
const SAYS = {
  stopped: "it was stopped",
  avoid: "not to take it",
  allergy: "the patient is allergic to it",
  active: "to take it",
};
function rate(v) {
  if (v === 0.5) return "every other day";
  if (v < 1) return v < 0.2 ? "once a week" : `${Math.round(v * 7)} times a week`;
  return v === 1 ? "once a day" : v === 2 ? "twice a day" : `${neat(v)} times a day`;
}
const days = (v) => (v % 7 === 0 && v > 31 ? `${v / 7} weeks` : `${v} day${v === 1 ? "" : "s"}`);
function times(a, b) {
  const r = a / b;
  if (r >= 1.05)
    return r < 1.95 ? `That is ${neat((r - 1) * 100)}% more.` : `That is ${neat(r)} times as much.`;
  return r > 0.51
    ? `That is ${neat((1 - r) * 100)}% less.`
    : r > 0.49
      ? "That is half as much."
      : `That is ${neat(1 / r)} times too little.`;
}

/** → { issues: [{kind, title, text, note, summary, a, b, name}], matched } in the order they appear in the summary. */
export function check(noteText, summaryText) {
  const note = read(noteText),
    sum = read(summaryText),
    issues = [];
  let matched = 0;
  const add = (kind, title, text, summary, noteSpan, more = {}) =>
    issues.push({ kind, title, text, summary: summary ?? null, note: noteSpan ?? null, ...more });
  const known = settle(note.meds),
    seen = new Set(),
    cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();

  for (const m of sum.meds) {
    const was =
        known.get(m.generic) ??
        (m.generic === "insulin"
          ? known.get("glargine")
          : m.generic === "glargine"
            ? known.get("insulin")
            : null),
      name = cap(m.name);
    if (!was) {
      add(
        "added",
        `${name} isn't in the note`,
        "The summary mentions a medicine the note never does.",
        m.span,
        null,
        { name },
      );
      continue;
    }
    seen.add(was.generic);
    const status = m.status ?? "active",
      should = was.status ?? "active";
    if (off(status) !== off(should)) {
      add(
        "status",
        off(should) ? `${name} should not be taken` : `${name} was not stopped`,
        `The note says ${SAYS[should]}. The summary says ${SAYS[status]}.`,
        m.statusSpan ?? m.span,
        was.statusSpan ?? was.span,
        { a: status, b: should, name },
      );
      continue;
    }
    matched++;
    if (off(status)) continue;
    for (const [family, d] of Object.entries(m.dose)) {
      const right = was.dose[family];
      if (!right) {
        if (!Object.keys(was.dose).length || family !== "tablets")
          add(
            "dose",
            `${name}: ${d.text} isn't in the note`,
            "The note gives no dose like this for it.",
            d.span,
            was.span,
            { name },
          );
        continue;
      }
      if (Math.abs(right.value - d.value) < 1e-9) {
        matched++;
        continue;
      }
      const old = was.old.some((o) => o.family === family && o.value === d.value);
      add(
        "dose",
        `${name}: wrong dose`,
        `The summary says ${d.text}. The note says ${right.text}. ${old ? "The summary has the old dose. " : ""}${times(d.value, right.value)}`,
        d.span,
        right.span,
        { a: d.value, b: right.value, unit: d.text.replace(/^[\d.,\s-]+/, ""), name },
      );
    }
    for (const [k, kind, title, show] of [
      ["often", "often", "wrong number of times", rate],
      ["lasts", "lasts", "wrong number of days", days],
    ]) {
      if (!m[k]) continue;
      if (!was[k]) {
        add(
          kind,
          `${name}: “${m[k].text}” isn't in the note`,
          "The note doesn't say this about it.",
          m[k].span,
          was.span,
          { name },
        );
        continue;
      }
      if (Math.abs(was[k].value - m[k].value) < 0.01) {
        matched++;
        continue;
      }
      add(
        kind,
        `${name}: ${title}`,
        `The summary says ${show(m[k].value)}. The note says ${show(was[k].value)}.`,
        m[k].span,
        was[k].span,
        { a: m[k].value, b: was[k].value, name },
      );
    }
    if (was.prn && !m.prn && m.often)
      add(
        "prn",
        `${name} is only for when it's needed`,
        `The note says “${was.prn.text}”. The summary leaves that out, so it reads like a regular dose.`,
        m.often.span,
        was.prn.span,
        { name },
      );
  }

  for (const t of sum.times) {
    const same = note.times.filter((x) => t.topic && x.topic === t.topic),
      pool = same.length ? same : note.times;
    const right =
      pool.find((x) => x.value === t.value) ??
      note.meds.find((m) => m.lasts?.value === t.value && !same.length);
    if (right) {
      matched++;
      continue;
    }
    if (pool.length)
      add(
        "time",
        "Wrong time",
        `The summary says ${t.text}. The note says ${pool[0].text}.`,
        t.span,
        pool[0].span,
        { a: t.value, b: pool[0].value },
      );
    else add("time", `“${t.text}” isn't in the note`, "The note doesn't give this time.", t.span, null);
  }
  for (const x of sum.sides) {
    const same = note.sides.filter((n) => n.part === x.part);
    if (same.some((n) => n.side === x.side)) matched++;
    else if (same.length)
      add(
        "side",
        "Wrong side",
        `The summary says ${x.side} ${x.part}. The note says ${same[0].side} ${x.part}.`,
        x.span,
        same[0].span,
        { a: x.side, b: same[0].side, name: x.part },
      );
  }
  for (const f of sum.findings) {
    const same = note.findings.filter((n) => n.name === f.name);
    if (!same.length) continue;
    if (same.some((n) => n.no === f.no)) {
      matched++;
      continue;
    }
    add(
      "finding",
      "Says the opposite",
      `The summary says “${f.text}”. The note says “${same[0].text}”.`,
      f.span,
      same[0].span,
      { name: f.name },
    );
  }
  const allergy = [...known.values()].find((m) => m.status === "allergy");
  if (sum.noAllergy && allergy) {
    add(
      "allergy",
      "The allergy is gone",
      `The note says the patient is allergic to ${allergy.name.toLowerCase()}. The summary says there are no allergies.`,
      sum.noAllergy.span,
      allergy.statusSpan ?? allergy.span,
      { name: cap(allergy.name) },
    );
    seen.add(allergy.generic);
  } else if (sum.noAllergy) matched++;

  const numbers = new Set(note.numbers.map((n) => n.value));
  for (const n of sum.numbers) {
    if (inside(n.span[0], sum.used)) continue;
    if (numbers.has(n.value)) matched++;
    else
      add(
        "number",
        `${n.text} isn't in the note`,
        "This number doesn't appear anywhere in the note.",
        n.span,
        null,
      );
  }
  issues.sort((a, b) => (a.summary?.[0] ?? 1e9) - (b.summary?.[0] ?? 1e9));
  for (const m of known.values()) {
    if (seen.has(m.generic)) continue;
    add(
      "missing",
      `${cap(m.name)} was left out`,
      m.status && off(m.status)
        ? `The note says ${SAYS[m.status]}. The summary doesn't mention it.`
        : "The note lists this medicine. The summary doesn't mention it.",
      null,
      m.statusSpan ?? m.span,
      { name: cap(m.name), b: m.status ?? "active" },
    );
  }
  return { issues, matched };
}
