// Made-up papers for scoring the reader. Expected: ingredient | strength ("" when the paper doesn't say) | doses a day, "prn", "stop" or "" when the paper doesn't say.
export const PAPERS = [
["US", `Riverside Medical Center - After Visit Summary
Your medications have changed
START taking:
  amLODIPine 5 mg tablet - Take 1 tablet (5 mg) by mouth daily
CONTINUE taking:
  losartan 50 mg tablet - Take 1 tablet by mouth 2 times a day
  rosuvastatin 20 mg tablet - Take 1 tablet by mouth nightly
STOP taking:
  hydroCHLOROthiazide 25 mg tablet`, ["amlodipine|5 mg|1", "losartan|50 mg|2", "rosuvastatin|20 mg|1", "hydrochlorothiazide|25 mg|stop"]],
["US", `Meds at d/c: ASA 81 mg PO qday, Plavix 75 mg PO qday, Coreg 6.25 mg PO BID, Lasix 20 mg PO qAM, nitroglycerin 0.4 mg SL prn chest pain.`, ["aspirin|81 mg|1", "clopidogrel|75 mg|1", "carvedilol|6.25 mg|2", "furosemide|20 mg|1", "nitroglycerin|0.4 mg|prn"]],
["US", `Dear patient, please keep taking your gabapentin 300 mg three times a day. We have added duloxetine 30 mg once daily in the morning. You no longer need cyclobenzaprine.`, ["gabapentin|300 mg|3", "duloxetine|30 mg|1", "cyclobenzaprine||stop"]],
["US", `CVS PHARMACY  Rx 0482913
SMITH, JANE
AMOXICILLIN 875 MG TABLET
TAKE 1 TABLET BY MOUTH TWICE DAILY FOR 10 DAYS
QTY 20  REFILLS 0`, ["amoxicillin|875 mg|2"]],
["US", `Medication list
Name | Dose | How often
Sertraline | 100 mg | every morning
Trazodone | 50 mg | at bedtime
Buspirone | 10 mg | 3 times daily`, ["sertraline|100 mg|1", "trazodone|50 mg|1", "buspirone|10 mg|3"]],
["US", `Discharge meds
- Eliquis 2.5mg BID
- Metoprolol tartrate 25mg BID (was 50mg BID)
- Protonix 40mg daily before breakfast
- Colace 100mg BID prn constipation
- STOP naproxen`, ["apixaban|2.5 mg|2", "metoprolol|25 mg|2", "pantoprazole|40 mg|1", "docusate|100 mg|prn", "naproxen||stop"]],
["US", `Insulin glargine 22 units subcutaneously at bedtime. Insulin lispro 6 units before each meal. Metformin ER 750 mg with dinner. Jardiance 10 mg every morning.`, ["insulin glargine||1", "insulin lispro||", "metformin|750 mg|1", "empagliflozin|10 mg|1"]],
["US", `Prednisone taper: 40 mg daily for 3 days, then 20 mg daily for 3 days, then 10 mg daily for 3 days, then stop. Azithromycin 250 mg: 2 tablets today, then 1 tablet daily for 4 days. Albuterol inhaler 2 puffs every 4 hours as needed.`, ["prednisone||", "azithromycin|250 mg|", "albuterol||prn"]],
["US", `Allergies: sulfa (hives), latex
Current: Synthroid 88 mcg daily on empty stomach
Vitamin D3 2000 units daily
Alendronate 70 mg once weekly on Sunday
Calcium carbonate 600 mg twice daily with meals`, ["levothyroxine|88 mcg|1", "cholecalciferol|2000 units|1", "alendronate|70 mg|0.143", "calcium carbonate|600 mg|2"]],
["US", `Hold your lisinopril for 3 days and then have your kidney labs checked. Keep taking atenolol 25 mg daily. Do not take Motrin, Aleve or other NSAIDs.`, ["lisinopril||stop", "atenolol|25 mg|1", "ibuprofen||stop", "naproxen||stop"]],
["US", `HOME MEDICATIONS
simvastatin 20 mg nightly
glipizide 5 mg daily
DISCHARGE MEDICATIONS
atorvastatin 80 mg nightly (replaces simvastatin)
glipizide 5 mg twice daily
clopidogrel 75 mg daily`, ["atorvastatin|80 mg|1", "glipizide|5 mg|2", "clopidogrel|75 mg|1"]],
["US", `1) Keppra 500 mg - one tab every 12 hours
2) Lamictal 100 mg - one tab in AM and one tab in PM
3) folic acid 1 mg - daily`, ["levetiracetam|500 mg|2", "lamotrigine|100 mg|2", "folic acid|1 mg|1"]],
["US", `For pain: Norco 5/325 mg 1 tab q6h prn severe pain. Otherwise take Tylenol 650 mg every 6 hours, max 3 g/day. Senna 8.6 mg at bedtime while on Norco.`, ["acetaminophen+hydrocodone|5/325 mg|prn", "acetaminophen|650 mg|4", "sennosides|8.6 mg|1"]],
["US", `Warfarin 5 mg Mon Wed Fri and 2.5 mg all other days. INR on 1/15/2027. Digoxin 125 mcg every other day.`, ["warfarin||", "digoxin|125 mcg|0.5"]],
["US", `Your new prescriptions:
Xarelto 20 mg with the evening meal
diltiazem CD 180 mg capsule once a day
Medicines you should stop: metoprolol succinate 50 mg, aspirin 325 mg`, ["rivaroxaban|20 mg|1", "diltiazem|180 mg|1", "metoprolol|50 mg|stop", "aspirin|325 mg|stop"]],
["US", `Eye clinic: latanoprost 0.005% one drop both eyes at bedtime; dorzolamide-timolol 1 drop both eyes twice a day.`, ["latanoprost|0.005 %|1", "dorzolamide+timolol||2"]],
["US", `Patient takes levothyroxine 50 mcg at 6:30 am, pantoprazole 40 mg at 7 am and 5 pm, and melatonin 3 mg at 9:30 pm.`, ["levothyroxine|50 mcg|1", "pantoprazole|40 mg|2", "melatonin|3 mg|1"]],
["US", `Spironolactone was decreased to 12.5 mg daily because of high potassium (K 5.6). Torsemide 20 mg daily is unchanged. Entresto 24/26 mg BID started 12/18.`, ["spironolactone|12.5 mg|1", "torsemide|20 mg|1", "sacubitril+valsartan|24/26 mg|2"]],
["US", `Cephalexin 500 mg capsules
Take one capsule four times a day until gone
Mupirocin 2% ointment
Apply to the wound three times a day`, ["cephalexin|500 mg|4", "mupirocin|2 %|3"]],
["US", `Asthma plan. Every day: Symbicort 160/4.5 mcg 2 puffs twice a day, Singulair 10 mg each evening. Only if wheezing: ProAir 2 puffs. Prednisone 50 mg once a day for 5 days if you are in the red zone.`, ["budesonide+formoterol|160/4.5 mcg|2", "montelukast|10 mg|1", "albuterol||prn", "prednisone|50 mg|"]],
["IN", `Dr. S. Rao, MD (Medicine)   Reg 48213
Pt: Mr Suresh 58/M    12/11/2026
Rx
1. Tab. Amlong 5mg      1-0-0   (A/F)   30 days
2. Tab. Glycomet 500    1-0-1   (B/F)   30 days
3. Tab. Rosuvas 10      0-0-1           30 days
Adv: low salt diet. R/v after 1 month`, ["amlodipine|5 mg|1", "metformin|500|2", "rosuvastatin|10|1"]],
["IN", `T. PAN 40 OD x 14 days before breakfast
T. Azithral 500 OD x 3 days
T. Dolo 650 TDS x 3 days then SOS
Syp. Grilinctus 10 ml TDS`, ["pantoprazole|40|1", "azithromycin|500|1", "acetaminophen|650|3", "?Grilinctus||3"]],
["IN", `DISCHARGE CARD
Final diagnosis: Acute coronary syndrome, s/p PTCA
Treatment on discharge
Tab Ecosprin 75 mg once daily after lunch - continue lifelong
Tab Clopilet 75 mg once daily after dinner - 1 year
Tab Atorva 80 mg at night
Tab Metoprolol XL 25 mg twice daily
Tab Ramipril 2.5 mg once daily
Tab Sorbitrate 5 mg SOS (under tongue) for chest pain`, ["aspirin|75 mg|1", "clopidogrel|75 mg|1", "atorvastatin|80 mg|1", "metoprolol|25 mg|2", "ramipril|2.5 mg|1", "isosorbide dinitrate|5 mg|prn"]],
["IN", `Inj. Human Mixtard 30/70  20 units before breakfast, 14 units before dinner
Tab Janumet 50/500 1-0-1
Tab Telmikind-AM 1-0-0`, ["insulin||", "metformin+sitagliptin|50/500|2", "amlodipine+telmisartan||1"]],
["IN", `Tab. Thyronorm 75 mcg - 1 tab empty stomach morning
Tab. Shelcal 500 - 0-1-0
Cap. D-Rise 60K - once a week x 8
Tab. Folvite 5 mg - 1-0-0`, ["levothyroxine|75 mcg|1", "?Shelcal|500|1", "cholecalciferol||0.143", "folic acid|5 mg|1"]],
["IN", `Rx
Tab Augmentin 625 mg BD x 5/7
Tab Combiflam BD x 3/7 after food
Cap Omez 20 mg OD x 5/7
Betadine gargle TDS`, ["amoxicillin+clavulanate|625 mg|2", "acetaminophen+ibuprofen||2", "omeprazole|20 mg|1", "povidone-iodine||3"]],
["IN", `Tab. Eltroxin 50 mcg OD. Tab. Concor 2.5 mg OD. Tab. Lasix 40 mg 1-0-0. Tab. Aldactone 25 mg 0-1-0. STOP Tab. Digoxin.`, ["levothyroxine|50 mcg|1", "bisoprolol|2.5 mg|1", "furosemide|40 mg|1", "spironolactone|25 mg|1", "digoxin||stop"]],
["IN", `Known case of T2DM, HTN. Allergic to sulpha drugs.
Continue: Metformin 1 gm BD, Glimepiride 2 mg OD before breakfast, Telmisartan 80 mg OD
New: Dapagliflozin 10 mg OD`, ["metformin|1 g|2", "glimepiride|2 mg|1", "telmisartan|80 mg|1", "dapagliflozin|10 mg|1"]],
["IN", `Tab Levipil 500 1-0-1 to continue
Tab Eptoin 100 0-0-3
Tab Frisium 5 0-0-1`, ["levetiracetam|500|2", "phenytoin|100|3", "clobazam|5|1"]],
["IN", `Asthalin inhaler 2 puffs SOS
Foracort 200 rotacap 1-0-1
Tab Montair LC 0-0-1 x 10 days
Tab Wysolone 10 mg 2-0-0 x 5 days`, ["albuterol||prn", "budesonide+formoterol|200|2", "levocetirizine+montelukast||1", "prednisolone|10 mg|2"]],
["IN", `Mrs. Fatima 34y, 28 wks pregnant
Tab. Orofer XT 0-1-0
Tab. Labetalol 100 mg TDS
Tab. Ecosprin 150 mg HS`, ["?Orofer XT||1", "labetalol|100 mg|3", "aspirin|150 mg|1"]],
["IN", `Medicines to be taken:
सुबह - Tab Amlodipine 5 mg 1
रात - Tab Atorvastatin 10 mg 1`, ["amlodipine|5 mg|", "atorvastatin|10 mg|"]],
["IN", `Tab Warf 3 mg OD at 6 pm
Tab Lanoxin 0.25 mg OD 5 days a week
Tab Dytor 10 mg 1-0-0
Avoid Brufen and Voveran`, ["warfarin|3 mg|1", "digoxin|0.25 mg|", "torsemide|10 mg|1", "ibuprofen||stop", "diclofenac||stop"]],
["IN", `OPD slip  Date 3-12-26
c/o fever x 3 days, body ache
Rx Tab PCM 500 mg QID x 3 days
   Tab Cetirizine 10 mg HS x 5 days
   ORS as needed
Review SOS`, ["acetaminophen|500 mg|4", "cetirizine|10 mg|1"]],
["IN", `Tab Methotrexate 7.5 mg once a week (Sunday)
Tab Folic acid 5 mg once a week (Tuesday)
Tab HCQ 200 mg BD
Tab Naproxen 250 mg SOS`, ["methotrexate|7.5 mg|0.143", "folic acid|5 mg|0.143", "hydroxychloroquine|200 mg|2", "naproxen|250 mg|prn"]],
["IN", `Cap Pregabalin 75 mg HS
Tab Nexito 10 mg OD morning
Tab Clonazepam 0.25 mg HS x 2 weeks, then taper`, ["pregabalin|75 mg|1", "escitalopram|10 mg|1", "clonazepam|0.25 mg|1"]],
["IN", `Tab Akurit-4 3 tabs OD empty stomach
Tab Benadon 40 mg OD
Tab Livogen 0-1-0`, ["?Akurit-4||1", "?Benadon|40 mg|1", "?Livogen||1"]],
["IN", `1. Tab Cardace 5 mg changed to 2.5 mg OD
2. Tab Clopitab A 75 0-1-0
3. Tab Rozavel 20 mg HS
4. Tab Nikoran 5 mg BD
Next visit 15/01/2027`, ["ramipril|2.5 mg|1", "aspirin+clopidogrel|75|1", "rosuvastatin|20 mg|1", "nicorandil|5 mg|2"]],
["IN", `Moxiflox eye drops 1 drop RE 4 times a day x 7 days
Tab Diamox 250 mg BD x 3 days
Tab Ultracet 1 BD x 3 days`, ["moxifloxacin||4", "acetazolamide|250 mg|2", "acetaminophen+tramadol||2"]],
["IN", `Tab. Udiliv 300mg 1-0-1, Tab. Rifagut 550mg 1-0-1, Syp. Duphalac 30 ml HS, Tab. Lasilactone 50 1-0-0`, ["ursodiol|300 mg|2", "rifaximin|550 mg|2", "lactulose||1", "furosemide+spironolactone|50|1"]],
];
