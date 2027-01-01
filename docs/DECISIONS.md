# Decisions

What was decided, why, and what it costs. The numbers never change, so references such as "ADR-0011" in code and
comments find their section here. A new decision gets the next number. The full text of older versions is in the git
history (`docs/adr/`).

## ADR-0001: Monorepo, two independent apps

The shop (TypeScript) and `apps/agent-service` (Python) live in one repository, deploy independently and talk
only through `packages/contracts`. The agent needs LangGraph and Python, the shop needs Node; one repository keeps a
contract change and both sides' code in one pull request. Accepted cost: two toolchains.

## ADR-0002: Read-only direct reads, all writes through the web app's API

The agent reads through SQL views (schema `analytics`, role `ci_reader`) and writes only through the web's Agent API,
`packages/contracts/openapi/web-agent-api.yaml`. Many reads through an API are slow; writing into the database directly
would bypass the shop's business rules, validation, audit and cache. The web app owns idempotency for its API.

## ADR-0003 to ADR-0008: the first version (replaced)

ADR-0009 replaced these on 2026-09-30. What is left of each:

| ADR                                     | Decided then                                                                                                                   | Now                                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0003 The LLM proposes, never acts       | the model has read-only tools                                                                                                  | no write without an approved, checkpointed call: the model may propose a concrete write, and only a person or the bounded autonomy policy lets it run |
| 0004 Deterministic where possible       | plain code wherever a model is not needed                                                                                      | kept: Detect, Act and Measure use no model, and every number a person sees is computed by a tool                                                      |
| 0005 "Ask" is a durable state           | waiting for a person is stored, never a blocked process                                                                        | kept, as a LangGraph checkpoint and `interrupt()`                                                                                                     |
| 0006 Bounded autonomy                   | only low-risk changes run without a person, always audited and notified; asking about everything trains people to rubber-stamp | kept, as the ramp of ADR-0011                                                                                                                         |
| 0007 Money format in domain text        | an internal money unit, formatted at the edge                                                                                  | gone: money is whole VND everywhere                                                                                                                   |
| 0008 The LLM explains, the rules decide | a model without tools that only writes prose, with rules as the fallback                                                       | gone: the model has tools and proposes, code limits it, people decide                                                                                 |

## ADR-0009: The agent service on LangGraph, with a tool-using agent and approval by interrupt

Accepted on 2026-09-30 (D1 to D3). The design is `docs/ARCHITECTURE.md`.

- The first version was about 7,100 lines for one loop over two kinds of signal, most of it a hand-written workflow
  engine. The service became LangGraph graphs on a standard Agent Server: `improvement` (the closed loop, one thread per
  opportunity), `monitor` (the scheduled tick) and `assistant` (a Deep Agents copilot). Persistence, scheduling,
  streaming and the HTTP API come from the runtime.
- Waiting for a person is `interrupt()` and a checkpoint; a decision is `Command(resume=...)`: approve, edit, reject or
  respond.
- The model investigates with tools and proposes concrete actions. Writes go only through the Agent API with an
  `Idempotency-Key`, and can be reverted.
- SOPs, policies and the catalog are retrieved from pgvector; cases and learned preferences live in the LangGraph Store.
- The web app talks to the agent through the Agent Server API and the official SDKs, behind one authenticated gateway.

Cost: a capable tool-calling model (a 3B local model is not enough), libraries that move fast, and a runtime whose
production use has licence implications. The graphs therefore keep to the portable part of the Agent Server API
(ADR-0013).

## ADR-0010: One LLM layer: Ollama in development, hosted models in production

Accepted on 2026-09-30 (D1).

- `shop_agent/llm.py` is the only module that knows about providers; import-linter forbids provider packages elsewhere.
  It maps roles (shopper, planner, writer, judge, worker) to `provider:model`, read from
  `apps/agent-service/config/llm/<profile>.yaml`, selected by `LLM_PROFILE` and overridable with `LLM_MODEL_<ROLE>`.
