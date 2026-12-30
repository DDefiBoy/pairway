import assert from "node:assert/strict";
import test from "node:test";
import { matchable, positions, quote, settle, summarise } from "../src/engine.js";
import { usd } from "../src/money.js";
import { countries, matchedMinutes, pairwayBps, routes } from "../src/sample-data.js";

const base = { countries, routes, pairwayBps, matchedMinutes, payments: [] };
const ngn = dollars => BigInt(dollars) * 140000n;
const pay = (from, to, dollars) => ({ from, to, pooled: usd(dollars) });
const openingPayments = [pay("HK", "NG", 4_200), pay("KE", "HK", 2_400)];

test("the README example leaves 70,000 to settle", () => {
  const result = summarise([pay("NG", "HK", 100_000), pay("HK", "NG", 30_000)], countries);
  assert.equal(result.crossing, usd(70_000));
  assert.deepEqual(result.transfers, [{ from: "NG", to: "HK", amount: usd(70_000) }]);
});

test("matches across more than two countries", () => {
  const net = positions(openingPayments, countries);
  assert.equal(matchable(net, "NG", "HK"), usd(1_800));
  assert.equal(matchable(net, "HK", "NG"), 0n);
  assert.deepEqual(settle(net), [
    { from: "KE", to: "NG", amount: usd(2_400) },
    { from: "HK", to: "NG", amount: usd(1_800) },
  ]);
});

test("matches first, then routes the rest", () => {
  const q = quote({ ...base, from: "NG", to: "HK", sendMinor: ngn(3_000), payments: openingPayments });
  assert.equal(q.matched, usd(1_800));
  assert.equal(q.rest, usd(1_200));
  assert.equal(q.route.id, "private");
  // 0.3% of 3,000 + 0.6% of 1,800 + 2.9% of 1,200 + 0.50
  assert.equal(q.cost, usd(9 + 10.8 + 34.8 + 0.5));
  assert.equal(q.payout, usd(3_000) - q.cost);
  assert.ok(q.saved > 0n);
});

test("picks a bank when a bank is cheaper", () => {
  const cheapest = dollars => quote({ ...base, from: "NG", to: "HK", sendMinor: ngn(dollars) }).route.id;
  assert.equal(cheapest(1_000), "private");
  assert.equal(cheapest(5_000), "broker");
  assert.equal(cheapest(50_000), "bank");
});

test("a bank route keeps the unmatched money out of the pool", () => {
  const q = quote({ ...base, from: "NG", to: "HK", sendMinor: ngn(50_000), payments: openingPayments });
  assert.equal(q.route.id, "bank");
  assert.ok(q.pooled > 0n && q.pooled <= q.matched);
});

test("rejects what it cannot price", () => {
  const ask = extra => () => quote({ ...base, from: "NG", to: "HK", sendMinor: ngn(100), ...extra });
  assert.throws(ask({ to: "KE" }), /between Africa and Asia/);
  assert.throws(ask({ to: "XX" }), /supported country/);
  assert.throws(ask({ sendMinor: 100n }), /too small/);
  assert.throws(ask({ routes: [] }), /too small|no route/i);
});

test("a payment that would deliver nothing is refused", () => {
  // Every amount up to a few cents, where fees could leave less than one unit to pay out.
  for (let sendMinor = 1n; sendMinor < 3_000n; sendMinor++) {
    const payments = [pay("HK", "NG", 4_200)];
    try {
      assert.ok(quote({ ...base, from: "NG", to: "HK", sendMinor, payments }).receiveMinor > 0n);
    } catch (error) {
      assert.match(error.message, /too small/);
    }
  }
});

test("random payments: money is conserved and matching never costs more", () => {
  let seed = 42;
  const random = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let round = 0; round < 300; round++) {
    const payments = [];
    for (let i = 0; i < 12; i++) {
      const africa = ["NG", "GH", "KE"][random(3)];
      const [from, to] = random(2) ? [africa, "HK"] : ["HK", africa];
      const sendMinor = BigInt(1 + random(2_000_000_000));
      let q;
      try {
        q = quote({ ...base, from, to, sendMinor, payments });
      } catch (error) {
        assert.match(error.message, /too small/);
        continue;
      }
      assert.equal(q.matched + q.rest, q.gross);
      assert.equal(q.payout + q.cost, q.gross);
      assert.equal(q.cost, q.serviceFee + q.matchFee + q.routeFee);
      assert.ok(q.pooled >= 0n && q.pooled <= q.payout);
      assert.ok(q.saved >= 0n);
      assert.ok(q.options.every(option => option.cost >= q.cost));
      payments.push({ from, to, pooled: q.pooled });
    }
    const net = positions(payments, countries);
    assert.equal(Object.values(net).reduce((a, b) => a + b, 0n), 0n);
    for (const { from, to, amount } of settle(net)) {
      assert.ok(amount > 0n);
      net[from] -= amount;
      net[to] += amount;
    }
    assert.ok(Object.values(net).every(v => v === 0n));
    const { avoided } = summarise(payments, countries);
    assert.ok(avoided >= 0n);
  }
});
