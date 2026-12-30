// SAMPLE DATA. Every rate, fee and payment here is invented for the demo.
// None of it is a quote from a real partner.
import { usd } from "./money.js";

const rate = perUsd => usd(perUsd);

// partnerBps: what the local partner charges to collect or pay out on matched money.
// via: the country whose partner handles this one. fullOnly: payments are never offset.
// maxMinor: the largest single payment. Sources are in docs/verification.md.
export const countries = {
  NG: { name: "Nigeria", region: "africa", partnerBps: 40, currency: { code: "NGN", symbol: "₦", name: "naira", decimals: 2, perUsd: rate(1400) } },
  GH: { name: "Ghana", region: "africa", partnerBps: 40, currency: { code: "GHS", symbol: "GH₵", name: "cedi", decimals: 2, perUsd: rate(12) } },
  KE: { name: "Kenya", region: "africa", partnerBps: 35, currency: { code: "KES", symbol: "KSh ", name: "shillings", decimals: 2, perUsd: rate(130) } },
  HK: { name: "Hong Kong", region: "asia", partnerBps: 20, currency: { code: "HKD", symbol: "HK$", name: "Hong Kong dollars", decimals: 2, perUsd: rate(7.8) } },
  CN: { name: "China", region: "asia", via: "HK", fullOnly: true, currency: { code: "CNY", symbol: "¥", name: "yuan", decimals: 2, perUsd: rate(7.1) } },
  IN: { name: "India", region: "asia", via: "HK", fullOnly: true, maxMinor: 250_000_000n, currency: { code: "INR", symbol: "₹", name: "rupees", decimals: 2, perUsd: rate(88) } },
  PK: { name: "Pakistan", region: "asia", via: "HK", fullOnly: true, currency: { code: "PKR", symbol: "Rs ", name: "rupees", decimals: 2, perUsd: rate(280) } },
  VN: { name: "Vietnam", region: "asia", via: "HK", fullOnly: true, currency: { code: "VND", symbol: "₫", name: "dong", decimals: 0, perUsd: rate(26_000) } },
};

export const pairwayBps = 30;

// Cost is priced per country, not per pair, so a new country is one new entry.
// viaPool: the money joins the shared pool that partners settle through AnomaPay.
export const routes = [
  { id: "private", name: "Private transfer", viaPool: true, fixed: usd(0.5), minutes: 60, bps: { NG: 250, GH: 180, KE: 120, HK: 40, CN: 90, IN: 100, PK: 130, VN: 110 } },
  { id: "broker", name: "Currency broker", viaPool: false, fixed: usd(12), minutes: 1_440, bps: { NG: 200, GH: 170, KE: 130, HK: 50, CN: 110, IN: 120, PK: 150, VN: 130 } },
  { id: "bank", name: "Bank transfer", viaPool: false, fixed: usd(45), minutes: 4_320, bps: { NG: 150, GH: 160, KE: 110, HK: 60, CN: 90, IN: 100, PK: 140, VN: 120 } },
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
