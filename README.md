# Pairway (working name)

**Pay local, receive local. Only the difference crosses the border, and it crosses privately.**

Pairway is routing and settlement software for payments between Africa and Asia.
Licensed partners run the entry points in each country. Pairway sits between them.
It is being built for the AnomaPay track of the BNB Chain Privacy Hackathon.

## Who does what

| Licensed partners | Pairway |
|---|---|
| Collect local money | Match payments going in opposite directions |
| Check customers' identities | Compare routes and quote the cheapest total cost |
| Convert currency | Settle the remaining difference through AnomaPay |
| Pay out locally | Issue receipts that can be shared selectively |

Pairway does not hold customer money.

## How a payment moves

1. The customer pays a partner in their own currency.
2. Pairway matches it against payments going the other way.
3. Anything unmatched takes the cheapest available route.
4. Partners settle the difference privately through AnomaPay.
5. The partner on the other side pays the recipient in local currency.

## Status

Early prototype. The AnomaPay connection check works. Matching, quotes, the web app
and receipts are not built yet. No real payment has been made.

## Run the connection check

Needs Node.js 22 or later.

```sh
npm install --ignore-scripts
npm run check:anomapay
```

It uses throwaway keys and submits no transaction. It registers a throwaway
viewing key with AnomaPay's indexer.

## More

- [What we checked, and what is still open](docs/verification.md)
- [Hackathon build plan](docs/plan.md)
