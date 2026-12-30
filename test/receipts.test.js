import assert from "node:assert/strict";
import test from "node:test";
import { createIssuer, issueReceipt, shareReceipt, verifyReceipt } from "../src/receipts.js";

const fields = { payment: "P-1", supplier: "Kowloon Parts", amount: "HKD 100.00" };
const issuer = await createIssuer();
const receipt = await issueReceipt(fields, issuer);
const copy = value => JSON.parse(JSON.stringify(value));

test("reveals only the chosen fields", async () => {
  const shared = copy(shareReceipt(receipt, ["amount"]));
  assert.ok(!JSON.stringify(shared).includes("Kowloon"));
  assert.deepEqual(await verifyReceipt(shared, issuer.publicKey), {
    valid: true, values: { amount: "HKD 100.00" }, hidden: ["payment", "supplier"],
  });
});

test("detects changed, added, removed and swapped fields", async () => {
  const edits = [
    r => (r.revealed.amount.value = "HKD 999.00"),
    r => (r.revealed.extra = { value: "x", salt: "y" }),
    r => delete r.hashes.supplier,
    r => (r.revealed.amount = r.revealed.payment),
    r => (r.version = 2),
  ];
  for (const edit of edits) {
    const bad = copy(receipt);
    edit(bad);
    assert.equal((await verifyReceipt(bad, issuer.publicKey)).valid, false);
  }
});

test("rejects another issuer, bad input and unknown fields", async () => {
  assert.equal((await verifyReceipt(receipt, (await createIssuer()).publicKey)).valid, false);
  assert.equal((await verifyReceipt({}, issuer.publicKey)).valid, false);
  assert.equal((await verifyReceipt(null, issuer.publicKey)).valid, false);
  assert.throws(() => shareReceipt(receipt, ["nope"]), /Unknown/);
});
