# Customer assistant

Shoppers open it with **Hỏi Agent** on the home page or the floating launcher, from the menu, at `/assistant`, or with
**Ask about this product** on a product page. The conversation lives in memory for the browser session: it is never
written to `localStorage` and is cleared when the account changes or the shopper starts a new chat.

## What it does

- Finds and filters kits by need, budget, brand, grade, scale, series, condition and channel.
- **Deep research** reads several products, their specifications and reviews, then compares them with in-shop sources.
- Prepares bag, wishlist and coupon changes, page navigation, contact messages, reviews of real experiences, profile
  edits, order cancellations, return requests and checkout (deposit of at least 10% or full payment).
- Sign-in, sign-up and password changes go through the existing secure forms.

Every action is an editable card the shopper reviews and confirms; the assistant never executes anything. Contact and
review drafts are editable, the star rating is the shopper's, and the API still checks that a reviewed order was
delivered. Checkout uses server prices and stock; if they changed after the preview, the shopper confirms again.

## How a turn runs

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Web (CustomerAssistantService)
  participant A as Agent Server (customer_assistant)
  participant J as Decision model
  participant M as Chat model (shopper)
  B->>W: POST /api/assistant/chat (Accept: application/x-ndjson)
  W-->>B: progress: thinking
  W->>A: runs/wait {request}
  A->>J: intent of the latest message (when configured)
  alt greeting, own order status or cart, a learned answer, or an argument-free read
    A-->>W: answer from code, or reads (no chat model)
  else
    A->>M: slim prompt + schema for the intent
    M-->>A: reads (answer empty) or answer + proposals
  end
  W->>W: execute reads with the shopper's permissions (public reads cached)
  W-->>B: progress: read search_products ...
  W->>A: next round with observations (route echoed back)
  A->>M: final round: answer once
  W-->>B: reply (answer, product cards, sources, action cards)
