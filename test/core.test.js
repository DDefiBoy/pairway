import assert from "node:assert/strict";
import test from "node:test";
import { Pairway, customer, deserialize, partner, privateWallet, recipient, serialize } from "../src/core.js";
import { Ledger } from "../src/ledger.js";
import { fromUsd, usd } from "../src/money.js";
import { config, countries, openingOrders } from "../src/sample-data.js";

const codes = Object.keys(countries);
const minor = (code, dollars) => fromUsd(usd(dollars), countries[code].currency);
const hubs = codes.filter(code => !countries[code].via);
const asia = codes.filter(code => countries[code].region === "asia");
let request = 0;
const send = (app, from, to, sendMinor) =>
  app.send({ quoteId: app.quote({ from, to, sendMinor }).id, requestId: `r${++request}` });
const balanced = app => Object.values(app.ledger.totals()).every(total => total === 0n);
const withCash = partnerCash => ({ ...config, opening: { ...config.opening, partnerCash: usd(partnerCash) } });

test("the ledger refuses overdrafts and bad amounts", () => {
  const ledger = new Ledger();
  ledger.move("outside:x", "a", "USDT", 5n, "in");
  assert.throws(() => ledger.move("a", "b", "USDT", 6n, "out"), /Not enough/);
  assert.throws(() => ledger.move("a", "b", "USDT", -1n, "out"), RangeError);
  assert.equal(ledger.balance("a", "USDT"), 5n);
});

test("a payment moves money from the sender to the recipient", () => {
  const app = new Pairway(config);
  const before = app.ledger.balance(customer("NG"), "NGN");
  const payment = send(app, "NG", "HK", minor("NG", 1_000));
  assert.equal(payment.status, "paid");
  assert.equal(before - app.ledger.balance(customer("NG"), "NGN"), minor("NG", 1_000));
  assert.equal(app.ledger.balance(recipient("HK"), "HKD"), payment.receiveMinor);
  assert.ok(balanced(app));
});

test("the opening demo payments leave money to match against", () => {
  const app = new Pairway(config);
  for (const { from, to, sendMinor } of openingOrders) send(app, from, to, sendMinor);
  assert.ok(app.matchable("NG", "HK") > usd(1_000));
  const q = app.preview({ from: "NG", to: "HK", sendMinor: minor("NG", 3_000) });
  assert.ok(q.matched > 0n && q.saved > 0n);
});

test("the same request never pays twice", () => {
  const app = new Pairway(config);
  const { id } = app.quote({ from: "NG", to: "HK", sendMinor: minor("NG", 500) });
  const first = app.send({ quoteId: id, requestId: "same" });
  assert.equal(app.send({ quoteId: id, requestId: "same" }), first);
  assert.equal(app.payments.length, 1);
  assert.throws(() => app.send({ quoteId: "Q-9", requestId: "same" }), /another payment/);
  assert.throws(() => app.send({ quoteId: id, requestId: "new" }), /expired/);
});

test("prices expire, and a worse price is never applied silently", () => {
  let now = 0;
  const app = new Pairway(config, { now: () => now });
  const old = app.quote({ from: "NG", to: "HK", sendMinor: minor("NG", 500) });
  now += 5 * 60_000;
  assert.throws(() => app.send({ quoteId: old.id, requestId: "late" }), /expired/);

  send(app, "HK", "NG", minor("HK", 2_000));
  const a = app.quote({ from: "NG", to: "HK", sendMinor: minor("NG", 1_500) });
  const b = app.quote({ from: "NG", to: "HK", sendMinor: minor("NG", 1_500) });
  app.send({ quoteId: a.id, requestId: "a" });
  assert.throws(() => app.send({ quoteId: b.id, requestId: "b" }), /price has changed/);
});

test("too little money changes nothing", () => {
  const app = new Pairway(config);
  const { id } = app.quote({ from: "NG", to: "HK", sendMinor: minor("NG", 100_001) });
  const before = serialize(app);
  assert.throws(() => app.send({ quoteId: id, requestId: "big" }), /Not enough NGN/);
  assert.equal(serialize(app), before);
});