- Profiles: `local`, `local-small`, `local-large`, `anthropic`, `openai`, `google`, and `scripted` for tests. Locally one
  chat model serves every role, so models are never swapped (`docs/RUNBOOK.md` section 12).
- Structured output uses each provider's own: `AutoStrategy` for agents, `with_structured_output(method="json_schema")`
  for single calls. Forcing a tool call is not an option: Claude Sonnet 5.5 rejects `tool_choice="any"` with a 400.
  Sampling parameters are not set for Claude models that reject them. Thinking is set explicitly for Ollama models that
  think by default, and Ollama profiles set `num_ctx`, because the default window is 4,096 tokens; `doctor` fails when a
  prompt would use more than 70% of it.
- One embedding model everywhere: `bge-m3` (1024 dimensions) through Ollama; production runs a small CPU container for
  it. The knowledge base records its model, and start-up refuses a mismatch.
- The gates never call a real model. Evals are the only real-model tests; they have a baseline per profile, and the
  production profile is the release gate. Local models are for plumbing and prompts, not for judging copy.

## ADR-0011: Growth autonomy: capabilities, risk tiers, layered limits, approval grants, ramp

Accepted on 2026-09-30. Details: `docs/AGENT.md` section 4. The growth agent spends money and changes prices, so an agent
that is wrong or was tricked by a prompt must not be able to do damage.

- Every write has one **capability** (`promotion`, `facebook_post`, `ads_meta`, `ads_google`, `ads_tiktok`, `inventory`,
  `ops_tasks`) and one **write class**: `shop_change` (needs a decision), `protective` (pause, end, delete, decrease,
  revert of a change, less autonomy: always allowed, audited, admins notified) or `ingestion` (observations, metrics,
  outcomes, notifications).
- Every action has a deterministic **risk tier**: `protective`, `low`, `medium`, `high` or `blocked`.
- **Approval grants.** `validate` completes the exact request body before the review. When an admin approves or edits, the
  web signs a JWT with a secret only the web has; it binds each action's endpoint, idempotency key and body hash
  (`hashAgentRequest`). The web checks it on every `shop_change` after the idempotency replay check, so a grant works
  once per action and not under a new key. Without a grant, a write passes only if its capability is in `auto_low` and it
  is inside the web's low-tier caps.
- **Limits are layered:** domain policies (in `validate` and again in the write tool), then the web's hard caps, budget
  ledger, grants and kill switch, then the platforms' own spend caps.
- **Ramp** per capability: `off`, `shadow`, `ask`, `auto_low`. `auto_low` needs 10 measured outcomes in 90 days, at least
  60% of them not negative and no incident in 30 days, or an audited override by the owner. Two negative verdicts in a
  row, or an incident, go back to `ask`. Nothing leaves `shadow` before the brand guide is approved.
- High-tier approvals need the password again and the typed VND total. A second approver is optional
  (`approvals.high.two_person`): a rule for two would block a shop with one admin.

So the web, not the agent, is the authority on money, and every change records who or what approved it.

## ADR-0012: Engineering baseline of the agent service

Accepted on 2026-09-30.

- `uv` with a committed lockfile, `poe` tasks, ruff, mypy strict, layering by import-linter
  (`tests/architecture/test_layering.py`); the pytest markers `db`, `server`, `eval`, `live` and `runtime` are off by
  default. The web uses Jest, supertest and nock.
- Contracts first: `packages/contracts/openapi/web-agent-api.yaml` and the shared test vectors that both the web tests
  and the agent's FakeShop assert.
- `scripts/gate.py --phase N` is the list of acceptance commands. GitHub Actions was dropped on 2026-10-02 and came back
  with the new platform: `.github/workflows/ci.yml` runs the agent's checks, database tests and image, not the web app's.
- Tests never call a real model; evals gate changes of prompts, skills and models.
- Tracing is Langfuse: open source, a larger free tier, and it can be self-hosted later. LangSmith is an optional
  development tool. Ticks without a model are not traced; emails and phone numbers are masked before they leave.
