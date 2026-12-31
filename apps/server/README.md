# apps/server

The new backend. One image runs as two processes that share the business modules, PostgreSQL and Redis:

| Process | Starts in                            | Does                                    |
| ------- | ------------------------------------ | --------------------------------------- |
| api     | `src/main.ts` → `app.module.ts`      | answers HTTP requests                   |
| worker  | `src/worker.ts` → `worker.module.ts` | delivers events and runs scheduled jobs |

Start it: `docs/RUNBOOK.md`. Code rules: `AGENTS.md`.

## Folders

| Folder          | What is in it                                                                           |
| --------------- | --------------------------------------------------------------------------------------- |
| `src/modules/`  | The business. `sales/payments` is the example every other module copies                 |
| `src/common/`   | Small building blocks without a framework: errors, and the interfaces modules depend on |
| `src/platform/` | The technical side: configuration, HTTP, sign-in, queues, logs                          |
| `src/database/` | The connection, transactions and migrations                                             |
| `src/events/`   | What modules tell each other: one file per sending module                               |
| `src/worker/`   | One processor per queue, and the schedules                                              |
| `test/`         | All tests, in the folders of `src/`; beside them the fakes and test helpers             |

`#common/...`, `#platform/...`, `#database/...`, `#events/...` and `#test/...` in an import are these folders (`imports`
in `package.json`).

### Modules

| Module                   | Business                                                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `sales/checkout`         | The cart's prices, the checkout that holds the goods until its QR is paid, and the order made of it                                           |
| `sales/orders`           | Orders from the customer's click to delivery: confirming, moving on, cancelling, the money due                                                |
| `sales/payments`         | Money that comes in: QR links, payOS and its webhook, transfers staff verified, the ledger                                                    |
| `sales/refunds`          | Money that goes back: requests, decisions, payouts and their confirmation; asks `PaymentsFacade`                                              |
| `catalog/parts`          | Loose parts of kits: their categories, the models they fit, their condition, price and warehouse; the goods are products of the kind `part`   |
| `partners/marketplace`   | Goods other people sell in the shop: sellers and their review, listings, the guarantee a seller leaves with the shop                          |
| `partners/trade-in`      | Units customers bring: buyback and trades, loans on a unit and what follows when they are not repaid, the quote on a product page             |
| `growth/market`          | Competitors with their prices and campaigns, the calendar of seasons, and what the collectors of the agent report                             |
| `growth/marketing`       | Posts on Facebook and paid ads, of admins and of the agent: approvals, the monthly ad budget, the kill switch, results                        |
| `growth/mcp`             | The shop for AI assistants of other companies, at `/api/mcp`: tools that read products, prices, stock and policies; nothing personal          |
| `operations/audit`       | Who did what, and the technical failures people ran into; `platform/audit` writes both logs                                                   |
| `operations/finance`     | What the shop spends: cost types, the append-only book of expenses, planned ones, and the real cost of the goods of an order                  |
| `operations/capital`     | What the owner puts in and takes out, what each week earned, and how that profit is divided and paid; for the owner only                      |
| `operations/connections` | Applications like Claude and ChatGPT that work for an admin or a customer: their sign-in (OAuth), what each may do, the switches of the owner |
| `operations/api-bridge`  | The routes of our own API for those applications: which there are, running one as the person of a connection, and confirming a change         |
| `operations/account-mcp` | The shop for the applications of its customers, at `/api/mcp/account`                                                                         |
| `operations/admin-mcp`   | The shop for the applications of its admins, at `/api/mcp/admin`                                                                              |
| `operations/reporting`   | What the shop sold, spent and earned, read from the tables of many modules in one look; writes nothing                                        |

Inside a module: the layers `domain`, `application`, `infrastructure` and `presentation`, and in a layer
of more than ten files one folder for each aggregate, such as `ads/` and `campaigns/` of `growth/marketing` (`AGENTS.md`).

### Why "events" appears four times

| Place                                       | Question it answers                                           |
| ------------------------------------------- | ------------------------------------------------------------- |
| `src/events/`                               | Which events exist, and what is in them?                      |
| `src/common/application/events/`            | How does a module publish or handle one? (interfaces only)    |
| `src/platform/events/`                      | How is it stored and sent? (outbox table, then a Redis queue) |
| `src/worker/processors/events.processor.ts` | Who hands it to its handlers?                                 |

A module only needs the first two.

## Follow one payment

A customer paid a QR and payOS calls `POST /api/payments/payos/webhook`. Read in this order, from
`src/modules/sales/payments/`:

1. `presentation/webhooks/payos-webhook.controller.ts` receives the call.
2. `infrastructure/payos/payos.gateway.ts` checks the signature. A wrong one stops here with 401.
3. `application/commands/record-provider-payment/record-provider-payment.handler.ts` does the work, in one database
   transaction. The next steps are called from here.
4. `domain/payment-link.entity.ts` marks the link paid or underpaid; `domain/receipt.policy.ts` decides how much the order can
   take.
5. `application/services/receipt.recorder.ts` gives the money to the order through
   `application/ports/payable-source.interface.ts`, writes the ledger and publishes `PaymentConfirmed`.
6. `infrastructure/persistence/payment.ledger.ts` adds the ledger row. The database refuses to change it later.

If any step fails, nothing is saved and payOS sends the webhook again. After the commit the worker takes over:
`src/platform/events/bullmq.outbox-transport.ts` puts the event in the queue, and
`src/worker/processors/events.processor.ts` calls every handler that listens to it.

Too little money, too much, or money nobody can take is never lost: the payment is kept and `PaymentProblemDetected`
tells the staff side. Money entered by staff takes the same path from step 5, starting in
`application/commands/record-verified-transfer/`. `test/sales/payments/db/payments.db.test.ts` shows all of these cases.
