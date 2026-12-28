// Reads a medicine list, a prescription or a discharge paper with fixed rules, no model.
// Anything it isn't sure about stays empty or lands in `unsure`, and the person fills it in.

import { closest, isSalt, scan } from "./names.js";
import { AFTER, VERBS } from "./check.js";
import { addDays } from "./schedule.js";

const FORM =
  "tab(?:let)?s?|cap(?:sule)?s?|inj(?:ection)?|syp|syrup|susp(?:ension)?|drops?|oint(?:ment)?|cream|gel|inhaler|rotacaps?|puffs?|spray|patch(?:es)?|sachets?|solution|lotion|respules?|t|c";
const START = new RegExp(`^[\\s\\d.)•●▪*\\-–—>#]*(?:rx\\s*)?(?:(${FORM})\\b\\.?\\s*)?`, "i");
const FORMS = [
  [/^t(ab|$)/i, "tablet"],
  [/^c(ap|$)/i, "capsule"],
  [/^inj/i, "injection"],
  [/^s(yp|yrup|usp|olution)/i, "liquid"],
  [/^drop/i, "drops"],
  [/^(oint|cream|gel|lotion)/i, "cream"],
  [/^(inh|rota|puff|spray|resp)/i, "inhaler"],
  [/^patch/i, "patch"],
  [/^sach/i, "sachet"],
];
const formOf = (w) => FORMS.find(([re]) => re.test(w ?? ""))?.[1] ?? null;

const N = {
  half: 0.5,
  "½": 0.5,
  "1/2": 0.5,
  "¼": 0.25,
  "1/4": 0.25,
  "1½": 1.5,
  "1 1/2": 1.5,
  one: 1,
  a: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fourteen: 14,
};
const num = (s) => N[s?.toLowerCase().trim()] ?? parseFloat(String(s).replace(/,/g, ""));
const NUM = "(\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen)";

const UNIT = "mg|mcg|µg|μg|ug|micrograms?|milligrams?|gm?|grams?|iu|units?|meq|%";
const STRENGTH = new RegExp(
  `(\\d[\\d,]*(?:\\.\\d+)?(?:\\s*(?:${UNIT})?\\s*[/+-]\\s*\\d[\\d,]*(?:\\.\\d+)?){0,3})\\s*(${UNIT})(?![a-z])(?:\\s*(?:/|per|in)\\s*(\\d*(?:\\.\\d+)?)\\s*(ml|puff|dose|actuation|drop|hr|hour)\\b)?`,
  "gi",
);
const HAS_STRENGTH = new RegExp(STRENGTH.source, "i");
const AMOUNT = new RegExp(
  `(1\\s?1/2|1½|\\d/\\d|½|¼|\\d+(?:\\.\\d+)?|half|one|two|three|a)\\s*(?:a\\s+|of a\\s+|x\\s+)?(tab(?:let)?s?|cap(?:sule)?s?|puffs?|drops?|ml|tsp|teaspoons?|units?|sachets?|sprays?|pills?|patch(?:es)?|iu)\\b`,
  "i",
);

const M = "morning",
  D = "noon",
  E = "evening",
  B = "night";
const OFTEN = [
  // first match wins: → { slots } | { hours } | { prn } | { every } | { days } | { once }
  [
    /(?<![\d/.-])([0-4½]|1\/2)\s*[-–—]\s*([0-4½]|1\/2)\s*[-–—]\s*([0-4½]|1\/2)(?:\s*[-–—]\s*([0-4½]|1\/2))?(?![\d/-])/,
    (m) => ({
      slots: (m[4] ? [M, D, E, B] : [M, D, B]).map((s, i) => [s, num(m[i + 1])]).filter(([, n]) => n > 0),
    }),
  ],
  [
    new RegExp(
      `\\bq\\.?\\s?(\\d+)\\s?(?:-\\s?\\d+\\s?)?h(?:rs?|ours?)?\\b|\\bevery\\s+${NUM}(?:\\s*(?:-|to)\\s*\\w+)?\\s*(?:hours?|hrs?)\\b|\\b(\\d+)\\s*hourly\\b`,
      "i",
    ),
    (m) => ({ hours: num(m[1] ?? m[2] ?? m[3]) }),
  ],
  [/\b(?:every other|alternate|every second) days?\b|\beod\b|\bqod\b/i, () => ({ every: 2 })],
  [
    /\bonce (?:a|per|every|each) week\b|\bonce weekly\b|\bweekly once\b|\bonce in a week\b|(?<!twice |times |bi)\bweekly\b|\bevery week\b/i,
    () => ({ every: 7 }),
  ],
  [/\b(?:once|1 time) (?:a|per|every|each) month\b|\bmonthly\b/i, () => ({ every: 30 })],
  [
    /\b(?:qid|q\.i\.d\.?|qds|four times|4 times|4x)\b(?:\s*(?:a|per|each) day| daily)?/i,
    () => ({ slots: [M, D, E, B] }),
  ],
  [
    /\b(?:tid|t\.i\.d\.?|tds|thrice|three times|3 times|3x)\b(?:\s*(?:a|per|each) day| daily)?/i,
    () => ({ slots: [M, D, B] }),
  ],
  [
    /\b(?:bid|b\.i\.d\.?|bd|twice|two times|2 times|2x)\b(?:\s*(?:a|per|each) day| daily)?|\bmorning (?:and|&|\+) (?:at )?(?:night|evening|bedtime)\b|\bmorn(?:ing)? ?[&/] ?(?:night|evening)\b|(?<!\d\s?)\ba\.?m\b.{0,24}\bp\.?m\b/i,
    () => ({ slots: [M, B] }),
  ],
  [/\bbreakfast\b.*\b(?:dinner|supper)\b/i, (m) => ({ slots: /\blunch\b/i.test(m[0]) ? [M, D, E] : [M, E] })],
  [/\b(?:stat|single dose|one time only|once only)\b/i, () => ({ once: true })],
  [
    /\b(?:hs|h\.s\.?|qhs|at (?:bed ?time|night)|before bed|bed ?time|nightly|(?:every|each) night|night)\b/i,
    () => ({ slots: [B] }),
  ],
  [/\b(?:in the evening|(?:every|each) evening|evening)\b/i, () => ({ slots: [E] })],
  [
    /\b(?:in the morning|(?:every|each) morning|morning|before breakfast|after breakfast|with breakfast|qam|q am|mane)\b/i,
    () => ({ slots: [M] }),
  ],
  [/\b(?:before|after|with) lunch\b/i, () => ({ slots: [D] })],
  [/\b(?:before|after|with) (?:dinner|supper)\b|\bqpm\b/i, () => ({ slots: [E] })],
  [
    /\b(?:od|qd|qday|qdaily|q\.d\.?|o\.d\.?|once(?: (?:a|per|each) day| daily)?|(?:one|1) time (?:a|per) day|daily|every ?day|each day)\b/i,
    () => ({ slots: [M], vague: true }),
  ],
];
const WHEN = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?![a-z])/gi;
const DAYS = [
  ["sun", 0],
  ["mon", 1],
  ["tue", 2],
  ["wed", 3],
  ["thu", 4],
  ["fri", 5],
  ["sat", 6],
];
const PRN =
  /\b(?:as|if|when|only when|only if) (?:needed|required|necessary)\b|\bprn\b|\bp\.r\.n\b|\bsos\b|\bs\.o\.s\b/i;
