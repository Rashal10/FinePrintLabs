// Ready letters, filled in from the document. Fixed wording: nothing is made up, and gaps stay visible in [brackets].
import { $, h, copyButton, show, today } from "./dom.js";

const QUESTIONS = {
  "Renews by itself": "Can I turn off the automatic renewal now? If not, will you remind me before it renews?",
  "Cancelling has a deadline": "What is the last date I can cancel, and how do I send the notice?",
  "It can be ended early": "Who can end this agreement early, and how much warning do I get?",
  "Money you will not get back": "In which cases would you refund this money?",
  "Fee or penalty": "When exactly is this fee charged, and is there a limit?",
  "They can change the terms": "Will you tell me in writing before you change anything, and can I leave for free if I don't agree?",
  "Limits on going to court": "Can I opt out of this and keep my right to go to court?",
  "You give up a right": "Which right am I giving up here, and can this line be removed?",
  "They limit what they owe you": "What would you pay for if something goes wrong because of you?",
  "You may have to cover their losses": "Which losses would I have to pay for, and is there a maximum?",
  "Payments taken by themselves": "How do I stop the automatic payments, and how long does it take?",
  "Your information may be shared": "Who gets my information, and how do I say no?",
  "The number and the word disagree": "Which of these two is right?",
};

const clip = (text, most = 300) => { const flat = text.replace(/\s+/g, " ").trim(); return flat.length > most ? flat.slice(0, most - 1).trimEnd() + "…" : flat; };

export function replies({ card, traps, costs, sender }, text) {
  const has = (title) => traps.find((t) => t.title === title), mine = card.deadlines.filter((d) => d.who !== "them");
  const about = (topic) => mine.find((d) => d.topic === topic), to = sender ?? "[Their name]", list = [];
  const letter = (subject, ...parts) => ({ subject, body: [show(today(), { dateStyle: "long" }), `To: ${to}\nSubject: ${subject}`, "Hello,", ...parts, "Thank you,\n[Your name]\n[Your address or account number]"].join("\n\n") });
  const add = (title, why, make) => list.push({ title, why, ...make });

  const pay = about("pay"), due = costs.find((c) => /amount due|balance/i.test(c.label));
  if (pay || due) {
    add("Ask for more time to pay", "Offers to pay in parts", letter("Request for more time to pay",
      `I received your letter${due ? ` about ${due.text}` : ""}. I can't pay the full amount on time.`, `Your letter says: “${clip((pay ?? due).quote.text)}”`,
      "I would like to pay [amount] every [week or month], starting on [date].", "Please send me:\n- a list of what the total is made up of\n- your written answer to this plan\n- confirmation that no more fees are added while I keep to it"));
  }
  const dispute = about("dispute");
  if (dispute) add("Say you disagree", "Asks for a review in writing", letter("Request for a review", "I disagree with your decision and ask you to review it.", `Your letter says: “${clip(dispute.quote.text)}”`, "I disagree because [your reason].", "I have enclosed [copies of your papers]. Please confirm that you received this letter and tell me when I will get an answer."));
  const renews = has("Renews by itself"), leave = about("leave") ?? has("Cancelling has a deadline");
  if (renews || leave) {
    add("Cancel or stop the renewal", "Gives them written notice", letter("Notice that I am ending my agreement", "I am ending my agreement with you. Please do not renew it.", `The agreement says: “${clip((leave ?? renews).quote.text)}”`,
      "This letter is my written notice. Please confirm in writing:\n- the date the agreement ends\n- the last payment you will take\n- that it will not renew"));
  }
  const court = has("Limits on going to court");
  if (court && /opt(?:ing)?[\s-]out/i.test(text)) add("Opt out of arbitration", "Keeps your right to go to court", letter("Opting out of arbitration", "I opt out of the arbitration clause in my agreement with you.", `The agreement says: “${clip(court.quote.text)}”`, "Please confirm in writing that you received this and that the clause does not apply to me."));
  const shared = has("Your information may be shared");
  if (shared) add("Keep my information private", "Says no to sharing", letter("Do not share my information", "Please do not share, sell or pass on my personal information.", `Your terms say: “${clip(shared.quote.text)}”`, "Please confirm in writing that you have recorded my choice, and tell me who has already received my information."));
  const asked = [...new Map(traps.map((t) => [t.title, t])).values()].filter((t) => QUESTIONS[t.title]).slice(0, 8);
  const signed = Boolean(pay || due || dispute); // a bill or a decision, not something to sign
  if (asked.length) add(signed ? "Ask them to explain" : "Ask before you sign", plural(asked.length), letter(signed ? "Questions about your letter" : "Questions before I sign", signed ? "Please answer these questions in writing." : "Before I sign, please answer these questions in writing.", ...asked.map((t, i) => `${i + 1}. You wrote: “${clip(t.quote.text, 220)}”\n   ${QUESTIONS[t.title]}`)));
  return list;
}
const plural = (n) => (n === 1 ? "1 question about the risky part" : `${n} questions about the risky parts`);

export function openReply({ title, subject, body }) {
  const dialog = $("#reply"), left = h("p", { class: "small", role: "status" });
  const area = h("textarea", { id: "reply-text", rows: "18" });
  area.value = body;
  const gaps = () => {
    const open = [...area.value.matchAll(/\[[^\]\n]{2,50}\]/g)];
    left.textContent = open.length ? `${open.length} ${open.length === 1 ? "gap" : "gaps"} to fill in. Next: ${open[0][0]}` : "All gaps are filled in. Read it once more before you send it.";
    next.hidden = !open.length;
    return open;
  };
  const next = h("button", { type: "button", onclick: () => { const [g] = gaps(); if (g) { area.focus(); area.setSelectionRange(g.index, g.index + g[0].length); } } }, "Fill in the next gap");
  const email = h("button", { type: "button", onclick: () => { h("a", { href: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(area.value.replace(/\n/g, "\r\n"))}` }).click(); } }, "Open in my email");
  const paper = h("div", { class: "print-letter" });
  area.addEventListener("input", gaps);
  dialog.replaceChildren(h("form", { method: "dialog" }, h("h2", { id: "reply-title" }, title), h("label", { for: "reply-text" }, "Your letter"), area, left,
    h("div", { class: "row" }, next, copyButton("Copy", () => area.value), email, h("button", { type: "button", onclick: () => {
      paper.textContent = area.value;
      document.body.classList.add("letter-only");
      addEventListener("afterprint", () => document.body.classList.remove("letter-only"), { once: true }); // phones print after this returns
      print();
    } }, "Print"), h("button", { type: "submit", class: "link" }, "Close"))), paper);
  gaps();
  dialog.showModal();
  area.focus();
  area.setSelectionRange(0, 0);
  area.scrollTop = 0;
}
