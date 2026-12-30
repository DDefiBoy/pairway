import assert from "node:assert/strict";
import test from "node:test";
import { feeBps, format, formatUsd, fromUsd, parseAmount, toUsd, usd } from "../src/money.js";

test("parses clear amounts", () => {
  assert.equal(parseAmount("1,250.5"), 125050n);
  assert.equal(parseAmount("4200000"), 420000000n);
});

test("rejects unclear amounts", () => {
  for (const bad of ["", "0", "-5", "1,25", "1.234", "1e5", "abc", "1 000", "."]) {
    assert.throws(() => parseAmount(bad), RangeError, bad);
  }
});

test("converts and never rounds in the customer's favour", () => {
  const ngn = { decimals: 2, perUsd: usd(1400) };
  assert.equal(toUsd(140000n, ngn), usd(1));
  assert.equal(fromUsd(usd(1), ngn), 140000n);
  for (const minor of [1n, 99n, 123457n]) assert.ok(fromUsd(toUsd(minor, ngn), ngn) <= minor);
  assert.equal(feeBps(1n, 1), 1n);
});

test("formats", () => {
  assert.equal(format(123456789n), "1,234,567.89");
  assert.equal(format(5n), "0.05");
  assert.equal(formatUsd(usd(1234.565)), "$1,234.57");
  assert.equal(formatUsd(-usd(2)), "-$2.00");
});
