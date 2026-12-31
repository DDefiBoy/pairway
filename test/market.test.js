import assert from "node:assert/strict";
import test from "node:test";
import { combine, dayChange, readers } from "../src/market.js";

const HOUR = 3_600_000;
const luno = (pair, bid, ask, volume = "5000", status = "ACTIVE") => ({ pair, bid, ask, rolling_24_hour_volume: volume, status });

test("buying is always the higher price, whatever the exchange calls it", () => {
  const quidax = readers.Quidax({ data: { usdtghs: { ticker: { buy: 12.38, sell: 12.58, vol: "15101" } } } });
  assert.deepEqual(quidax, { GH: [{ source: "Quidax", buy: 12.58, sell: 12.38 }] });
  const pair = { id: "USDTKES", is_buy_supported: true, is_sell_supported: true, buy_price: { amount: "131.11" }, sell_price: { amount: "127.85" } };
  assert.deepEqual(readers.Busha({ data: [pair] }), { KE: [{ source: "Busha", buy: 131.11, sell: 127.85 }] });
});

test("quiet, closed and broken markets are ignored", () => {
  for (const t of [luno("USDTKES", "134.56", "135.99", "1.47"), luno("USDTNGN", "0.00", "0.00"), luno("USDTNGN", "1480", "1490", "5000", "DISABLED"),
    luno("USDTNGN", "100", "1490"), luno("USDTNGN", "x", "1490")]) assert.deepEqual(readers.Luno({ tickers: [t] }), {});
});

test("the middle price is used, and a missing country keeps its old price and time", () => {
  const before = { rates: { GH: { at: 5, buy: 12.5, sell: 12.3, sources: ["Quidax"] } }, history: [{ at: 5, GH: 12.5 }] };
  const ng = (source, buy, sell) => ({ NG: [{ source, buy, sell }] });
  const next = combine(before, [ng("Luno", 1484, 1483), ng("Busha", 1488, 1468), {}, ng("Quidax", 1486, 1477)], 10 * HOUR);
  assert.deepEqual(next.rates.NG, { at: 10 * HOUR, buy: 1486, sell: 1477, sources: ["Luno", "Busha", "Quidax"] });
  assert.deepEqual(next.rates.GH, before.rates.GH);
  assert.deepEqual(next.history, [...before.history, { at: 10 * HOUR, NG: 1486 }]);
  assert.deepEqual(combine(next, [{}, {}], 11 * HOUR), next);
  assert.equal(combine(next, [ng("Luno", 1, 1)], 400 * HOUR).history.length, 1);
});

test("the daily change needs a price from about a day ago", () => {
  const now = 100 * HOUR;
  assert.equal(dayChange([{ at: now - HOUR, NG: 1400 }], "NG", { at: now, buy: 1428 }), null);
  assert.equal(Math.round(dayChange([{ at: now - 25 * HOUR, NG: 1400 }, { at: now - 22 * HOUR, NG: 1 }], "NG", { at: now, buy: 1428 })), 2);
});