// A dose that changes along the way, or depends on something, can't be one simple plan. The person sets it with the paper in hand.
const CHANGES =
  /\btaper|\bthen\b(?! (?:see|call|come|return|check|have)\b)|\bfollowed by\b|\bf\/b (?:od|bd|tds|hs|tid|bid)\b|\blast dose\b|\bthereafter\b|\bafter that\b|\bafterwards\b|\bskip\b|\b(?:all |on )?other days\b(?<!every other days?)|\bdays? (?:a|per|in a) week\b|\btoday,|\bexcept\b|\boff\b|\bthrough\b|\bthru\b|\bweek(?:days|ends?)\b|\bincrease to\b|\breduce to\b|\bon day \d|\bday \d|\bsliding scale\b|\bas (?:directed|advised|instructed)\b|\bif (?!needed|required|necessary)\w+|\bunless\b/i;
const RANGE =
    /\b(?:\d+(?:\.\d+)?|one|two|half)\s*(?:-|–|to|or)\s*(?:\d+(?:\.\d+)?|one|two|three|four)\s*(?:tab(?:let)?s?|cap(?:sule)?s?|puffs?|drops?|ml|units?|sprays?|pills?)\b/i,
  HOURS = /\b(?:q\s?|every\s+)\d+\s*(?:-|–|to|or)\s*\d+\s*h/i;
// Everything a line about one plain dose may say. Any other word means there is more to it than we can read.
const PLAIN = new Set(
  `a an the this that of in on at to by with without from and or x per each every all your you his her as it is are be was one two three four half take taken taking use give given apply applied insert inhale swallow put chew dissolve place continue continued continuing cont keep start started starting begin began resume new same unchanged now current currently still please also only
  tab tabs tablet tablets cap caps capsule capsules pill pills puff puffs drop drops spray sprays patch patches sachet sachets unit units dose doses ml tsp teaspoon teaspoons tablespoon syrup syp suspension solution injection inj inhaler rotacap rotacaps respules cream ointment gel lotion film coated chewable dispersible delayed extended sustained release enteric
  mouth oral orally po pr sl sc subq im iv under tongue sublingual subcutaneous subcutaneously skin affected area wound eye eyes ear ears nostril nostrils both left right re le nose topical topically er xr sr xl cd la dr ir ec dt mr od bd tds tid bid qid qds hs sos prn stat ac pc am pm qd qam qpm qhs qday mg mcg g iu
  day days daily week weeks weekly month months morning mornings noon afternoon evening evenings night nights nightly bedtime bed time times once twice thrice hour hours hrs hr around same
  food meal meals breakfast lunch dinner supper before after empty stomach full glass water patient takes we have has added been prescribed medicine medicines medication medications active yes f u s o k m n b d t c w v i ii no rx sig milk minutes mins min eating plenty af bf qty refills refill quantity disp dispense tabs lifelong long term gone finished finish until completed course complete elemental generic brand name called previously earlier instead mid`.split(
    /\s+/,
  ),
);
/** Words in the line that none of the rules explain. "For pain" and the like are fine; "except Friday" is not. */
function unread(text, often, strength) {
  let t = (often?.text ? text.replace(often.text, " ") : text)
    .replace(STRENGTH, " ")
    .replace(new RegExp(AMOUNT, "gi"), " ")
    .replace(WHEN, " ")
    .replace(new RegExp(LASTS, "gi"), " ")
    .replace(new RegExp(PRN, "gi"), " ")
    .replace(/\b\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}\b/g, " ");
  t = t
    .replace(
      /\bfor (?:the |your |high |low |severe |mild )?[a-z]+(?: (?:pain|pressure|sugar|disease|failure|infection|reflux|cholesterol|acid|clots?|attacks?|problems?))?(?=\s*(?:[,.;)(]|$|and\b))/gi,
      " ",
    )
    .replace(/\(\s*was\b[^)]*\)/gi, " ");
  if (/^[\d./]+$/.test(strength ?? "")) t = t.replace(strength, " ");
  if (/\d/.test(t.replace(/\bvitamin \w\d+|\bq\d+h\b/gi, " "))) return ["a number"]; // a number nobody explained
  return (t.match(/[a-z]+/gi) ?? []).filter(
    (w) => !PLAIN.has(w.toLowerCase()) && !isSalt(w) && !DAYS.some(([d]) => w.toLowerCase().startsWith(d)),
  );
}
const FOOD = [
  [
    /\b(?:before|half an hour before|30 min(?:ute)?s? before) (?:food|meals?|eating|breakfast|lunch|dinner)\b|\bempty stomach\b|\bac\b|\ba\.c\.?/i,
    "before",
  ],
  [/\bafter (?:food|meals?|eating|breakfast|lunch|dinner)\b|\bpc\b|\bp\.c\.?/i, "after"],
  [/(?:\bwith|(?<![a-z])c[\u0304\u0305]?) (?:food|meals?|milk|breakfast|lunch|dinner)\b/i, "with"],
];
const LASTS = new RegExp(
  `(?:\\bfor|[x×]|\\bfor the next)\\s*${NUM}\\s*(?:more )?(days?|d|weeks?|wks?|months?|/7|/52|/12)(?![a-z])|\\b${NUM}[- ](day|week) course\\b`,
  "i",
);
const LENGTH = (u) => (/^w|52/.test(u) ? 7 : /^m|12/.test(u) ? 30 : 1);

