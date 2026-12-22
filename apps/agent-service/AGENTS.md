# Agent service

Python 3.13 and LangGraph, in the uv workspace of this folder. The rules that always hold are in the root `CLAUDE.md`;
this file says where things live.

| Folder in `src/shop_agent` | What it holds |
|---|---|
| `domain/` | Every number, limit and rule. No framework, database or HTTP import |
| `adapters/` | The web Agent API, the read-only database, files, market sources |
| `tools/read/` | Read-only tools, one file per subject; `sql.py` is the guarded analytics query |
| `tools/propose/` | Write tools; merchant side only, each one approved by a person or by the autonomy policy |
| `agents/shared/` | Approval, middleware, redaction, language |
| `agents/shopping/` | Customer assistant: decisions it may return, prompts, routing, planner |
| `agents/merchant/` | Investigator, judge, learner, copywriter, copilot, and their prompts |
| `graphs/shopping/`, `graphs/merchant/` | The graphs the server runs. Thin: they wire agents into nodes |

- Layers: `ops > graphs > wiring > agents > tools > adapters > domain`. The shopping side cannot import the merchant side
  or `tools/propose`; import-linter checks both (`uv run poe arch`).
- Graph ids are a public contract with the web: `customer_assistant`, `marketing_copy`, `improvement`, `monitor`,
  `collect`, `assistant`. The `assistant` graph is `graphs/merchant/copilot.py`. A moved graph file changes
  `langgraph.json`, `aegra.json` and `aegra.hosted.json` together.
- Text written by competitors or customers reaches a model only through `domain/untrusted.py` or as delimited data.
- Models come from `llm.chat_model(role)`; a graph preloads the roles it calls inside the server's event loop.

Check: `uv run poe check`, then the simulations in the root `CLAUDE.md`.
