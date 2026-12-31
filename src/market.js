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