- Rollout flags are typed settings (`FF_*`); business controls live in the web's `agent_setting` table.

## ADR-0013: Production runtime: Aegra

Accepted on 2026-09-30 (Q1 and D4). `langgraph dev` is for development, and the LangGraph Agent Server needs a paid plan or
licence in production. Production therefore runs **Aegra** (Apache-2.0, self-hosted), which serves the same API to the
LangGraph SDKs, with Postgres and Redis. If it ever fails the `runtime` tests with no fix, the fallback is LangSmith
Deployment; the graphs do not change.

Differences between the two servers, checked against 0.10.8, and how each is handled:

| Difference                                                                                                 | Handling                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aegra passes the request headers as the first argument of `authenticate`; langgraph-api injects by name    | `shop_agent/auth.py` takes `headers`, a name both know                                                                                                                                    |
| No in-process loopback for the SDK                                                                         | `AGENT_SERVER_URL` points the launcher at the server itself                                                                                                                               |
| Graph entries must be plain `path:variable` strings                                                        | `aegra.json` lists plain paths                                                                                                                                                            |
| The Store index takes an embedding only as `provider:model`                                                | `aegra.json` names `ollama:bge-m3`, the same vectors as `knowledge/embeddings.py:aembed`; scripted runs use a copy without the index                                                      |
| Threads, runs and crons belong to the caller's identity                                                    | every actor signs in as the one tenant `shop`; the subject of the token is its `display_name`, the role stays a permission, and who approved a change is in the grant and the web's audit |
| Threads carry no `values`, and a search ignores a filter on them                                           | the web (`AgentServer.ts`) and the agent (`SdkLauncher.stale_reviews`) read them from the thread's state                                                                                  |
| A new cron runs at once unless it is created disabled                                                      | `sync-crons` creates each cron disabled, then enables it                                                                                                                                  |
| Without Redis, a run whose server died is lost                                                             | production runs with Redis: the run is queued again and resumes from its last checkpoint                                                                                                  |
| `durability="sync"` fails in LangGraph 1.2.12 when a node runs an agent compiled with `checkpointer=False` | Aegra keeps the default (`async`); exactly-once comes from the idempotency keys, which the web answers as replays                                                                         |

The `runtime` tests prove the crash case: the server is killed after the first step reached the shop, and after a restart
every step is applied exactly once.

## ADR-0014: Compliance rules for promotions, market data and tracking

Accepted on 2026-09-30 (Q3, Q6, Q7, Q8). Not legal advice: a lawyer reviews `docs/AGENT.md` section 5 once before the first
live promotion or ad.

- **Promotions** (Decree 81/2018/ND-CP as amended by Decree 128/2024/ND-CP, in force since 1 Dec 2024): a price reduction
  may not exceed 50% of the price immediately before the promotion. The cap applies to the _combined_ discount: a product
  discount `d` and an agent coupon `c` must satisfy `1 - (1-d)(1-c) <= 0.5`, checked when either is created and clamped at
  checkout for agent coupons. The agent uses only price reductions and vouchers, which need no notification to the
  Department of Industry and Trade; games of chance and loyalty programmes are outside its actions. Selling below cost is
  blocked.
- **Market data:** competitors' own storefront sites only: public product pages, robots.txt respected, rate-limited, no
  login, no CAPTCHA solving, no proxy rotation, no personal data. Marketplaces and social sites (`shopee.vn`,
  `lazada.vn`, `tiki.vn`, `sendo.vn`, `tiktok.com`, `facebook.com`, `zalo.me`) are on a hard denylist, because their
  terms forbid it; those prices come from manual entry and CSV.
- **Tracking:** Meta Pixel, Google tag and TikTok Pixel load only after marketing consent (Decree 13/2023/ND-CP and the
  Personal Data Protection Law). Server-side events send value, currency, content ids and click ids, and hashed
  identifiers only with consent; browser and server events are matched by `event_id`.
