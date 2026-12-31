// Paying a supplier in three steps: how much, who, then pay.
import { customer } from "../core.js";
import { format, fromUsd, parseAmount } from "../money.js";
import { countries } from "../sample-data.js";
import { $, amountIn, codeOf, countryName, currencyName, duration, el, money, percent, symbolOf } from "./dom.js";
import { countryHere } from "./language.js";
import { store } from "./store.js";
import { say, sayError } from "./words.js";

// Invented suppliers, and a typical order size for each country.
const examples = {
  NG: ["Lagos Sesame Co", "4,000,000"], GH: ["Accra Cocoa Works", "35,000"], KE: ["Nairobi Tea Exporters", "350,000"],
  HK: ["Kowloon Parts Ltd", "20,000"], CN: ["Yiwu Lighting Co", "20,000"], IN: ["Surat Textile House", "250,000"],
  PK: ["Sialkot Sports Goods", "800,000"], VN: ["Saigon Coffee Traders", "70,000,000"],
};
const africa = code => countries[code].region === "africa";
let typed = "receive"; // the box the merchant filled in; the other one is worked out
let preview = null;
let held = null;
let step = 1;

/**
 * Draws the payment as light: warm on the African side, blue on the Asian side.
 * Matched money stays on each shore. Private money breaks into pixels as it crosses.
 */
function beam(q) {
  const thickness = amount => (amount ? Math.max(1, Math.round((percent(amount, q.gross) / 100) * 9)) : 0);
  const matched = thickness(q.matched) * 10;
  const rows = thickness(q.rest);
  const shapes = [];
  const box = (x, y, width, height, opacity = 1) =>
    shapes.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${width > 10 ? 8 : 0}" opacity="${opacity}"/>`);
  const top = matched ? 84 : 115;
  if (matched) {
    box(24, top, 200, matched);
    box(776, top, 200, matched);
  }
  const lane = matched ? top + matched + 26 : top;
  if (q.route?.id === "private") {
    for (let column = 0; column < 95; column++) {
      const fromShore = Math.min(column, 94 - column) / 47;
      for (let row = 0; row < rows; row++) {
        const noise = ((column * 73 + row * 151 + column * row * 37) % 100) / 100;
        if (noise > fromShore * 0.95 - 0.05) box(24 + column * 10, lane + row * 10, 9, 9, (1 - fromShore * 0.6).toFixed(2));
      }
    }
  } else if (q.route) box(24, lane, 952, rows * 10);

  const figure = el("figure", { class: `beam ${countries[q.from].region}` });
  // Built only from the numbers above, never from anything typed in.
  figure.innerHTML = `<svg viewBox="0 0 1000 260" preserveAspectRatio="none" aria-hidden="true" fill="#fff">${shapes.join("")}</svg>`;
  const end = (code, amount) => el("span", {}, `${countryName(code)} `, el("b", {}, amount));
  figure.append(el("figcaption", {}, end(q.from, money(q.sendMinor, q.from)), end(q.to, money(q.receiveMinor, q.to))));
  return figure;
}

/** A fee in the sender's own money. */
const costIn = (cost, code) => money(fromUsd(cost, countries[code].currency), code);

/** What the sender really pays for one unit, written the way round that gives a number above one. */
function realRate(q) {
  const scale = code => 10n ** BigInt(countries[code].currency.decimals);
  const sent = q.sendMinor * scale(q.to);
  const received = q.receiveMinor * scale(q.from);
  const [one, other, top, bottom] = sent > received ? [q.to, q.from, sent, received] : [q.from, q.to, received, sent];
  return `${symbolOf(one)}1 = ${symbolOf(other)}${format((top * 100n) / bottom)}`;
}

const pairs = rows => rows.flatMap(([name, value]) => [el("dt", {}, name), el("dd", {}, value)]);

