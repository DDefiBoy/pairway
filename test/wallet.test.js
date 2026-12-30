import assert from "node:assert/strict";
import test from "node:test";
import { askAddress, findWallets, readBalances, showBalance } from "../src/wallet.js";

const address = "0x000000000022d473030f116ddee9f6b43ac78ba3";

test("finds announced wallets once each and ignores broken ones", () => {
  const page = new EventTarget();
  const announce = detail => page.dispatchEvent(Object.assign(new Event("eip6963:announceProvider"), { detail }));
  let list = [];
  page.addEventListener("eip6963:requestProvider", () => {
    announce({ info: { uuid: "a", name: "Wallet A" }, provider: { request() {} } });
    announce({ info: { uuid: "a", name: "Wallet A" }, provider: { request() {} } });
    announce({ info: { uuid: "b", name: "Wallet B" }, provider: { request() {} } });
    announce({ info: { uuid: "c", name: "Broken" } });
    announce(null);
  });
  findWallets(page, found => { list = found; });
  assert.deepEqual(list.map(w => w.name), ["Wallet A", "Wallet B"]);
});

test("falls back to an older wallet", () => {
  const page = Object.assign(new EventTarget(), { ethereum: { request() {} } });
  let list = [];
  findWallets(page, found => { list = found; });
  assert.deepEqual(list.map(w => w.name), ["Browser wallet"]);
});

test("asks a wallet for its address and nothing else", async () => {
  const calls = [];
  const provider = { request: async ({ method }) => { calls.push(method); return [address]; } };
  assert.equal(await askAddress({ provider }), "0x000000000022D473030F116dDEE9F6B43aC78BA3");
  assert.deepEqual(calls, ["eth_requestAccounts"]);
  const refuse = code => ({ provider: { request: async () => { throw Object.assign(new Error("no"), { code }); } } });
  await assert.rejects(askAddress(refuse(4001)), /cancelled/);
  await assert.rejects(askAddress(refuse(-32002)), /already asking/);
  await assert.rejects(askAddress({ provider: { request: async () => [] } }), /did not share/);
});

test("a token that cannot be read is not shown as zero", async () => {
  const client = {
    getBalance: async () => 5n,
    multicall: async ({ contracts }) => contracts.map((_, i) => (i ? { status: "failure" } : { status: "success", result: 7n })),
  };
  const { bnb, tokens } = await readBalances(client, address, [{ symbol: "A" }, { symbol: "B" }]);
  assert.equal(bnb, 5n);
  assert.deepEqual(tokens.map(t => t.balance), [7n, null]);
  assert.equal(showBalance(null, 18), "Could not read");
});

test("balances are readable and never rounded up", () => {
  assert.equal(showBalance(1_234_567_999_999_999_999_999_999n, 18), "1,234,567.999999");
  assert.equal(showBalance(1_500_000_000n, 9), "1.5");
  assert.equal(showBalance(1n, 18), "Less than 0.000001");
  assert.equal(showBalance(0n, 18), "0");
});
