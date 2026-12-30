// Checks that AnomaPay is reachable and usable on BNB Chain.
// Uses throwaway keys. Never submits a transaction.
import { readFileSync } from "node:fs";
import { formatUsd, usd } from "../src/money.js";

// The SDK loads its WebAssembly with fetch(file://...), which Node does not support.
const wasm = readFileSync(
  new URL("../node_modules/@anomaorg/arm-bindings/generated/web/wasm-bindgen/index_bg.wasm", import.meta.url),
);
const realFetch = globalThis.fetch;
globalThis.fetch = (url, options) =>
  String(url?.url ?? url).startsWith("file:")
    ? Promise.resolve(new Response(wasm, { headers: { "content-type": "application/wasm" } }))
    : realFetch(url, options);

const anoma = await import("../src/anomapay.js");

const check = async (name, run) => {
  try {
    console.log(`PASS  ${name}: ${await run()}`);
  } catch (error) {
    console.log(`FAIL  ${name}: ${error.message}`);
    process.exitCode = 1;
  }
};

let connection;
await check("Connect to BNB Chain", async () => {
  connection = await anoma.connect();
  return `${connection.chain.tokens.length} tokens`;
});

if (connection) {
  const [africa, asia] = [anoma.createKeys(), anoma.createKeys()];
  const address = anoma.addressOf(asia);
  await Promise.all([
    check("Private address", () => {
      if (!anoma.isValidAddress(address)) throw new Error("invalid");
      return "valid";
    }),
    check("Read private balance", async () => `${await anoma.readNotes(africa)} notes`),
    check("Price a 10 USDT settlement", async () => {
      const price = await anoma.priceSettlement(connection, africa, address, usd(10));
      return `deposit fee ${formatUsd(price.depositFee)}, deposit about ${price.depositSeconds}s, transfer about ${price.transferSeconds}s`;
    }),
  ]);
}

console.log("\nNo transaction was submitted.");
