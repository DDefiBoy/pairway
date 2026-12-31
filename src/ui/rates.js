// What a dollar costs outside the banks. Prices are collected every hour by GitHub.
import { countries } from "../sample-data.js";
import { dayChange } from "../market.js";
import { $, countryName, el, symbolOf } from "./dom.js";
import { say } from "./words.js";

const OFFICIAL = "https://open.er-api.com/v6/latest/USD";
const FRESH = 5 * 60_000;
const OLD = 3 * 60 * 60_000;
let loadedAt = 0;

// Inside right-to-left text, invisible marks keep the symbol in front of its number.
const together = text => (document.documentElement.dir === "rtl" ? `\u2066${text}\u2069` : text);
const amount = (n, code) => together(`${symbolOf(code)}${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const get = async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

function gap(buy, official) {
  const percent = (buy / official - 1) * 100;
  const n = Math.abs(percent).toFixed(1);
  if (Math.abs(percent) < 0.5) return say("Close to the official rate");
  return percent > 0 ? say("{n}% above the official rate", { n }) : say("{n}% below the official rate", { n });
}

function change(percent) {
  const n = Math.abs(percent).toFixed(1);
  if (n === "0.0") return say("No change since yesterday");
  return percent > 0 ? say("Up {n}% since yesterday", { n }) : say("Down {n}% since yesterday", { n });
}

/** A small line of the past week. Drawn only from numbers. */
function line(history, code) {
  const points = history.filter(p => p[code]);
  if (points.length < 12) return null;
  const prices = points.map(p => p[code]);
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  const [first, last] = [points[0].at, points.at(-1).at];
  const path = points.map(p => `${((p.at - first) / (last - first) * 300).toFixed(1)},${(52 - (high === low ? 0.5 : (p[code] - low) / (high - low)) * 44).toFixed(1)}`);
  const figure = el("figure", { class: "trend" });
  figure.innerHTML = `<svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><polyline points="${path.join(" ")}"/></svg>`;
  figure.append(el("figcaption", {}, say("Past week: {low} to {high}", { low: amount(low, code), high: amount(high, code) })));
  return figure;
}

function card(code, rate, history, official) {
  const moved = dayChange(history, code, rate);
  const when = new Date(rate.at).toLocaleString(document.documentElement.lang, { dateStyle: "medium", timeStyle: "short" });
  return el("li", { class: "card dark" },
    el("h2", {}, countryName(code)),
    el("p", {}, say("To buy $1 you pay")), el("strong", { class: "price" }, amount(rate.buy, code)),
    el("p", {}, say("If you sell $1 you get {amount}", { amount: amount(rate.sell, code) })),
    official && el("p", { class: "gap" }, gap(rate.buy, official)),
    official && el("p", {}, say("Official rate: about {amount}", { amount: amount(official, code) })),
    moved !== null && el("p", {}, change(moved)),
    line(history, code),
    el("p", { class: "source" }, say("Updated {time}, from {sources}", { time: when, sources: together(rate.sources.join(", ")) })),
    Date.now() - rate.at > OLD && el("p", { class: "error" }, say("This price may be out of date.")));
}

export async function openRates() {
  if (Date.now() - loadedAt < FRESH) return;
  $("rates-status").textContent = say("Loading…");
  $("rates-retry").hidden = true;
  // The official rate is an extra. Without it the market prices still show.
  const [market, official] = await Promise.allSettled([get("rates.json"), get(OFFICIAL)]);
  const codes = Object.keys(market.value?.rates ?? {});
  if (!codes.length) {
    $("rates-status").textContent = say("Rates could not be loaded. Check your internet and try again.");
    $("rates-retry").hidden = false;
    return;
  }
  loadedAt = Date.now();
  $("rates-status").textContent = "";
  const { rates, history } = market.value;
  $("rates-list").replaceChildren(...codes.map(code => card(code, rates[code], history, official.value?.rates?.[countries[code].currency.code])));
  // The provider requires this exact link wherever its rates are shown.
  $("rates-credit").replaceChildren(...(official.value ? [el("a", { href: "https://www.exchangerate-api.com" }, "Rates By Exchange Rate API")] : []));
}

export const startRates = () => $("rates-retry").addEventListener("click", openRates);
