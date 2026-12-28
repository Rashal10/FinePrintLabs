"""Turns the many ways a medicine is written into one ingredient name, the way RxNorm writes it."""

import html
import re

# International name -> the name used in the US. Checked by hand.
SAME = dict(
    pair.split("=")
    for pair in """
paracetamol=acetaminophen|salbutamol=albuterol|levosalbutamol=levalbuterol|frusemide=furosemide|adrenaline=epinephrine|noradrenaline=norepinephrine|glibenclamide=glyburide|lignocaine=lidocaine|pethidine=meperidine
rifampicin=rifampin|ciclosporin=cyclosporine|cyclosporin=cyclosporine|aciclovir=acyclovir|valaciclovir=valacyclovir|amoxycillin=amoxicillin|cefalexin=cephalexin|cephalexine=cephalexin|thyroxine=levothyroxine|l-thyroxine=levothyroxine|colecalciferol=cholecalciferol
vitamin d3=cholecalciferol|chlorphenamine=chlorpheniramine|chlorpheniramine=chlorpheniramine|mesalazine=mesalamine|sulphasalazine=sulfasalazine|sulphamethoxazole=sulfamethoxazole|torasemide=torsemide|benzhexol=trihexyphenidyl|dicycloverine=dicyclomine
isoprenaline=isoproterenol|valproic acid=valproate|sodium valproate=valproate|divalproex=valproate|phenobarbitone=phenobarbital|acetylsalicylic acid=aspirin|acetyl salicylic acid=aspirin|glyceryl trinitrate=nitroglycerin|clavulanic acid=clavulanate
potassium clavulanate=clavulanate|beclometasone=beclomethasone|aluminium hydroxide=aluminum hydroxide|chlortalidone=chlorthalidone|hydroclorthiazide=hydrochlorothiazide|hydrochlorthiazide=hydrochlorothiazide
levitracetam=levetiracetam|vitamin c=ascorbic acid|cyanocobalamin=vitamin b12|methylcobalamin=mecobalamin|mefenamic acid=mefenamate|pyridoxine=vitamin b6|vitamin b1=thiamine|pheniramine=pheniramine|sulphadiazine=sulfadiazine|silver sulphadiazine=silver sulfadiazine|co-trimoxazole=sulfamethoxazole + trimethoprim
cotrimoxazole=sulfamethoxazole + trimethoprim|co-amoxiclav=amoxicillin + clavulanate|hyoscine butylbromide=butylscopolamine|hyoscine=scopolamine|nicotinamide=niacinamide|guaiphenesin=guaifenesin|cpm=chlorpheniramine|ferrous sulphate=ferrous sulfate|magnesium sulphate=magnesium sulfate
isosorbide-5-mononitrate=isosorbide mononitrate|isosorbide 5 mononitrate=isosorbide mononitrate|insulin aspart=insulin aspart, human|insulin glulisine=insulin glulisine, human|insulin regular=insulin, regular, human|human insulin=insulin, regular, human|clobetasol=clobetasol|metoprolol xl=metoprolol|ezetimib=ezetimibe|telmisatran=telmisartan|telmisartran=telmisartan|dothiepin=dosulepin|sulphacetamide=sulfacetamide|gtn=nitroglycerin|ursodeoxycholic acid=ursodiol|udca=ursodiol|asa=aspirin|pcm=acetaminophen|hcq=hydroxychloroquine|hctz=hydrochlorothiazide|senna=sennosides|ntg=nitroglycerin
""".replace("\n", "|")
    .strip("|")
    .split("|")
)

SALT = re.compile(
    r"\b(?:hydrochloride|hydrobromide|hydrochlorid|hydochloride|hcl|hci|hbr|sodium|potassium|calcium|maleate|besylate|besilate|mesylate|mesilate|tartrate|bitartrate|succinate|fumarate|bifumarate|phosphate|sulphate|sulfate|acetate|citrate|nitrate|monohydrate|dihydrate|trihydrate"
    r"|anhydrous|hemihydrate|salt|salts|magnesium|propionate|dipropionate|furoate|valerate|xinafoate|medoxomil|axetil|proxetil|pivoxil|propanediol|disoproxil|alafenamide|oxalate|tosylate|gluconate|lactate|dimeglumine|trometamol|tromethamine|bromide|chloride|hyclate|carbonate|bisulfate|bisulphate|cilexetil|dihydrochloride|disodium|dipotassium|dimesylate|benzoate|pamoate|acetonide|decanoate|olamine|polistirex|palmitate|ethylsuccinate|hippurate|mandelate|edisylate|etexilate|macrocrystals|micronised|micronized)\b",
    re.I,
)
NOISE = re.compile(
    r"\([^)]*\)|\b(?:i\.?p\.?|b\.?p\.?|u\.?s\.?p\.?|ph\.? ?eur\.?|jpc|nf|eqvt?\.?|equivalent|to|as|elemental|sustained|extended|delayed|prolonged|release|modified|form|sr|er|xr|dr|pr|od|enteric|coated|granules|pellets|dispersible|powder|solution|suspension|tablets?|capsules?|injection)\b|\d[\d.,]*\s*(?:mg|mcg|µg|gm|g|ml|iu|miu|y|%|units?|w/w|w/v|k)?\b",
    re.I,
)


class Names:
    def __init__(self, ingredients: list[str]):
        self.known = {
            n.lower(): n.lower() for n in ingredients + ["isosorbide mononitrate"]
        }  # RxNorm files it under isosorbide

    def one(self, text: str) -> tuple[str, bool]:
        """One ingredient -> (name, is it in RxNorm)."""
        s = re.sub(r"\s+", " ", NOISE.sub(" ", html.unescape(text).lower().replace("*", ""))).strip(
            " .,-+/&;:"
        )
        for attempt in (s, re.sub(r"\s+", " ", SALT.sub(" ", s)).strip(" .,-")):
            if attempt in SAME:
                return SAME[attempt], True
            if attempt in self.known:
                return attempt, True
        words = s.split()
        for n in range(len(words), 0, -1):  # "metoprolol succinate" -> "metoprolol"
            head = " ".join(words[:n])
            if head in SAME or head in self.known:
                rest = SALT.sub(" ", " ".join(words[n:])).strip(" .,-")
                if not rest:
                    return SAME.get(head, head), True
        return re.sub(r"\s+", " ", SALT.sub(" ", s)).strip(" .,-"), False

    def split(self, text: str) -> list[tuple[str, bool]]:
        out = []
        for part in re.split(
            r"\s*(?:\+|/|&|;|\band\b|,(?!\s*(?:regular|human)))\s*",
            re.sub(r"\([^)]*\)", " ", text),
            flags=re.I,
        ):
            name, ok = self.one(part)
            for piece in name.split(" + "):
                if piece and (piece, ok) not in out:
                    out.append((piece, ok))
        return out
