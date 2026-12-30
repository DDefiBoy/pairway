// The one screen that shows the machinery. It gives totals only, never a partner's balance.
import { summarise } from "../engine.js";
import { formatUsd } from "../money.js";
import { countries } from "../sample-data.js";
import { $, countryName, el, percent } from "./dom.js";
import { store } from "./store.js";
import { say, sayError } from "./words.js";

const ESTIMATES = 3;

export function drawNetwork() {
  const { app } = store;
  const { total, avoided, crossing, transfers } = summarise(app.openPayments(), countries);
  const share = percent(avoided, total);
  $("summary").replaceChildren(
    el("div", { class: "split" },
      el("div", { class: "split-text" },
        el("div", {}, el("span", {}, say("Never has to move")), el("strong", {}, formatUsd(avoided))),
        el("div", {}, el("span", {}, say("Left to settle")), el("strong", {}, formatUsd(crossing)))),
      el("div", {
        class: `split-bar${total ? "" : " idle"}`, role: "img",
        "aria-label": total ? say("{share}% of pooled payments cancelled out", { share: Math.round(share) }) : say("No payments waiting"),
      }, el("i", { style: `width:${share}%` })),
      el("p", { class: "small" }, total
        ? say("{amount} in payments waiting for partners to settle", { amount: formatUsd(total) })
        : say("No payments are waiting. Send one to see matching."))));

  $("settle").disabled = app.openPayments().length === 0;
  $("price").disabled = transfers.length === 0;
  $("settle-status").textContent = "";
  $("price-status").textContent = "";
  $("prices").replaceChildren();

  const log = app.state.publicLog;
  const publicLine = ({ type, amount, wallet }) => {
    const values = { amount: formatUsd(amount), country: countryName(wallet.split(":")[1]) };
    return type === "deposit"
      ? say("Public deposit: {amount}, {country} partner", values)
      : say("Public withdrawal: {amount}, {country} partner", values);
  };
  $("public").replaceChildren(...(log.length ? log.toReversed().map(entry => entry.type === "transfer"
    ? el("li", {}, el("strong", {}, say("Private transfer")), el("div", { class: "hidden-fields" },
      ...[say("From"), say("To"), say("Amount")].map(name => el("span", {}, name, el("i", { class: "redacted" }), el("span", { class: "sr" }, say("hidden"))))))
    : el("li", {}, publicLine(entry)))
    : [el("li", { class: "empty" }, say("Nothing yet. Settle to see what becomes public."))]));
}

function settleNow() {
  try {
    const { transfers, paidOut } = store.update(app => app.settle());
    const n = transfers.length;
    $("settle-status").textContent = [
      n > 1 ? say("Settled with {n} simulated private transfers.", { n })
        : n ? say("Settled with 1 simulated private transfer.")
          : say("Settled. Everything matched, so nothing had to move."),
      paidOut.length ? say("Paid out {ids}.", { ids: paidOut.join(", ") }) : "",
    ].join(" ");
  } catch (error) {
    $("settle-status").textContent = sayError(error);
  }
}

async function getEstimate() {
  const { version } = store;
  const all = store.app.transfers();
  const transfers = all.slice(0, ESTIMATES);
  $("price").disabled = true;
  $("prices").replaceChildren();
  $("price-status").textContent = say("Asking AnomaPay...");
  try {
    const anoma = await import("../anomapay.js");
    const connection = await anoma.connect();
    const prices = await Promise.all(transfers.map(t =>
      anoma.priceSettlement(connection, anoma.createKeys(), anoma.addressOf(anoma.createKeys()), t.amount)));
    if (version !== store.version) return;
    $("price-status").textContent = [
      say("Live from AnomaPay on BNB Chain. Nothing was sent."),
      all.length > ESTIMATES ? say("Showing the first {n}.", { n: ESTIMATES }) : "",
    ].join(" ");
    $("prices").replaceChildren(...transfers.map((t, i) => el("li", { class: "estimate" },
      el("strong", {}, say("{amount} in USDT", { amount: formatUsd(t.amount) })),
      el("span", {}, say("Deposit: {fee} fee, about {n} seconds", { fee: formatUsd(prices[i].depositFee), n: prices[i].depositSeconds })),
      el("span", {}, say("Private transfer: about {n} seconds", { n: prices[i].transferSeconds })))));
  } catch (error) {
    if (version === store.version) $("price-status").textContent = say("Could not get an estimate. {error}", { error: sayError(error) });
  } finally {
    $("price").disabled = store.app.transfers().length === 0;
  }
}

export function startNetwork() {
  $("settle").addEventListener("click", settleNow);
  $("price").addEventListener("click", getEstimate);
}
