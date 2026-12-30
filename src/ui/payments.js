import { $, countryName, el, money } from "./dom.js";
import { store } from "./store.js";
import { say, sayError } from "./words.js";

/** The state of a payment, in English words and as a style. */
export function statusOf(p) {
  if (p.status === "refunded") return ["Refunded", "off"];
  if (p.status === "waiting") return ["Processing", "wait"];
  return ["Paid", "done"];
}

const canRefund = p => p.status === "waiting" && p.round === null && p.payout === p.pooled;

function refund(id) {
  try {
    store.update(app => app.refund(id));
    $("payments-status").textContent = say("{id} was refunded in full.", { id });
  } catch (error) {
    $("payments-status").textContent = sayError(error);
  }
}

export function drawPayments(openReceipt) {
  $("payments-status").textContent = "";
  $("payments").replaceChildren(...store.app.payments.toReversed().map(p => {
    const [words, kind] = statusOf(p);
    const route = say("{from} to {to}", { from: countryName(p.from), to: countryName(p.to) });
    return el("li", { class: "payment" },
      el("div", {}, el("strong", {}, p.recipientName || say("No recipient name")), el("span", {}, `${p.id} · ${route}`)),
      el("div", {}, el("strong", {}, money(p.receiveMinor, p.to)), el("span", {}, say("from {amount}", { amount: money(p.sendMinor, p.from) }))),
      el("div", {}, el("span", { class: `chip ${kind}` }, say(words))),
      el("div", { class: "actions" },
        canRefund(p) && el("button", { type: "button", class: "secondary", "aria-label": `${say("Refund")} ${p.id}`, onclick: () => refund(p.id) }, say("Refund")),
        el("button", { type: "button", class: "secondary", "aria-label": `${say("Receipt")} ${p.id}`, onclick: () => openReceipt(p.id) }, say("Receipt"))));
  }));
}
