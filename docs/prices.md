# Where the demo's prices come from

Read on 31 December 2026 and saved in [`src/sample-data.js`](../src/sample-data.js). The app replaces them with live rates when it opens, and uses these only if live ones cannot be loaded. No partner has quoted them to us.

## Saved exchange rates, per US dollar

| Currency | Rate used | Kind | Source |
|---|---|---|---|
| Naira | 1,489.04 | Market (parallel) | [Monierate](https://monierate.com/converter), 15:37 UTC |
| Cedi | 12.50 | Market (parallel) | [Monierate](https://monierate.com/converter/usd-to-ghs), 15:37 UTC |
| Kenyan shilling | 130.30 | Market (parallel) | [Monierate](https://monierate.com/converter/usd-to-kes), 15:37 UTC |
| Hong Kong dollar | 7.841 | Mid-market | [Rates By Exchange Rate API](https://www.exchangerate-api.com), 00:02 UTC |
| Yuan | 6.6754 | Mid-market | Same |
| Indian rupee | 93.7666 | Mid-market | Same |
| Pakistani rupee | 276.4742 | Mid-market | Same |
| Dong | 25,947.58 | Mid-market | Same |

The naira rate was checked against a second source: [Mansa Markets](https://www.mansamarkets.com/stablecoins/nigeria) showed USDT costing 1,497 naira to buy and fetching 1,480 when sold.

**Why the market rate?** It is close to what buying dollars or USDT costs without waiting for a bank to supply them. It is dearer than a bank's rate. The central bank's rate was [1,388.11 naira](https://monierate.com/fx/official), so the market rate costs about 7% more. In Ghana the gap to the mid-market rate of 11.96 is about 4.5%. The app shows this under "Compare prices".

The same rate is used in both directions. Real providers pay slightly less when buying dollars than they charge when selling them.

## Fees

| Fee | Used | Source |
|---|---|---|
| USDT to dollars | 0.5% | [PhotonPay](https://www.photonpay.com/pricing), "up to" |
| Dollars to local money in Asia | 0.5% | [Airwallex](https://www.airwallex.com/hk/pricing), "from" |
| Local payout | $3 | [PhotonPay](https://www.photonpay.com/pricing) |
| International bank (SWIFT) transfer | $45 | [PhotonPay](https://www.photonpay.com/pricing), the higher of its two prices |

## Still our own estimates

- Pairway's 0.3% fee, and the partner fee on matched money.
- Delivery times.
- Using the same fees for every country in Asia, and for payments into Africa.

## Live rates

The [Rates page](https://ddefiboy.github.io/pairway/#rates) and the Pay page use the same live prices. GitHub runs [`scripts/update-rates.mjs`](../scripts/update-rates.mjs) about every 30 minutes and publishes the result with the website. A page that is already open checks for new prices every five minutes.

| Currency | Exchanges |
|---|---|
| Naira | Luno, Busha and Quidax. The page shows the middle price |
| Cedi | Quidax only |
| Kenyan shilling | Busha only. Luno is added when it trades at least 1,000 USDT a day |

- Only dollar prices come from exchanges. Euro, yuan and the other currencies are worked out from the dollar price and the daily mid-market rate.
- These are exchange prices for USDT, a digital dollar. Cash prices on the street can differ.
- The "official rate" is the daily mid-market rate from [Exchange Rate API](https://www.exchangerate-api.com), which is close to the central bank's rate. Each visitor's browser loads it directly, because its terms do not allow republishing.
- The Pay page uses the price to buy a dollar in Africa, and the daily mid-market rate in Asia. A rate that is over a day old, or more than 25% away from the saved one, is ignored.
- Each country shows when its price was collected, with a warning after three hours. GitHub often skips scheduled jobs, so [`keep-rates-fresh.yml`](../.github/workflows/keep-rates-fresh.yml) waits 30 minutes, publishes, and starts itself again. An hourly schedule restarts it if it ever stops.
- No exchange price here needs a key. Quidax's documentation mentions one, but its price address answers without it. Ask each exchange about display rights before a real launch.

## Before a real launch

- Live rates must come from the partners who will exchange the money.
- A lawyer and each licensed partner must confirm which rate they may use. Nigeria's central bank regulates who may exchange money, and at what rate.
