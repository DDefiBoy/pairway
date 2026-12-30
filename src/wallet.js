// Connects a browser wallet to look at it, never to spend from it.
// The only thing asked of the wallet is its address. Nothing here can sign or send.
import { createPublicClient, erc20Abi, formatUnits, getAddress, http } from "viem";
import { bsc } from "viem/chains";

/**
 * Finds every wallet installed in this browser, using the EIP-6963 standard.
 * `page` is the browser window. Wallets answer straight away, so the list fills as they do.
 */
export function findWallets(page, onChange) {
  const found = new Map();
  page.addEventListener("eip6963:announceProvider", ({ detail }) => {
    if (typeof detail?.info?.uuid !== "string" || typeof detail.provider?.request !== "function") return;
    found.set(detail.info.uuid, { name: String(detail.info.name).slice(0, 40), provider: detail.provider });
    onChange([...found.values()]);
  });
  page.dispatchEvent(new Event("eip6963:requestProvider"));
  // Older wallets do not announce themselves.
  if (!found.size && page.ethereum) onChange([{ name: "Browser wallet", provider: page.ethereum }]);
}

/** Asks the wallet for its address. The wallet shows its own approval window. */
export async function askAddress({ provider }) {
  try {
    const [address] = await provider.request({ method: "eth_requestAccounts" });
    if (!address) throw new Error("The wallet did not share an address.");
    return getAddress(address);
  } catch (error) {
    if (error?.code === 4001) throw new Error("You cancelled the connection.");
    if (error?.code === -32002) throw new Error("Your wallet is already asking. Open it to answer.");
    throw error;
  }
}

export const bnbChain = () => createPublicClient({ chain: bsc, transport: http(undefined, { timeout: 20_000 }) });

/**
 * Reads BNB and every listed token for one address.
 * A token that cannot be read gets a null balance, so it is never shown as zero.
 */
export async function readBalances(client, address, tokens) {
  const [bnb, results] = await Promise.all([
    client.getBalance({ address }),
    client.multicall({
      contracts: tokens.map(token => ({ address: token.address, abi: erc20Abi, functionName: "balanceOf", args: [address] })),
    }),
  ]);
  return {
    bnb,
    tokens: tokens.map((token, i) => ({ ...token, balance: results[i].status === "success" ? results[i].result : null })),
  };
}

/** A balance for display: at most six decimals, rounded down, and never a tiny amount shown as zero. */
export function showBalance(balance, decimals) {
  if (balance === null) return "Could not read";
  if (balance === 0n) return "0";
  const [whole, fraction = ""] = formatUnits(balance, decimals).split(".");
  const short = fraction.slice(0, 6).replace(/0+$/, "");
  if (whole === "0" && !short) return "Less than 0.000001";
  return whole.replace(/\B(?=(\d{3})+$)/g, ",") + (short && `.${short}`);
}
