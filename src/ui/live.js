// Loads today's rates once for every page that needs them, and puts them into the prices.
import { liveRates } from "../market.js";
import { usd } from "../money.js";
import { countries } from "../sample-data.js";
import { $ } from "./dom.js";
import { say } from "./words.js";

const OFFICIAL = "https://open.er-api.com/v6/latest/USD";
const MINUTE = 60_000;

const get = async url => {
  // "no-cache" asks the site whether there is a newer copy before using a saved one.
  const response = await fetch(url, { cache: "no-cache", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

/** Loads a page once and shares it until it is too old. If a reload fails, the last good copy stays. */
function keep(url, age) {
  let at = 0;
  let pending = null;
  let last;
  return () => {
    if (pending) return pending;
    if (last && Date.now() - at < age) return last;
    pending = get(url)
      .then(data => { last = data; at = Date.now(); }, () => {})
      .then(() => { pending = null; return last; });
    return pending;
  };
}
const marketRates = keep("rates.json", MINUTE);
const officialRates = keep(OFFICIAL, 6 * 60 * MINUTE); // changes once a day

/** The market prices and the daily official rates. Either can be missing. */
export async function loadRates() {
  const [market, official] = await Promise.all([marketRates(), officialRates()]);
  return { market, official: official?.rates };
}

/** Runs a job every five minutes while the page is on screen, and when the visitor comes back to it. */
export function whileOpen(job) {
  let last = Date.now();
  const check = () => {
    if (document.hidden || Date.now() - last < 5 * MINUTE) return;
    last = Date.now();
    job();
  };
  setInterval(check, MINUTE / 2);
  document.addEventListener("visibilitychange", check);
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
