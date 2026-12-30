import { $, el } from "./dom.js";
import { say, sayError } from "./words.js";

const short = (text, ends) => `${text.slice(0, ends)}...${text.slice(-ends)}`;
let tokens = null; // what AnomaPay supports right now
let bnb = null;
let connected = null;
let loading = null;
let request = 0;
let walletCode = null;

function drawTokens() {
  const words = $("token-search").value.trim().toLowerCase();
  const held = token => (token.balance > 0n ? 1 : 0);
  const list = (tokens ?? [])
    .filter(t => `${t.symbol} ${t.name}`.toLowerCase().includes(words))
    .toSorted((a, b) => held(b) - held(a));
  $("tokens").replaceChildren(
    ...(connected && bnb !== null && "bnb".includes(words)
      ? [el("li", {}, el("div", {}, el("strong", {}, "BNB"), el("span", {}, say("Pays network fees"))), el("b", {}, say(walletCode.showBalance(bnb, 18))))] : []),
    ...list.map(t => el("li", {},
      el("div", {}, el("strong", {}, t.symbol), el("span", {}, t.name)),
      connected && el("b", {}, t.balance === undefined ? "..." : say(walletCode.showBalance(t.balance, t.decimals))))));
  if (tokens && !$("tokens").children.length) $("tokens").replaceChildren(el("li", { class: "empty" }, say("No token matches that.")));
}

async function newAddress() {
  $("new-address").disabled = true;
  $("address-status").textContent = say("Making an address...");
  try {
    const { newAddress: make } = await import("../anomapay.js");
    const address = await make();
    $("private-address").textContent = short(address, 14);
    $("address-status").textContent = say("New address made. It cannot be linked to the last one by looking at it.");
  } catch (error) {
    $("address-status").textContent = say("Could not make an address. {error}", { error: sayError(error) });
  } finally {
    $("new-address").disabled = false;
  }
}

async function connect(wallet) {
  const mine = ++request;
  $("wallet-status").textContent = say("Open {name} to approve.", { name: say(wallet.name) });
  try {
    const address = await walletCode.askAddress(wallet);
    if (mine !== request) return;
    connected = { name: wallet.name, address };
    bnb = null;
    tokens = tokens?.map(({ balance, ...token }) => token);
    drawConnection();
    $("wallet-status").textContent = say("Reading balances...");
    await openWallet();
    if (!tokens) throw new Error("The token list did not load. Disconnect and try again.");
    const result = await walletCode.readBalances(walletCode.bnbChain(), address, tokens);
    if (mine !== request) return;
    ({ bnb, tokens } = result);
    $("wallet-status").textContent = say("Balances read from BNB Chain. {held} of {all} tokens held.", { held: tokens.filter(t => t.balance > 0n).length, all: tokens.length });
    drawTokens();
  } catch (error) {
    if (mine === request) $("wallet-status").textContent = sayError(error);
  }
}

function disconnect() {
  request++;
  connected = null;
  bnb = null;
  tokens = tokens?.map(({ balance, ...token }) => token);
  $("wallet-status").textContent = say("Disconnected here. To remove access fully, do it in your wallet too.");
  drawConnection();
  drawTokens();
}

let wallets = [];
function drawConnection() {
  $("wallets").replaceChildren(...(connected
    ? [el("p", { class: "account" }, el("strong", {}, say(connected.name)), el("span", {}, short(connected.address, 6))),
      el("button", { type: "button", class: "secondary", onclick: disconnect }, say("Disconnect"))]
    : wallets.length
      ? wallets.map(w => el("button", { type: "button", class: "secondary", onclick: () => connect(w) }, say("Connect {name}", { name: say(w.name) })))
      : [el("p", { class: "empty" }, say("No wallet found in this browser. The rest of the demo works without one."))]));
}

/** Loads the wallet code and token list the first time this screen opens. */
export function openWallet() {
  loading ??= (async () => {
    $("token-status").textContent = say("Loading tokens...");
    try {
      const [anoma, wallet] = await Promise.all([import("../anomapay.js"), import("../wallet.js")]);
      if (!walletCode) {
        walletCode = wallet;
        walletCode.findWallets(window, found => { wallets = found; drawConnection(); });
      }
      tokens = await anoma.listTokens();
      $("token-status").textContent = say("{n} tokens supported by AnomaPay on BNB Chain right now.", { n: tokens.length });
      if ($("private-address").textContent === "") newAddress();
    } catch (error) {
      loading = null; // try again next time
      $("token-status").textContent = say("Could not load tokens. {error}", { error: sayError(error) });
    }
    drawTokens();
  })();
  return loading;
}

export function startWallet() {
  drawConnection();
  $("new-address").addEventListener("click", newAddress);
  $("token-search").addEventListener("input", drawTokens);
}