test("settlement is private inside the pool and clears every position", () => {
  const app = new Pairway(config);
  send(app, "NG", "HK", minor("NG", 2_000));
  const round = app.settle();
  assert.equal(round.transfers.length, 1);
  assert.ok(Object.values(app.positions()).every(net => net === 0n));
  assert.deepEqual(app.state.publicLog, [{ round: "S-1", type: "transfer" }]);
  assert.throws(() => app.settle(), /nothing to settle/);
});

test("public deposits and withdrawals use round blocks", () => {
  const app = new Pairway({ ...config, opening: { ...config.opening, partnerCash: 0n, partnerPrivate: 0n } });
  const payment = send(app, "NG", "HK", minor("NG", 2_345));
  assert.equal(payment.status, "waiting");
  app.settle();
  const log = app.state.publicLog;
  assert.equal(log[0].type, "deposit");
  assert.equal(log[0].amount, usd(5_000));
  const withdrawal = log.find(entry => entry.type === "withdrawal");
  // The partner has less than a full block, so it empties the wallet.
  assert.equal(withdrawal.amount, payment.pooled);
});

test("a payment waits for cash, then settlement pays it", () => {
  const app = new Pairway(withCash(1_000));
  const payment = send(app, "NG", "HK", minor("NG", 2_500));
  assert.equal(payment.status, "waiting");
  assert.equal(app.ledger.balance(recipient("HK"), "HKD"), 0n);
  assert.deepEqual(app.settle().paidOut, [payment.id]);
  assert.equal(payment.status, "paid");
  assert.equal(app.ledger.balance(recipient("HK"), "HKD"), payment.receiveMinor);
  assert.ok(balanced(app));
});

test("a waiting payment can be refunded in full, once", () => {
  const app = new Pairway(withCash(1_000));
  const before = { ...app.ledger.accounts };
  const payment = send(app, "NG", "HK", minor("NG", 2_500));
  app.refund(payment.id);
  for (const [key, amount] of Object.entries(before)) assert.equal(app.ledger.accounts[key], amount, key);
  assert.ok(Object.values(app.positions()).every(net => net === 0n));
  assert.throws(() => app.refund(payment.id), /no longer/);
  const paid = send(app, "NG", "HK", minor("NG", 500));
  assert.throws(() => app.refund(paid.id), /no longer/);
});

test("saved progress loads exactly, and damaged data is refused", () => {
  const app = new Pairway(config);
  send(app, "HK", "NG", minor("HK", 900));
  app.settle();
  const text = serialize(app);
  const loaded = new Pairway(config, { state: deserialize(text) });
  assert.equal(serialize(loaded), text);
  send(loaded, "NG", "HK", minor("NG", 100));
  assert.ok(balanced(loaded));

  const damaged = deserialize(text);
  damaged.ledger.accounts[`${partner("NG")}|USDT`] += 1n;
  assert.throws(() => new Pairway(config, { state: damaged }), /balance/);
  assert.throws(() => new Pairway(config, { state: { version: 99 } }), /version/);
});

test("payments to and from full-only countries are never offset", () => {
  for (const code of ["CN", "IN", "PK", "VN"]) {
    const app = new Pairway(config);
    const out = send(app, "KE", code, minor("KE", 1_000));
    const back = send(app, code, "KE", minor(code, 1_000));
    const mixed = send(app, "KE", "HK", minor("KE", 1_000));
    assert.equal(out.matched + back.matched + mixed.matched, 0n);
    assert.equal(app.ledger.balance(recipient(code), countries[code].currency.code), out.receiveMinor);
    assert.equal(app.matchable("KE", code), 0n);
    const { transfers } = app.settle();
    assert.deepEqual(transfers.map(t => [t.from, t.to, t.amount, t.payment]), [
      ["KE", "HK", mixed.pooled, undefined], ["KE", "HK", out.pooled, out.id], ["HK", "KE", back.pooled, back.id],
    ]);
    assert.ok(balanced(app));
  }
});