- **Large spend:** high-tier approvals need the password again and the typed VND total; a second approver is optional.

## ADR-0015: Claude and ChatGPT work with the products through a second MCP endpoint, with OAuth of our own

Accepted on 2026-12-29. The owner asks for changes in Claude or ChatGPT, and the shop does them under its own rules.

- **A second endpoint.** `/api/mcp` stays public, without a sign-in, and reads only. `/api/mcp/admin` has its own tools and
  wants a token. Each server module names the modules whose tools it shows (`include`), and a test lists both by name.
- **The shop signs people in itself**, with `oidc-provider`, a certified library. Its admins, their passwords and
  authenticator apps are already here; an outside identity service would keep a second list of them. Written by hand, a
  sign-in like this gets its details wrong.
- **No registration.** The shop knows three applications by the exact address of the document in which each describes
  itself (Client ID Metadata Document). It reads such a document only over https, from a public address, within 5 seconds
  and 5 KB, and follows no redirect.
- **ChatGPT signs.** Its document asks for `private_key_jwt`, so each request for a token carries a proof signed with its
  key (RS256), good once, for us, and for 10 minutes at most. The address of its keys is in the list too: a document that
  names other keys, or none, is refused. Claude has no keys and is a public client; PKCE protects both.
- **One origin for each audience.** Issuer, endpoint and consent page of admins are all under `ADMIN_PUBLIC_URL`, those of
  customers under `SHOP_PUBLIC_URL`, because the cookies of a sign-in belong to one host. Where both are the same address,
  one server serves both.
- **Tokens** are random words that mean nothing outside, are kept as hashes, and are looked up at every call. A withdrawal, a
  new password, a lost role or the switch therefore counts at once. An access token lives 15 minutes; a refresh token is
  good for one use, and its second use ends the connection. A connection ends after 30 days without use, and after 90.
- **Orders without customers.** `list_orders` and `get_order` read orders through `OrdersFacade.listFigures`, which selects the number, state,
  total and lines and nothing else, and finds no order by a name, a phone number or a word of a note. The tools for
  products name each field they answer; the import price, the supplier, papers and notes of staff are not among them.
  What the bridge of ADR-0016 answers follows the rights of the connection instead.
- **Applications propose, people decide about money and stock.** Texts and pictures go live at once and can be taken back;
  a price or a count only waits, and an admin approves it on the admin site. All go through the commands of
  `catalog/products` and `catalog/inventory`, so the rules, the price table and the ledgers are the same as for the
  admin site. A product comes in as a draft.
- **A key for every change.** An assistant repeats a call when an answer is late. The key, the change, its record and the
  audit log are one transaction behind a lock on the key, so the second call waits and gets the answer of the first. A
  refused change leaves its key free.
- **A version of the content, not of the row.** `edit_product` names the version it read, a hash of the texts, the condition
  and the pictures. Sales and prices are not in it, or an edit would be refused after every order. Prices and stock have
  the old value in the proposal instead, and it is compared again when the admin approves.
- **What was before is kept** in `admin_mcp.product_change`, which only grows. `undo_change` works from it.
- **Attached pictures are handed over as links** (added on 2026-12-31). MCP has no way yet to give a tool a file of the
  person. ChatGPT has one of its own: a field named in `_meta["openai/fileParams"]` gets a link that works for a short
  time. It stops a call by itself when a file goes into any other field, so `upload_product_images` is a tool of its own
  with exactly the fields ChatGPT asks for. Other applications ignore the mark.
- **Such a link is a password.** It is read once, by the reader that knows only the public web, and is in no log, no
  answer and no table. There is no list of allowed hosts, because OpenAI names none.
- **The address of an attached picture is its content** (`sent/<host of the shop>/<sha256>`). A repeated call therefore stores nothing twice,
  without a key and without a table, and the storage itself says what nobody used for a day.
- **Codes for assistants.** The tools with pictures answer a refusal with a code, the reason and the next step.
- **One secret,** `CONNECTIONS_KEY`, for the cookies of a sign-in. The library also wants a key for ID tokens. We give
  none, so that key is made at each start and thrown away.

