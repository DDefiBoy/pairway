// A double-entry ledger for simulated wallets. Every move takes from one account
// and adds the same amount to another, so each currency always adds up to zero.
// Only "outside:" accounts, which stand for the world beyond the demo, may go below zero.
export class Ledger {
  constructor(accounts = {}, entries = []) {
    this.accounts = accounts;
    this.entries = entries;
  }

  balance(account, currency) {
    return this.accounts[`${account}|${currency}`] ?? 0n;
  }

  move(from, to, currency, amount, reason) {
    if (typeof amount !== "bigint" || amount < 0n) throw new RangeError("Amounts must be zero or more.");
    if (amount === 0n || from === to) return;
    if (!from.startsWith("outside:") && this.balance(from, currency) < amount) {
      throw new InsufficientFunds(from, currency);
    }
    this.accounts[`${from}|${currency}`] = this.balance(from, currency) - amount;
    this.accounts[`${to}|${currency}`] = this.balance(to, currency) + amount;
    this.entries.push({ from, to, currency, amount, reason });
  }

  /** The sum of all accounts in each currency. Every value should be zero. */
  totals() {
    const totals = {};
    for (const [key, amount] of Object.entries(this.accounts)) {
      const currency = key.slice(key.lastIndexOf("|") + 1);
      totals[currency] = (totals[currency] ?? 0n) + amount;
    }
    return totals;
  }
}

export class InsufficientFunds extends Error {
  constructor(account, currency) {
    super(`Not enough ${currency} in this simulated wallet.`);
    this.name = "InsufficientFunds";
    this.account = account;
  }
}
