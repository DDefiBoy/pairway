// Loads today's rates once for every page that needs them, and puts them into the prices.
import { liveRates } from "../market.js";
import { usd } from "../money.js";
import { countries } from "../sample-data.js";
import { $ } from "./dom.js";
import { say } from "./words.js";

const OFFICIAL = "https://open.er-api.com/v6/latest/USD";
const FRESH = 5 * 60_000;
let loaded = null;

const get = async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

/** The market prices and the daily official rates. Either can be missing. */
export function loadRates() {
  if (loaded && Date.now() - loaded.at < FRESH) return loaded.rates;
  const rates = Promise.allSettled([get("rates.json"), get(OFFICIAL)])
    .then(([market, official]) => {
      if (!market.value) loaded = null; // so that trying again really tries again
      return { market: market.value, official: official.value?.rates };
    });
  loaded = { at: Date.now(), rates };
  return rates;
}

export const timeOf = at => new Date(at).toLocaleString(document.documentElement.lang, { dateStyle: "medium", timeStyle: "short" });

/** Replaces the saved rates with live ones. Any rate that is missing stays as saved. */
export async function useLiveRates() {
  const { market, official } = await loadRates();
  const live = liveRates(countries, market, official, Date.now());
  for (const [code, rates] of Object.entries(live)) {
    for (const [name, rate] of Object.entries(rates)) countries[code].currency[name] = usd(rate);
  }
  // Only call the prices live when every one of them is.
  if (Object.keys(live).length < Object.keys(countries).length) return;
  const oldest = Math.min(...Object.keys(live).map(code => market.rates[code]?.at ?? Infinity));
  $("rates-note").textContent = say("Live market rates, updated {time}. Partners are simulated. No real money moves.", { time: timeOf(oldest) });
}
