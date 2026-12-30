import { fromUsd } from "../money.js";
import { createIssuer, issueReceipt, shareReceipt, verifyReceipt } from "../receipts.js";
import { $, el, money } from "./dom.js";
import { statusOf } from "./payments.js";
import { countries } from "../sample-data.js";
import { store } from "./store.js";
import { say } from "./words.js";

// A shared copy must always say what state the payment is in and that it is a simulation.
const always = new Set(["Payment", "Status", "Note"]);
const shown = new Set([...always, "Date", "Recipient gets"]);
const issuer = createIssuer();
let receipt = null;
let request = 0;

// Signed in English so anyone can check a receipt. Only the display is translated.
const fieldsOf = p => ({
  Payment: p.id,
  Status: statusOf(p)[0],
  Date: new Date(p.createdAt).toISOString().slice(0, 10),
  Recipient: p.recipientName || "Not given",
  Invoice: p.invoice || "Not given",
  Sent: money(p.sendMinor, p.from),
  "Recipient gets": money(p.receiveMinor, p.to),
  "Total cost": money(fromUsd(p.cost, countries[p.from].currency), p.from),
  Route: p.routeName ?? "Private transfer",
  Note: "Simulated payment. No real money moved.",
});

function drawPaper() {
  $("paper").replaceChildren(
    el("header", {}, el("strong", {}, "Pairway"), el("span", {}, say("Payment receipt"))),
    el("dl", {}, ...Object.entries(receipt.revealed).flatMap(([name, { value }]) => [
      el("dt", {}, say(name)),
      shown.has(name) ? el("dd", {}, say(value)) : el("dd", {}, el("i", { class: "redacted" }), el("span", { class: "sr" }, say("Hidden"))),
    ])));
}

export async function drawReceipt() {
  const mine = ++request;
  const { payments } = store.app;
  const selected = $("receipt-payment").value;
  $("receipt-payment").replaceChildren(...payments.toReversed().map(p => new Option(`${p.id}, ${p.recipientName || say("No recipient name")}`, p.id)));
  if (payments.some(p => p.id === selected)) $("receipt-payment").value = selected;
  $("copy-status").textContent = "";
  const payment = payments.find(p => p.id === $("receipt-payment").value);
  $("copy").disabled = true;
  const next = await issueReceipt(fieldsOf(payment), await issuer);
  if (mine !== request) return; // a newer choice replaced this one
  receipt = next;
  $("copy").disabled = false;
  $("fields").replaceChildren(el("legend", {}, say("What can they see?")), ...Object.keys(receipt.revealed).filter(name => !always.has(name)).map(name =>
    el("label", { class: "toggle" }, el("span", {}, say(name)),
      el("input", { type: "checkbox", role: "switch", value: name, checked: shown.has(name), onchange: event => {
        shown[event.target.checked ? "add" : "delete"](name);
        $("copy-status").textContent = "";
        drawPaper();
      } }))));
  drawPaper();
}

export function selectReceipt(id) {
  $("receipt-payment").value = id;
  return drawReceipt();
}

async function copy() {
  const names = Object.keys(receipt.revealed).filter(name => shown.has(name));
  const text = JSON.stringify(shareReceipt(receipt, names), null, 2);
  try {
    await navigator.clipboard.writeText(text);
    $("copy-status").textContent = say("Copied. Hidden details are not included.");
  } catch {
    $("check-input").value = text;
    $("copy-status").textContent = say("Your browser blocked copying, so the receipt is in the box below.");
  }
}

async function check() {
  let result = { valid: false };
  try {
    result = await verifyReceipt(JSON.parse($("check-input").value), (await issuer).publicKey);
  } catch { /* not JSON: stays invalid */ }
  $("check-result").replaceChildren(...(result.valid ? [
    el("p", { class: "good" }, say("Valid. These details have not been changed.")),
    el("dl", {}, ...Object.entries(result.values).flatMap(([name, value]) => [el("dt", {}, say(name)), el("dd", {}, say(value))])),
    el("p", { class: "small" }, result.hidden.length ? say("Hidden: {list}", { list: result.hidden.map(name => say(name)).join(", ") }) : say("Nothing is hidden.")),
  ] : [el("p", { class: "error" }, say("Not valid. It was changed, or it was signed before this page was reloaded."))]));
}

export function startReceipts() {
  $("receipt-payment").addEventListener("change", drawReceipt);
  $("copy").addEventListener("click", copy);
  $("check").addEventListener("click", check);
}
