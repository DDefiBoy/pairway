// Works out what a dollar costs outside the banks, from the prices exchanges
// publish for USDT, a digital dollar. Used by scripts/update-rates.mjs.

const DAY = 86_400_000;
const KEEP = 8 * DAY;
const MIN_VOLUME = 1_000; // a market that trades less than this many dollars a day proves nothing

/** Customers buy at the higher price and sell at the lower one, whatever each exchange calls them. */
function price(source, one, other) {
  const [sell, buy] = [Number(one), Number(other)].sort((a, b) => a - b);
  return sell > 0 && Number.isFinite(buy) && buy / sell < 1.1 ? { source, buy, sell } : null;
}

const add = (found, code, entry) => { if (entry) (found[code] ??= []).push(entry); };

export const readers = {
  Luno({ tickers }) {
    const found = {};
    for (const [pair, code] of [["USDTNGN", "NG"], ["USDTKES", "KE"]]) {
      const t = tickers.find(t => t.pair === pair);
      if (t?.status === "ACTIVE" && Number(t.rolling_24_hour_volume) >= MIN_VOLUME) add(found, code, price("Luno", t.bid, t.ask));
    }
    return found;
  },
  Busha({ data }) {
    const found = {};
    for (const [id, code] of [["USDTNGN", "NG"], ["USDTKES", "KE"]]) {
      const pair = data.find(p => p.id === id);
      if (pair?.is_buy_supported && pair.is_sell_supported) add(found, code, price("Busha", pair.sell_price.amount, pair.buy_price.amount));
    }
    return found;
  },
  Quidax({ data }) {
    const found = {};
    for (const [id, code] of [["usdtngn", "NG"], ["usdtghs", "GH"]]) {
      const ticker = data[id]?.ticker;
      if (ticker && Number(ticker.vol) >= MIN_VOLUME) add(found, code, price("Quidax", ticker.buy, ticker.sell));
    }
    return found;
  },
};

function median(numbers) {
  const sorted = numbers.toSorted((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
const round = n => Math.round(n * 100) / 100;

/** Adds new prices to what was published before. A country with no new price keeps its old one and its old time. */
export function combine(previous, results, now) {
  const rates = { ...previous?.rates };
  const point = { at: now };
  for (const code of ["NG", "GH", "KE"]) {
    const entries = results.flatMap(found => found[code] ?? []);
    if (!entries.length) continue;
    const buy = round(median(entries.map(e => e.buy)));
    const sell = round(median(entries.map(e => e.sell)));
    rates[code] = { at: now, buy, sell, sources: entries.map(e => e.source) };
    point[code] = buy;
  }
  const history = (previous?.history ?? []).filter(p => p.at > now - KEEP && p.at < now);
  if (Object.keys(point).length > 1) history.push(point);
  return { rates, history };
}

/** How much the price moved in a day, in percent. Null until there is a price from about a day ago. */
export function dayChange(history, code, { at, buy }) {
  const old = history
    .filter(p => p[code] && Math.abs(at - DAY - p.at) < DAY / 8)
    .sort((a, b) => Math.abs(at - DAY - a.at) - Math.abs(at - DAY - b.at))[0];
  return old ? (buy / old[code] - 1) * 100 : null;
}

/**
 * Today's rates for the Pay page: market prices for Africa, the daily mid-market rate for Asia.
 * A rate that is over a day old, or far from the saved one, is more likely a fault than news, so it is left out.
 */
export function liveRates(countries, market, official, now) {
  const found = {};
  for (const [code, { region, currency }] of Object.entries(countries)) {
    const saved = Number(currency.perUsd) / 1e6;
    const sane = n => Number.isFinite(n) && n > saved * 0.75 && n < saved * 1.25;
    const daily = official?.[currency.code];
    const price = market?.rates?.[code];
    const rate = region === "africa" ? (price && now - price.at < DAY ? price.buy : null) : daily;
    if (!sane(rate)) continue;
    found[code] = { perUsd: rate };
    if (currency.bankPerUsd && sane(daily)) found[code].bankPerUsd = daily;
  }
  return found;
}

/**
 * What other currencies cost in one country's money. Only the dollar has its own market price there,
 * so the rest go through the dollar. Each row uses 1, 100 or 1,000 units, whichever is easy to read.
 */
export function priceList(base, codes, { rates, official = {}, codeOf }) {
  const { buy, sell } = rates[base];
  const rows = [];
  for (const code of codes) {
    if (code === base) continue;
    const daily = code === "USD" ? 1 : official[codeOf(code)];
    // How many units a dollar buys, and how many it takes to get a dollar back.
    const [out, back] = code === "USD" ? [1, 1] : rates[code] ? [rates[code].sell, rates[code].buy] : [daily, daily];
    if (!out) continue;
    const unit = [1, 100].find(n => (n * buy) / out >= 1) ?? 1_000;
    const own = official[codeOf(base)];
    rows.push({ code, unit, buy: (unit * buy) / out, sell: (unit * sell) / back, official: own && daily ? (unit * own) / daily : null });
  }
  return rows;
}