`oidc-provider` is pinned to an exact version. **Before an update** read its changelog for Client ID Metadata Documents, a
draft whose switch names the version of the draft (`ack` in `provider-configuration.ts`), and for the defaults of PKCE,
refresh tokens and grants. Then run `test/operations/connections`: it goes through every refusal.

Accepted cost: a new application needs a change of the code. The alternative, open registration, lets anybody put a name
of their choice on the page where the owner says yes.

## ADR-0016: Everything of the admin site through a bridge over our own API

Accepted on 2026-12-29. The owner wants to do from Claude or ChatGPT whatever the admin site can do, and to keep control
of it. A tool for each of 400 operations would fill the memory of every assistant and be a second API to look after.

- **A few tools instead of hundreds.** `find_operation` looks through the summaries of the OpenAPI document that the server
  makes of itself; `read_shop` runs one that reads, `change_shop` one of everyday work, and `prepare_change` with
  `confirm_change` all others. A new route is there without another line. The hand-written tools stay
  where they are easier to use.
- **For admins the three that run something are there for each area** (since 2026-12-31): `read_orders`, `change_orders`,
  `confirm_orders` and so on. Claude lets a person allow, ask or block tool by tool, and one tool for all areas left them
  one choice for all. `area.policy.ts` has the names, and a tool refuses the work of another area. That makes 38 tools
  in place of 21, which is as far as we go: assistants choose worse among more. Customers keep the three.
- **What a person allowed can be narrowed, and only opened again up to that.** `connection.blocked_scopes` holds what
  somebody took away on the page of the connection; `ConnectionsFacade` subtracts it at every call, so no tool knows of
  it and every application is held to it. Asking first is left to the application: the shop cannot see an answer given
  there, and a page must not offer what the server cannot keep.
- **The same way in as the admin site.** An operation is a request over HTTP to the same process, so its guards, schemas,
  limits and filters are the same. `ActingFor` tells the guard who asks: an id made for that one request, which means
  nothing outside this process and nothing after it. The token of a connection still opens no route by itself.
  A second way into the handlers would have to repeat all of that, and would differ from it one day.
- **The person of now.** Role and scopes are read at each call. The second step of a sign-in never counts through the
  bridge by itself: only the page below gives it, and only to the one request that was confirmed there.
- **A confirmation unless somebody decided otherwise.** `change-rules.policy.ts` is the one list by hand: what is done at
  once, and what is confirmed, with a sentence in Vietnamese for the person. A new route that writes is in neither, a test
  fails, and until then no application can run it.
- **Prepare, then confirm.** `prepare_change` checks the input against the schema of the route, reads the record like the
  admin site reads it, and answers what will happen with the numbers of the shop. `confirm_change` takes the id of that
  answer: once, within ten minutes, by the same connection. It reads the record again and does nothing when anything in it
  is another one now. The expected values and versions a route has are checked by the route as well.
- **Each tool says what its worst operation does.** Claude and ChatGPT sort tools by their hints and ask by them, so
  the tools that change at once count as destructive: most of what they run only adds, but some overwrites, takes away
  or ends something. `prepare_change` counts as reading: it keeps what was asked for ten minutes and changes nothing of the
  shop. A tool is never called read-only to spare a question. A test names the tools of each kind.
- **Where the shop pays or commits a budget, a code.** Refunds, buybacks, pawns, ads, the settings of the agent and the
  policies wait for a page of the shop, where the person sees the same summary and enters a code of their authenticator
  app. Never in the chat: a page of ours shows what the shop will do, not what an assistant says about it, and the
  protocol asks for exactly this. An application that can open a page does (URL elicitation); others give the link.
- **The log.** Each request of the bridge carries the application, and `platform/audit` writes it beside the person, so
  no handler knows of it. The bridge adds one line of its own (`adminMcp.run`) for each change, because not every module
  writes one.
