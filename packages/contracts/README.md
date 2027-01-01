# contracts

The single source of truth for communication between `apps/server` and `apps/agent-service`, and the published
API of `apps/server`.

- `openapi/web-agent-api.yaml` - the agent calls the server's Agent API (every write to the shop).
- `openapi/shop-api.yaml` - the API of `apps/server` for the shop's own clients. Generated: never edit it by hand (below).
- `test-vectors/` - inputs and expected outputs that both sides assert, so the two implementations cannot drift: request
  hashes, actor tokens, limits, settings, and how a write of the copilot becomes a request. The server reads them in
  `apps/server/test/growth` and `apps/server/test/operations/agent-gateway`, the agent in `tests/contract`.

The server calls the Agent Server through the LangGraph SDK API (threads, runs, store), which is not redefined here; the
gateway in `apps/server/src/modules/operations/agent-gateway` allows only the routes it forwards.

The client of the agent is `shop_agent/adapters/shop_api.py`; `tests/support/web_double.py` checks every request and answer
against the OpenAPI file. Change the contract first, code second, in the same change, and run both test suites.

The shop API goes the other way round, from code to contract: `pnpm contracts` writes `openapi/shop-api.yaml` from the
zod schemas and controllers of `apps/server`, then the typed client in `packages/api-client`. Commit both with the change
that caused them.

`pnpm --filter @mu/contracts lint` lints both documents.
