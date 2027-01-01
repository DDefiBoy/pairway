// What a dollar costs outside the banks. Prices are collected about every 30 minutes by GitHub.
import { countries } from "../sample-data.js";
import { dayChange, priceList } from "../market.js";
import { $, countryName, currencyName, el, symbolOf } from "./dom.js";
import { countryHere } from "./language.js";
import { loadRates, timeOf } from "./live.js";
import { say } from "./words.js";

const OLD = 3 * 60 * 60_000;

// Inside right-to-left text, invisible marks keep the symbol in front of its number.
const together = text => (document.documentElement.dir === "rtl" ? `\u2066${text}\u2069` : text);
const amount = (n, code) => together(`${symbolOf(code)}${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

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

const others = { USD: { symbol: "$", name: "US dollars" }, EUR: { symbol: "€", name: "euros" } };
const list = ["USD", "EUR", "CN", "HK", "IN", "PK", "VN", "NG", "GH", "KE"];
const codeOf = code => countries[code]?.currency.code ?? code;
const moneyOf = code => countries[code]?.currency ?? others[code];

/** The currency's name, with its country when two currencies share a name. */
function nameOf(code) {
  const { name } = moneyOf(code);
  const shared = list.filter(other => moneyOf(other).name === name).length > 1;
  return shared ? `${say(name)} (${countryName(code)})` : say(name);
}

function row({ code, unit, buy, sell, official }, base, notes) {
  const inBase = n => (n ? amount(n, base) : "–");
  return el("tr", {},
    el("th", { scope: "row" }, el("strong", {}, together(`${moneyOf(code).symbol.trim()}${unit.toLocaleString("en")}`)), el("span", {}, nameOf(code))),
    el("td", { class: "buy" }, inBase(buy), ...notes.map(note => el("small", {}, note))),
    el("td", {}, inBase(sell)),
    el("td", { class: "official" }, inBase(official)));
}

let shown = null;
function draw() {
  const { market, official } = shown;
  const base = $("rates-base").value;
  const rate = market.rates[base];
  const rows = priceList(base, list, { rates: market.rates, official, codeOf });
  const moved = dayChange(market.history, base, rate);
  const notes = [rows[0].official && gap(rate.buy, rows[0].official), moved !== null && change(moved)].filter(Boolean);
  $("rates-list").replaceChildren(...rows.map((r, i) => row(r, base, i ? [] : notes)));
  $("rates-source").textContent = say("Updated {time}, from {sources}", { time: timeOf(rate.at), sources: together(rate.sources.join(", ")) });
  $("rates-old").hidden = Date.now() - rate.at <= OLD;
}

export async function openRates() {
  $("rates-status").textContent = say("Loading…");
  $("rates-retry").hidden = true;
  // The official rates are an extra. Without them the dollar prices still show.
  const { market, official } = await loadRates();
  const codes = Object.keys(market?.rates ?? {});
  $("rates-status").textContent = codes.length ? "" : say("Rates could not be loaded. Check your internet and try again.");
  $("rates-retry").hidden = codes.length > 0;
  $("rates-card").hidden = !codes.length;
  if (!codes.length) return;
  shown = { market, official };
  const picker = $("rates-base");
  const wanted = picker.value || countryHere();
  picker.replaceChildren(...codes.map(code => new Option(`${currencyName(code)} (${symbolOf(code).trim()})`, code)));
  picker.value = codes.includes(wanted) ? wanted : codes[0];
  draw();
}

/** Shows newer prices without disturbing what is on screen. */
export async function refreshRates() {
  if (!shown) return openRates();
  shown = await loadRates();
  draw();
}

export function startRates() {
  $("rates-retry").addEventListener("click", openRates);
  $("rates-base").addEventListener("change", draw);
}
