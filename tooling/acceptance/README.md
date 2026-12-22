# @mu/acceptance

Proves that a new Model Universe server answers like today's shop (`apps/web-ecommerce`). It knows both only by their
address: nothing here imports the code of either, except the route list, which reads today's controllers.

A difference is a finding. Fix the server, or let the owner accept the change and record again; never relax a check.

## Start today's shop

Needs PostgreSQL 16 with `psql`, `openssl`, and a build of today's shop (`yarn install && yarn build` in
`apps/web-ecommerce`, Node 22).

```bash
export ACCEPTANCE_DATABASE_URL=postgres://postgres@localhost:5432/acceptance_test
SHOP_NODE=/path/to/node22 pnpm shop              # at the date of the recordings
SHOP_NODE=/path/to/node22 pnpm shop --real-time  # today, for a browser
```

The database is dropped and created again, so its name must end in `_test`. The shop listens on `PORT` (6150), and
`PORT + 1` stands in for payOS, SuperAI and the map; `PORT + 2` receives its mail. The process refuses every connection
that leaves the machine. All accounts and keys are made up (`src/shop/environment.ts`).

## Checks

| Command                                             | What it proves                                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm inventory`                                    | Lists every route of today's shop with callers, inputs, answers, errors and tests: [inventory/ROUTES.md](inventory/ROUTES.md)         |
| `pnpm compare --base-url <url> --outside-url <url>` | The server gives the recorded answers: money, vouchers, points, returns, holds, buyback, pawn, accounts, agent, access and every list |
| `pnpm record`                                       | Writes the recordings again from a freshly started shop                                                                               |
| `pnpm e2e`                                          | The storefront and the admin work in a browser at 390 and 1440 px (`STORE_URL`, `ADMIN_URL`, `OUTSIDE_URL`)                           |
| `pnpm seo --expected <url> --actual <url>`          | Every page of both sitemaps keeps status, canonical, hreflang, title, description, robots, h1 and JSON-LD types                       |
| `pnpm test`                                         | The recordings keep the rules of access, and the tools above work                                                                     |

`compare` and `record` need a fresh shop at the recorded date: the scenarios in `src/scenarios` run in order, and each
finds the shop as the one before it left it. `e2e` needs a fresh shop in real time. Reports go to `.artifacts/`.
Set `E2E_CHROMIUM_PATH` to use a Chrome that is not installed in the usual place.

## Check another server

1. Fill an empty database with the same seed at `SEED_NOW=2026-12-15T03:00:00.000Z`, and the accounts of
   `src/shop/environment.ts`.
2. Start the server with the settings of `shopEnvironment` and `NODE_OPTIONS="--import <path>/src/shop/preload.ts"`,
   which sets its clock and keeps it off the internet; `start-shop.ts` shows how PostgreSQL gets the same clock.
3. Run `pnpm compare`, `pnpm e2e` and `pnpm seo` against it.

## What a recording leaves out

Ids are numbered in the order an answer names them, times after the start are relative (`<now+30d>`), and random codes
are named (`<voucher>`). Prices, stock, texts, error codes, seeded dates and the order of lists are compared as they
are. `src/recording/settle-ties.ts` names the six lists whose order today's shop itself leaves to chance.