```

The web owns the loop: at most 3 read rounds (5 in deep research), 4 reads per round, 180 s per turn. The graph has
no tools, Store access, internet or write credentials; private reads always take the user id from the session.

## Which tier answers

A message goes to the cheapest tier that can answer it; `decision.tier` says which one did.

| Tier | Answers | Code |
|---|---|---|
| `code` | greetings, an order's status by number, the shopper's own cart | `agents/shopping/code_answers.py` |
| `reflex` | questions the models keep answering the same way (off by default) | `agents/shopping/reflexes.py` |
| `decision` | shortcuts for policies, orders and staff | `agents/shopping/routing.py` |
| `fast` | everything else, on the profile's `shopper` model | `agents/shopping/planner.py` |
| `large` | comparisons and research, on the profile's `advisor` model | `agents/shopping/planner.py` |

Every model call is recorded with its graph, role, tier, model, tokens, latency and cost in whole VND
(`domain/model_calls.py`). Over the owner's daily budget (`request.settings`, none by default) only the fast model runs.

## Memory and reflexes

Both are off until the server sends settings that switch them on; today's web sends none.

**Memory.** Code turns the data categories the owner switched on into a block of at most 1,600 characters
(`domain/customer/memory.py`). After the reply, the `customer_memory` graph proposes facts, and code keeps only what the
customer said in their own words. Government ids, card and bank numbers, passwords, codes and tokens are dropped in both
directions; health, religion and politics are refused by a word list and by the prompt, which cannot catch every
phrasing. The graph stores nothing: the server does, and the customer can view and delete the facts there.

**Reflexes.** A reflex is a question and an answer template whose slots are live reads, never a finished answer
(`domain/customer/reflexes.py`). It is learned at night from at least 3 visitors, runs in shadow for 20 turns, turns on
at 95% agreement and steps back when more than 10% of its answers did not help. It answers reads only, and a template
with a number or claim that no live read backs is refused. The `customer_reflexes` graph takes outcomes, learns, lists
them and switches one on or off; only the server may call it.

## Speed, cost and capacity

| Technique | Where | Effect |
|---|---|---|
| Decision-model routing (Gemini Decision or TypeSafe Jev, `shop_agent.decision`) | `agents/shopping/routing.py` | ~100 ms intent choice instead of a planner round for greetings and argument-free reads; information-only intents get a prompt and schema without the action rules |
| A small model for shoppers | the profile's `shopper` role (`config/llm/`) | the customer planner runs on the profile's small, fast model (Gemini 3.5 Flash-Lite in `google`), separate from the merchant agents' planner |
| A larger model only for comparisons and research | the profile's `advisor` role | Gemini 3.8 Flash in `google`; costs more per answer than the `shopper` model |
| Answer written once | planner schemas | read rounds leave `answer` empty; the last round has no `reads` field |
| Static prompt first | planner prompt | provider prompt caching reuses the shared prefix across shoppers |
| Facts sent once | `CustomerAssistantService` | observations refer to products by id; the catalog window (12) carries their facts |
| Public read cache (60 s) | `CustomerAssistantService.read` | searches, details, reviews and filters shared by all shoppers; private reads never cached |
| Reply cache + single flight | `CustomerAssistantService.chat` | a guest's first question with an empty bag is answered once per `ASSISTANT_REPLY_CACHE_SECONDS`; identical questions in flight share one run; replies with proposals are never shared |
| Keep-alive | web -> Agent Server | no new connection per round |
| Concurrency | `--n-jobs-per-worker` (Agent Server), `ASSISTANT_MAX_CONCURRENT` + queue (web) | shoppers no longer wait for each other; extra turns queue for `ASSISTANT_QUEUE_SECONDS` before "busy" |
| Streamed progress | NDJSON response, `AssistantConversation` | the shopper sees each step (searching, reading reviews, writing) instead of a spinner |

Every turn logs one line: rounds, time, intent and tokens (input, cached, output). The caches are per web process; with
several web instances, move them to a shared store (Redis).

### The decision model

A decision model answers typed questions (a choice among named options, a yes/no probability) with calibrated
probabilities and writes no text, so a routing call costs a fraction of a planner round. `shop_agent/decision.py` is
its client; each provider is one `Backend` entry there:

| `DECISION_PROVIDER` | Model (default) | Endpoint | Key |
|---|---|---|---|
| `google` | `gemini-decision-1` | Gemini Decisions API, `POST /v1beta/decisions` | `GOOGLE_API_KEY` |
| `openrouter` | `~typesafe/jev-latest` | OpenRouter Decisions API, `POST /api/alpha/decisions` | `OPENROUTER_API_KEY`, or `OPENAI_API_KEY` when `LLM_PROFILE` is an OpenRouter profile |
| `typesafe` | `jev-latest` | TypeSafe, `POST /v1/systemone` | `TYPESAFE_API_KEY` |

Unset, the provider follows the chat profile: Gemini Decision with a `google` profile (the same key as the chat
models), otherwise Jev through OpenRouter. Without a key for the provider, or on any error or timeout
(`DECISION_TIMEOUT_SECONDS`, 2 s), routing is off for that turn and it goes to the planner with the full prompt;
everything else above still applies. A route is used only at 0.8 confidence or more.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `LLM_PROFILE` | `local` | model profile (`config/llm/<profile>.yaml`); production uses `google` |
| `LLM_MODEL_SHOPPER` | the profile's `shopper` | `provider:model` override of the customer planner |
| `DECISION_PROVIDER` | follows the profile | decision-model provider: `google`, `openrouter` or `typesafe` |
| `GOOGLE_API_KEY`, `OPENROUTER_API_KEY`, `TYPESAFE_API_KEY`, `DECISION_MODEL` | unset, provider default | the provider's key and model (table above) |
| `AGENT_JOBS_PER_WORKER` | 16 | concurrent runs in the Agent Server |
| `ASSISTANT_MAX_CONCURRENT` | 16 | turns running at once per web process |
| `ASSISTANT_QUEUE_SECONDS` | 15 | wait for a slot before answering "busy" |
| `ASSISTANT_RATE_LIMIT` | 60 | turns per IP per 10 minutes (one at a time) |
| `ASSISTANT_REPLY_CACHE_SECONDS` | 300 | shared guest replies; 0 turns them off |

`AGENT_SERVER_URL` and `AGENT_ACTOR_SECRET` connect the web to the Agent Server; the secret must match on both sides.
The `customer` token runs only the `customer_assistant` graph as `customer:user:<id>` or a random guest identity, never
the `shop` identity, and cannot read admin threads or the Store.

## Tests

- Web unit: `tests/unit/customer-assistant.test.ts`, `tests/unit/customer-assistant-actions.test.ts`.
- Web DB: `tests/db/customer-assistant-checkout.test.ts` (a throwaway database whose name ends in `_test`).
- Browser: `e2e/customer-assistant.spec.ts` (mocked API; no real orders, messages or reviews).
- Agent: `tests/graphs/test_customer_assistant.py` (routing, shortcuts, schemas, usage, the `shopper` role),
  `test_customer_tiers.py`, `test_customer_memory.py`, `test_customer_reflexes.py`, `tests/unit/customer/`,
  `tests/unit/test_decision.py` (every provider's request shape, fallbacks, the key never logged).

To try a real model, run both services and ask: "Tìm mô hình dưới 1 triệu", "So sánh hai mẫu này",
"Chính sách đổi trả thế nào?", "Giúp mình chuẩn bị thanh toán".
