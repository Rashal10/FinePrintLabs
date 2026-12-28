// The third set, written after "say so when a line has more in it than we can read" and before running it.
export const PAPERS = [
["US", `Kaiser Permanente   Your medicine list   Jan 4, 2027
Metoprolol Tartrate 50 mg Tab   Take 0.5 tablet by mouth 2 times daily
Tamsulosin 0.4 mg Cap   Take 1 capsule by mouth every evening
Finasteride 5 mg Tab   Take 1 tablet by mouth every day`, ["metoprolol|50 mg|2", "tamsulosin|0.4 mg|1", "finasteride|5 mg|1"]],
["US", `Start: Lexapro 5 mg each morning for one week, thereafter 10 mg each morning.
Continue: Lipitor 20 mg at bedtime.`, ["escitalopram||", "atorvastatin|20 mg|1"]],
["US", `Resume home meds except lisinopril. New: hydralazine 25 mg TID.`, ["lisinopril||", "hydralazine|25 mg|3"]],
["US", `Clonidine 0.1 mg three times daily, skip a dose when systolic is under 110
Nifedipine ER 60 mg once daily`, ["clonidine|0.1 mg|", "nifedipine|60 mg|1"]],
["US", `Fentanyl patch 25 mcg/hr, change every 72 hours. Oxybutynin 5 mg 2x daily. Miralax 17 g in water daily.`, ["fentanyl|25 mcg/hr|0.333", "oxybutynin|5 mg|2", "polyethylene glycol 3350|17 g|1"]],
["US", `Humalog per sliding scale with meals; Basaglar 30 units every night; Trulicity 1.5 mg weekly`, ["insulin lispro||", "insulin glargine||1", "dulaglutide|1.5 mg|0.143"]],
["US", `Bactrim DS one tablet Monday, Wednesday, Friday. Valganciclovir 450 mg every other day. Prednisone 7.5 mg daily.`, ["sulfamethoxazole+trimethoprim||0.429", "valganciclovir|450 mg|0.5", "prednisone|7.5 mg|1"]],
["US", `She says she stopped taking Celebrex last month. Still on Synthroid 112 mcg qAM and Zetia 10 mg qPM.`, ["celecoxib||stop", "levothyroxine|112 mcg|1", "ezetimibe|10 mg|1"]],
["US", `Carbidopa-levodopa 25-100 mg: 1.5 tablets at 7 am, 11 am, 3 pm and 7 pm
Ropinirole 1 mg 3 times a day`, ["carbidopa+levodopa|25-100 mg|4", "ropinirole|1 mg|3"]],
["US", `Amoxicillin 400 mg/5 mL suspension: give 7.5 mL by mouth twice a day for 10 days. Children's Motrin 100 mg/5 mL: 7.5 mL every 6 hours if fever.`, ["amoxicillin|400 mg/5 ml|2", "ibuprofen|100 mg/5 ml|prn"]],
["IN", `Dr. K. Iyer
Rx
Tab Cilacar 10 mg  OD (M)
Tab Met XL 25  OD (N)
Tab Rosuvas 10 HS
BP check weekly`, ["cilnidipine|10 mg|1", "metoprolol|25|1", "rosuvastatin|10|1"]],
["IN", `Tab. Pantocid 40 mg OD AC
Tab. Emeset 4 mg SOS
Tab. Oflox-OZ BD x 5 days
ORS sips`, ["pantoprazole|40 mg|1", "ondansetron|4 mg|prn", "?Oflox||2"]],
["IN", `Tab Amlodipine 5 mg 1-0-0
Tab Amlodipine 2.5 mg 0-0-1
Tab Telmisartan 40 mg 1-0-0`, ["amlodipine|5 mg|1", "amlodipine|2.5 mg|1", "telmisartan|40 mg|1"]],
["IN", `Inj. Huminsulin 30/70 : 16-0-10 units s/c 30 min before food
Tab. Metformin 850 mg 1-0-1`, ["?Huminsulin||", "metformin|850 mg|2"]],
["IN", `Tab Glimepiride 1 mg ½ tab before breakfast
Tab Vildagliptin 50 mg BD
Tab Metformin SR 1000 mg after dinner`, ["glimepiride|1 mg|1", "vildagliptin|50 mg|2", "metformin|1000 mg|1"]],
["IN", `Stopped: Tab Diclofenac, Tab Ranitidine
Now: Tab Aceclofenac 100 mg BD x 5 days, Cap Esomeprazole 40 mg OD`, ["diclofenac||stop", "ranitidine||stop", "aceclofenac|100 mg|2", "esomeprazole|40 mg|1"]],
["IN", `Papa ki dawai
Subah: Telmisartan 40, Aspirin 75
Raat: Atorvastatin 20, Clopidogrel 75`, ["telmisartan|40|", "aspirin|75|", "atorvastatin|20|", "clopidogrel|75|"]],
["IN", `Tab Phenytoin 100 mg 1-1-1 (Mon to Sat), 1-1-2 (Sun)
Tab Folic acid 5 mg OD`, ["phenytoin|100 mg|", "folic acid|5 mg|1"]],
["IN", `Salbutamol nebulisation 2.5 mg 6 hourly x 2 days, thereafter 8 hourly x 3 days
Budesonide nebulisation 0.5 mg BD`, ["albuterol|2.5 mg|", "budesonide|0.5 mg|2"]],
["IN", `Tab Allopurinol 100 mg OD x 1 month, to be increased by physician
Tab Colchicine 0.5 mg BD`, ["allopurinol|100 mg|1", "colchicine|0.5 mg|2"]],
];
