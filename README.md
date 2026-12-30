# Pairway

**Pay local, receive local. Only the difference crosses the border, and it crosses privately.**

Pairway is payment routing software for trade between Africa and Asia. It matches payments going in opposite directions, finds the cheapest route for whatever is left, and settles that difference privately through [AnomaPay](https://anomapay.app/) on BNB Chain.

Built for the AnomaPay track of the [BNB Chain Privacy Hackathon](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon).

> **Status: early prototype.** The AnomaPay connection check works. The product described below is still being built, and no real payment has been made. See [what works today](#what-works-today).

## The problem

A trader in Lagos buys stock from a supplier in Asia. Today they face two problems:

- **Cost is hard to see.** Banks, brokers and stablecoins all charge differently, and the cheapest option changes.
- **Public blockchains expose the business.** Paying in stablecoins can show competitors who the supplier is, how much was paid and how often.

## How it works

```mermaid
flowchart LR
    A[Importer in Africa] -->|Pays in local currency| B[Licensed partner in Africa]
    B --> C{Pairway}
    C -->|1. Match opposite payments| D[Licensed partner in Asia]
    C -->|2. Settle the difference privately| E[AnomaPay on BNB Chain]
    E --> D
    D -->|Pays out in local currency| F[Supplier in Asia]
```

**Example, with made-up numbers**

| | Amount |
|---|---|
| African importers owe Asian suppliers | $100,000 |
| Asian buyers owe African exporters | $30,000 |
| Matched, so it never crosses the border | $30,000 each way |
| **Left to settle** | **$70,000** |

Trade is rarely balanced, so matching will not cover everything. Pairway compares routes for the rest and shows the full cost before the customer pays, even when a bank is cheaper than a stablecoin.

## Who does what

| Licensed partners | Pairway |
|---|---|
| Collect money in local currency | Matches opposite payments |
| Check customers' identities | Compares routes and quotes the total cost |
| Convert currency | Coordinates private settlement |
| Pay the recipient | Issues receipts |

Pairway is designed not to hold customer money. Adding a country means adding a partner there, not a new link to every other country. The first demo covers Nigeria and Hong Kong, using simulated partners.

## What stays private

| | Who can see it |
|---|---|
| Sender, recipient and amount of a transfer inside AnomaPay | Hidden from the public |
| Deposits into and withdrawals from AnomaPay | Public |
| Payment details while a transfer is being processed | AnomaPay's proving service, temporarily |
| Customer identity | The licensed partner that checks it |
| Receipts | Planned: only the people the customer shares them with |

Pairway offers confidentiality from competitors, not anonymity from partners or regulators.

## What works today

| Part | Status |
|---|---|
| Connect to AnomaPay on BNB Chain | Working |
| Create a private address and read its balance | Working |
| Get a live deposit quote | Working |
| Build a private transfer, without sending it | Working |
| Matching and cheapest-route engine | Next |
| Payment screen | Planned |
| Small real transfer between our own wallets | Planned |
| Shareable receipts | Planned |

## Try the connection check

You need [Node.js](https://nodejs.org/) 22 or later.

```sh
git clone https://github.com/DDefiBoy/pairway.git
cd pairway
npm install --ignore-scripts
npm run check:anomapay
```

You should see five lines starting with `PASS`. The check uses throwaway keys and never submits a transaction. It does register a throwaway viewing key with AnomaPay's indexer.

AnomaPay may be unavailable in some regions. Another builder reports error 451 from US servers.

## Before a real launch

- Licensed partners must be signed in each country. None are signed yet.
- A lawyer must confirm the structure, including whether Pairway itself needs a licence.
- Anoma must confirm that commercial products can use AnomaPay.

## Learn more

- [What we checked, with sources](docs/verification.md)
- [Build plan](docs/plan.md)
