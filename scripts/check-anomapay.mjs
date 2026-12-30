// Checks that AnomaPay is reachable and usable on BNB Chain.
// Uses throwaway keys. Never submits a transaction.
import { readFileSync } from "node:fs";

const PAY = "https://pay.v2.prod.heliax.app";
const INDEXER = "https://galileo.v2.prod.heliax.app";
const BSC = 56;

// The SDK loads its WebAssembly with fetch(file://...), which Node does not support.
const wasm = readFileSync(
  new URL("../node_modules/@anomaorg/arm-bindings/generated/web/wasm-bindgen/index_bg.wasm", import.meta.url),
);
const realFetch = globalThis.fetch;
globalThis.fetch = (url, options) =>
  String(url?.url ?? url).startsWith("file:")
    ? Promise.resolve(new Response(wasm, { headers: { "content-type": "application/wasm" } }))
    : realFetch(url, options);

const sdk = await import("@anomaorg/anoma-app-sdk");
const { generatePrivateKey, privateKeyToAccount } = await import("viem/accounts");
const { hexToBytes, toHex } = await import("viem");

let failed = false;
const report = (name, ok, detail = "") => {
  failed ||= !ok;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `: ${detail}` : ""}`);
};

const request = async (method, url, body, headers = {}) => {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status} ${text.slice(0, 200)}`);
  return JSON.parse(text);
};

const attempt = async (name, run) => {
  try {
    report(name, true, await run());
  } catch (error) {
    report(name, false, error.message);
  }
};

// The API expects snake_case resource fields and string amounts.
const toWire = ({ resources }) => ({
  resources: resources.map(entry => {
    const kind = "consumed" in entry ? "consumed" : "created";
    const resource = Object.fromEntries(
      Object.entries(entry[kind].resource).map(([key, value]) => [
        key.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`),
        typeof value === "bigint" ? value.toString() : value,
      ]),
    );
    return { [kind]: { ...entry[kind], resource } };
  }),
});

const { configurations } = await request("GET", `${PAY}/configuration/all`);
const config = configurations.find(c => c.chainId === BSC);
if (!config?.enabled) throw new Error("AnomaPay is not enabled on BNB Chain");
report("BNB Chain enabled", true);

await sdk.initSdk();
const key = hex => hexToBytes(`0x${hex}`);
const chain = {
  ...config,
  network: config.chain,
  baseFee: 0,
  resourceFee: 0,
  tokens: config.tokens.map(token => ({ ...token, network: config.chain })),
  feePublicKeys: {
    authorityPublicKey: key(config.feeAuthorityPk),
    discoveryPublicKey: key(config.feeDiscoveryPk),
    encryptionPublicKey: key(config.feeEncryptionPk),
    nullifierKeyCommitment: key(config.feeNullifierKeyCommitment),
  },
};
const usdt = chain.tokens.find(token => token.symbol === "USDT");
const units = amount => BigInt(amount) * 10n ** BigInt(usdt.decimals);

const africa = sdk.createUserKeyring();
const asia = sdk.createUserKeyring();
const asiaAddress = sdk.getPayAddressFromKeyring(asia);
report("Private address is valid", sdk.isValidPayAddress(asiaAddress));

const discoveryKey = toHex(africa.discoveryKeyPair.privateKey);
await attempt("Read private balance", async () => {
  await request("POST", `${INDEXER}/add_key`, {
    public_key: toHex(africa.discoveryKeyPair.publicKey),
    secret_key: discoveryKey,
  });
  const { resources } = await request("GET", `${INDEXER}/tags`, null, { "x-discovery-key": discoveryKey });
  return `${resources.length} notes`;
});

const builder = await sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);
const wallet = privateKeyToAccount(generatePrivateKey()).address;
const minted = builder.client.createMintResources({
  userAddress: wallet,
  forwarderAddress: chain.forwarderAddress,
  token: usdt.address,
  quantity: units(10),
  keyring: africa,
});
const deposit = builder.buildMintParameters(
  minted,
  {
    deadline: Math.floor(Date.now() / 1000) + 3600,
    nonce: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64"),
    signature: `0x${"00".repeat(65)}`, // placeholder: enough for a quote, not for a payment
  },
  wallet,
  usdt.address,
  africa,
);

const api = `${PAY}/transactions/${chain.network}`;
await attempt("Deposit fee quote", async () => {
  const quote = await request("POST", `${api}/estimate-fee`, { feeToken: usdt.address, transaction: toWire(deposit) });
  return `base ${quote.baseFee}, percentage ${quote.percentageFee} ${quote.token.symbol}`;
});

// Pretend the unsubmitted deposit is already owned, to exercise the transfer code.
const [{ resource }] = sdk.getOwnedCreatedResources(
  sdk.getCreatedResources(deposit),
  africa.encryptionKeyPair.publicKey,
);
await attempt("Build private transfer and estimate time", async () => {
  const resolved = new sdk.ParametersDraftResolver(
    builder,
    sdk.extractUserPublicKeys(africa),
    africa.nullifierKeyPair.nk,
    chain,
  )
    .addReceiver({
      type: "AnomaAddress",
      userPublicKeys: sdk.decodePayAddress(asiaAddress),
      token: usdt,
      quantity: units(3),
    })
    .build([
      {
        ...resource,
        chainId: BSC,
        network: chain.network,
        erc20TokenAddress: usdt.address,
        forwarder: chain.forwarderAddress,
      },
    ]);
  const transfer = new sdk.PayloadBuilder(resolved).withAuthorization(africa.authorityKeyPair.privateKey).build();
  const { estimatedTotalSeconds } = await request("POST", `${api}/estimate-duration`, toWire(transfer));
  return `about ${Math.round(estimatedTotalSeconds)} seconds`;
});

console.log("\nNo transaction was submitted.");
process.exitCode = failed ? 1 : 0;