- **Rights by area.** The permission a route wants already says what it is about; `area.policy.ts` gives each an area, and
  an admin ticks the areas. The compiler asks for the area of a new permission.
- **Personal data is a right of its own**, off at first. `personal()` marks a field in the schema of the answer, the
  document carries the mark, and the bridge writes "[ẩn]" in its place. A test goes through every answer and fails for a
  field that sounds personal, or could hold anything, and is neither marked nor on a short list with its reason. Filters
  still work: who searches for a phone number learns whether an order has it, not whose it is.
- **Limits of the connection.** Behind the bridge every request comes from this machine. It carries the number of the
  connection where the address of a visitor goes, so one busy assistant locks out nobody else.
- **Short answers.** Over 60,000 characters the tool asks for less instead of answering, because an application cuts off
  the rest without telling anybody.
- **Left out** with a reason each in `exceptions.policy.ts`: signing in, roles and scopes, the connections themselves with
  their confirmations, and streams. Files are links: a photo for a minute, the labels of a batch on the admin site.

`minisearch` finds the operations: it is small, has no dependencies and needs no service.

## ADR-0017: Customers use the shop from Claude and ChatGPT at an address of their own

Accepted on 2026-12-29. A customer should do from an application whatever the site lets them do. The bridge of ADR-0016 is
already there, so this is about who comes in and what is theirs.

- **A third endpoint, `/api/mcp/account`.** `/api/mcp` stays as it is, without a sign-in. Admins and customers get different
  tools, scopes and instructions, and a token carries the address it is for, so one never opens the other. One address
  with an optional sign-in was the alternative: Claude can do that, but one list of tools would have to serve strangers
  and customers, and an application that never asks to sign in would hide what the account can do.
- **The same OAuth server and the same tables.** A connection knows its audience. The consent page of customers is part of
  the site, shows which account it is about, and wants no password again, like the rest of their account.
- **A few tools for what customers do most, the bridge for the rest.** Assistants pick a tool with a clear name more
  reliably than an operation they first have to find.
- **Nothing of anybody else.** An operation runs as the route of the site, with the session of that customer, so the same
  checks hold. A test goes through every operation with an id in its address, with two customers: the wrong one hears
  exactly what they would hear about an id that does not exist, and nothing changes. A new route is refused by the
  test until it has its case.
- **Everything that counts is confirmed.** `own-change-rules.policy.ts` lists what is done at once, such as the wishlist, a
  notice that is read, or the address book. No code of an authenticator app: customers have none, and no route of theirs
  pays money out. A request for money back still waits for staff.
- **Three switches.** Admins, customers, and the bridge for customers. With the last one off the usual tools stay.
- **Left out** besides what ADR-0016 names: asking the assistant of the shop, and a new return, which needs a video of
  opening the parcel. `return_order` says what can go back and leads to the page.

## ADR-0018: Customers order and pay from Claude and ChatGPT

Accepted on 2026-12-29. The last step of ADR-0017: from a cart to a paid order without opening the shop.

- **No cart is kept.** The cart of the site lives in the browser, and an application has no browser. `price_cart` takes the
  whole cart each time and asks the same questions as the page of the checkout, in the same order.
- **One yes, and then the money.** `prepare_order` shows what the person gets, where, for how much and what they pay now.
  `confirm_change` then opens the checkout of the site at exactly that price: the goods are held, and there is no order
  before there is money. Nothing here can take money; only the person pays, in the app of their bank.
- **Only payOS says that money came.** `pay_order` reads what the shop knows, and the shop knows it from the signed message
  of payOS. No tool takes the word of an application or a picture of a transfer.
- **The QR code as a picture, and always the link too.** The server draws the code that payOS gave as a PNG (`uqr`, without
  dependencies, and `sharp`, which is there already). Any answer with something to pay has it, so holds and older orders
  do too. Not every application shows pictures of a tool, so the link of payOS, which shows the same code, stands
  in the text beside it.
