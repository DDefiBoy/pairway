import assert from "node:assert/strict";
import test from "node:test";
import { config, countries } from "../fixtures/prices.js";
import { Pairway } from "../src/core.js";
import { combine, dayChange, liveRates, priceList, readers } from "../src/market.js";
import { fromUsd, usd } from "../src/money.js";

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

test("live rates replace saved ones only when they are recent and believable", () => {
  const now = 100 * HOUR;
  const market = { rates: { NG: { at: now - HOUR, buy: 1500 }, GH: { at: now - 30 * HOUR, buy: 12.5 }, KE: { at: now, buy: 900 } } };
  const live = liveRates(countries, market, { CNY: 6.7, HKD: 0, INR: "x", NGN: 1390 }, now);
  assert.deepEqual(live, { NG: { perUsd: 1500 }, CN: { perUsd: 6.7 } });
  const withBank = { NG: { ...countries.NG, currency: { ...countries.NG.currency, bankPerUsd: usd(1388) } } };
  assert.deepEqual(liveRates(withBank, market, { NGN: 1390 }, now), { NG: { perUsd: 1500, bankPerUsd: 1390 } });
  assert.deepEqual(liveRates(countries, undefined, undefined, now), {});
});

test("payments made before a rate change still settle, refund and balance", () => {
  for (const change of [0.9, 1.1]) {
    const own = structuredClone({ ...config, opening: { ...config.opening, partnerCash: usd(3_000) } });
    const app = new Pairway(own);
    const start = app.ledger.balance("customer:KE", "KES");
    const pay = (from, to, dollars, n) => app.send({
      quoteId: app.quote({ from, to, sendMinor: fromUsd(usd(dollars), own.countries[from].currency) }).id, requestId: `${change}-${n}`,
    });
    pay("NG", "HK", 2_000, 1);
    const waiting = pay("NG", "HK", 2_500, 2);
    const refunded = pay("KE", "CN", 4_000, 3);
    assert.equal(waiting.status, "waiting");
    for (const { currency } of Object.values(own.countries)) currency.perUsd = usd(Number(currency.perUsd) / 1e6 * change);
    app.refund(refunded.id);
    assert.equal(app.ledger.balance("customer:KE", "KES"), start);
    app.settle();
    assert.equal(waiting.status, "paid");
    assert.ok(Object.values(app.ledger.totals()).every(total => total === 0n));
  }
});

test("other currencies are priced through the dollar, in units that are easy to read", () => {
  const rates = { NG: { buy: 1500, sell: 1480 }, KE: { buy: 131, sell: 128 } };
  const official = { NGN: 1390, KES: 130, CNY: 6.7, VND: 26_000 };
  const codeOf = code => ({ NG: "NGN", KE: "KES", CN: "CNY", VN: "VND", IN: "INR" })[code] ?? code;
  const [dollar, yuan, dong, shilling, ...rest] = priceList("NG", ["USD", "CN", "VN", "NG", "KE", "IN"], { rates, official, codeOf });
  assert.deepEqual(dollar, { code: "USD", unit: 1, buy: 1500, sell: 1480, official: 1390 });
  assert.deepEqual(yuan, { code: "CN", unit: 1, buy: 1500 / 6.7, sell: 1480 / 6.7, official: 1390 / 6.7 });
  assert.equal(dong.unit, 100);
  // Naira to dollars to shillings, then back again: each step uses the worse side of the price.
  assert.deepEqual([shilling.buy, shilling.sell], [1500 / 128, 1480 / 131]);
  assert.deepEqual(rest, []);
  assert.deepEqual(priceList("NG", ["USD", "CN"], { rates, codeOf }), [{ ...dollar, official: null }]);
});
