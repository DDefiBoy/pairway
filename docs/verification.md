# What we checked

Checked on 30 December 2026.

## AnomaPay

Tested on BNB Chain with SDK 2.0.1, throwaway keys and no money.

| Check | Result |
|---|---|
| Access without an API key | Works |
| Create a private address, reject a damaged one | Works |
| Register with the indexer and read a private balance | Works |
| Build and sign a private transfer with change | Works |
| Deposit quote, 10 USDT | Fee 0, about 23 seconds |
| Transfer time estimate | About 29 seconds |
| Transfer fee quote | Failed. The test balance did not exist on-chain, which is the likely cause |
| Real payment | Not tried |

Things to design around:

- There is no testnet. A real payment needs a small amount of real USDT and BNB.
- Another builder reports that US servers get error 451, so hosting location matters.
- Deposits and withdrawals are public. Privacy applies inside the pool.
- AnomaPay's proving service temporarily sees payment details.
- There is no memo field, so invoice details must be kept by Pairway.
- The Permit2 nonce must be sent as base64. Hex is rejected with error 422.

## Is there a price gap to route around?

Yes, but stablecoins are not always the cheapest route.

On 19 December 2026, Mansa Markets showed USDT costing 1,508 naira against an
official rate of 1,396 per dollar. That is 7.7% to 8% more. Its premium has ranged from
1.8% to 7.8% since mid-August. Not every importer can buy dollars at the official
rate, so the real comparison needs partner quotes.

This is why matching comes first: matched payments need no stablecoin purchase.
For the rest, Pairway should compare every route and show the full cost,
including when a bank route is cheaper.

We have no live partner quotes yet, so savings must not be claimed as fact.

## Rules

This is not legal advice. A lawyer must confirm the structure.

- **Nigeria:** the central bank's 2026 virtual asset regulations cover facilitating or
  routing cross-border crypto payments, including non-custodial wallets. Software-only
  status may not be enough to avoid licensing.
- **Mainland China:** stablecoin payments are reported as prohibited. Settlement is planned
  outside the mainland, for example in Hong Kong. Matching yuan against African currencies
  may itself be regulated as foreign exchange.
- **AnomaPay:** its app terms prohibit commercial use. Ask Anoma whether this
  covers products built with the SDK.

## Sources

- [Hackathon brief](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon)
- [AnomaPay privacy guarantees](https://docs.anoma.net/anoma-pay-privacy-guarantees)
- [AnomaPay trust model](https://docs.anoma.net/anoma-pay-trust-model)
- [AnomaPay terms](https://anomapay.app/terms-and-conditions)
- [Region block report](https://github.com/mg-mg-mg/anomapay-devkit)
- [Naira USDT premium](https://www.mansamarkets.com/stablecoins/nigeria)
- [Central Bank of Nigeria regulations](https://www.cbn.gov.ng/Out/2026/CCD/REGULATIONS%20FOR%20THE%20OPERATIONS%20OF%20NON-SECURITY%20VIRTUAL%20ASSETS%20IN%20NIGERIA.pdf)
- [Stablecoin payment rules by country](https://helm.business/guides/stablecoin-payments-legal-by-country)
