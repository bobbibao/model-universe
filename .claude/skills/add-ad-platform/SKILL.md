---
name: add-ad-platform
description: Add an advertising platform integration (an adapter behind the IAdPlatform interface, its mapping tests and its capability) to apps/server. Use when ads should run on a new platform.
---

Platforms live only in `apps/server/src/modules/growth/marketing/` (paths below are relative to it); the agent sees a
capability and the Agent API, never a token (`tests/architecture/test_no_platform_secrets.py`).

1. **Adapter**: `infrastructure/<name>/<name>-ads.platform.ts` implements `IAdPlatform` of
   `application/ads/ad-platform.interface.ts`, whose comments say what each method promises:
   - `createPaused` makes everything of the ad, which does not deliver yet, and answers the ids of the platform;
   - `listDays` answers daily rows in whole VND, by the calendar of Vietnam;
   - validate everything you can before the first call, so a refusal leaves nothing behind;
   - every failure is a `PlatformError` (`domain/platform.error.ts`), which says whether a retry can help.
2. **Wiring** in `infrastructure/marketing-accounts.ts`: its keys, and its mode through `modeOf`. The variables, with
   `<NAME>_ADS_MODE`, go into `src/platform/config/env.schema.ts`. The real shop never simulates: an account with all its
   keys is live, any other is off. `SimulatedAdPlatform` already serves any name in development and tests.
3. **Capability** `ads_<name>`: `domain/capability.ts` here, `domain/settings/capability.ts` and the default `shadow` in
   `saved-setting.ts` of `operations/agent-gateway`, the platform enum in the contract
   (`packages/contracts/openapi/web-agent-api.yaml`), and the agent's `domain/capabilities.py`,
   `domain/growth/policies.py` and `policies/tiers.py` (the first campaign on a platform is of high risk). Add limit
   vectors for it.
4. **Conversions** (if the platform has a server events API): an account in `infrastructure/conversions/`, switched by
   `CONVERSIONS_MODE`.
5. **Tests** in `apps/server/test/growth/marketing/unit/platforms.test.ts`: the requests it makes and how it reads the
   answers, with the fake internet of `test/fakes/`. No live call in tests.
6. **Docs**: the go-live steps in `docs/RUNBOOK.md` section 13, the variables in `infra/platform.env.example`, a check in
   `src/check-setup/`, and the row in `docs/AGENT.md` section 3.
7. Run `pnpm check`, `pnpm test:db` and `uv run poe check`.