- **Every refusal says what comes next**: the goods are gone, the price is another one, the time to pay is over.
  `next-steps.policy.ts` has the words by the reason of the refusal.

## ADR-0017: The goods of an order cost what the oldest units on the shelf were bought for

Accepted on 2026-12-30 by the owner. The same product comes in at different prices. The old shop kept only the latest one,
used it for every unit, sold ones too, and an admin typed the real cost of each order by hand.

- **A lot for each time units come in** (`inventory.stock_lot`): their cost, their date and the units left. Units leave the
  oldest lot first. `inventory.stock_lot_use` keeps which units an order took, so its cost never changes afterwards.
- **One place.** `StockMover` changes the stock, the ledger and the lots under the lock on the product. No other module
  knows lots; an order that comes from a hold only says so (`StockFacade.passOn`).
- **Goods go back where they came from,** at their old cost and age: a cancelled order, an ended hold, a return.
- **Unknown stays unknown.** Units from before the lots, or that a count found, form a lot at the price of the latest
  receipt. A price of 0 means that nobody entered one. An order from before the lots has the cost an admin typed.
- **An admin still checks an order.** Only the cost of its goods comes by itself, and a typed cost wins. Packing, shipping
  and repairs are known to people only, so the profit waits for that check as before.
- **Prices look forward.** Voucher and sale limits keep the latest price: that is what the next unit will cost.

Average cost was the alternative: fewer rows, but the cost of an order would be a price that nobody ever paid.

## ADR-0018: The owner's capital and profit are a book of their own

Proposed on 2026-12-30, after the owner's rules and specification of 13 December 2026 (version 1.2).

- **A module beside the expenses.** `operations/capital` owns capital, weekly results, divisions and payouts. It asks
  `FinanceFacade` what was spent and `ReportingFacade` what a period earned, and writes in neither. The formula of the profit
  stays in the report alone.
- **For every admin.** At first `capital:manage` was the owner's alone. Since 2027-01-02 every admin may do what the owner
  may, so it is theirs too.
- **Closing is an act, not a job.** A week has no profit until the owner says so, because the books often miss a cost that
  only a person can add. The closed amount stays when the books change later; the page says that they differ.
- **Losses first, across all weeks.** What can be divided comes from the running total, not from a loss field per week, so
  closing weeks out of order or correcting an old one cannot give out the same profit twice. All writes take one lock.
- **No balance of the shop.** A cash book needs every flow, deposits and refunds included. Until then the owner counts the
  money at each payout, and both amounts are kept with it.
- **Buyback payments come by an event** (`tradeIn.BuybackPaid.v1`), once per request. Payments from before are not added.

A percentage kept in the settings was the alternative to typing it for each week. The specification asks for the choice each
time, and a changed setting would raise the question which weeks it means.

## ADR-0019: A loose part is a product of another kind

Proposed on 2026-12-30, after the owner's rules and specification for loose parts of 22 December 2026.

- **One row in `products.product`, `kind = 'part'`.** The bag, checkout, orders, stock, lots, returns and pictures work by
  product id, so parts pass through them without a second copy. Every list of models says `kind = 'model'`, and so do
  buyback, partners, the agent and automatic prices.
- **What only a part has is in `catalog/parts`:** its tree of categories, the models it fits, its condition, defect, shelf
  and status. The categories of the shop stay flat, with unique names, because its filters and old links rely on that.
- **Compatible models are a list of their own,** not products: the shop sells parts of kits it never had.
- **Sold out is not stored.** It is a part on sale without units left, so new units never put a hidden part back on sale.
- **A sale of a part is a discount of the shop** with a reference of its own. The admin types the price; the percentage kept
  is the exact one that gives it. The cost stays that of the lots (ADR-0017).
- **Staff get what they need.** Four areas (collaborator, warehouse, warehouse costs, warehouse counts) open parts and nothing
  else of the admin site. Prices, publishing and categories stay with the admins.

A table of parts with its own bag lines and orders was the alternative: two of everything that moves money or stock.