function drawRoutes(q) {
  $("routes").replaceChildren(...q.options.filter(option => option.route).map((option, i) =>
    el("li", { class: i === 0 ? "best" : "" },
      el("span", {}, say(option.route.name), i === 0 && el("em", {}, say("Cheapest"))),
      el("span", {}, duration(option.minutes)), el("b", {}, costIn(option.cost, q.from)))));
  const { bankPerUsd, perUsd, symbol } = countries[q.from].currency;
  const dollarRate = rate => `${symbol}${format(rate / 10_000n)}`;
  $("bank-note").textContent = bankPerUsd
    ? say("If your own bank sells you dollars at about {bank}, that costs less. Our price uses the market rate, {market}.", { bank: dollarRate(bankPerUsd), market: dollarRate(perUsd) }) : "";
  $("compare").hidden = !q.route;
}

/** Prices what was typed and fills in the other box. */
export function drawSend() {
  const from = $("from").value;
  const to = $("to").value;
  $("pay-symbol").textContent = symbolOf(from);
  $("receive-symbol").textContent = symbolOf(to);
  $("in-short").textContent = say("You pay in {from}. They get {to}.", { from: currencyName(from), to: currencyName(to) });
  const other = typed === "receive" ? "amount" : "receive";
  const limit = store.app.ledger.balance(customer(from), codeOf(from));
  let problem = "";
  preview = null;
  try {
    if (typed === "receive") {
      const receiveMinor = parseAmount($("receive").value, countries[to].currency.decimals);
      preview = store.app.previewReceive({ from, to, receiveMinor });
    } else {
      preview = store.app.preview({ from, to, sendMinor: parseAmount($("amount").value, countries[from].currency.decimals) });
    }
    if (preview.sendMinor > limit) problem = say("The most you can send in this demo is {amount}.", { amount: money(limit, from) });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    problem = sayError(error);
  }
  $("quote-error").textContent = problem;
  $("next").disabled = Boolean(problem);
  $(other).value = !preview ? "" : other === "amount" ? amountIn(preview.sendMinor, from) : amountIn(preview.receiveMinor, to);
  $("included").textContent = preview && !problem
    ? say("All fees included: {amount}. Arrives in about {time}.", { amount: costIn(preview.cost, from), time: duration(preview.minutes) }) : "";
  if (preview) drawRoutes(preview);
  else $("compare").hidden = true;
  if (step < 3) $("journey").replaceChildren(...(preview ? [el("div", { class: "glass" }, beam(preview))] : []));
}

function show(next) {
  step = next;
  for (let n = 1; n <= 4; n++) $(`step-${n}`).hidden = n !== step;
  $("progress").hidden = step === 4;
  $("progress").value = step;
  $("step-text").textContent = step < 4 ? say("Step {n} of 3", { n: step }) : "";
  $(`step-${step}`).querySelector("h2").focus();
}

/** Holds a price and shows everything the merchant is agreeing to. */
function review() {
  const { from, to, sendMinor } = preview;
  held = store.update(app => app.quote({ from, to, sendMinor }));
  $("review").replaceChildren(...pairs([
    [say("Supplier"), $("recipient").value.trim()],
    [say("Supplier gets"), money(held.receiveMinor, to)],
    [say("You pay"), money(held.sendMinor, from)],
    [say("Fees included"), costIn(held.cost, from)],
    [say("Rate"), realRate(held)],
    [say("Arrives"), say("About {time}", { time: duration(held.minutes) })],
  ]));
  $("pay-title").textContent = say("Send {amount} from your bank to this account", { amount: money(held.sendMinor, from) });
}

/** If a payment is waiting for cash, settles in the background so the customer never has to. */
function sendAndFinish(app, request) {
  const { id } = app.send(request);
  const find = () => app.payments.find(p => p.id === id);
  if (find().status === "waiting") {
    try { app.settle(); } catch { /* it stays in My payments as processing, where it can be refunded */ }
  }
  return find();
}

