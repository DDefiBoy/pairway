# What we checked

Checked on 30 and 31 December 2026.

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

The demo uses market rates from 31 December 2026, listed in [prices.md](prices.md).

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
  covers products built with the SDK. Asked by email on 31 December 2026.

## Offsetting by country

Checked on 30 December 2026.

| Country | What we found | In the demo |
|---|---|---|
| India | [RBI directions](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896), paragraph 11: cross-border payment aggregators may not net inward and outward funds "under any circumstance". Limit of INR 2,500,000 per transaction | Sent in full, limit applied |
| China | [SAFE measures](https://www.safe.gov.cn/en/file/file/20190709/c4f05e09188549c4abf0c1a123441cc1.pdf) (2019), Article 25: payment institutions may not handle netting settlement, except refunds | Sent in full |
| Pakistan | [Foreign Exchange Manual, chapter 12](https://www.sbp.org.pk/assets/document/Chapter-12-foreign-exchange-manual.pdf), paragraph 6: full export value must be received through an authorised dealer. No explicit offsetting rule found | Sent in full, as a precaution |
| Vietnam | [A tax guide](https://www.i-glocal.com/en/report/261020/) says offsetting export proceeds breaks foreign exchange rules. The law itself was not read | Sent in full, as a precaution |
| Hong Kong, Nigeria, Ghana, Kenya | No offsetting rule found or not checked. A lawyer must confirm | Matched |

The India and China rules cover particular types of payment firm. Which rules apply
to Pairway's partners is a question for a lawyer.

## Possible Hong Kong partners

Only PhotonPay has been contacted, by email on 31 December 2026. Licences are as stated on their own sites, not checked on the
government register.

- **First choice:** [PhotonPay](https://www.photonpay.com/hk/licenses): MSO licence 15-04-01638. Takes USDT and
  USDC, has an API, and [lists payouts](https://www.photonpay.com/hk/movement) to China, India, Vietnam, Pakistan,
  Nigeria and Ghana. Yuan to company accounts and USDT on BNB Chain are unconfirmed.
- **Backup:** [Reap](https://reap.global/hk/products/payments): advertises yuan payouts. Licence number not found.
- [Nium](https://www.nium.com/licenses): MSO licence 16-01-01797, and
  [payouts funded with USDC](https://www.nium.com/blog/usdc-funding-global-payouts).
  Availability of USDC funding in Hong Kong is unconfirmed.
- [Thunes](https://www.thunes.com/a-fully-compliant-and-regulated-network/): Hong Kong MSO.
- [Airwallex](https://www.airwallex.com/hk): MSO licence 16-09-01929. No stablecoin funding found.

## Sources

- [Hackathon brief](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon)
- [AnomaPay privacy guarantees](https://docs.anoma.net/anoma-pay-privacy-guarantees)
- [AnomaPay trust model](https://docs.anoma.net/anoma-pay-trust-model)
- [AnomaPay terms](https://anomapay.app/terms-and-conditions)
- [Region block report](https://github.com/mg-mg-mg/anomapay-devkit)
- [Naira USDT premium](https://www.mansamarkets.com/stablecoins/nigeria)
- [Central Bank of Nigeria regulations](https://www.cbn.gov.ng/Out/2026/CCD/REGULATIONS%20FOR%20THE%20OPERATIONS%20OF%20NON-SECURITY%20VIRTUAL%20ASSETS%20IN%20NIGERIA.pdf)
- [Stablecoin payment rules by country](https://helm.business/guides/stablecoin-payments-legal-by-country)
