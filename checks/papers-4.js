// The fourth set. First try: 22 right, 19 asked, 3 wrong, 5 missed.
export const PAPERS = [
["US", `Cleveland Heights Family Medicine
Medication Reconciliation 02/09/2027
Active:
 - candesartan 16 mg oral tablet: 1 tab(s) orally once a day
 - pravastatin 40 mg oral tablet: 1 tab(s) orally once a day (at bedtime)
 - meloxicam 15 mg oral tablet: 1 tab(s) orally once a day PRN joint pain
Discontinued:
 - simvastatin 40 mg oral tablet`, ["candesartan|16 mg|1", "pravastatin|40 mg|1", "meloxicam|15 mg|prn", "simvastatin|40 mg|stop"]],
["US", `Rx: cefuroxime 250 mg, sig: 1 po bid, #14
Rx: benzonatate 100 mg, sig: 1 po tid prn cough, #30`, ["cefuroxime|250 mg|2", "benzonatate|100 mg|prn"]],
["US", `We increased your bumetanide from 1 mg once daily to 1 mg twice daily. Your sacubitril-valsartan 49/51 mg twice daily stays the same. Please quit taking your potassium pills.`, ["bumetanide|1 mg|2", "sacubitril+valsartan|49/51 mg|2", "potassium||stop"]],
["US", `dad's list
eliquis 5 mg morning and night
carvedilol 12.5 with breakfast and dinner
lasix 40 mornings, extra half if ankles swell
allopurinol 300 mg daily`, ["apixaban|5 mg|2", "carvedilol|12.5|2", "furosemide|40|", "allopurinol|300 mg|1"]],
["US", `Lithium carbonate 300 mg: one capsule in the morning and two capsules at bedtime. Quetiapine 100 mg at bedtime. Stop drinking alcohol.`, ["lithium carbonate|300 mg|", "quetiapine|100 mg|1"]],
["US", `Take the last dose of clindamycin 300 mg on Friday. Begin doxycycline 100 mg twice a day on Saturday, for 14 days.`, ["clindamycin|300 mg|", "doxycycline|100 mg|2"]],
["US", `Apply clobetasol 0.05% cream to the rash twice daily for 2 weeks. Loratadine 10 mg each day. Triamcinolone 0.1% cream on weekends only.`, ["clobetasol|0.05 %|2", "loratadine|10 mg|1", "triamcinolone|0.1 %|"]],
["US", `Before surgery: do not take Eliquis for 2 days. Do not take Jardiance for 3 days. You may take metoprolol 25 mg with a sip of water.`, ["apixaban||stop", "empagliflozin||stop", "metoprolol|25 mg|"]],
["US", `Budesonide 3 mg capsules, 3 capsules every morning x 8 weeks, 2 capsules every morning x 2 weeks, 1 capsule every morning x 2 weeks`, ["budesonide|3 mg|"]],
["US", `Imipenem was given in the hospital. At home take cefpodoxime 200 mg every 12 hours for 5 days and lactobacillus once daily.`, ["cefpodoxime|200 mg|2"]],
["IN", `Fortis Hospital - Discharge
Tab. Cardivas 3.125 mg 1-0-1 x 1 month
Tab. Lasix 40 mg 1-1/2-0 x 1 month
Tab. Dytor Plus 10 mg 1-0-0 x 5 days
Tab. Ivabrad 5 mg 1-0-1`, ["carvedilol|3.125 mg|2", "furosemide|40 mg|1.5", "?Dytor Plus|10 mg|1", "?Ivabrad|5 mg|2"]],
["IN", `Rx
1) T. Razo D  1-0-0 b/f
2) T. Okacet 10 mg HS
3) Syp. Ascoril LS 5 ml TDS
4) T. Medrol 8 mg OD x 5d`, ["?Razo||1", "cetirizine|10 mg|1", "?Ascoril||3", "methylprednisolone|8 mg|1"]],
["IN", `T. Acitrom 2 mg OD evening (INR 2-3)
T. Metoprolol 25 mg BD, hold if pulse < 55
T. Pregabalin 75 mg OD x 7 days f/b BD`, ["acenocoumarol|2 mg|1", "metoprolol|25 mg|", "pregabalin|75 mg|"]],
["IN", `Tab Metformin 500 mg SR 0-0-1 pc
Tab Gliclazide MR 60 mg 1-0-0 ac
Tab Pioglitazone 15 mg 0-1-0
RBS on 12/02/27 fasting`, ["metformin|500 mg|1", "gliclazide|60 mg|1", "pioglitazone|15 mg|1"]],
["IN", `Child 14 kg
Syp Paracetamol 250 mg/5 ml - 4 ml every 6 hrs if temp > 100 F
Syp Amoxyclav 228.5 mg/5 ml 5 ml BD x 5 days
Zinc 20 mg OD x 14 days`, ["acetaminophen|250 mg/5 ml|", "amoxicillin+clavulanate|228.5 mg/5 ml|2", "zinc|20 mg|1"]],
["IN", `Tab. Nitrofurantoin 100 mg BD x 7 days
Tab. Drotaverine 80 mg SOS
Plenty of oral fluids
R/w urine c/s on 20/02/2027`, ["nitrofurantoin|100 mg|2", "drotaverine|80 mg|prn"]],
["IN", `Mornings: Tab Losar 50, Tab Glycomet 500
Nights: Tab Atorlip 10`, ["losartan|50|", "metformin|500|", "atorvastatin|10|"]],
["IN", `Tab. Sodium valproate 500 mg BD
Tab. Lamotrigine 25 mg OD x 2 wks, 25 mg BD x 2 wks, 50 mg BD to continue`, ["valproate|500 mg|2", "lamotrigine||"]],
];
