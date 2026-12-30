// Talks to AnomaPay on BNB Chain. Prices and builds settlements with throwaway
// keys. Nothing in this file can submit a transaction.
import * as sdk from "@anomaorg/anoma-app-sdk";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { hexToBytes, toHex } from "viem";

const PAY = "https://pay.v2.prod.heliax.app";
const INDEXER = "https://galileo.v2.prod.heliax.app";
const BSC = 56;

async function request(method, url, body, headers = {}) {
  const response = await fetch(url, {
    method,
    headers: { ...(body && { "content-type": "application/json" }), ...headers },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  const text = await response.text();
  if (response.status === 451) throw new Error("AnomaPay is not available in this region.");
  if (!response.ok) throw new Error(`AnomaPay returned HTTP ${response.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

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

async function readConfig() {
  const { configurations } = await request("GET", `${PAY}/configuration/all`);
  const config = configurations.find(c => c.chainId === BSC);
  if (!config?.enabled) throw new Error("AnomaPay is not enabled on BNB Chain right now.");
  return config;
}

/** Every token one private address can hold on BNB Chain. */
export async function listTokens() {
  const { tokens } = await readConfig();
  return tokens.map(({ symbol, name, decimals, address }) => ({ symbol, name, decimals, address }));
}

export async function connect() {
  const config = await readConfig();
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
  if (!usdt) throw new Error("AnomaPay does not list USDT on BNB Chain right now.");
  const builder = await sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);
  return { chain, usdt, builder };
}

export const createKeys = () => sdk.createUserKeyring();
export const addressOf = keys => sdk.getPayAddressFromKeyring(keys);
/** A fresh private address. Its keys are thrown away, so nobody could spend from it. */
export async function newAddress() {
  await sdk.initSdk();
  return addressOf(createKeys());
}
export const isValidAddress = address => sdk.isValidPayAddress(address);

/** Registers a throwaway viewing key with the indexer and counts its private notes. */
export async function readNotes(keys) {
  const secret = toHex(keys.discoveryKeyPair.privateKey);
  await request("POST", `${INDEXER}/add_key`, {
    public_key: toHex(keys.discoveryKeyPair.publicKey),
    secret_key: secret,
  });
  const { resources } = await request("GET", `${INDEXER}/tags`, null, { "x-discovery-key": secret });
  return resources.length;
}

/**
 * Builds a deposit and a private transfer for `amount` micro-dollars of USDT and
 * asks AnomaPay for the deposit fee and the expected timing. Does not submit.
 */
export async function priceSettlement({ chain, usdt, builder }, sender, receiverAddress, amount) {
  const quantity = (amount * 10n ** BigInt(usdt.decimals)) / 1_000_000n;
  const wallet = privateKeyToAccount(generatePrivateKey()).address;
  const nonce = crypto.getRandomValues(new Uint8Array(32));
  const deposit = builder.buildMintParameters(
    builder.client.createMintResources({
      userAddress: wallet, forwarderAddress: chain.forwarderAddress, token: usdt.address, quantity, keyring: sender,
    }),
    {
      deadline: Math.floor(Date.now() / 1000) + 3600,
      nonce: btoa(String.fromCharCode(...nonce)), // base64: hex is rejected
      signature: `0x${"00".repeat(65)}`, // placeholder: enough for a quote, not for a payment
    },
    wallet, usdt.address, sender,
  );

  // Treat the unsubmitted deposit as owned, so the transfer can be built and signed.
  const [{ resource }] = sdk.getOwnedCreatedResources(
    sdk.getCreatedResources(deposit), sender.encryptionKeyPair.publicKey,
  );
  const resolved = new sdk.ParametersDraftResolver(
    builder, sdk.extractUserPublicKeys(sender), sender.nullifierKeyPair.nk, chain,
  )
    .addReceiver({
      type: "AnomaAddress", userPublicKeys: sdk.decodePayAddress(receiverAddress), token: usdt, quantity,
    })
    .build([{
      ...resource, chainId: chain.chainId, network: chain.network,
      erc20TokenAddress: usdt.address, forwarder: chain.forwarderAddress,
    }]);
  const transfer = new sdk.PayloadBuilder(resolved).withAuthorization(sender.authorityKeyPair.privateKey).build();

  const api = `${PAY}/transactions/${chain.network}`;
  const [fee, depositTime, transferTime] = await Promise.all([
    request("POST", `${api}/estimate-fee`, { feeToken: usdt.address, transaction: toWire(deposit) }),
    request("POST", `${api}/estimate-duration`, toWire(deposit)),
    request("POST", `${api}/estimate-duration`, toWire(transfer)),
  ]);
  const unit = 10n ** BigInt(usdt.decimals);
  return {
    depositFee: ((BigInt(fee.baseFee) + BigInt(fee.percentageFee)) * 1_000_000n + unit - 1n) / unit,
    depositSeconds: Math.round(depositTime.estimatedTotalSeconds),
    transferSeconds: Math.round(transferTime.estimatedTotalSeconds),
  };
}