function pay(openReceipt) {
  $("pay-error").textContent = "";
  let payment;
  try {
    payment = store.update(app => sendAndFinish(app, {
      quoteId: held.id,
      requestId: held.id, // pressing the button twice can never pay twice
      recipientName: $("recipient").value.trim(),
      invoice: $("invoice").value.trim(),
    }));
  } catch (error) {
    if (/price/.test(error.message)) {
      review();
      $("pay-error").textContent = say("The price was updated. Check it and try again.");
    } else $("pay-error").textContent = sayError(error);
    return;
  }
  const paid = payment.status === "paid";
  const country = countryName(payment.to);
  const name = payment.recipientName;
  $("done-title").textContent = paid ? say("Payment complete") : say("Payment on its way");
  $("track").replaceChildren(
    el("li", { class: "done" }, say("We received your {amount}", { amount: money(payment.sendMinor, payment.from) })),
    el("li", { class: "done" }, held.route && !held.route.viaPool ? say("Sent to {country}", { country }) : say("Moved privately to {country}", { country })),
    el("li", { class: paid ? "done" : "" }, paid ? say("{name} was paid {amount}", { name, amount: money(payment.receiveMinor, payment.to) }) : say("Waiting to pay {name}", { name })));
  $("real-time").textContent = say("This demo finishes at once. A real payment would take about {time}.", { time: duration(held.minutes) });
  $("view-receipt").onclick = () => openReceipt(payment.id);
  $("journey").replaceChildren(el("div", { class: "glass" }, beam(held)));
  show(4);
}

function fillCountries() {
  const label = code => `${countryName(code)} (${symbolOf(code).trim()})`;
  const codes = Object.keys(countries);
  const option = code => new Option(label(code), code);
  if (!$("from").options.length) {
    $("from").replaceChildren(...codes.map(option));
    $("from").value = countryHere() ?? "NG";
  }
  const before = $("to").value;
  const possible = codes.filter(code => africa(code) !== africa($("from").value));
  $("to").replaceChildren(...possible.map(option));
  $("to").value = possible.includes(before) ? before : africa($("from").value) ? "CN" : "NG";
  return $("to").value !== before;
}

const clearSupplier = () => { for (const id of ["recipient", "bank", "account", "invoice"]) $(id).value = ""; };

function useTypicalAmount() {
  if (typed === "receive") $("receive").value = examples[$("to").value][1];
}

export function startSend(openReceipt) {
  fillCountries();
  useTypicalAmount();
  $("step-text").textContent = say("Step {n} of 3", { n: 1 });
  $("from").addEventListener("change", () => {
    if (fillCountries()) { useTypicalAmount(); clearSupplier(); }
    drawSend();
  });
  $("to").addEventListener("change", () => { useTypicalAmount(); clearSupplier(); drawSend(); });
  $("receive").addEventListener("input", () => { typed = "receive"; drawSend(); });
  $("amount").addEventListener("input", () => { typed = "amount"; drawSend(); });

  $("step-1").addEventListener("submit", event => {
    event.preventDefault();
    if (preview && !$("next").disabled) show(2);
  });
  $("example").addEventListener("click", () => {
    $("recipient").value = examples[$("to").value][0];
    $("bank").value = say("Demo bank");
    $("account").value = "0000 1234 5678";
    $("invoice").value = "INV-2041";
    $("supplier-error").textContent = "";
  });
  $("step-2").addEventListener("submit", event => {
    event.preventDefault();
    const missing = ["recipient", "bank", "account"].find(id => !$(id).value.trim());
    $("supplier-error").textContent = missing ? say("Enter the supplier's name, bank and account number.") : "";
    if (missing) { $(missing).focus(); return; }
    review();
    show(3);
  });
  $("step-3").addEventListener("submit", event => { event.preventDefault(); pay(openReceipt); });
  for (const button of document.querySelectorAll(".back")) button.addEventListener("click", () => {
    $("pay-error").textContent = "";
    show(step - 1);
    drawSend();
  });
  $("again").addEventListener("click", startAgain);
}

/** Back to an empty first step. */
export function startAgain() {
  typed = "receive";
  useTypicalAmount();
  clearSupplier();
  $("pay-error").textContent = "";
  show(1);
  drawSend();
}
