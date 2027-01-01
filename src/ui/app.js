import "@fontsource-variable/host-grotesk";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/newsreader/wght-italic.css";
import "../style.css";
import { $ } from "./dom.js";
import { startLanguage } from "./language.js";
import { useLiveRates, whileOpen } from "./live.js";
import { drawNetwork, startNetwork } from "./network.js";
import { checkOwner, isOwner } from "./owner.js";
import { drawPayments } from "./payments.js";
import { openRates, refreshRates, startRates } from "./rates.js";
import { drawReceipt, selectReceipt, startReceipts } from "./receipts.js";
import { drawSend, startAgain, startSend } from "./send.js";
import { store } from "./store.js";
import { say } from "./words.js";
import { openWallet, startWallet } from "./wallet.js";

const views = ["send", "rates", "network", "wallet", "payments", "receipts"];
const ownerOnly = ["network", "wallet"];

function showView() {
  const name = location.hash.slice(1);
  if (name === "main") return; // the skip link
  const view = views.includes(name) && (isOwner() || !ownerOnly.includes(name)) ? name : "send";
  for (const other of views) $(`view-${other}`).hidden = other !== view;
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === `#${view}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (view === "wallet") openWallet();
  if (view === "rates") openRates();
  window.scrollTo(0, 0);
}

function openReceipt(id) {
  selectReceipt(id);
  location.hash = "receipts";
}

function draw() {
  drawSend();
  drawNetwork();
  drawPayments(openReceipt);
  drawReceipt();
}

await startLanguage();
// Wait briefly for live rates. On a slow connection, start with the saved ones and update when they arrive.
const live = useLiveRates();
await Promise.race([live, new Promise(done => setTimeout(done, 1_500))]);
startSend(openReceipt);
startNetwork();
startReceipts();
startRates();
startWallet();
$("reset").addEventListener("click", () => {
  if (!confirm(say("Reset the demo? This clears your test payments."))) return;
  store.reset();
  startAgain();
  location.hash = "send";
});
store.onChange(draw);
window.addEventListener("hashchange", async () => { await checkOwner(); showView(); });
await checkOwner();
draw();
showView();
live.then(draw);
whileOpen(async () => {
  await useLiveRates();
  drawSend();
  if (!$("view-rates").hidden) refreshRates();
});
