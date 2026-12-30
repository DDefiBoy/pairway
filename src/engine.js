import { feeBps, format, fromUsd, max, min, toUsd } from "./money.js";

/** The country whose partner handles this one. China, for example, is handled from Hong Kong. */
export const hubOf = (countries, code) => countries[code].via ?? code;

/** Some countries do not let payment firms offset payments, so these are always sent in full. */
export const sentInFull = (countries, from, to) => Boolean(countries[from].fullOnly || countries[to].fullOnly);

/**
 * What each country's partner owes the pool.
 * Positive: it collected more than it must pay out. Negative: it is short.
 * The positions always add up to zero. Payments that must be sent in full are left out.
 */
export function positions(payments, countries) {
  const net = Object.fromEntries(Object.keys(countries).map(code => [code, 0n]));
  for (const { from, to, pooled } of payments) {
    if (sentInFull(countries, from, to)) continue;
    net[from] += pooled;
    net[to] -= pooled;
  }
  return net;
}

/** How much of a new payment can be covered by money already waiting on both sides. */
export const matchable = (net, from, to) => min(max(0n, -net[from]), max(0n, net[to]));

/** A short list of partner transfers that brings every position to zero. */
export function settle(net) {
  const bySize = (a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0);
  const entries = Object.entries(net);
  const owing = entries.filter(([, v]) => v > 0n).map(([code, v]) => ({ code, amount: v })).sort(bySize);
  const short = entries.filter(([, v]) => v < 0n).map(([code, v]) => ({ code, amount: -v })).sort(bySize);
  const transfers = [];
  for (let i = 0, j = 0; i < owing.length && j < short.length; ) {
    const amount = min(owing[i].amount, short[j].amount);
    transfers.push({ from: owing[i].code, to: short[j].code, amount });
    owing[i].amount -= amount;
    short[j].amount -= amount;
    if (owing[i].amount === 0n) i++;
    if (short[j].amount === 0n) j++;
  }
  return transfers;
}

/** Everything partners must send each other: the netted difference, then each full payment on its own. */
export function partnerTransfers(payments, countries) {
  const full = payments
    .filter(p => p.pooled > 0n && sentInFull(countries, p.from, p.to))
    .map(p => ({ from: hubOf(countries, p.from), to: hubOf(countries, p.to), amount: p.pooled, payment: p.id }));
  return [...settle(positions(payments, countries)), ...full];
}

/** Total owed before matching, and what still has to move after it. */
export function summarise(payments, countries) {
  const total = payments.reduce((sum, p) => sum + p.pooled, 0n);
  const transfers = partnerTransfers(payments, countries);
  const crossing = transfers.reduce((sum, t) => sum + t.amount, 0n);
  return { total, crossing, avoided: total - crossing, transfers };
}

function plan({ gross, matched, from, to, countries, routes, pairwayBps, matchedMinutes }) {
  const rest = gross - matched;
  const serviceFee = feeBps(gross, pairwayBps);
  const matchFee = matched ? feeBps(matched, countries[from].partnerBps + countries[to].partnerBps) : 0n;
  const finish = (route, routeFee) => {
    const cost = serviceFee + matchFee + routeFee;
    const payout = gross - cost;
    // Bank and broker money goes straight to the recipient's side, so only the matched part is pooled.
    const pooled = !route || route.viaPool ? payout : max(0n, matched - matchFee - serviceFee);
    return {
      route, matched, rest, serviceFee, matchFee, routeFee, cost, payout,
      pooled,
      minutes: Math.max(matched ? matchedMinutes : 0, route?.minutes ?? 0),
    };
  };
  if (rest === 0n) return [finish(null, 0n)];
  return routes
    .filter(route => route.bps[from] !== undefined && route.bps[to] !== undefined)
    .map(route => ({ route, fee: feeBps(rest, route.bps[from] + route.bps[to]) + route.fixed }))
    .filter(({ route, fee }) => route.viaPool || fee < rest)
    .map(({ route, fee }) => finish(route, fee))
    .filter(option => option.payout > 0n);
}

const cheapestFirst = (a, b) => (a.cost < b.cost ? -1 : a.cost > b.cost ? 1 : a.minutes - b.minutes);

/**
 * Prices a payment. Matches what it can, sends the rest by the cheapest route,
 * and never charges more than the cheapest route would without matching.
 */
export function quote({ from, to, sendMinor, payments, countries, routes, pairwayBps, matchedMinutes }) {
  if (!countries[from] || !countries[to]) throw new RangeError("Choose a supported country.");
  if (countries[from].region === countries[to].region) {
    throw new RangeError("Pairway only handles payments between Africa and Asia.");
  }
  if (sendMinor <= 0n) throw new RangeError("Enter an amount above zero.");

  const gross = toUsd(sendMinor, countries[from].currency);
  for (const [code, amount] of [[from, () => sendMinor], [to, () => fromUsd(gross, countries[to].currency)]]) {
    const { maxMinor, name, currency } = countries[code];
    if (maxMinor && amount() > maxMinor) {
      throw new RangeError(`${name} allows up to ${currency.symbol}${format(maxMinor, currency.decimals)} per payment.`);
    }
  }

  const full = sentInFull(countries, from, to);
  const matched = full ? 0n : min(gross, matchable(positions(payments, countries), from, to));
  const shared = { gross, from, to, countries, routes, pairwayBps, matchedMinutes };
  const unmatched = plan({ ...shared, matched: 0n }).sort(cheapestFirst);
  const withMatch = matched ? plan({ ...shared, matched }).sort(cheapestFirst) : [];

  const best = [...withMatch, ...unmatched].sort(cheapestFirst)[0];
  const receiveMinor = best ? fromUsd(best.payout, countries[to].currency) : 0n;
  if (receiveMinor === 0n) throw new RangeError("This amount is too small to cover the fees.");

  return {
    ...best,
    from, to, sendMinor, gross, full,
    receiveMinor,
    options: best.matched ? withMatch : unmatched,
    withoutMatching: unmatched[0] ?? null,
    saved: unmatched[0] ? unmatched[0].cost - best.cost : 0n,
  };
}