const HEADS = [
  // a short line that says what the lines below are
  ["stopped", /\b(?:stop(?:ped)?|discontinue[d]?|do not take|don't take|no longer|cease)\b/i],
  [
    "before",
    /\b(?:home medications?|medicines? (?:at|before|on) (?:home|admission)|medications? (?:at|before|on|prior to) (?:home|admission)|pre-?admission|previous medic|old medic|admission medic)/i,
  ],
  [
    "hospital",
    /\b(?:given|treatment|medicines?|medications?) (?:in|during) (?:the )?(?:hospital|ward|stay|admission)|course in (?:the )?hospital|hospital course|treatment given\b/i,
  ],
  ["allergy", /\ballerg(?:y|ies|ic)\b/i],
  [
    "help",
    /\b(?:when to (?:get|seek|call)|call (?:your|the|us|a) .*\bif\b|return to .*\bif\b|go to .*(?:emergency|hospital|er)\b.*\bif\b|get (?:medical )?help|seek (?:medical|immediate|urgent)|warning signs|red flags|danger signs)/i,
  ],
  ["visits", /\b(?:follow[- ]?up|appointments?|next visit|review (?:date|on)|visits?)\b/i],
  [
    "now",
    /\b(?:discharge medic|medic(?:ines?|ations?)|prescription|rx|treatment advised|advice|new|current|now|every day|daily|continue|changed?|start|take|℞|tablets?)\b/i,
  ],
  [
    "other",
    /\b(?:diagnos[ei]s|history|examination|investigations?|results?|procedure|summary|vitals?|labs?|instructions?|diet|activity|condition)\b/i,
  ],
];
const isHead = (line) =>
  /:\s*$/.test(line) ||
  (line.length < 48 &&
    !/\d/.test(line) &&
    !/[.,]\s*\S/.test(line) &&
    (line === line.toUpperCase() || line.split(" ").length <= 5));

const ABBR =
  /\b(?:tab|cap|inj|syp|susp|oint|dr|mr|mrs|ms|no|vs|approx|b\.i\.d|t\.i\.d|q\.i\.d|q\.d|o\.d|h\.s|p\.r\.n|a\.c|p\.c|e\.g|i\.e|st)\.$/i;
/** Lines cut into sentences, with their place in the text. "Tab. Dolo" stays in one piece. */
export function pieces(text) {
  const out = [];
  for (const line of text.matchAll(/[^\n]+/g)) {
    let from = 0;
    for (const m of [...line[0].matchAll(/[.;]\s+(?=[A-Z])/g), null]) {
      const end = m ? m.index + 1 : line[0].length;
      if (m && (ABBR.test(line[0].slice(from, end)) || /^\s*\d+\.$/.test(line[0].slice(from, end)))) continue;
      const s = line[0].slice(from, end);
      if (s.trim()) out.push({ text: s, at: line.index + from, first: from === 0 });
      from = m ? m.index + m[0].length : end;
    }
  }
  return out;
}

const EVERYDAY = new Set(
  "water alcohol oxygen iron sodium calcium potassium magnesium glucose zinc salt honey milk caffeine urea dextrose egg yeast silver gold nitrogen sugar tea ginger garlic turmeric menthol lactose cholesterol creatinine albumin hemoglobin".split(
    " ",
  ),
);
const NEVER = /^(?:cholesterol|creatinine|albumin|ha?emoglobin)$/i;

/** How often: { plan, text } where plan is { slots } and so on; null when the line doesn't say. */
function howOften(text) {
  const prn = PRN.exec(text),
    clocks = [...text.matchAll(WHEN)].map(
      (m) => `${String((+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0)).padStart(2, "0")}:${m[2] ?? "00"}`,
    );
  const days = DAYS.filter(
    ([d]) =>
      new RegExp(`\\b${d}(?:s|nes|rs|ur|urs)?(?:day)?s?\\b`, "i").test(text) &&
      !(d === "sun" && /sunlight|sun\b(?!day)/i.test(text)) &&
      !(d === "sat" && /\bsat\b/.test(text)),
  ).map(([, n]) => n);
  let found = null;
  for (const [re, make] of OFTEN) {
    const m = re.exec(text);
    if (m) {
      found = { ...make(m), text: m[0].trim() };
      break;
    }
  }
  if (clocks.length && !(found?.hours || found?.every))
    found = {
      clocks: [...new Set(clocks)].sort(),
      text: [...text.matchAll(WHEN)].map((m) => m[0]).join(", "),
    };
  if (days.length && days.length < 7 && !/follow|visit|appoint/i.test(text))
    found = { ...(found ?? { slots: [M], vague: true, text: "" }), days, every: undefined };
  if (found?.hours && HOURS.test(text)) found.range = true; // "every 4 to 6 hours"
  if (prn)
    found = { ...(found ?? { text: "" }), prn: true, text: [found?.text, prn[0]].filter(Boolean).join(" ") };
  return found;
}

/** Turns what was read into a plan, with the person's own usual times. */
export function toPlan(often, amount, slots, from) {
  if (!often || often.once) return null;
  const n = amount ?? 1;
  if (often.prn)
    return {
      kind: "prn",
      times: [{ at: slots.morning, n }],
      from,
      ...(often.hours && !often.range ? { gap: often.hours } : {}),
    };
  const times = often.hours
    ? often.hours <= 24 && 24 % often.hours === 0
      ? Array.from({ length: 24 / often.hours }, (_, i) => {
          const m = (+slots.morning.slice(0, 2) + i * often.hours) % 24;
          return { at: String(m).padStart(2, "0") + slots.morning.slice(2), n };
        }).sort((a, b) => a.at.localeCompare(b.at))
      : null
    : often.clocks
      ? often.clocks.map((at) => ({ at, n }))
      : (often.slots ?? [M]).map((s) =>
          Array.isArray(s) ? { at: slots[s[0]], n: s[1] * (amount ?? 1) } : { at: slots[s], n },
        );
  return (
    times && {
      kind: "daily",
      times,
      from,
      ...(often.days?.length ? { days: often.days } : often.every ? { every: often.every } : {}),
    }
  );
}

function readOne(line, lead, name, tail, head) {
  // "Glycomet GP1" is not Glycomet: letters after a brand can mean another medicine was added.
  const more =
    name.entry?.kind === "brand" &&
    !name.combo &&
    /^(?:\s?-?\s?)((?!(?:SR|XR|ER|XL|CR|DT|LA|PR|IR|EC|DS|MR|CD|OD|BD|TDS|TID|BID|QID|QDS|HS|SOS|PRN|STAT|AC|PC|PO|IU|MG|MCG|ML|GM|G|TAB|CAP|INJ|MDI|DPI|X)\b)[A-Z]{1,3}\d{0,2}|(?:Plus|Forte|Trio|Duo|Cold|Flu|PM|Combi|Max|Total|Super|Gold)\b)(?![a-z])/.exec(
      tail,
    );
  if (more) {
    name = { ...name, text: `${name.text}${more[0]}`, entry: null, near: null, part: name.entry };
    tail = tail.slice(more[0].length);
  }
  const med = {
    name: name.text,
    entry: name.entry,
    line: line.text.trim(),
    at: line.at,
    unsure: [],
    status: head === "stopped" ? "stopped" : head === "before" ? "before" : "now",
    form: null,
    strength: null,
    amount: null,
    often: null,
    food: null,
    lasts: null,
  };
  if (more) med.unsure.push("name");
  med.form =
    formOf(START.exec(line.text)?.[1]) ??
    formOf(new RegExp(`\\b(${FORM.replace("|t|c", "")})\\b`, "i").exec(lead.slice(-14) + " " + tail)?.[1]);
  const changed = /\b(?:from|was|previously|instead of|earlier)\s+[^.;]*?(?=\bto\b|\bnow\b|[),.;]|$)/gi; // the old dose in "from 500 mg to 1000 mg"
  const blank = (t) => " ".repeat(t.length),
    now = tail
      .replace(changed, blank)
      .replace(
        new RegExp(
          `\\d[\\d.,]*\\s*(?:${UNIT})?\\s*(?=(?:(?:was |is |has been )?(?:changed|increased|reduced|decreased|raised|lowered|switched) to|→|->|=>)\\s*\\d)`,
          "gi",
        ),
        blank,
      ),
    after = now.replace(/^\s*[,(–-]\s*/, " ");
  const doses = [...after.matchAll(STRENGTH)].filter(
    (d) =>
      !/\d\s*-\s*\d+\s*-\s*\d/.test(d[1]) &&
      !/^\s*(?:\/|per)\s*(?:day|dl|kg)/i.test(after.slice(d.index + d[0].length)),
  );
  const before = [...lead.matchAll(STRENGTH)].at(-1);
  const dose =
    doses[0] ??
    (before &&
    /^\s*(?:tab(?:let)?s?|cap(?:sule)?s?)?\s*(?:of\s*)?$/i.test(lead.slice(before.index + before[0].length))
      ? before
      : null);
  if (dose) {
    const unit = /^g/i.test(dose[2])
      ? "g"
      : /^(mcg|µg|μg|ug|microg)/i.test(dose[2])
        ? "mcg"
        : /^m/i.test(dose[2]) && !/meq/i.test(dose[2])
          ? "mg"
          : /iu/i.test(dose[2])
            ? "IU"
            : /^unit/i.test(dose[2])
              ? "units"
              : dose[2];
    med.strength = `${dose[1]
      .replace(new RegExp(`\\s*(?:${UNIT})(?=\\s*[/+-])`, "gi"), "")
      .replace(/\s+/g, "")
      .replace(
        /,(?=\d{3})/g,
        "",
      )} ${unit}${dose[4] ? `/${dose[3] || ""}${dose[3] ? " " : ""}${dose[4].toLowerCase()}` : ""}`;
    if (new Set(doses.filter((d) => !d[4]).map((d) => d[1] + d[2].toLowerCase())).size > 1)
      med.unsure.push("strength");
  } else {
    const bare =
      /^\s*(?:-\s*)?(\d{1,4}(?:\.\d+)?(?:\/\d{1,4}(?:\.\d+)?)?)(?![\d.]|\s*[-–—/x×%]|\s*(?:days?|weeks?|tab|cap|puff|drop|ml|times|a day))/i.exec(
        after,
      );
    if (
      bare &&
      +bare[1] < 5 &&
      /^\s*(?:od|bd|tds|tid|bid|qid|hs|sos|prn|daily|once|twice|at|in|after|before)\b/i.test(
        after.slice(bare[0].length),
      )
    )
      med.unsure.push("strength"); // "1 OD": one tablet, or 1 mg?
    else if (bare) {
      med.strength = bare[1];
      med.unsure.push("strength");
    } // "Telma 40": the unit isn't written
  }
  const amount = AMOUNT.exec(after) ?? AMOUNT.exec(lead.slice(-24));
  const insulin = name.entry?.ingredients.some((i) => /^insulin/.test(i));
  if (amount && !/^(iu|units?)$/i.test(amount[2])) {
    med.amount = num(amount[1].replace(/\s+/g, " "));
    med.each = /^ml|^t(sp|ea)/i.test(amount[2]) ? (/^ml/i.test(amount[2]) ? "ml" : "teaspoons") : null;
    med.form ??= formOf(amount[2]);
  }
  if (insulin && /units$|IU$/.test(med.strength ?? "")) {
    med.amount = parseFloat(med.strength);
    med.each = "units";
    med.strength = null;
    med.form = "injection";
  }
  const own = /\s(\d{2,4})$/.exec(name.entry?.name ?? ""); // the brand is called "Dolo 650"
  if (!med.strength && own) {
    med.strength = own[1];
    med.unsure.push("strength");
  }
  med.often = howOften(now);
  if (med.often?.vague && /drops?/i.test(line.text) && /\bod\b/i.test(tail)) med.unsure.push("often"); // OD on eye drops can mean the right eye
  const several =
      /\d\s*[-–]\s*\d+\s*[-–]\s*\d+\s*units?/i.test(after) ||
      [OFTEN[0][0], OFTEN[1][0]].some(
        (re) => new Set([...now.matchAll(new RegExp(re, "gi"))].map((m) => m[0].replace(/\s/g, ""))).size > 1,
      ) ||
      new Set(doses.filter((d) => !d[4]).map((d) => d[1] + d[2].toLowerCase())).size > 1,
    amounts = {};
  for (const a of after.matchAll(new RegExp(AMOUNT, "gi")))
    (amounts[a[2].toLowerCase().replace(/s$/, "")] ??= new Set()).add(num(a[1].replace(/\s+/g, " ")));
  if (
    !med.often?.prn &&
    (several ||
      CHANGES.test(now) ||
      HOURS.test(now) ||
      RANGE.test(now) ||
      Object.values(amounts).some((a) => a.size > 1))
  ) {
    med.often = null;
    med.amount = null;
    med.unsure.push("often");
  } else if (med.often?.prn && RANGE.test(now)) med.amount = null;
  if (
    /\b(?:then|followed by|taper\w*)\b/i.test(now) &&
    med.often?.prn &&
    /\b(?:od|bd|tds|tid|bid|qid|hs|daily|times)\b|\d-\d-\d/i.test(now)
  ) {
    med.often = null;
    med.unsure.push("often");
  } // "TDS x 3 days, then SOS"
  if (!med.often && /\bonly (?:if|when)\b/i.test(lead)) med.often = { prn: true, text: "only if" };
  med.food = FOOD.find(([re]) => re.test(now))?.[1] ?? null;
  const lasts = LASTS.exec(now);
  if (lasts) med.lasts = num(lasts[1] ?? lasts[3]) * LENGTH(lasts[2] ?? lasts[4]);
  const past = AFTER.find(([re]) => re.test(tail)),
    verb = [...lead.matchAll(VERBS)].at(-1),
    kind = verb && Object.keys(verb.groups).find((k) => verb.groups[k]);
  const says = past?.[1] ?? (kind === "on" ? "active" : kind);
  med.says = says ?? null;
  if (says === "allergy") med.status = "allergy";
  else if (["stopped", "avoid"].includes(says)) med.status = "stopped";
  else if (says === "active" && med.status !== "before") med.status = "now";
  else if (!says && /[-–:(]\s*(?:stop|stopped|discontinued?)\b/i.test(tail)) med.status = "stopped";
  if (/\b(?:replac(?:es|ing)|instead of|in place of)\s*$/i.test(lead)) {
    med.status = "stopped";
    med.unsure.push("status");
  }
  if (/\bd\/c(?:'?d)?\s*$/i.test(lead)) med.status = "stopped"; // "d/c Ambien" right before a name
  if (
    med.status === "now" &&
    !med.unsure.includes("often") &&
    (unread(now, med.often, med.strength).length ||
      unread(lead.replace(/^[\s\d.)#•●▪*:–-]+/, "").replace(/^.*:/, ""), null, med.strength).length ||
      (med.often?.days &&
        !/\b(?:once|every|each|weekly|only|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays)\b/i.test(
          now,
        ) &&
        (med.often.days.length === 1 || /\b(?:bd|bid|tds|tid|qid|twice|thrice|times)\b/i.test(now))) ||
      /\bf\/[bu]\b/i.test(now))
  )
    med.unsure.push("more");
  if (/\bhold\b|\bwithh[eo]ld\b/i.test(lead + tail) && med.status === "stopped") med.unsure.push("status"); // a pause, not a stop
  return med;
}

/** → { meds, allergies, noAllergies, visits, help, date } */
export function readPaper(text, { country = "US" } = {}) {
  const out = { meds: [], allergies: [], noAllergies: false, visits: [], help: [], date: null };
  out.date =
    dates(text, country).find((d) => /discharg|date|dated/i.test(text.slice(Math.max(0, d.at - 40), d.at)))
      ?.day ?? null;
  let head = null,
    last = null,
    list = null,
    end = 0;
  // "STOP: Aspirin 81 mg" and then another medicine on the next line: nobody can tell if that one is stopped too, so the person is asked.
  const under = (med) => {
    if (list?.loose && med.status === "now" && !med.says) {
      med.under = head;
      med.unsure.push("under");
    }
    return med;
  };
  for (const line of pieces(text)) {
    const t = line.text.trim(),
      gap = /\n[ \t\r]*\n/.test(text.slice(end, line.at));
    end = line.at + line.text.length;
    let names = scan(line.text);
    if (list && line !== list.line) {
      if (list.inline || (list.lines && gap && !list.spaced)) list.loose = true;
      if (!list.lines++) list.spaced = gap;
    }
    if (
      (line.first &&
        isHead(t) &&
        !(
          /\bstop|discontinue|do not take|don't take/i.test(t) &&
          !/:\s*$/.test(t) &&
          names.some((n) => n.entry.kind === "brand" && /[A-Z]/.test(n.text[0]) && n.text.length > 3)
        ) &&
        !names.some((n) => n.entry.kind === "ingredient" && !EVERYDAY.has(n.entry.name))) ||
      (line.first && /^[A-Za-z ]{2,40}:/.test(t) && HEADS.some(([, re]) => re.test(t.split(":")[0])))
    ) {
      const title = t.split(":")[0],
        found = HEADS.find(([, re]) => re.test(title));
      if (found) {
        head = found[0];
        last = null;
        list = ["stopped", "before"].includes(head)
          ? { line, inline: t.includes(":") && !/:\s*$/.test(t), lines: 0, spaced: false, loose: false }
          : null;
        if (/:\s*$/.test(t) || !t.includes(":")) {
          if (head === "help" && /\bif\b/i.test(t)) out.help.push(t);
          continue;
        }
      }
    }
    if (
      /\bno (?:known )?(?:drug |medicine |food or drug )?allerg|\bNKDA\b|\bnot allergic\b|allergies:?\s*(?:none|nil|no\b)/i.test(
        t,
      )
    ) {
      out.noAllergies = true;
      continue;
    }
    if ((HEADS[4][1].test(t) && /\bif\b/i.test(t)) || (head === "help" && t.length > 3)) {
      out.help.push(t.replace(/^[\s•●▪*-]+/, ""));
      continue;
    }
    if (head === "allergy" && names.length && (howOften(t) || HAS_STRENGTH.test(t)) && !/\ballerg/i.test(t))
      head = list = null;
    if (head === "allergy" || /\ballerg(?:ic to|ies:|y:)/i.test(t)) {
      const list = t
        .replace(/^.*?(?:allerg(?:ic to|ies|y)\s*:?)/i, "")
        .split(/,|;|\band\b/)
        .map((s) =>
          s
            .replace(/[.\s]+$/, "")
            .replace(/\(.*$/, "")
            .trim(),
        )
        .filter((s) => s.length > 2 && s.length < 40);
      out.allergies.push(...list);
      continue;
    }
    if (
      /\b(?:was|were) (?:given|started|used) (?:in|during|at) (?:the )?(?:hospital|ward|icu|admission|stay)/i.test(
        t,
      )
    ) {
      last = null;
      continue;
    } // finished before going home
    if (head === "hospital" || (head === "other" && !names.length)) {
      last = null;
      if (head === "hospital") continue;
    }

    // An everyday word, or a brand that is also a word, only counts with a dose or a schedule beside it.
    const support = (n) =>
      HAS_STRENGTH.test(line.text.slice(n.end, n.end + 40)) ||
      /^\s*-?\s*\d/.test(line.text.slice(n.end)) ||
      (START.exec(line.text)?.[1] && START.exec(line.text)[0].length >= n.at - 1) ||
      howOften(line.text.slice(n.end));
    names = names.filter(
      (n) =>
        (n.entry.kind === "ingredient" && !EVERYDAY.has(n.entry.name) && n.text.length > 3) ||
        (support(n) &&
          (/[A-Z]/.test(n.text[0]) || head === "now" || (line.first && n.at < 4 && n.text.length > 4))) ||
        (n.entry.kind === "brand" && head === "stopped") ||
        (n.entry.kind === "brand" &&
          /[A-Z]/.test(n.text[0]) &&
          [...line.text.slice(0, n.at).matchAll(VERBS)].length),
    );
    if (/\b(?:level|test|result|ratio|creatinine|serum|blood|hba1c)\b/i.test(t) && !howOften(t))
      names = names.filter((n) => n.entry.kind === "brand");
    // "Telmisartan 40 + Amlodipine 5" is one tablet; "Crocin (paracetamol) 500 mg" is one medicine.
    names = names.filter((n) => !new RegExp(`^(?:${FORM})$`, "i").test(n.text) && !NEVER.test(n.text));
    const joined = [];
    for (const n of names) {
      const p = joined.at(-1),
        gap = p ? line.text.slice(p.end, n.at) : "";
      if (
        p &&
        (/^\s*(?:\d[\d.]*\s*(?:mg|mcg|g)?)?\s*[+/&]\s*$/i.test(gap) ||
          (gap === "-" && p.entry.kind === "ingredient" && n.entry.kind === "ingredient") ||
          /^\s*(?:\d[\d.]*\s*(?:mg|mcg|g)?\s*)?\(\s*(?:[a-z]+\.?\s+)?$/i.test(gap) ||
          (/^\s*[-–]\s*$/.test(gap) && p.entry.kind === "brand" && n.entry.kind === "ingredient"))
      ) {
        if (/[+/&]\s*$/.test(gap) || (gap === "-" && p.entry.kind === "ingredient")) {
          p.entry = {
            name: `${p.entry.name} + ${n.entry.name}`,
            ingredients: [...new Set([...p.entry.ingredients, ...n.entry.ingredients])],
            kind: "ingredient",
          };
          p.combo = [...(p.combo ?? [[p.at, p.end]]), [n.at, n.end]];
          p.text = p.entry.name;
        }
        p.end = n.end;
      } else if (p && /^\s*[)/,]?\s*$/.test(gap) && p.entry.ingredients.join() === n.entry.ingredients.join())
        p.end = n.end;
      else joined.push({ ...n });
    }
    if (!joined.length) {
      const often = howOften(t);
      // "10 mg OD x 5 days" on its own line: the medicine above changes dose along the way.
      if (
        last &&
        (last.often || last.steps) &&
        line.first &&
        /^[\s•*–-]*(?:then\s+)?\d+(?:\.\d+)?\s*(?:mg|mcg|g|units?|tab)/i.test(t) &&
        (often || LASTS.test(t))
      ) {
        last.often = null;
        last.steps = true;
        last.line += ` / ${t}`;
        last.unsure = [...new Set([...last.unsure, "strength", "often"])];
        continue;
      }
      const guess = guessName(line, head);
      if (guess) {
        last = under(
          readOne(
            line,
            line.text.slice(0, guess.at),
            guess,
            line.text.slice(guess.end),
            list?.loose ? null : head,
          ),
        );
        last.unsure.push("name");
        if (guess.near) last.near = guess.near;
        out.meds.push(last);
      } else if (
        last &&
        (line.first || /^(?:take|give|apply|use|inhale|inject|put|1|one|half)\b/i.test(t)) &&
        (often || LASTS.test(t) || AMOUNT.test(t)) &&
        !last.often &&
        t.length < 90
      ) {
        // the rest of the medicine is on the next line
        const more = readOne(
          { text: last.line + " " + t, at: last.at },
          "",
          { text: last.name, entry: last.entry },
          last.line.slice(last.line.indexOf(last.name) + last.name.length) + " " + t,
          null,
        );
        Object.assign(last, { ...more, status: last.status, form: last.form ?? more.form });
      } else visit(t, out, country, head);
      continue;
    }
    joined.forEach((n, i) => {
      const lead = line.text.slice(i ? joined[i - 1].end : 0, n.at),
        tail = line.text.slice(n.end, joined[i + 1]?.at);
      const med = under(
        readOne(line, i ? line.text.slice(0, joined[0].at) + lead : lead, n, tail, list?.loose ? null : head),
      );
      if (n.combo) {
        const got = n.combo.map(([, e]) => /^\s*(\d[\d.]*)\s*(mg|mcg|g)?/i.exec(line.text.slice(e)));
        if (got.every(Boolean))
          med.strength =
            `${got.map((g) => g[1]).join("/")} ${got.find((g) => g[2])?.[2]?.toLowerCase() ?? ""}`.trim();
        if (got.every(Boolean) && !got.some((g) => g[2])) med.unsure.push("strength");
        else if (got.every(Boolean)) med.unsure = med.unsure.filter((u) => u !== "strength");
      }
      if (n.entry.other) med.unsure.push("name"); // this brand means different things in the two countries
      if (med.status === "allergy") out.allergies.push(n.text);
      else out.meds.push((last = med));
    });
    if (/follow|appoint|visit|review/i.test(t)) visit(t, out, country, head);
  }
  out.allergies = [...new Map(out.allergies.map((a) => [a.toLowerCase(), a])).values()];
  out.meds = settle(out.meds);
  return out;
}

/** The same medicine twice in one paper: the later line fills in or replaces the earlier one. */
function settle(meds) {
  const out = [];
  for (const m of meds) {
    const same = out.find(
      (o) =>
        (o.status === "before") === (m.status === "before") &&
        who(o) === who(m) &&
        (!o.strength || !m.strength || o.strength === m.strength || m.status !== o.status),
    );
    if (!same) {
      out.push(m);
      continue;
    }
    if (
      m.status === "stopped" &&
      same.status !== "stopped" &&
      (m.strength || same.strength) &&
      m.strength !== same.strength &&
      m.strength
    ) {
      out.push(m);
      continue;
    }
    for (const k of ["strength", "amount", "often", "food", "lasts", "form"])
      if (m[k] != null) same[k] = m[k];
    same.status = m.status;
    if (m.line !== same.line) {
      same.line = m.line;
      same.at = m.at;
    }
    same.unsure = [...new Set([...same.unsure, ...m.unsure])].filter(
      (u) => u !== "strength" || !/[a-z%]/i.test(same.strength ?? ""),
    );
  }
  return out;
}
export const who = (m) =>
  [...(m.entry?.ingredients ?? m.ingredients ?? [])].sort().join("+") || (m.name ?? "").toLowerCase().trim();

// "Tab. Xyzol 40 mg 1-0-1": it looks like a medicine but the name isn't in our list.
function guessName(line, head) {
  const start = START.exec(line.text),
    at = start[0].length,
    rest = line.text.slice(at);
  const m =
    /^((?:[A-Z][A-Za-z-]*[A-Za-z0-9]|[A-Z]{2,})(?:[ -](?!(?:OD|BD|TDS|TID|BID|QID|QDS|HS|SOS|PRN|STAT|AC|PC|MG|MCG|ML|Tab|Cap|Take|One|Once|Twice|Daily)\b)(?:[A-Z][A-Za-z]*|[A-Z][A-Z0-9]{0,2})(?![a-z]))*)/.exec(
      rest,
    );
  if (!m || m[1].length < 3) return null;
  const tail = rest.slice(m[1].length),
    dose = HAS_STRENGTH.test(tail) || /^\s*\d{1,4}\b/.test(tail),
    often = howOften(tail);
  if (
    !(start[1] && start[1].length > 1
      ? dose || often || tail.trim().length < 3
      : dose && often && head !== "other") ||
    /^(?:take|give|use|start|stop|continue|follow|blood|bp|pulse|review|date|age|room|bed|ward|dr|the|your|please|drink|walk|check)\b/i.test(
      m[1],
    )
  )
    return null;
  const near = closest(m[1].split(/[ -]/)[0]);
  return { text: m[1], entry: null, at, end: at + m[1].length, near };
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** Dates in a text. 03/04 is April in India and March in the US; when both could be meant, `unsure` is true. */
export function dates(text, country = "US") {
  const out = [],
    put = (m, y, mo, d, unsure) => {
      y = +y < 100 ? 2000 + +y : +y;
      const day = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      if (mo >= 1 && mo <= 12 && d >= 1 && new Date(day + "T12:00Z").getUTCDate() === +d)
        out.push({ day, text: m[0], at: m.index, unsure });
    };
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) put(m, m[1], +m[2], +m[3]);
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) {
    const [a, b] = [+m[1], +m[2]],
      us = country === "US";
    const [d, mo] = a > 12 ? [a, b] : b > 12 ? [b, a] : us ? [b, a] : [a, b];
    put(m, m[3], mo, d, a <= 12 && b <= 12 && a !== b);
  }
  for (const m of text.matchAll(
    /\b(\d{1,2})(?:st|nd|rd|th)?[ -](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?[ -](\d{4}|\d{2})\b/gi,
  ))
    put(m, m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  for (const m of text.matchAll(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/gi,
  ))
    put(m, m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
  return out.sort((a, b) => a.at - b.at);
}
const TOPIC = [
  ["Blood test", /blood test|\binr\b|\blabs?\b|\bcbc\b|\bhba1c\b|\blft\b|\brft\b|\btsh\b/i],
  ["Scan", /\bscan\b|x-?ray|\bmri\b|\bct\b|ultrasound|\busg\b|\becho\b/i],
  ["Stitches out", /stitch|suture|staples/i],
  ["Doctor visit", /follow[- ]?up|visit|appointment|review|\bsee\b|clinic|\bopd\b|consult/i],
];
/** The time of a visit. "At 2:30" could be night or afternoon, so that is left for the person. */
function timeIn(text) {
  const m = /\b(\d{1,2})[:.](\d{2})\s*(am|pm)?|\b(\d{1,2})\s*(am|pm)\b/i.exec(text);
  if (!m) return null;
  const half = (m[3] ?? m[5])?.toLowerCase(),
    minute = m[2] ?? "00";
  let hour = +(m[1] ?? m[4]);
  if (half) hour = (hour % 12) + (half === "pm" ? 12 : 0);
  else if (hour < 8) return null;
  return hour < 24 && +minute < 60 ? `${String(hour).padStart(2, "0")}:${minute}` : null;
}
function visit(t, out, country, head) {
  const topic = TOPIC.find(([, re]) => re.test(t))?.[0] ?? (head === "visits" ? "Doctor visit" : null);
  if (!topic) return;
  const [d] = dates(t, country),
    later = new RegExp(
      `\\b(?:in|after|within)\\s+${NUM}(?:\\s*(?:-|to)\\s*\\w+)?\\s+(day|week|month)s?\\b`,
      "i",
    ).exec(t);
  if (!d && !later) return;
  if (out.visits.some((v) => v.line === t)) return;
  out.visits.push({
    topic,
    line: t,
    day:
      d?.day ??
      (out.date && later ? addDays(out.date, num(later[1]) * LENGTH(later[2].toLowerCase())) : null),
    unsure: !!d?.unsure || !d,
    after: later ? num(later[1]) * LENGTH(later[2].toLowerCase()) : null,
    time: timeIn(d ? t.replace(d.text, "") : t),
  });
}
