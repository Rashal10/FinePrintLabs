// Made-up hospital papers and what a careful person would read in them: country, text, medicines.
// A medicine is "ingredient | strength | doses a day". The last part can also be "prn", "stop", or empty when the paper
// doesn't say. "?" marks a name that isn't in our list.
export const PAPERS = [
  [
    "US",
    `Riverside Medical Center - After Visit Summary
Your medications have changed
START taking:
  amLODIPine 5 mg tablet - Take 1 tablet (5 mg) by mouth daily
CONTINUE taking:
  losartan 50 mg tablet - Take 1 tablet by mouth 2 times a day
  rosuvastatin 20 mg tablet - Take 1 tablet by mouth nightly
STOP taking:
  hydroCHLOROthiazide 25 mg tablet`,
    ["amlodipine|5 mg|1", "losartan|50 mg|2", "rosuvastatin|20 mg|1", "hydrochlorothiazide|25 mg|stop"],
  ],
  [
    "US",
    `Meds at d/c: ASA 81 mg PO qday, Plavix 75 mg PO qday, Coreg 6.25 mg PO BID, Lasix 20 mg PO qAM, nitroglycerin 0.4 mg SL prn chest pain.`,
    [
      "aspirin|81 mg|1",
      "clopidogrel|75 mg|1",
      "carvedilol|6.25 mg|2",
      "furosemide|20 mg|1",
      "nitroglycerin|0.4 mg|prn",
    ],
  ],
  [
    "US",
    `Dear patient, please keep taking your gabapentin 300 mg three times a day. We have added duloxetine 30 mg once daily in the morning. You no longer need cyclobenzaprine.`,
    ["gabapentin|300 mg|3", "duloxetine|30 mg|1", "cyclobenzaprine||stop"],
  ],
  [
    "US",
    `CVS PHARMACY  Rx 0482913
SMITH, JANE
AMOXICILLIN 875 MG TABLET
TAKE 1 TABLET BY MOUTH TWICE DAILY FOR 10 DAYS
QTY 20  REFILLS 0`,
    ["amoxicillin|875 mg|2"],
  ],
  [
    "US",
    `Medication list
Name | Dose | How often
Sertraline | 100 mg | every morning
Trazodone | 50 mg | at bedtime
Buspirone | 10 mg | 3 times daily`,
    ["sertraline|100 mg|1", "trazodone|50 mg|1", "buspirone|10 mg|3"],
  ],
  [
    "US",
    `Discharge meds
- Eliquis 2.5mg BID
- Metoprolol tartrate 25mg BID (was 50mg BID)
- Protonix 40mg daily before breakfast
- Colace 100mg BID prn constipation
- STOP naproxen`,
    [
      "apixaban|2.5 mg|2",
      "metoprolol|25 mg|2",
      "pantoprazole|40 mg|1",
      "docusate|100 mg|prn",
      "naproxen||stop",
    ],
  ],
  [
    "US",
    `Insulin glargine 22 units subcutaneously at bedtime. Insulin lispro 6 units before each meal. Metformin ER 750 mg with dinner. Jardiance 10 mg every morning.`,
    ["insulin glargine||1", "insulin lispro||", "metformin|750 mg|1", "empagliflozin|10 mg|1"],
  ],
  [
    "US",
    `Prednisone taper: 40 mg daily for 3 days, then 20 mg daily for 3 days, then 10 mg daily for 3 days, then stop. Azithromycin 250 mg: 2 tablets today, then 1 tablet daily for 4 days. Albuterol inhaler 2 puffs every 4 hours as needed.`,
    ["prednisone||", "azithromycin|250 mg|", "albuterol||prn"],
  ],
  [
    "US",
    `Allergies: sulfa (hives), latex
Current: Synthroid 88 mcg daily on empty stomach
Vitamin D3 2000 units daily
Alendronate 70 mg once weekly on Sunday
Calcium carbonate 600 mg twice daily with meals`,
    [
      "levothyroxine|88 mcg|1",
      "cholecalciferol|2000 units|1",
      "alendronate|70 mg|0.143",
      "calcium carbonate|600 mg|2",
    ],
  ],
  [
    "US",
    `Hold your lisinopril for 3 days and then have your kidney labs checked. Keep taking atenolol 25 mg daily. Do not take Motrin, Aleve or other NSAIDs.`,
    ["lisinopril||stop", "atenolol|25 mg|1", "ibuprofen||stop", "naproxen||stop"],
  ],
  [
    "US",
    `HOME MEDICATIONS
simvastatin 20 mg nightly
glipizide 5 mg daily
DISCHARGE MEDICATIONS
atorvastatin 80 mg nightly (replaces simvastatin)
glipizide 5 mg twice daily
clopidogrel 75 mg daily`,
    ["atorvastatin|80 mg|1", "glipizide|5 mg|2", "clopidogrel|75 mg|1"],
  ],
  [
    "US",
    `1) Keppra 500 mg - one tab every 12 hours
2) Lamictal 100 mg - one tab in AM and one tab in PM
3) folic acid 1 mg - daily`,
    ["levetiracetam|500 mg|2", "lamotrigine|100 mg|2", "folic acid|1 mg|1"],
  ],
  [
    "US",
    `For pain: Norco 5/325 mg 1 tab q6h prn severe pain. Otherwise take Tylenol 650 mg every 6 hours, max 3 g/day. Senna 8.6 mg at bedtime while on Norco.`,
    ["acetaminophen+hydrocodone|5/325 mg|prn", "acetaminophen|650 mg|4", "sennosides|8.6 mg|1"],
  ],
  [
    "US",
    `Warfarin 5 mg Mon Wed Fri and 2.5 mg all other days. INR on 1/15/2027. Digoxin 125 mcg every other day.`,
    ["warfarin||", "digoxin|125 mcg|0.5"],
  ],
  [
    "US",
    `Your new prescriptions:
Xarelto 20 mg with the evening meal
diltiazem CD 180 mg capsule once a day
Medicines you should stop: metoprolol succinate 50 mg, aspirin 325 mg`,
    ["rivaroxaban|20 mg|1", "diltiazem|180 mg|1", "metoprolol|50 mg|stop", "aspirin|325 mg|stop"],
  ],
  [
    "US",
    `Eye clinic: latanoprost 0.005% one drop both eyes at bedtime; dorzolamide-timolol 1 drop both eyes twice a day.`,
    ["latanoprost|0.005 %|1", "dorzolamide+timolol||2"],
  ],
  [
    "US",
    `Patient takes levothyroxine 50 mcg at 6:30 am, pantoprazole 40 mg at 7 am and 5 pm, and melatonin 3 mg at 9:30 pm.`,
    ["levothyroxine|50 mcg|1", "pantoprazole|40 mg|2", "melatonin|3 mg|1"],
  ],
  [
    "US",
    `Spironolactone was decreased to 12.5 mg daily because of high potassium (K 5.6). Torsemide 20 mg daily is unchanged. Entresto 24/26 mg BID started 12/18.`,
    ["spironolactone|12.5 mg|1", "torsemide|20 mg|1", "sacubitril+valsartan|24/26 mg|2"],
  ],
  [
    "US",
    `Cephalexin 500 mg capsules
Take one capsule four times a day until gone
Mupirocin 2% ointment
Apply to the wound three times a day`,
    ["cephalexin|500 mg|4", "mupirocin|2 %|3"],
  ],
  [
    "US",
    `Asthma plan. Every day: Symbicort 160/4.5 mcg 2 puffs twice a day, Singulair 10 mg each evening. Only if wheezing: ProAir 2 puffs. Prednisone 50 mg once a day for 5 days if you are in the red zone.`,
    ["budesonide+formoterol|160/4.5 mcg|2", "montelukast|10 mg|1", "albuterol||prn", "prednisone|50 mg|"],
  ],
  [
    "IN",
    `Dr. S. Rao, MD (Medicine)   Reg 48213
Pt: Mr Suresh 58/M    12/11/2026
Rx
1. Tab. Amlong 5mg      1-0-0   (A/F)   30 days
2. Tab. Glycomet 500    1-0-1   (B/F)   30 days
3. Tab. Rosuvas 10      0-0-1           30 days
Adv: low salt diet. R/v after 1 month`,
    ["amlodipine|5 mg|1", "metformin|500|2", "rosuvastatin|10|1"],
  ],
  [
    "IN",
    `T. PAN 40 OD x 14 days before breakfast
T. Azithral 500 OD x 3 days
T. Dolo 650 TDS x 3 days then SOS
Syp. Grilinctus 10 ml TDS`,
    ["pantoprazole|40|1", "azithromycin|500|1", "acetaminophen|650|3", "?Grilinctus||3"],
  ],
  [
    "IN",
    `DISCHARGE CARD
Final diagnosis: Acute coronary syndrome, s/p PTCA
Treatment on discharge
Tab Ecosprin 75 mg once daily after lunch - continue lifelong
Tab Clopilet 75 mg once daily after dinner - 1 year
Tab Atorva 80 mg at night
Tab Metoprolol XL 25 mg twice daily
Tab Ramipril 2.5 mg once daily
Tab Sorbitrate 5 mg SOS (under tongue) for chest pain`,
    [
      "aspirin|75 mg|1",
      "clopidogrel|75 mg|1",
      "atorvastatin|80 mg|1",
      "metoprolol|25 mg|2",
      "ramipril|2.5 mg|1",
      "isosorbide dinitrate|5 mg|prn",
    ],
  ],
  [
    "IN",
    `Inj. Human Mixtard 30/70  20 units before breakfast, 14 units before dinner
Tab Janumet 50/500 1-0-1
Tab Telmikind-AM 1-0-0`,
    ["insulin||", "metformin+sitagliptin|50/500|2", "amlodipine+telmisartan||1"],
  ],
  [
    "IN",
    `Tab. Thyronorm 75 mcg - 1 tab empty stomach morning
Tab. Shelcal 500 - 0-1-0
Cap. D-Rise 60K - once a week x 8
Tab. Folvite 5 mg - 1-0-0`,
    ["levothyroxine|75 mcg|1", "?Shelcal|500|1", "cholecalciferol||0.143", "folic acid|5 mg|1"],
  ],
  [
    "IN",
    `Rx
Tab Augmentin 625 mg BD x 5/7
Tab Combiflam BD x 3/7 after food
Cap Omez 20 mg OD x 5/7
Betadine gargle TDS`,
    [
      "amoxicillin+clavulanate|625 mg|2",
      "acetaminophen+ibuprofen||2",
      "omeprazole|20 mg|1",
      "povidone-iodine||3",
    ],
  ],
  [
    "IN",
    `Tab. Eltroxin 50 mcg OD. Tab. Concor 2.5 mg OD. Tab. Lasix 40 mg 1-0-0. Tab. Aldactone 25 mg 0-1-0. STOP Tab. Digoxin.`,
    [
      "levothyroxine|50 mcg|1",
      "bisoprolol|2.5 mg|1",
      "furosemide|40 mg|1",
      "spironolactone|25 mg|1",
      "digoxin||stop",
    ],
  ],
  [
    "IN",
    `Known case of T2DM, HTN. Allergic to sulpha drugs.
Continue: Metformin 1 gm BD, Glimepiride 2 mg OD before breakfast, Telmisartan 80 mg OD
New: Dapagliflozin 10 mg OD`,
    ["metformin|1 g|2", "glimepiride|2 mg|1", "telmisartan|80 mg|1", "dapagliflozin|10 mg|1"],
  ],
  [
    "IN",
    `Tab Levipil 500 1-0-1 to continue
Tab Eptoin 100 0-0-3
Tab Frisium 5 0-0-1`,
    ["levetiracetam|500|2", "phenytoin|100|3", "clobazam|5|1"],
  ],
  [
    "IN",
    `Asthalin inhaler 2 puffs SOS
Foracort 200 rotacap 1-0-1
Tab Montair LC 0-0-1 x 10 days
Tab Wysolone 10 mg 2-0-0 x 5 days`,
    [
      "albuterol||prn",
      "budesonide+formoterol|200|2",
      "levocetirizine+montelukast||1",
      "prednisolone|10 mg|2",
    ],
  ],
  [
    "IN",
    `Mrs. Fatima 34y, 28 wks pregnant
Tab. Orofer XT 0-1-0
Tab. Labetalol 100 mg TDS
Tab. Ecosprin 150 mg HS`,
    ["?Orofer XT||1", "labetalol|100 mg|3", "aspirin|150 mg|1"],
  ],
  [
    "IN",
    `Medicines to be taken:
सुबह - Tab Amlodipine 5 mg 1
रात - Tab Atorvastatin 10 mg 1`,
    ["amlodipine|5 mg|", "atorvastatin|10 mg|"],
  ],
  [
    "IN",
    `Tab Warf 3 mg OD at 6 pm
Tab Lanoxin 0.25 mg OD 5 days a week
Tab Dytor 10 mg 1-0-0
Avoid Brufen and Voveran`,
    ["warfarin|3 mg|1", "digoxin|0.25 mg|", "torsemide|10 mg|1", "ibuprofen||stop", "diclofenac||stop"],
  ],
  [
    "IN",
    `OPD slip  Date 3-12-26
c/o fever x 3 days, body ache
Rx Tab PCM 500 mg QID x 3 days
   Tab Cetirizine 10 mg HS x 5 days
   ORS as needed
Review SOS`,
    ["acetaminophen|500 mg|4", "cetirizine|10 mg|1"],
  ],
  [
    "IN",
    `Tab Methotrexate 7.5 mg once a week (Sunday)
Tab Folic acid 5 mg once a week (Tuesday)
Tab HCQ 200 mg BD
Tab Naproxen 250 mg SOS`,
    [
      "methotrexate|7.5 mg|0.143",
      "folic acid|5 mg|0.143",
      "hydroxychloroquine|200 mg|2",
      "naproxen|250 mg|prn",
    ],
  ],
  [
    "IN",
    `Cap Pregabalin 75 mg HS
Tab Nexito 10 mg OD morning
Tab Clonazepam 0.25 mg HS x 2 weeks, then taper`,
    ["pregabalin|75 mg|1", "escitalopram|10 mg|1", "clonazepam|0.25 mg|1"],
  ],
  [
    "IN",
    `Tab Akurit-4 3 tabs OD empty stomach
Tab Benadon 40 mg OD
Tab Livogen 0-1-0`,
    ["?Akurit-4||1", "?Benadon|40 mg|1", "?Livogen||1"],
  ],
  [
    "IN",
    `1. Tab Cardace 5 mg changed to 2.5 mg OD
2. Tab Clopitab A 75 0-1-0
3. Tab Rozavel 20 mg HS
4. Tab Nikoran 5 mg BD
Next visit 15/01/2027`,
    ["ramipril|2.5 mg|1", "aspirin+clopidogrel|75|1", "rosuvastatin|20 mg|1", "nicorandil|5 mg|2"],
  ],
  [
    "IN",
    `Moxiflox eye drops 1 drop RE 4 times a day x 7 days
Tab Diamox 250 mg BD x 3 days
Tab Ultracet 1 BD x 3 days`,
    ["moxifloxacin||4", "acetazolamide|250 mg|2", "acetaminophen+tramadol||2"],
  ],
  [
    "IN",
    `Tab. Udiliv 300mg 1-0-1, Tab. Rifagut 550mg 1-0-1, Syp. Duphalac 30 ml HS, Tab. Lasilactone 50 1-0-0`,
    ["ursodiol|300 mg|2", "rifaximin|550 mg|2", "lactulose||1", "furosemide+spironolactone|50|1"],
  ],
  [
    "US",
    `MERCY GENERAL  Discharge Instructions   Printed 11/14/2026
Medications to TAKE:
* metoprolol succinate ER 100 mg oral tablet, 1 tab once a day
* warfarin 2.5 mg oral tablet, 1 tab every evening
* potassium chloride 20 mEq, 1 tab daily with food
Medications to STOP TAKING:
* ibuprofen 600 mg oral tablet
Next INR: 11/18/2026`,
    ["metoprolol|100 mg|1", "warfarin|2.5 mg|1", "potassium chloride|20 meq|1", "ibuprofen|600 mg|stop"],
  ],
  [
    "US",
    `WALGREENS
LISINOPRIL 20MG TABLETS
Take 1 tablet by mouth every day
Qty 90`,
    ["lisinopril|20 mg|1"],
  ],
  [
    "US",
    `Pt to cont. Zoloft 50 mg qd, start mirtazapine 15 mg qhs, d/c Ambien. Ativan 0.5 mg bid prn anxiety.`,
    ["sertraline|50 mg|1", "mirtazapine|15 mg|1", "zolpidem||stop", "lorazepam|0.5 mg|prn"],
  ],
  [
    "US",
    `Take methylprednisolone 4 mg: 6 tablets on day 1, 5 tablets on day 2, 4 tablets on day 3 and so on. Take famotidine 20 mg twice a day while on it.`,
    ["methylprednisolone|4 mg|", "famotidine|20 mg|2"],
  ],
  [
    "US",
    `Mom's meds (typed by daughter)
donepezil 10 mg at night
memantine 10 mg 2x a day
amlodipine 2.5 mg morning
tylenol 500 when she hurts
eye drops - latanoprost, both eyes, night`,
    ["donepezil|10 mg|1", "memantine|10 mg|2", "amlodipine|2.5 mg|1", "acetaminophen|500|", "latanoprost||1"],
  ],
  [
    "US",
    `Levothyroxine 100 mcg Monday through Friday, 150 mcg on Saturday and Sunday. Liothyronine 5 mcg twice daily.`,
    ["levothyroxine||", "liothyronine|5 mcg|2"],
  ],
  [
    "US",
    `CHANGE how you take: furosemide 40 mg - take 1 tablet twice a day (you were taking 1 tablet once a day)
SAME: spironolactone 25 mg - 1 tablet daily
NEW: Farxiga 10 mg - 1 tablet daily`,
    ["furosemide|40 mg|2", "spironolactone|25 mg|1", "dapagliflozin|10 mg|1"],
  ],
  [
    "US",
    `Oxycodone 5 mg, 1 to 2 tablets every 4 to 6 hours as needed for pain. Ondansetron 4 mg every 8 hours as needed for nausea. Docusate 100 mg twice daily.`,
    ["oxycodone|5 mg|prn", "ondansetron|4 mg|prn", "docusate|100 mg|2"],
  ],
  [
    "US",
    `Your doctor stopped your pravastatin and started ezetimibe 10 mg once daily. Continue your baby aspirin 81 mg every day.`,
    ["pravastatin||stop", "ezetimibe|10 mg|1", "aspirin|81 mg|1"],
  ],
  [
    "US",
    `Allergies: penicillin, shellfish
Active Medications
hydroxychloroquine 200 mg twice daily
methotrexate 2.5 mg tablets - 6 tablets once a week on Friday
folic acid 1 mg daily except Friday`,
    ["hydroxychloroquine|200 mg|2", "methotrexate|2.5 mg|0.143", "folic acid|1 mg|"],
  ],
  [
    "US",
    `Ozempic 0.5 mg injected once a week. Metformin 500 mg, 2 tablets with breakfast and 2 tablets with dinner. Do not restart glyburide.`,
    ["semaglutide|0.5 mg|0.143", "metformin|500 mg|2", "glyburide||stop"],
  ],
  [
    "US",
    `Ciprofloxacin 500 mg q12h x 7 days
Phenazopyridine 200 mg TID after meals x 2 days
Flomax 0.4 mg 30 minutes after supper`,
    ["ciprofloxacin|500 mg|2", "phenazopyridine|200 mg|3", "tamsulosin|0.4 mg|1"],
  ],
  [
    "IN",
    `APOLLO CLINIC   Dr. Meera Nair MBBS MD
Date: 05-10-2026
Rx
Tab. Telma H 40/12.5   1-0-0
Tab. Stamlo 5 mg       0-0-1
Tab. Ecosprin AV 75/10 0-0-1`,
    ["hydrochlorothiazide+telmisartan|40/12.5|1", "amlodipine|5 mg|1", "aspirin+atorvastatin|75/10|1"],
  ],
  [
    "IN",
    `Tab Glycomet GP 2 1 BD ac
Tab Galvus Met 50/500 BD pc
Inj Lantus 14 units HS s/c`,
    ["?Glycomet GP||2", "metformin+vildagliptin|50/500|2", "insulin glargine||1"],
  ],
  [
    "IN",
    `Tab Montair LC 1 HS x 2 weeks
Foracort 200 inhaler 2 puffs BD
Asthalin inhaler 2 puffs SOS`,
    ["levocetirizine+montelukast||1", "budesonide+formoterol|200|2", "albuterol||prn"],
  ],
  [
    "IN",
    `Paracetamol 650 mg 1-1-1 for 3 days
Azithromycin 500 mg once daily for 3 days
Levocetirizine 5 mg at night for 5 days
Steam inhalation twice daily`,
    ["acetaminophen|650 mg|3", "azithromycin|500 mg|1", "levocetirizine|5 mg|1"],
  ],
  [
    "IN",
    `DISCHARGE ADVICE
T. Clopidogrel 75 mg 0-1-0
T. Atorvastatin 40 mg 0-0-1
T. Metoprolol 50 mg 1-0-1
T. Pantoprazole 40 mg 1-0-0 before food
To stop T. Diclofenac`,
    [
      "clopidogrel|75 mg|1",
      "atorvastatin|40 mg|1",
      "metoprolol|50 mg|2",
      "pantoprazole|40 mg|1",
      "diclofenac||stop",
    ],
  ],
  [
    "IN",
    `Tab Thyronorm 100 mcg OD, empty stomach. Tab Shelcal 500 OD after lunch. Uprise D3 60K once weekly for 8 weeks.`,
    ["levothyroxine|100 mcg|1", "?Shelcal|500|1", "cholecalciferol||0.143"],
  ],
  [
    "IN",
    `Syp Ibugesic Plus 5 ml TDS x 3 days
Syp Azee 200 mg/5 ml, 5 ml OD x 3 days
Syp Ondem 2.5 ml SOS vomiting`,
    ["acetaminophen+ibuprofen||3", "azithromycin|200 mg/5 ml|1", "ondansetron||prn"],
  ],
  [
    "IN",
    `Warfarin 3 mg and 4 mg on alternate days. INR after 1 week. Tab Digoxin 0.25 mg OD (Sunday off).`,
    ["warfarin||", "digoxin|0.25 mg|"],
  ],
  [
    "IN",
    `Tab Prednisolone 20 mg OD x 5 days
10 mg OD x 5 days
5 mg OD x 5 days and stop
Tab Calcium carbonate 500 mg BD`,
    ["prednisolone||", "calcium carbonate|500 mg|2"],
  ],
  [
    "IN",
    `Tab. Losartan 50mg OD - increase to 50mg BD after 1 week if BP > 140/90
Tab. Chlorthalidone 12.5mg OD morning`,
    ["losartan|50 mg|", "chlorthalidone|12.5 mg|1"],
  ],
  [
    "IN",
    `Amma's tablets
BP - Amlokind 5 morning
Sugar - Glyciphage 500 morning and night
Thyroid - Eltroxin 50 before breakfast
Cholesterol - Storvas 10 night`,
    ["amlodipine|5|1", "metformin|500|2", "levothyroxine|50|1", "atorvastatin|10|1"],
  ],
  [
    "IN",
    `Cap. Omez 20mg 1-0-0 (30 min before food)
Tab. Cifran 500mg 1-0-1 x 5 days
Tab. Flagyl 400mg 1-1-1 x 5 days
Allergic to: Sulfa`,
    ["omeprazole|20 mg|1", "ciprofloxacin|500 mg|2", "metronidazole|400 mg|3"],
  ],
  [
    "US",
    `Kaiser Permanente   Your medicine list   Jan 4, 2027
Metoprolol Tartrate 50 mg Tab   Take 0.5 tablet by mouth 2 times daily
Tamsulosin 0.4 mg Cap   Take 1 capsule by mouth every evening
Finasteride 5 mg Tab   Take 1 tablet by mouth every day`,
    ["metoprolol|50 mg|2", "tamsulosin|0.4 mg|1", "finasteride|5 mg|1"],
  ],
  [
    "US",
    `Start: Lexapro 5 mg each morning for one week, thereafter 10 mg each morning.
Continue: Lipitor 20 mg at bedtime.`,
    ["escitalopram||", "atorvastatin|20 mg|1"],
  ],
  [
    "US",
    `Resume home meds except lisinopril. New: hydralazine 25 mg TID.`,
    ["lisinopril||", "hydralazine|25 mg|3"],
  ],
  [
    "US",
    `Clonidine 0.1 mg three times daily, skip a dose when systolic is under 110
Nifedipine ER 60 mg once daily`,
    ["clonidine|0.1 mg|", "nifedipine|60 mg|1"],
  ],
  [
    "US",
    `Fentanyl patch 25 mcg/hr, change every 72 hours. Oxybutynin 5 mg 2x daily. Miralax 17 g in water daily.`,
    ["fentanyl|25 mcg/hr|0.333", "oxybutynin|5 mg|2", "polyethylene glycol 3350|17 g|1"],
  ],
  [
    "US",
    `Humalog per sliding scale with meals; Basaglar 30 units every night; Trulicity 1.5 mg weekly`,
    ["insulin lispro||", "insulin glargine||1", "dulaglutide|1.5 mg|0.143"],
  ],
  [
    "US",
    `Bactrim DS one tablet Monday, Wednesday, Friday. Valganciclovir 450 mg every other day. Prednisone 7.5 mg daily.`,
    ["sulfamethoxazole+trimethoprim||0.429", "valganciclovir|450 mg|0.5", "prednisone|7.5 mg|1"],
  ],
  [
    "US",
    `She says she stopped taking Celebrex last month. Still on Synthroid 112 mcg qAM and Zetia 10 mg qPM.`,
    ["celecoxib||stop", "levothyroxine|112 mcg|1", "ezetimibe|10 mg|1"],
  ],
  [
    "US",
    `Carbidopa-levodopa 25-100 mg: 1.5 tablets at 7 am, 11 am, 3 pm and 7 pm
Ropinirole 1 mg 3 times a day`,
    ["carbidopa+levodopa|25-100 mg|4", "ropinirole|1 mg|3"],
  ],
  [
    "US",
    `Amoxicillin 400 mg/5 mL suspension: give 7.5 mL by mouth twice a day for 10 days. Children's Motrin 100 mg/5 mL: 7.5 mL every 6 hours if fever.`,
    ["amoxicillin|400 mg/5 ml|2", "ibuprofen|100 mg/5 ml|prn"],
  ],
  [
    "IN",
    `Dr. K. Iyer
Rx
Tab Cilacar 10 mg  OD (M)
Tab Met XL 25  OD (N)
Tab Rosuvas 10 HS
BP check weekly`,
    ["cilnidipine|10 mg|1", "metoprolol|25|1", "rosuvastatin|10|1"],
  ],
  [
    "IN",
    `Tab. Pantocid 40 mg OD AC
Tab. Emeset 4 mg SOS
Tab. Oflox-OZ BD x 5 days
ORS sips`,
    ["pantoprazole|40 mg|1", "ondansetron|4 mg|prn", "?Oflox||2"],
  ],
  [
    "IN",
    `Tab Amlodipine 5 mg 1-0-0
Tab Amlodipine 2.5 mg 0-0-1
Tab Telmisartan 40 mg 1-0-0`,
    ["amlodipine|5 mg|1", "amlodipine|2.5 mg|1", "telmisartan|40 mg|1"],
  ],
  [
    "IN",
    `Inj. Huminsulin 30/70 : 16-0-10 units s/c 30 min before food
Tab. Metformin 850 mg 1-0-1`,
    ["?Huminsulin||", "metformin|850 mg|2"],
  ],
  [
    "IN",
    `Tab Glimepiride 1 mg ½ tab before breakfast
Tab Vildagliptin 50 mg BD
Tab Metformin SR 1000 mg after dinner`,
    ["glimepiride|1 mg|1", "vildagliptin|50 mg|2", "metformin|1000 mg|1"],
  ],
  [
    "IN",
    `Stopped: Tab Diclofenac, Tab Ranitidine
Now: Tab Aceclofenac 100 mg BD x 5 days, Cap Esomeprazole 40 mg OD`,
    ["diclofenac||stop", "ranitidine||stop", "aceclofenac|100 mg|2", "esomeprazole|40 mg|1"],
  ],
  [
    "IN",
    `Papa ki dawai
Subah: Telmisartan 40, Aspirin 75
Raat: Atorvastatin 20, Clopidogrel 75`,
    ["telmisartan|40|", "aspirin|75|", "atorvastatin|20|", "clopidogrel|75|"],
  ],
  [
    "IN",
    `Tab Phenytoin 100 mg 1-1-1 (Mon to Sat), 1-1-2 (Sun)
Tab Folic acid 5 mg OD`,
    ["phenytoin|100 mg|", "folic acid|5 mg|1"],
  ],
  [
    "IN",
    `Salbutamol nebulisation 2.5 mg 6 hourly x 2 days, thereafter 8 hourly x 3 days
Budesonide nebulisation 0.5 mg BD`,
    ["albuterol|2.5 mg|", "budesonide|0.5 mg|2"],
  ],
  [
    "IN",
    `Tab Allopurinol 100 mg OD x 1 month, to be increased by physician
Tab Colchicine 0.5 mg BD`,
    ["allopurinol|100 mg|1", "colchicine|0.5 mg|2"],
  ],
  [
    "US",
    `Cleveland Heights Family Medicine
Medication Reconciliation 02/09/2027
Active:
 - candesartan 16 mg oral tablet: 1 tab(s) orally once a day
 - pravastatin 40 mg oral tablet: 1 tab(s) orally once a day (at bedtime)
 - meloxicam 15 mg oral tablet: 1 tab(s) orally once a day PRN joint pain
Discontinued:
 - simvastatin 40 mg oral tablet`,
    ["candesartan|16 mg|1", "pravastatin|40 mg|1", "meloxicam|15 mg|prn", "simvastatin|40 mg|stop"],
  ],
  [
    "US",
    `Rx: cefuroxime 250 mg, sig: 1 po bid, #14
Rx: benzonatate 100 mg, sig: 1 po tid prn cough, #30`,
    ["cefuroxime|250 mg|2", "benzonatate|100 mg|prn"],
  ],
  [
    "US",
    `We increased your bumetanide from 1 mg once daily to 1 mg twice daily. Your sacubitril-valsartan 49/51 mg twice daily stays the same. Please quit taking your potassium pills.`,
    ["bumetanide|1 mg|2", "sacubitril+valsartan|49/51 mg|2", "potassium||stop"],
  ],
  [
    "US",
    `dad's list
eliquis 5 mg morning and night
carvedilol 12.5 with breakfast and dinner
lasix 40 mornings, extra half if ankles swell
allopurinol 300 mg daily`,
    ["apixaban|5 mg|2", "carvedilol|12.5|2", "furosemide|40|", "allopurinol|300 mg|1"],
  ],
  [
    "US",
    `Lithium carbonate 300 mg: one capsule in the morning and two capsules at bedtime. Quetiapine 100 mg at bedtime. Stop drinking alcohol.`,
    ["lithium carbonate|300 mg|", "quetiapine|100 mg|1"],
  ],
  [
    "US",
    `Take the last dose of clindamycin 300 mg on Friday. Begin doxycycline 100 mg twice a day on Saturday, for 14 days.`,
    ["clindamycin|300 mg|", "doxycycline|100 mg|2"],
  ],
  [
    "US",
    `Apply clobetasol 0.05% cream to the rash twice daily for 2 weeks. Loratadine 10 mg each day. Triamcinolone 0.1% cream on weekends only.`,
    ["clobetasol|0.05 %|2", "loratadine|10 mg|1", "triamcinolone|0.1 %|"],
  ],
  [
    "US",
    `Before surgery: do not take Eliquis for 2 days. Do not take Jardiance for 3 days. You may take metoprolol 25 mg with a sip of water.`,
    ["apixaban||stop", "empagliflozin||stop", "metoprolol|25 mg|"],
  ],
  [
    "US",
    `Budesonide 3 mg capsules, 3 capsules every morning x 8 weeks, 2 capsules every morning x 2 weeks, 1 capsule every morning x 2 weeks`,
    ["budesonide|3 mg|"],
  ],
  [
    "US",
    `Imipenem was given in the hospital. At home take cefpodoxime 200 mg every 12 hours for 5 days and lactobacillus once daily.`,
    ["cefpodoxime|200 mg|2"],
  ],
  [
    "IN",
    `Fortis Hospital - Discharge
Tab. Cardivas 3.125 mg 1-0-1 x 1 month
Tab. Lasix 40 mg 1-1/2-0 x 1 month
Tab. Dytor Plus 10 mg 1-0-0 x 5 days
Tab. Ivabrad 5 mg 1-0-1`,
    ["carvedilol|3.125 mg|2", "furosemide|40 mg|1.5", "?Dytor Plus|10 mg|1", "?Ivabrad|5 mg|2"],
  ],
  [
    "IN",
    `Rx
1) T. Razo D  1-0-0 b/f
2) T. Okacet 10 mg HS
3) Syp. Ascoril LS 5 ml TDS
4) T. Medrol 8 mg OD x 5d`,
    ["?Razo||1", "cetirizine|10 mg|1", "?Ascoril||3", "methylprednisolone|8 mg|1"],
  ],
  [
    "IN",
    `T. Acitrom 2 mg OD evening (INR 2-3)
T. Metoprolol 25 mg BD, hold if pulse < 55
T. Pregabalin 75 mg OD x 7 days f/b BD`,
    ["acenocoumarol|2 mg|1", "metoprolol|25 mg|", "pregabalin|75 mg|"],
  ],
  [
    "IN",
    `Tab Metformin 500 mg SR 0-0-1 pc
Tab Gliclazide MR 60 mg 1-0-0 ac
Tab Pioglitazone 15 mg 0-1-0
RBS on 12/02/27 fasting`,
    ["metformin|500 mg|1", "gliclazide|60 mg|1", "pioglitazone|15 mg|1"],
  ],
  [
    "IN",
    `Child 14 kg
Syp Paracetamol 250 mg/5 ml - 4 ml every 6 hrs if temp > 100 F
Syp Amoxyclav 228.5 mg/5 ml 5 ml BD x 5 days
Zinc 20 mg OD x 14 days`,
    ["acetaminophen|250 mg/5 ml|", "amoxicillin+clavulanate|228.5 mg/5 ml|2", "zinc|20 mg|1"],
  ],
  [
    "IN",
    `Tab. Nitrofurantoin 100 mg BD x 7 days
Tab. Drotaverine 80 mg SOS
Plenty of oral fluids
R/w urine c/s on 20/02/2027`,
    ["nitrofurantoin|100 mg|2", "drotaverine|80 mg|prn"],
  ],
  [
    "IN",
    `Mornings: Tab Losar 50, Tab Glycomet 500
Nights: Tab Atorlip 10`,
    ["losartan|50|", "metformin|500|", "atorvastatin|10|"],
  ],
  [
    "IN",
    `Tab. Sodium valproate 500 mg BD
Tab. Lamotrigine 25 mg OD x 2 wks, 25 mg BD x 2 wks, 50 mg BD to continue`,
    ["valproate|500 mg|2", "lamotrigine||"],
  ],
  [
    "US",
    `Northside Hospital   Discharged 03/02/2027
Your medicines:
Carvedilol 3.125 mg tablet. Take 1 tablet two times a day with food.
Lisinopril 2.5 mg tablet. Take 1 tablet once a day.
Eplerenone 25 mg tablet. Take 1 tablet once a day.
Do not take: diltiazem, ibuprofen`,
    [
      "carvedilol|3.125 mg|2",
      "lisinopril|2.5 mg|1",
      "eplerenone|25 mg|1",
      "diltiazem||stop",
      "ibuprofen||stop",
    ],
  ],
  [
    "US",
    `Skip tonight's dose of zolpidem 5 mg. From tomorrow use trazodone 50 mg at bedtime instead.`,
    ["zolpidem|5 mg|", "trazodone|50 mg|1"],
  ],
  [
    "US",
    `nortriptyline 10 mg qhs - may go up by 10 mg weekly to 30 mg
naproxen 500 mg bid with food prn`,
    ["nortriptyline|10 mg|", "naproxen|500 mg|prn"],
  ],
  [
    "US",
    `Primary care visit. BP 148/92, HR 71. Labs: LDL 131.
Plan: start losartan 25 mg daily. Recheck potassium in 2 weeks. Continue omeprazole 20 mg daily.`,
    ["losartan|25 mg|1", "omeprazole|20 mg|1"],
  ],
  [
    "US",
    `ESTRADIOL 0.05 MG/DAY PATCH
Apply 1 patch twice weekly
PROGESTERONE 100 MG CAPSULE
Take 1 capsule at bedtime`,
    ["estradiol||", "progesterone|100 mg|1"],
  ],
  [
    "US",
    `Risperidone 0.5 mg in the morning and 1 mg at night. Benztropine 1 mg twice a day if stiff. Fluoxetine 20 mg every morning.`,
    ["risperidone||", "benztropine|1 mg|", "fluoxetine|20 mg|1"],
  ],
  [
    "US",
    `Cancel the refill of hydrocodone. Keep using diclofenac 1% gel on the knee four times a day.`,
    ["hydrocodone||", "diclofenac|1 %|4"],
  ],
  [
    "US",
    `Colchicine 0.6 mg: 2 tablets at the first sign of a flare, 1 more an hour later. Febuxostat 40 mg once a day.`,
    ["colchicine|0.6 mg|", "febuxostat|40 mg|1"],
  ],
  [
    "IN",
    `Dr Anand Clinic, Pune         20/01/2027
Tab. Olmesartan 20 mg    1 - 0 - 0
Tab. Rosuvastatin 10 mg  0 - 0 - 1
Tab. Clopidogrel 75 mg   0 - 1 - 0   (after lunch)
Next visit: 20/02/2027 with KFT`,
    ["olmesartan|20 mg|1", "rosuvastatin|10 mg|1", "clopidogrel|75 mg|1"],
  ],
  [
    "IN",
    `Tab Metformin 500 mg BD, omit on the day of the scan
Tab Sitagliptin 100 mg OD`,
    ["metformin|500 mg|", "sitagliptin|100 mg|1"],
  ],
  [
    "IN",
    `Tab. Deflazacort 6 mg 2-0-0 x 5 days, 1-0-0 x 5 days
Tab. Etoricoxib 90 mg OD pc x 5 days
Cap. Rabeprazole 20 mg OD ac`,
    ["deflazacort|6 mg|", "etoricoxib|90 mg|1", "rabeprazole|20 mg|1"],
  ],
  [
    "IN",
    `Syp Lactulose 15 ml HS
Tab Rifaximin 550 mg BD
Tab Propranolol 20 mg BD (target HR 55-60)
Salt restricted diet`,
    ["lactulose||1", "rifaximin|550 mg|2", "propranolol|20 mg|"],
  ],
  [
    "IN",
    `T. Cefixime 200 mg 1-0-1 5 days
T. Paracetamol 500 mg 1-1-1 3 days
T. Pheniramine 25 mg 0-0-1 3 days`,
    ["cefixime|200 mg|2", "acetaminophen|500 mg|3", "pheniramine|25 mg|1"],
  ],
  [
    "IN",
    `Tab Isoniazid 300 mg OD, Tab Pyridoxine 10 mg OD, both for 6 months
Tab Prednisolone 40 mg OD, reducing by 5 mg every week`,
    ["isoniazid|300 mg|1", "vitamin b6|10 mg|1", "prednisolone|40 mg|"],
  ],
  [
    "IN",
    `Mother's evening medicines: Amlodipine 5 mg, Atenolol 25 mg
Morning: Thyroxine 25 mcg`,
    ["amlodipine|5 mg|", "atenolol|25 mg|", "levothyroxine|25 mcg|1"],
  ],
  [
    "IN",
    `Eye drops: Timolol 0.5% BD both eyes, Brimonidine 0.2% TDS left eye only
Tab Acetazolamide 250 mg half tablet BD`,
    ["timolol|0.5 %|2", "brimonidine|0.2 %|3", "acetazolamide|250 mg|2"],
  ],
];
