// Real published prices from 31 December 2026, used until live rates load, or if they cannot.
// Sources, and the few numbers that are still our own estimates, are in docs/prices.md.
// The payments and partners are simulated, and no partner has quoted us these prices.
import { usd } from "./money.js";

const rate = perUsd => usd(perUsd);

// perUsd: the market (parallel) rate in Africa, and the mid-market rate in Asia.
// bankPerUsd: the lower rate a bank may offer, where the gap is large enough to matter.
// partnerBps: what the local partner charges to collect or pay out on matched money (our estimate).
// via: the country whose partner handles this one. fullOnly: payments are never offset.
// maxMinor: the largest single payment. Sources are in docs/verification.md.
export const countries = {
  NG: { name: "Nigeria", region: "africa", partnerBps: 40, currency: { code: "NGN", symbol: "₦", name: "naira", decimals: 2, perUsd: rate(1489.04), bankPerUsd: rate(1388.11) } },
  GH: { name: "Ghana", region: "africa", partnerBps: 40, currency: { code: "GHS", symbol: "GH₵", name: "cedi", decimals: 2, perUsd: rate(12.5), bankPerUsd: rate(11.96) } },
  KE: { name: "Kenya", region: "africa", partnerBps: 35, currency: { code: "KES", symbol: "KSh ", name: "shillings", decimals: 2, perUsd: rate(130.3) } },
  HK: { name: "Hong Kong", region: "asia", partnerBps: 20, currency: { code: "HKD", symbol: "HK$", name: "Hong Kong dollars", decimals: 2, perUsd: rate(7.841) } },
  CN: { name: "China", region: "asia", via: "HK", fullOnly: true, currency: { code: "CNY", symbol: "¥", name: "yuan", decimals: 2, perUsd: rate(6.6754) } },
  IN: { name: "India", region: "asia", via: "HK", fullOnly: true, maxMinor: 250_000_000n, currency: { code: "INR", symbol: "₹", name: "rupees", decimals: 2, perUsd: rate(93.7666) } },
  PK: { name: "Pakistan", region: "asia", via: "HK", fullOnly: true, currency: { code: "PKR", symbol: "Rs ", name: "rupees", decimals: 2, perUsd: rate(276.4742) } },
  VN: { name: "Vietnam", region: "asia", via: "HK", fullOnly: true, currency: { code: "VND", symbol: "₫", name: "dong", decimals: 0, perUsd: rate(25_947.58) } },
};

export const pairwayBps = 30;

// Asia: 0.5% to change USDT and dollars, plus 0.5% to change dollars and local money.
// Africa: nothing extra, because the market rate already includes the cost of buying dollars.
const bps = { NG: 0, GH: 0, KE: 0, HK: 100, CN: 100, IN: 100, PK: 100, VN: 100 };

// viaPool: the money joins the shared pool that partners settle through AnomaPay.
// fixed: the published price of a local payout, or of an international bank (SWIFT) transfer.
export const routes = [
  { id: "private", name: "Private transfer", viaPool: true, fixed: usd(3), minutes: 60, bps },
  { id: "bank", name: "Bank transfer", viaPool: false, fixed: usd(45), minutes: 4_320, bps },
];

export const matchedMinutes = 30;

// Test money given to each simulated wallet, in dollars' worth.
export const opening = {
  customer: usd(100_000),
  partnerCash: usd(25_000),
  partnerUsdt: usd(20_000),
  partnerPrivate: usd(5_000),
};

export const config = { countries, routes, pairwayBps, matchedMinutes, opening };

// Demo payments that give the pool something to match against.
export const openingOrders = [
  { from: "HK", to: "NG", sendMinor: 1_680_000n, recipientName: "Lagos Sesame Co", invoice: "INV-1101" },
  { from: "HK", to: "NG", sendMinor: 1_600_000n, recipientName: "Kano Leather Works", invoice: "INV-1102" },
  { from: "KE", to: "HK", sendMinor: 32_000_000n, recipientName: "Harbour Tools Ltd", invoice: "INV-1103" },
  { from: "KE", to: "CN", sendMinor: 23_400_000n, recipientName: "Yiwu Lighting Co", invoice: "INV-1104" },
];
