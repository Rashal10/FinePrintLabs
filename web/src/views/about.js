import { fullDay, h } from "../dom.js";
import { names } from "../names.js";

const link = (href, text) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
export default async function () {
  const date = await names().then(
      (n) => n.date,
      () => null,
    ),
    part = (title, ...p) =>
      h(
        "section",
        { class: "plain" },
        h("h2", {}, title),
        p.filter(Boolean).map((x) => h("p", {}, x)),
      );
  return {
    title: "About",
    node: h(
      "div",
      { class: "page narrow" },
      h(
        "div",
        { class: "page-head" },
        h("h1", {}, "About TLDRx"),
        h("p", {}, "A free helper for keeping medicines straight at home."),
      ),
      part(
        "What it can't do",
        "It doesn't know your body, so it never tells you to start, stop or change a medicine. It can misread a paper, and the clash check only knows what's in the leaflets it carries. When something doesn't look right, your doctor or pharmacist decides.",
      ),
      part(
        "Where the information comes from",
        [
          "Leaflets and warnings: official US labels from ",
          link("https://open.fda.gov/", "openFDA"),
          " and ",
          link("https://dailymed.nlm.nih.gov/", "DailyMed"),
          ". Medicines sold in India can have different official wording.",
        ],
        [
          "US names: ",
          link("https://www.nlm.nih.gov/research/umls/rxnorm/", "RxNorm"),
          ". This product uses publicly available data from the U.S. National Library of Medicine (NLM), National Institutes of Health, Department of Health and Human Services; NLM is not responsible for the product and does not endorse or recommend this or any other product.",
        ],
        "Indian brands: lists published by the makers and by the government's ESIC. A brand we couldn't confirm isn't in the list, and you can type its ingredients from the pack.",
        [
          "Most serious pairs: ",
          link("https://pmc.ncbi.nlm.nih.gov/articles/PMC3422823", "a list agreed by a US expert panel"),
          ".",
        ],
        date && `Collected on ${fullDay(date)}.`,
      ),
      part(
        "Privacy",
        "Your medicines, photos and notes never leave this device. The site has no account, no cookies and no tracking. The hosting company sees that a page was opened, as it does for every website.",
      ),
      part("The code", [
        "TLDRx is open source. ",
        link("https://github.com/Rashal10/FinePrintLabs/tree/tldrx", "Read the code on GitHub"),
        " or ",
        link("https://github.com/Rashal10/FinePrintLabs/issues", "report a problem"),
        ".",
      ]),
    ),
  };
}
