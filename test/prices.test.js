import assert from "node:assert/strict";
import test from "node:test";
import { Pairway } from "../src/core.js";
import { quote } from "../src/engine.js";
import { fromUsd, usd } from "../src/money.js";
import { config, countries, openingOrders } from "../src/sample-data.js";

test("a ¥20,000 order from Nigeria costs what the published prices add up to", () => {
  const q = new Pairway(config).previewReceive({ from: "NG", to: "CN", receiveMinor: 2_000_000n });
  const dollars = Number(q.gross) / 1e6;
  assert.equal(q.route.id, "private");
  // 0.3% Pairway, 0.5% + 0.5% exchange and a $3 payout.
  assert.ok(Math.abs(Number(q.cost) / 1e6 - (dollars * 0.013 + 3)) < 0.01);
  // About ₦4.5 million at the market rate of ₦1,489.04.
  assert.ok(Math.abs(Number(q.sendMinor) / 100 - ((20_000 / 6.6754 + 3) / 0.987) * 1489.04) < 50);
});

test("every pair of countries can be priced, and the private transfer is cheapest", () => {
  for (const from of Object.keys(countries)) for (const to of Object.keys(countries)) {
    if (countries[from].region === countries[to].region) continue;
    for (const dollars of [100, 3_000, 25_000]) {
      const q = quote({ ...config, payments: [], from, to, sendMinor: fromUsd(usd(dollars), countries[from].currency) });
      assert.equal(q.route.id, "private", `${from}-${to}`);
      assert.equal(q.options.length, 2);
    }
  }
});

test("the opening payments work at these prices and leave money to match", () => {
  const app = new Pairway(config);
  openingOrders.forEach(({ from, to, sendMinor }, i) => app.send({ quoteId: app.quote({ from, to, sendMinor }).id, requestId: `${i}` }));
  assert.ok(app.matchable("NG", "HK") > usd(1_000));
});
