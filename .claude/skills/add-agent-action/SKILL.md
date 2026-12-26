---
name: add-agent-action
description: Add a new write the agent can make to the shop or the outside world (a new Agent API endpoint plus its ActionSpec, tool, limits, risk tier and inbox renderer). Use when the agent must be able to change something new.
---

A write is a contract first, then two implementations of the same rules that assert the same vectors. Never raise a
limit in the change that adds the capability (CLAUDE.md invariant 4).

1. **Contract** (`packages/contracts/openapi/web-agent-api.yaml`, bump the minor version):
   - the path (path parameters as `{ref}`), the request body (with `dry_run`), the write class and capability in the
     summary, and the responses in the contract's check order: 400, 403, 404, 409 or 422, 502 for a platform;
   - limit vectors in `packages/contracts/test-vectors/limits/requests.json` for every rule (`expect.status`, `code`,
     `reason`), stated by hand, never generated from either implementation;
   - `npx -y @redocly/cli@2 lint --config packages/contracts/redocly.yaml`.
2. **Agent domain** (`apps/agent-service/src/shop_agent/domain/`):
   - the body model and an `ActionDef` in `actions.py` (endpoint template, write class, capability source,
     `editable_fields`); the body is exactly the request body without `dry_run`;
   - the rule in `growth/policies.py` (`evaluate`, `within_low_caps` for auto_low) and the tier in
     `policies/tiers.py`;
   - `adapters/fake_shop.py` (and `fake_marketing.py` for marketing state) applies it and its undo.
3. **Server** (`apps/server/src/modules/operations/agent-gateway/`, and `growth/marketing/` for campaigns, posts and ads):
   - the endpoint and its body in `presentation/agent/agent-order.schema.ts`, which turns a request into a write; the
     controller takes every path, so it does not change;
   - the write and its limits, without I/O: `domain/actions/shop-write.ts` or `promotion.policy.ts`, for marketing
     `growth/marketing/domain/agent/agent-write.ts` and `agent-write.policy.ts` (`decideWrite`, the low-risk caps);
   - what carries it out: a writer of `application/actions/services/`, for marketing `ApplyAgentWriteHandler`. It calls the
     facade of the module that owns the data, answers `{ detail, undo }`, and calls a platform after the transaction and
     never in a dry run;
   - how to take it back: a kind in `application/actions/agent-undo.ts` and its case in `action.undoer.ts`, for marketing
     `UndoAgentWriteHandler`.
   Data the agent brings (no grant, no undo) goes through `report.writer.ts`.
4. **Tools and graphs**: a copilot write tool in `tools/propose/writes.py` (`_write`, key `{thread_id}:{tool_call_id}`); the
   loop picks the action up from the playbook and `validate` without graph changes.
   A copilot tool also needs its line in `COPILOT_TOOLS` (`domain/approvals/copilot-tool.ts`) and a case in
   `packages/contracts/test-vectors/copilot/write-tools.json`.
5. **Admin site**: a label for each new field of `editable_fields` in
   `apps/admin/src/features/ai/components/action-fields.tsx`. A field that ends in `_vnd` is shown as money by itself.
6. **Tests**:
   - agent: `uv run pytest -q tests/contract tests/unit/adapters` (vectors, schema parity, the double accepts the body);
   - server, from `apps/server`: `npx vitest run --project unit limits.vectors agent-write.policy` and a db test beside
     `test/operations/agent-gateway/db/agent-api.db.test.ts` (grant, replay, 409, caps, revert) with `gateway-testbed.ts`;
   - `uv run poe check`, `pnpm check` and `pnpm test:db`.