test("settling works when each partner needs the other's money first", () => {
  const app = new Pairway({ ...config, opening: { customer: usd(100_000), partnerCash: usd(2_000), partnerUsdt: 0n, partnerPrivate: 0n } });
  for (let i = 0; i < 8; i++) {
    send(app, "KE", "CN", minor("KE", 1_900));
    send(app, "CN", "KE", minor("CN", 1_900));
  }
  app.settle();
  assert.equal(app.openPayments().length, 0);
  assert.ok(balanced(app));
});

test("India's limit applies in both directions", () => {
  const app = new Pairway(config);
  assert.throws(() => app.preview({ from: "KE", to: "IN", sendMinor: minor("KE", 28_500) }), /India allows up to ₹2,500,000.00/);
  assert.throws(() => app.preview({ from: "IN", to: "KE", sendMinor: 250_000_001n }), /India allows/);
  app.preview({ from: "IN", to: "KE", sendMinor: 250_000_000n });
});

test("a merchant can ask for the amount the supplier must receive", () => {
  const app = new Pairway(config);
  for (const { from, to, sendMinor } of openingOrders) send(app, from, to, sendMinor);
  for (const [from, to] of [["NG", "CN"], ["GH", "HK"], ["KE", "VN"], ["NG", "HK"], ["CN", "NG"], ["PK", "KE"]]) {
    for (const dollars of [1, 37, 2_800, 9_999, 25_000]) {
      const receiveMinor = minor(to, dollars);
      const q = app.previewReceive({ from, to, receiveMinor });
      assert.ok(q.receiveMinor >= receiveMinor, `${from}-${to} ${dollars}`);
      const less = app.preview({ from, to, sendMinor: q.sendMinor - 1n });
      assert.ok(less.receiveMinor < receiveMinor, `${from}-${to} ${dollars} is not the smallest`);
    }
  }
  assert.throws(() => app.previewReceive({ from: "KE", to: "IN", receiveMinor: 250_000_001n }), /India allows/);
  assert.throws(() => app.previewReceive({ from: "NG", to: "CN", receiveMinor: 0n }), /above zero/);
});

test("random activity: money balances, wallets stay positive, partners stay whole", () => {
  let seed = 7;
  const random = n => (seed = (seed * 48271) % 2147483647) % n;
  let refunds = 0, waits = 0, rounds = 0;
  for (let run = 0; run < 40; run++) {
    const app = new Pairway(withCash(3_000));
    const start = Object.fromEntries(hubs.map(code => [code, app.partnerValue(code)]));
    for (let step = 0; step < 40; step++) {
      const africa = ["NG", "GH", "KE"][random(3)];
      const other = asia[random(asia.length)];
      const [from, to] = random(2) ? [africa, other] : [other, africa];
      const before = serialize(app);
      try {
        const payment = send(app, from, to, minor(from, 5 + random(6_000)));
        if (payment.status === "waiting") {
          waits++;
          if (random(3) === 0 && payment.payout === payment.pooled) { app.refund(payment.id); refunds++; }
        }
        if (random(8) === 0 && app.openPayments().length) { app.settle(); rounds++; }
      } catch (error) {
        assert.match(error.message, /Not enough|too small/);
      }
      assert.ok(balanced(app), before);
      for (const [key, amount] of Object.entries(app.ledger.accounts)) {
        assert.ok(key.startsWith("outside:") || amount >= 0n, key);
      }
    }
    if (app.openPayments().length) app.settle();
    // After settling, each partner holds what it started with, plus cash for unpaid payments.
    for (const code of hubs) {
      const unpaid = app.payments.filter(p => (countries[p.to].via ?? p.to) === code && p.status === "waiting").reduce((sum, p) => sum + p.payout, 0n);
      const change = app.partnerValue(code) - start[code] - unpaid;
      assert.ok(change >= -usd(1) && change <= usd(1), `${code} changed by ${change}`);
    }
    assert.ok(app.ledger.balance(privateWallet("HK"), "USDT") >= 0n);
  }
  assert.ok(refunds > 0 && waits > 0 && rounds > 0);
});
