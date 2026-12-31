import { hubOf, matchable, partnerTransfers, positions, quote as price } from "./engine.js";
import { InsufficientFunds, Ledger } from "./ledger.js";
import { fromUsd, max, min, toUsd, usd } from "./money.js";

const USDT = "USDT"; // held in micro-dollars
const VERSION = 4;
const QUOTE_LIFETIME = 5 * 60_000;
// Deposits and withdrawals are public, so they use round blocks.
// An exact amount would let an observer link it to one settlement.
const TOP_UP_BLOCK = usd(5_000);
const CASH_OUT_BLOCK = usd(1_000);
const SMALLEST_PART = usd(1);

const roundUp = (amount, block) => ((amount + block - 1n) / block) * block;

export const customer = code => `customer:${code}`;
export const recipient = code => `recipient:${code}`;
export const partner = code => `partner:${code}`;
export const privateWallet = code => `private:${code}`;

/**
 * Runs payments from start to finish using simulated wallets.
 * Nothing here connects to a blockchain, a bank or a real wallet.
 */
export class Pairway {
  constructor(config, { state, now = Date.now } = {}) {
    this.config = config;
    this.now = now;
    if (state) {
      if (state.version !== VERSION) throw new Error("Saved data is from a different version.");
      this.state = state;
      this.state.ledger = new Ledger(state.ledger.accounts, state.ledger.entries);
      const unbalanced = Object.values(this.ledger.totals()).some(total => total !== 0n);
      if (unbalanced) throw new Error("Saved data does not balance.");
    } else {
      this.state = { version: VERSION, ledger: new Ledger(), payments: [], quotes: {}, rounds: [], publicLog: [], nextQuote: 1 };
      this.#fund();
    }
  }

  get ledger() { return this.state.ledger; }
  get payments() { return this.state.payments; }

