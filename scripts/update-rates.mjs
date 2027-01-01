// Collects today's market rates and writes public/rates.json for the website.
// GitHub runs this about every 30 minutes. Earlier prices come from the live site, so nothing is committed.
import { mkdir, writeFile } from "node:fs/promises";
import { combine, readers } from "../src/market.js";

const LIVE = "https://ddefiboy.github.io/pairway/rates.json";
const QUIDAX = "https://openapi.quidax.io/exchange-open-api/api/v1/markets/tickers";
const get = async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw Object.assign(new Error(`${url} returned HTTP ${response.status}`), { status: response.status });
  return response.json();
};

const sources = {
  Luno: () => get("https://api.luno.com/api/1/tickers"),
  Busha: () => get("https://api.busha.io/v1/pairs"),
  Quidax: async () => {
    const answers = await Promise.all([get(`${QUIDAX}/usdtngn`), get(`${QUIDAX}/usdtghs`)]);
    return { data: Object.assign({}, ...answers.map(a => a.data)) };
  },
};

async function previous() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await get(`${LIVE}?${Date.now()}`);
    } catch (error) {
      if (error.status === 404) return null; // nothing published yet
      if (attempt === 3) throw error; // stop, or the price history would be lost
    }
  }
}

const [before, ...results] = await Promise.all([previous(), ...Object.entries(sources).map(async ([name, load]) => {
  try {
    return readers[name](await load());
  } catch (error) {
    console.warn(`${name} skipped: ${error.message}`);
    return {};
  }
})]);
const next = combine(before, results, Date.now());
await mkdir("public", { recursive: true });
await writeFile("public/rates.json", JSON.stringify(next));
console.log(next.rates, `${next.history.length} points`);
