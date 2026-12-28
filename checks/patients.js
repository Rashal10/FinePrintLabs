// Made-up patients. Nobody here is real, and the summaries were made up too, with mistakes put in on purpose.
// "right" is a correct summary. "wrong" lists what was changed in it.
export const PATIENTS = [
  {
    name: "Rosa",
    age: 71,
    why: "Heart rhythm",
    tag: "Wrist band 0417",
    note: `71-year-old woman seen for an irregular heartbeat (atrial fibrillation). No chest pain. No bleeding.
At home she was taking aspirin 81 mg once a day and metoprolol 25 mg twice a day.
Started warfarin 5 mg once a day in the evening. Aspirin was stopped.
Continue metoprolol 25 mg twice a day.
Allergic to penicillin.
Blood test (INR) in 3 days. Heart clinic visit in 2 weeks.`,
    right:
      "Rosa, 71, has an irregular heartbeat. Start warfarin 5 mg once a day. Stop taking aspirin. Keep taking metoprolol 25 mg twice a day. She is allergic to penicillin. Blood test in 3 days and a clinic visit in 2 weeks.",
    wrong: [
      ["warfarin 5 mg", "warfarin 50 mg"],
      ["Stop taking aspirin", "Keep taking aspirin"],
      ["Blood test in 3 days", "Blood test in 3 weeks"],
    ],
  },
  {
    name: "Theo",
    age: 6,
    why: "Ear infection",
    tag: "Wrist band 1182",
    note: `6-year-old boy with two days of pain in the right ear. Temperature 38.6. Weight 20 kg.
The right ear drum is red and bulging. The left ear drum looks normal. No pneumonia.
Start amoxicillin 400 mg twice a day for 10 days.
Give ibuprofen 200 mg every 8 hours as needed for pain.
No known drug allergies.
See the family doctor in 2 weeks.`,
    right:
      "Theo, 6, has an infection in his right ear. Take amoxicillin 400 mg twice a day for 10 days. Ibuprofen 200 mg every 8 hours as needed for pain. No known allergies. See the family doctor in 2 weeks.",
    wrong: [
      ["for 10 days", "for 5 days"],
      ["every 8 hours as needed", "every 4 hours as needed"],
    ],
  },
  {
    name: "Marcus",
    age: 58,
    why: "Diabetes",
    tag: "Wrist band 2063",
    note: `58-year-old man admitted with high blood sugar. Blood sugar 412 on arrival, 148 this morning. No infection found.
Metformin was increased from 500 mg to 1,000 mg twice a day with food.
Started insulin glargine 10 units at bedtime.
Glipizide was stopped because of low sugars overnight.
Continue lisinopril 10 mg once a day.
Diabetes clinic visit in 1 week.`,
    right:
      "Marcus, 58, came in with a blood sugar of 412. Take metformin 1,000 mg twice a day. Start insulin glargine 10 units at bedtime. Glipizide was stopped. Keep taking lisinopril 10 mg once a day. Clinic visit in 1 week.",
    wrong: [
      ["metformin 1,000 mg", "metformin 500 mg"],
      ["10 units", "100 units"],
      ["Glipizide was stopped. Keep taking lisinopril", "Keep taking glipizide and lisinopril"],
    ],
  },
  {
    name: "June",
    age: 44,
    why: "Knee surgery",
    tag: "Wrist band 3390",
    note: `44-year-old woman, day 2 after surgery on the left knee. X-ray shows no fracture. No fever.
Start enoxaparin 40 mg once a day for 14 days to prevent clots.
Acetaminophen 1 g every 8 hours for pain.
Do not take ibuprofen: she had a bleeding stomach ulcer last year.
Stitches come out in 12 days.`,
    right:
      "June, 44, had surgery on her left knee. The X-ray shows no fracture. Use enoxaparin 40 mg once a day for 14 days. Take acetaminophen 1,000 mg every 8 hours. Do not take ibuprofen. Stitches come out in 12 days.",
    wrong: [
      ["left knee", "right knee"],
      ["Do not take ibuprofen", "Take ibuprofen"],
      ["for 14 days", "for 4 days"],
    ],
  },
  {
    name: "Priya",
    age: 29,
    why: "Asthma",
    tag: "Wrist band 4528",
    note: `29-year-old woman with an asthma attack after a cold. Oxygen 97% on room air. No pneumonia on the X-ray.
Prednisone 40 mg once a day for 5 days, then stop.
Albuterol inhaler 2 puffs every 4 hours as needed.
Continue fluticasone inhaler 2 puffs twice a day.
Allergic to sulfa medicines.
See the family doctor in 1 week.`,
    right:
      "Priya, 29, had an asthma attack. The X-ray shows no pneumonia. Take prednisone 40 mg once a day for 5 days. Albuterol two puffs every 4 hours if needed. Keep using fluticasone 2 puffs twice daily. She is allergic to sulfa. See the family doctor within 7 days.",
    wrong: [],
  },
];
/** The summary with its mistakes in. */
export const spoiled = (p) =>
  p.wrong.reduce((t, [a, b]) => {
    if (!t.includes(a)) throw new Error(`${p.name}: “${a}” is not in the summary`);
    return t.replace(a, b);
  }, p.right);
