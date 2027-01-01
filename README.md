# Model Universe

A Gundam/Gunpla commerce monorepo: the Model Universe shop (a NestJS server, a Next.js storefront and a React admin site) and a
Python agent on LangGraph that improves the shop through recorded decisions.

```
Detect -> Investigate -> Ask -> Improve -> Act -> Measure -> Learn
```

The agent watches operational, sales and market data, investigates with tools (metrics, read-only SQL, estimators,
knowledge and past cases), proposes concrete actions (discounts, coupons, Facebook posts, ads on Meta, Google and
TikTok, staff tasks), asks a person or its bounded autonomy policy, acts only through the server's Agent API, measures
the result against the revenue goal, and learns from every outcome.

## The two agents

|                | Shopping agent                                                                                                                                                    | Merchant agents                                                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| For            | shoppers on the storefront (`/assistant`, the launcher, product pages)                                                                                            | the owner and staff (`/admin/ai`)                                                                                                                                 |
| Graphs         | `customer_assistant`, `customer_memory` (learns stated preferences) and `customer_reflexes` (learned answers), both off by default                                | `improvement` (the closed loop), `monitor` and `collect` (scheduled), `assistant` (copilot), `marketing_copy`                                                     |
| Does           | finds and compares kits, answers policy and order questions, prepares cart, checkout and return actions as cards the shopper confirms                             | detects opportunities, investigates with tools, proposes priced actions, acts through the Agent API after an approval or the autonomy policy, measures and learns |
| Cannot         | write anything, read another customer's data, or name a product or price the shop did not return                                                                  | change the shop without a recorded decision, exceed the layered limits, or invent a number (they are computed in `domain/`)                                       |
| Speed and cost | a decision model routes each turn (no planner call for greetings and obvious reads), a small `shopper` model, one written answer, cached public reads and replies | deterministic detect, prioritize, validate, act and measure; a model only where judgement is needed; a daily model budget                                         |

One model profile configures every role (`apps/agent-service/config/llm/`); production runs on Gemini with one key
for the chat models, the embeddings and the decision model. Details: `docs/AGENT.md`.

## Start here

1. `docs/ARCHITECTURE.md` - the design: three LangGraph graphs on an Agent Server, tools, human-in-the-loop by
   `interrupt()`, memory and knowledge, the safety model.
2. `docs/AGENT.md` - the growth agent (decision engine, data sources, integrations, guardrails, legal, measurement) and
   the shopping agent (how a turn runs, the decision model, speed and cost).
3. `docs/RUNBOOK.md` - operations: kill switch, reverting, secrets, the production runtime, the demo, local models, going
   live on the ad platforms, the new platform, the cutover.
4. `docs/DECISIONS.md` - what was decided and why; `docs/BUSINESS_RULES.md` - the rules of the shop; `docs/GLOSSARY.md` -
   one word for one thing.
5. `AGENTS.md` - the code rules of the shop (`apps/`, `packages/`); start with `apps/server/README.md`.
   `CHANGELOG.md` - what each release changed.
6. `CLAUDE.md` - instructions for Claude Code in this repo, including which subagent and model to use.

## Layout

```
apps/agent-service   Python 3.13, LangGraph (package shop_agent)
apps/server          NestJS api and worker, with the Agent API (/api/agent/v1)
apps/storefront      the shop for customers: Next.js 16, in Vietnamese and English
apps/admin           the admin site: Vite + React, at /admin beside /api
packages/            contracts (OpenAPI, shared test vectors), api-client, domain (money rules), ui
tooling/             shared ESLint and TypeScript settings, `pnpm dev`, the acceptance suite
infra/               compose.yaml and deploy/start.sh: the whole shop in Docker; backups, sql/ (roles)
scripts/             gate.py (phase acceptance gates), dev helpers
.claude/             Claude Code subagents and skills for this repo
docs/                architecture, agents, runbook, decisions, business rules, glossary
```

## Work on the shop

```bash
pnpm install
pnpm dev                # PostgreSQL and Redis in Docker, sample data, the server and both sites; docs/RUNBOOK.md
```

## Try the agent (no shop, no database, no API key needed)

```bash
cd apps/agent-service
uv sync --frozen --all-extras
uv run poe check        # lint, types, layering, tests
uv run poe dev          # the Agent Server on http://localhost:2024 (LangGraph Studio can connect to it)
```

The whole loop with the shop and a browser: `docs/RUNBOOK.md` section 11.

`python scripts/gate.py --phase <n>` runs the acceptance checks of every phase up to `n`.
