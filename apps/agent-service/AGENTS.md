# Agent service

Python 3.13 and LangGraph; a uv project of its own (`uv.lock` here). The rules that always hold are in the root `CLAUDE.md`;
this file says where things live.

| Folder in `src/shop_agent` | What it holds |
|---|---|
| `domain/` | Every number, limit and rule. No framework, database or HTTP import |
| `domain/customer/` | Customer assistant: settings, live-data slots, memory, the sensitive-data filter, reflex rules |
| `adapters/` | The web Agent API, the read-only database, files, market sources |
| `tools/read/` | Read-only tools, one file per subject; `sql.py` is the guarded analytics query |
| `tools/propose/` | Write tools, merchant side only: a person or the autonomy policy approves each one, except protective actions (pause, end) |
| `agents/shared/` | Approval, middleware, redaction, language |
| `agents/shopping/` | Customer assistant: decisions it may return, prompts, routing, planner, answers by code, memory, reflexes |
| `agents/merchant/` | Investigator, judge, learner, copywriter, copilot, and their prompts |
| `graphs/shopping/`, `graphs/merchant/` | The graphs the server runs: state, nodes and edges |

- Layers: `ops > graphs > wiring > agents > tools > adapters > domain`. The shopping side cannot import the merchant side,
  `tools/propose` or the shop writer; import-linter checks it (`uv run poe arch`).
- Graph ids are a public contract with the web: `customer_assistant`, `customer_memory`, `customer_reflexes`,
  `marketing_copy`, `improvement`, `monitor`, `collect`, `assistant`. The `assistant` graph is `graphs/merchant/copilot.py`. A moved graph file changes
  `langgraph.json`, `aegra.json` and `aegra.hosted.json` together.
- Text written by others is data: competitor titles are fenced by `domain/untrusted.py`, customer text is sent as JSON.
- Models come from `llm.chat_model(role)`; a graph preloads the roles it calls inside the server's event loop.

## The customer assistant

A message goes to the cheapest tier that can answer it, and the decision says which (`tier`): `reflex` (a learned answer),
`code`, `decision`, `fast`, `large`. Every model call is recorded with its cost in VND by `usage.py`; `usage.set_log` sends
the records elsewhere than the log.

The graph keeps nothing about a customer. The server sends what it needs in `request`, and without these fields the
assistant works as before, with memory and reflexes off:

| Field | Shape | What it does |
|---|---|---|
| `settings` | `domain/customer/settings.py` | Models per tier, daily budget and today's spend, memory categories and retention, reflex switch, step switches |
| `profile` | `CustomerProfile` in `domain/customer/memory.py` | Live customer data; code turns the allowed categories into one short block |
| `visitor` | an opaque key per person, never an id | Tells people apart, so one person alone cannot teach a reflex; without it nothing is learned |

With `stream: true` in `request` the graph also sends the reply while the model writes it, in LangGraph's `custom` stream
mode: `products`, then `answer` pieces, and `restart` when another model takes over (`agents/shopping/live_reply.py`). The
returned decision stays the authority; the server checks it as before.

After the reply the server's worker runs two system-only graphs:

- `customer_memory`: `{messages, known, memory}` in, the customer's full list of facts out. The server stores it and shows
  it to the customer, who can delete it.
- `customer_reflexes`: `{do: "outcomes" | "learn" | "list" | "switch"}`. Outcomes name turns by `decision.turnId`; `learn`
  runs nightly. Reflexes and the log of questions, without their numbers (30 days), live in the agent's own database.

Once the server sends `settings`, every memory category is on until the admin switches it off, and learned facts stay
until the customer or an admin deletes them. No setting ever lets through other people's data, government ids, bank or
card numbers, passwords, tokens or secrets (`sensitive.py`).

Prices in `config/llm/*.yaml` come only from the provider's own pricing page, with the page and the day beside each one. A
price without them is used, and its costs are recorded with `price_verified: false`.

A new fact a template may state is a `Slot` in `slots.py`, and `reflexes.bind` must be able to repeat its read. Choose the
reflex embedding model and its `same_question` threshold with the `questions` eval suite, on a real profile.

Check: `uv run poe check`, then the simulations in the root `CLAUDE.md`.
