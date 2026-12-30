import { customer } from "../core.js";
import { format, fromUsd, parseAmount } from "../money.js";
import { hubOf } from "../engine.js";
import { countries } from "../sample-data.js";
import { $, amountIn, codeOf, countryName, duration, el, money, percent } from "./dom.js";
import { store } from "./store.js";
import { say, sayError } from "./words.js";

const sampleRecipients = { NG: "Lagos Sesame Co", GH: "Accra Cocoa Works", KE: "Nairobi Tea Exporters", HK: "Kowloon Parts Ltd",
  CN: "Yiwu Lighting Co", IN: "Surat Textile House", PK: "Sialkot Sports Goods", VN: "Saigon Coffee Traders" };
let preview = null;

function fillDestinations(wanted = $("to").value) {
  const region = countries[$("from").value].region;
  const codes = Object.keys(countries).filter(code => countries[code].region !== region);
  $("to").replaceChildren(...codes.map(code => new Option(countryName(code), code)));
  if (codes.includes(wanted)) $("to").value = wanted;
}

function suggestRecipient() {
  const current = $("recipient").value;
  if (!current || Object.values(sampleRecipients).includes(current)) $("recipient").value = sampleRecipients[$("to").value];
}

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
  figure.append(el("figcaption", {}, el("span", {}, countryName(q.from)), el("span", {}, countryName(q.to))));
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
  return `${codeOf(one)} 1 = ${codeOf(other)} ${format((top * 100n) / bottom)}`;
}

/** The payment in three steps, as the customer sees it. */
function steps(q) {
  const quiet = !q.route || q.route.viaPool;
  const amount = money(q.receiveMinor, q.to);
  return el("ol", { class: "steps plain card" }, ...[
    [say("You pay in {currency}", { currency: codeOf(q.from) }), say("Our partner in {country} receives it.", { country: countryName(hubOf(countries, q.from)) })],
    quiet
      ? [say("We move it quietly"), say("Crypto works in the background. You never have to touch it.")]
      : [say("We take the cheapest route"), say("This time it is: {route}.", { route: say(q.route.name) })],
    [say("They get {currency}", { currency: codeOf(q.to) }), say("{amount} arrives in their local money.", { amount })],
  ].map(([title, text]) => el("li", {}, el("strong", {}, title), el("p", {}, text))));
}

function drawJourney(q) {
  const pill = (value, label, id = "") => el("div", { class: "pill" }, el("div", {}, el("strong", { id }, value), el("span", {}, label)));
  $("journey").replaceChildren(...[
    el("div", { class: "glass" }, beam(q)),
    el("div", { class: "facts" },
      pill(costIn(q.cost, q.from), say("total cost"), "total-cost"),
      pill(duration(q.minutes), say("to arrive")),
      pill(realRate(q), say("rate after all fees"))),
    steps(q),
    q.route && el("div", { class: "routes card" },
      el("h3", {}, say("Routes compared")),
      el("ol", { class: "plain" }, ...q.options.map((option, i) =>
        el("li", { class: i === 0 ? "best" : "" },
          el("span", {}, say(option.route.name), i === 0 && el("em", {}, say("Cheapest"))),
          el("span", {}, duration(option.minutes)), el("b", {}, costIn(option.cost, q.from)))))),
  ].filter(Boolean));
}

export function drawSend() {
  const from = $("from").value;
  const to = $("to").value;
  const balance = store.app.ledger.balance(customer(from), codeOf(from));
  $("send-code").textContent = codeOf(from);
  $("receive-code").textContent = codeOf(to);
  $("wallet").textContent = money(balance, from);
  let problem = "";
  try {
    const sendMinor = parseAmount($("amount").value, countries[from].currency.decimals);
    preview = store.app.preview({ from, to, sendMinor });
    if (sendMinor > balance) problem = say("Your balance is only {amount}.", { amount: money(balance, from) });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    preview = null;
    problem = sayError(error);
  }
  $("quote-error").textContent = problem;
  $("add").disabled = Boolean(problem);
  $("receive").textContent = preview ? amountIn(preview.receiveMinor, to) : "0.00";
  $("arrival").textContent = preview ? say("About {time}", { time: duration(preview.minutes) }) : "";
  if (preview) drawJourney(preview);
  else $("journey").replaceChildren(el("p", { class: "empty" }, say("Enter an amount to see its route and cost.")));
}

/** If a payment is waiting for cash, settles in the background so the customer never has to. */
function sendAndFinish(app, request) {
  const { id } = app.send(request);
  const find = () => app.payments.find(p => p.id === id);
  if (find().status === "waiting") {
    try { app.settle(); } catch { /* it stays in Payments as processing, where it can be refunded */ }
  }
  return find();
}

function send(event, openReceipt) {
  event.preventDefault();
  drawSend();
  if (!preview || $("add").disabled) return;
  const { from, to, sendMinor } = preview;
  try {
    const payment = store.update(app => sendAndFinish(app, {
      quoteId: app.quote({ from, to, sendMinor }).id,
      requestId: crypto.randomUUID(),
      recipientName: $("recipient").value.trim(),
      invoice: $("invoice").value.trim(),
    }));
    const name = payment.recipientName || countryName(to);
    const paid = payment.status === "paid";
    $("sent").replaceChildren(
      el("div", {}, el("strong", {}, paid ? say("{name} received {amount}", { name, amount: money(payment.receiveMinor, to) }) : say("{id} is on its way", payment)),
        el("p", {}, paid ? say("{id} is complete in the simulation.", payment) : say("We will finish it as soon as the money is ready."))),
      el("button", { type: "button", class: "secondary", onclick: () => openReceipt(payment.id) }, say("View receipt")));
  } catch (error) {
    $("quote-error").textContent = sayError(error);
  }
}

export function startSend(openReceipt) {
  $("from").replaceChildren(...Object.keys(countries).map(code => new Option(countryName(code), code)));
  fillDestinations();
  suggestRecipient();
  const redraw = () => { suggestRecipient(); drawSend(); };
  $("from").addEventListener("change", () => { fillDestinations(); redraw(); });
  $("to").addEventListener("change", redraw);
  $("amount").addEventListener("input", drawSend);
  $("amount").addEventListener("blur", () => {
    if (preview) $("amount").value = amountIn(preview.sendMinor, $("from").value).replace(/\.00$/, "");
  });
  $("swap").addEventListener("click", () => {
    const [from, to, receive] = [$("from").value, $("to").value, preview?.receiveMinor];
    $("from").value = to;
    fillDestinations(from);
    if (receive) $("amount").value = amountIn(receive, to);
    redraw();
  });
  $("quote-form").addEventListener("submit", event => send(event, openReceipt));
}