  #country(code) {
    const country = Object.hasOwn(this.config.countries, code) && this.config.countries[code];
    if (!country) throw new RangeError("Choose a supported country.");
    return country;
  }

  #currency(code) { return this.#country(code).currency; }

  /** The wallet of the partner that serves a country. */
  #partner(code) { return partner(hubOf(this.config.countries, code)); }

  /** The currencies a partner holds: its own, plus those of the countries it serves. */
  currenciesOf(hub) {
    const { countries } = this.config;
    return Object.keys(countries).filter(code => hubOf(countries, code) === hub).map(code => countries[code].currency);
  }

  #fund() {
    const { countries, opening } = this.config;
    for (const [code, { currency }] of Object.entries(countries)) {
      const local = amount => fromUsd(amount, currency);
      this.ledger.move("outside:test-money", customer(code), currency.code, local(opening.customer), "Test money");
      this.ledger.move("outside:test-money", this.#partner(code), currency.code, local(opening.partnerCash), "Test money");
      if (hubOf(countries, code) !== code) continue;
      this.ledger.move("outside:test-money", partner(code), USDT, opening.partnerUsdt, "Test money");
      this.ledger.move("outside:test-money", privateWallet(code), USDT, opening.partnerPrivate, "Test money");
    }
  }

  /** Runs a change completely or not at all. */
  #atomic(change) {
    const before = structuredClone({ ...this.state, ledger: { accounts: this.ledger.accounts, entries: this.ledger.entries } });
    try {
      return change();
    } catch (error) {
      this.state = { ...before, ledger: new Ledger(before.ledger.accounts, before.ledger.entries) };
      throw error;
    }
  }

  /** Payments whose pooled part has not been settled between partners yet. */
  openPayments() {
    return this.payments.filter(p => p.status !== "refunded" && p.round === null && p.pooled > 0n);
  }

  positions() { return positions(this.openPayments(), this.config.countries); }

  /** What partners would send each other if they settled now. */
  transfers() { return partnerTransfers(this.openPayments(), this.config.countries); }

  matchable(from, to) { return matchable(this.positions(), from, to); }

  #price(from, to, sendMinor) {
    return price({ ...this.config, payments: this.openPayments(), from, to, sendMinor });
  }

  /** Prices a payment without holding it. Good for showing costs while someone types. */
  preview({ from, to, sendMinor }) { return this.#price(from, to, sendMinor); }

  /** Finds the smallest payment that delivers at least this much. */
  previewReceive({ from, to, receiveMinor }) {
    if (receiveMinor <= 0n) throw new RangeError("Enter an amount above zero.");
    const price = sendMinor => {
      try {
        return this.#price(from, to, sendMinor);
      } catch (error) {
        if (/too small/.test(error.message)) return null; // not enough yet
        throw error;
      }
    };
    const enough = q => q !== null && q.receiveMinor >= receiveMinor;
    let low = 0n;
    let high = max(1n, fromUsd(toUsd(receiveMinor, this.#currency(to)), this.#currency(from)));
    while (!enough(price(high))) { low = high; high = (high * 11n) / 10n + 1n; }
    while (high - low > 1n) {
      const middle = (low + high) / 2n;
      if (enough(price(middle))) high = middle; else low = middle;
    }
    return price(high);
  }

  /** Holds a price for five minutes. */
  quote({ from, to, sendMinor }) {
    const priced = this.#price(from, to, sendMinor);
    const now = this.now();
    for (const [id, old] of Object.entries(this.state.quotes)) if (old.expires <= now) delete this.state.quotes[id];
    const id = `Q-${this.state.nextQuote++}`;
    this.state.quotes[id] = { from, to, sendMinor, receiveMinor: priced.receiveMinor, expires: now + QUOTE_LIFETIME };
    return { id, expires: now + QUOTE_LIFETIME, ...priced };
  }

  /**
   * Accepts a quote, collects the money and pays the recipient.
   * Sending the same requestId again returns the first payment instead of paying twice.
   */
  send({ quoteId, requestId, recipientName = "", invoice = "" }) {
    if (!requestId) throw new RangeError("A request ID is required.");
    const repeat = this.payments.find(p => p.requestId === requestId);
    if (repeat) {
      if (repeat.quoteId !== quoteId) throw new RangeError("This request ID was used for another payment.");
      return repeat;
    }
    const held = Object.hasOwn(this.state.quotes, quoteId) && this.state.quotes[quoteId];
    if (!held || held.expires <= this.now()) throw new RangeError("This price has expired. Get a new one.");

    return this.#atomic(() => {
      const { from, to, sendMinor } = held;
      const q = this.#price(from, to, sendMinor);
      if (q.receiveMinor < held.receiveMinor) throw new RangeError("The price has changed. Get a new one.");
      delete this.state.quotes[quoteId];
      const payment = {
        id: `P-${1001 + this.payments.length}`, requestId, quoteId, from, to, recipientName, invoice, sendMinor,
        receiveMinor: q.receiveMinor, gross: q.gross, payout: q.payout, cost: q.cost, saved: q.saved,
        matched: q.matched, pooled: q.pooled, routeId: q.route?.id ?? null, routeName: q.route?.name ?? null, full: q.full,
        createdAt: this.now(), status: "waiting", round: null,
      };
      this.payments.push(payment);
      this.#collect(payment, q);
      this.#payOut(payment);
      return payment;
    });
  }

  #collect(payment, q) {
    const { from, to, id } = payment;
    const source = this.#currency(from);
    const target = this.#currency(to);
    const take = (account, amount, reason) =>
      this.ledger.move(this.#partner(from), account, source.code, fromUsd(amount, source), `${id}: ${reason}`);

    this.ledger.move(customer(from), this.#partner(from), source.code, payment.sendMinor, `${id}: collected`);

    const fromBps = BigInt(this.#country(from).partnerBps ?? 0);
    const toBps = BigInt(this.#country(to).partnerBps ?? 0);
    const fromShare = fromBps + toBps ? (q.matchFee * fromBps) / (fromBps + toBps) : 0n;
    take("fees:pairway", q.serviceFee, "Pairway fee");
    take(`fees:${this.#partner(from)}`, fromShare, "partner fee");
    take(`fees:${this.#partner(to)}`, q.matchFee - fromShare, "partner fee");
    if (q.route) take(`fees:route:${q.route.id}`, q.routeFee, "route fee");

    // Bank and broker money goes around the pool, straight to the paying partner.
    const direct = q.payout - q.pooled;
    if (direct > 0n) {
      const carrier = `outside:route:${q.route.id}`;
      take(carrier, direct, `sent by ${q.route.name}`);
      const arriving = payment.receiveMinor - fromUsd(q.pooled, target);
      this.ledger.move(carrier, this.#partner(to), target.code, arriving, `${id}: arrived by ${q.route.name}`);
    }
  }

  /** Pays the recipient if the partner has the cash. Otherwise the payment waits. */
  #payOut(payment) {
    const { code } = this.#currency(payment.to);
    try {
      this.ledger.move(this.#partner(payment.to), recipient(payment.to), code, payment.receiveMinor, `${payment.id}: paid out`);
      payment.status = "paid";
      return true;
    } catch (error) {
      if (!(error instanceof InsufficientFunds)) throw error;
      return false;
    }
  }

  /** Returns everything, fees included. Only for payments that have not been paid out or settled. */
  refund(id) {
    const payment = this.payments.find(p => p.id === id);
    if (!payment) throw new RangeError("Payment not found.");
    if (payment.status !== "waiting" || payment.round !== null) throw new RangeError("This payment can no longer be refunded.");
    if (payment.payout > payment.pooled) throw new RangeError("Part of this payment has already left by bank or broker.");
    return this.#atomic(() => {
      const entries = this.ledger.entries.filter(entry => entry.reason.startsWith(`${id}: `));
      for (const { from, to, currency, amount } of entries.toReversed()) {
        this.ledger.move(to, from, currency, amount, `${id}: refunded`);
      }
      payment.status = "refunded";
      return payment;
    });
  }

  /**
   * Settles what partners owe each other through a simulated private pool,
   * then pays out anything that was waiting for cash.
   */
  settle() {
    const open = this.openPayments();
    if (!open.length) throw new RangeError("There is nothing to settle.");
    return this.#atomic(() => {
      const transfers = this.transfers();
      const round = { id: `S-${this.state.rounds.length + 1}`, at: this.now(), transfers, payments: open.map(p => p.id) };

      this.#sendAll(transfers, round.id);
      for (const payment of open) payment.round = round.id;
      this.state.rounds.push(round);
      round.paidOut = this.#payWaiting(round.id);
      return round;
    });
  }

  /**
   * Makes every transfer. A partner may need money it is about to receive, so one that
   * cannot send everything yet sends what it has and finishes after the others have paid.
   */
  #sendAll(transfers, reason) {
    let waiting = transfers.map(t => ({ ...t, left: t.amount }));
    while (waiting.length) {
      let moved = false;
      for (const t of waiting) {
        const amount = min(t.left, this.#spendable(t.from));
        if (amount < min(t.left, SMALLEST_PART)) continue;
        this.#topUp(t.from, amount, reason);
        this.ledger.move(privateWallet(t.from), privateWallet(t.to), USDT, amount, `${reason}: private transfer`);
        // What an outsider would see: that something happened, not who or how much.
        this.state.publicLog.push({ round: reason, type: "transfer" });
        t.left -= amount;
        moved = true;
      }
      if (!moved) throw new RangeError("Partners do not have enough money to settle.");
      waiting = waiting.filter(t => t.left > 0n);
    }
  }

  #spendable(code) {
    return this.currenciesOf(code).reduce(
      (sum, currency) => sum + toUsd(this.ledger.balance(partner(code), currency.code), currency),
      this.ledger.balance(partner(code), USDT) + this.ledger.balance(privateWallet(code), USDT));
  }

  /** Adds public USDT to a partner's private wallet, buying more with local cash if needed. */
  #topUp(code, needed, reason) {
    const inPrivate = this.ledger.balance(privateWallet(code), USDT);
    if (needed <= inPrivate) return;
    const amount = min(roundUp(needed - inPrivate, TOP_UP_BLOCK), this.#spendable(code) - inPrivate);
    let toBuy = max(0n, amount - this.ledger.balance(partner(code), USDT));
    for (const currency of this.currenciesOf(code)) {
      const part = min(toBuy, toUsd(this.ledger.balance(partner(code), currency.code), currency));
      this.ledger.move(partner(code), "outside:market", currency.code, fromUsd(part, currency), `${reason}: bought USDT`);
      this.ledger.move("outside:market", partner(code), USDT, part, `${reason}: bought USDT`);
      toBuy -= part;
    }
    this.ledger.move(partner(code), privateWallet(code), USDT, amount, `${reason}: deposit`);
    this.state.publicLog.push({ round: reason, type: "deposit", wallet: partner(code), amount });
  }

  #payWaiting(reason) {
    const paid = [];
    for (const payment of this.payments.filter(p => p.status === "waiting")) {
      if (!this.#payOut(payment)) {
        this.#cashOut(payment.to, payment.receiveMinor, reason);
        if (!this.#payOut(payment)) continue;
      }
      paid.push(payment.id);
    }
    return paid;
  }

  /** Moves private USDT back to local cash, only as much as a payout needs. */
  #cashOut(code, neededMinor, reason) {
    const currency = this.#currency(code);
    const hub = hubOf(this.config.countries, code);
    const missing = neededMinor - this.ledger.balance(partner(hub), currency.code);
    const wanted = roundUp(toUsd(missing, currency) + 1n, CASH_OUT_BLOCK);
    const amount = min(wanted, this.ledger.balance(privateWallet(hub), USDT));
    if (amount === 0n) return;
    this.ledger.move(privateWallet(hub), partner(hub), USDT, amount, `${reason}: withdrawal`);
    this.ledger.move(partner(hub), "outside:market", USDT, amount, `${reason}: sold USDT`);
    this.ledger.move("outside:market", partner(hub), currency.code, fromUsd(amount, currency), `${reason}: sold USDT`);
    this.state.publicLog.push({ round: reason, type: "withdrawal", wallet: partner(hub), amount });
  }

  /** Everything a partner holds, in micro-dollars. */
  partnerValue(code) { return this.#spendable(code); }
}

/** Saves state as text. BigInt values are tagged because JSON cannot hold them. */
export const serialize = pairway =>
  JSON.stringify(pairway.state, (key, value) => (typeof value === "bigint" ? { $big: value.toString() } : value));

export const deserialize = text =>
  JSON.parse(text, (key, value) => (value && typeof value === "object" && typeof value.$big === "string" ? BigInt(value.$big) : value));
