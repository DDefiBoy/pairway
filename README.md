# Pairway

**Pay local, receive local. Partners settle privately, by the cheapest route.**

Pairway is payment routing software for trade between Africa and Asia. It compares routes, matches opposite payments where the rules allow it, and lets partners settle privately through [AnomaPay](https://anomapay.app/) on BNB Chain.

![The first step of a payment: a merchant in Nigeria pays in naira and a supplier in China gets yuan](docs/screenshot.png)

**[Try the live demo](https://ddefiboy.github.io/pairway/)**

Built for the AnomaPay track of the [BNB Chain Privacy Hackathon](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon).

> **Status: early prototype.** The demo app runs with live market rates and simulated partners, and gets live estimates from AnomaPay. No real payment has been made. See [what works today](#what-works-today).

## The problem

A trader in Lagos buys stock from a supplier in Asia. Today they face two problems:

- **Cost is hard to see.** Banks, brokers and stablecoins all charge differently, and the cheapest option changes.
- **Public blockchains expose the business.** Paying in stablecoins can show competitors who the supplier is, how much was paid and how often.

## What customers see

Three steps: say how much the supplier needs, say who to pay, then pay by normal bank transfer. A merchant pays in naira, the supplier gets yuan, and every fee is shown first. Bank transfers are simulated in the demo. Crypto does part of the work in the background, and customers never have to touch it. A behind-the-scenes page shows that part. It is hidden from visitors, and judges get a private link with the submission.

The app picks a language from the device's time zone, without asking for location or sending it anywhere: English, Simplified Chinese, Traditional Chinese, Hindi, Urdu, Vietnamese or Swahili. People can change it at any time. The translations are machine-made and still need checking by native speakers.

## How it works

```mermaid
flowchart LR
    A[Importer in Africa] -->|Pays in local currency| B[Licensed partner in Africa]
    B --> C{Pairway}
    C -->|1. Match opposite payments, where allowed| D[Licensed partner in Asia]
    C -->|2. Settle the rest privately| E[AnomaPay on BNB Chain]
    E --> D
    D -->|Pays out in local currency| F[Supplier in Asia]
```

### Where AnomaPay fits

AnomaPay is the private layer between partners. When one partner owes another, Pairway plans that payment as a USDT transfer inside AnomaPay on BNB Chain, so the public cannot see who paid whom or how much. Merchants and suppliers only ever see their own currency.

| Uses AnomaPay's live service | Simulated |
|---|---|
| Fee and time estimates for a settlement | Moving the money between partners |
| The list of supported tokens | Partners and their balances |
| Fresh private addresses, made with its SDK | |

The live check builds and signs a real private transfer but never submits it, because AnomaPay has no test network. The code is in [`src/anomapay.js`](src/anomapay.js).

### Matching: an example with made-up numbers

| | Amount |
|---|---|
| African importers owe Asian suppliers | $100,000 |
| Asian buyers owe African exporters | $30,000 |
| Matched, so it never crosses the border | $30,000 each way |
| **Left to settle** | **$70,000** |

### Payments that are always sent in full

Payments to or from **China, India, Pakistan and Vietnam** are never matched. India and China restrict payment firms from offsetting payments, and we treat Pakistan and Vietnam the same way until a lawyer confirms. The full amount goes to the Hong Kong partner, which pays the recipient. [Sources](docs/verification.md#offsetting-by-country).

Trade is rarely balanced, so matching will not cover everything. Pairway compares routes for the rest and shows the full cost before the customer pays, even when a bank is cheaper than a stablecoin.

### What a payment costs

For a supplier in China to get ¥20,000, a merchant in Nigeria paid about ₦4,524,562 at the rates of 31 December 2026:

| | |
|---|---|
| ¥20,000 at market rates | ₦4,461,276 |
| All fees, about 1.4% | ₦63,286 |

Naira, cedi and shillings use the market rate, which is usually easier to get than a bank's rate but costs more: about 7% more in Nigeria on 31 December 2026. A merchant whose own bank sells them dollars may pay less there, and the app says so. [Sources and estimates](docs/prices.md).

## Who does what

| Licensed partners | Pairway |
|---|---|
| Collect money in local currency | Matches opposite payments |
| Check customers' identities | Compares routes and quotes the total cost |
| Convert currency | Coordinates private settlement |
| Pay the recipient | Issues receipts |

Pairway is designed not to hold customer money. Adding a country means adding a partner there, not a new link to every other country. The demo covers Nigeria, Ghana, Kenya, Hong Kong, China, India, Pakistan and Vietnam, using simulated partners.

## What stays private

| | Who can see it |
|---|---|
| Sender, recipient and amount of a transfer inside AnomaPay | Hidden from the public |
| Deposits into and withdrawals from AnomaPay | Public |
| Payment details while a transfer is being processed | AnomaPay's proving service, temporarily |
| Customer identity | The licensed partner that checks it |
| Receipts | The people the customer shares them with, showing only the details the customer picks |

Pairway offers confidentiality from competitors, not anonymity from partners or regulators.

## What works today

| Part | Status |
|---|---|
| Connect to AnomaPay on BNB Chain | Working |
| Create a private address and read its balance | Working |
| Get a live deposit quote | Working |
| Build a private transfer, without sending it | Working |
| Match payments across several countries | Working, with sample payments |
| Send in full where matching is not allowed | Working, with simulated wallets |
| Create fresh private addresses | Working, as a preview: the keys are thrown away |
| Connect a browser wallet to view balances | Working, tested with a simulated wallet. It cannot sign or send |
| Show the app in seven languages, chosen by location | Working |
| Find the cheapest route | Working, with live market rates and [published fees](docs/prices.md) |
| Show live black market rates for the dollar, euro, yuan and more, in naira, cedi or shillings | Working, [updated about every hour](docs/prices.md#live-rates) |
| Run a payment from start to finish, with refunds | Working, with simulated wallets |
| Settle between partners | Simulated |
| Web app for phones and computers | Working |
| Receipts that reveal only chosen details | Working, signed with a temporary demo key |
| Real partner quotes | Planned |

## Try it

You need [Node.js](https://nodejs.org/) 22 or later.

```sh
git clone https://github.com/DDefiBoy/pairway.git
cd pairway
npm install --ignore-scripts
npm run dev
```

Open the address it prints. Rates are live and most fees are [published prices](docs/prices.md). Partners, payments and settlement are simulated in your browser. The AnomaPay estimate, token list and connected wallet balances are live, but nothing is sent. Connecting a wallet is optional.

| Command | What it does |
|---|---|
| `npm test` | Tests payments, matching, routing, settlement, receipts, languages and the wallet viewer |
| `npm run check:anomapay` | Checks the live AnomaPay connection |
| `node scripts/update-rates.mjs` | Collects the latest market rates for the Rates page |
| `npm run build` | Builds the website into `dist` |

The AnomaPay code uses throwaway keys and cannot submit a transaction. The connection check registers a throwaway viewing key with AnomaPay's indexer.

AnomaPay may be unavailable in some regions. Another builder reports error 451 from US servers.

## Before a real launch

- Licensed partners must be signed in each country. None are signed yet.
- A lawyer must confirm the structure, including whether Pairway itself needs a licence.
- Anoma must confirm that commercial products can use AnomaPay. We asked on 31 December 2026.
- Live rates must come from the partners, and each must confirm which rate it may use.

## Learn more

- [Where the prices come from](docs/prices.md)
- [What we checked, with sources](docs/verification.md)
- [Build plan](docs/plan.md)
