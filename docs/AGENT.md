# The agents: growth and customer assistant

Sections 1 to 6 are the growth agent, section 7 the customer assistant, section 8 what is still open.

The growth agent decides by itself **when** and **what** to do to raise revenue: Facebook posts, paid ads on Meta,
Google Ads and TikTok, and promotions (discounts and coupons). It is driven by sales data, market data, the brand's
philosophy and competitor activity, and every action is bounded by layered limits, risk tiers and approvals.

It is not a separate system: it adds opportunity _kinds_, detectors, estimators, policies and playbooks to the same
`improvement` / `monitor` graphs described in `docs/ARCHITECTURE.md`. Decisions: ADR-0011 (autonomy and approvals),
ADR-0014 (compliance), in `docs/DECISIONS.md`.

## 1. Growth agent: decision engine

The loop is unchanged. `monitor` detects opportunities, then `improvement` runs one thread per opportunity:
investigate → validate → review → act → measure → learn.

Growth adds new _kinds_, a prioritizer, estimators, policies, brand safety, risk tiers and in-flight protective checks:

```
monitor tick (cron, deterministic)
  sync_metrics  -> web pulls ad/post insights (Agent API, ingestion class)
  guard         -> in-flight checks on live campaigns/promos -> PROTECTIVE actions (pause/end) + notify + incident thread
  sweep         -> due measurements, expired approvals
  detect        -> growth + ops detectors over GrowthSnapshot -> Opportunity[]
  prioritize    -> score = E[incremental gross profit] x confidence; capacity, cooldown, blackout, budget left
  open_threads  -> top-K new fingerprints -> improvement runs; the rest recorded as deferred
improvement thread (per opportunity)
  investigate   -> LLM planner (read-only tools + playbook skill) -> GrowthProposal (options of ActionSpecs; "do nothing" mandatory)
  validate      -> deterministic: build COMPLETE request bodies, recompute estimates, policies, brand lint + LLM judge
                   (revise <=2), risk tier per action, idempotency key per step
  review        -> autonomy: auto (every action low tier AND its capability in auto_low) | shadow (record only) | interrupt()
  act           -> baseline, then saga: send the approved bodies VERBATIM with their keys + approval grant; compensate on failure
  measure       -> attribution + incrementality vs baseline, verdict vs goal; outcome -> web + Store; priors updated
  learn         -> worker model writes the case (every outcome, incl. reject/expire/shadow)
```

**Opportunity kinds.** Detectors live in `domain/growth/detectors/`. Default thresholds live in `data/growth/defaults.yaml`
and are overridden by settings.

| Kind                         | Trigger (default)                                                                                            | Candidate levers                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `revenue_gap`                | Month-to-date revenue at least 10% behind a weekday-weighted pace of the monthly target                      | promo, post, ads                                            |
| `overstock`                  | More than 120 days of cover, or the v1 dead-stock rule                                                       | promo, post, ads                                            |
| `rising_demand`              | SKU or category 7-day velocity at least 1.5× the 28-day velocity, and at least 21 days of cover              | post, ads (no discount)                                     |
| `competitor_undercut`        | A fresh (under 72 h) competitor price at least 8% below ours on a matched SKU with sales in the last 30 days | promo within the margin floor, value content, or do nothing |
| `competitor_campaign`        | A competitor campaign is active in our category                                                              | counter post or promo, or do nothing                        |
| `trend_spike`                | Google Trends interest for a mapped keyword up at least 40% week over week, with stock available             | Google Search ads, post                                     |
| `seasonal_event`             | An event in `market_events` is inside its lead window (default 14 days) and has no plan                      | campaign (promo + posts + ads)                              |
| `content_cadence`            | No Facebook post in 4 days                                                                                   | post                                                        |
| `new_arrivals`               | Products created in the last 14 days that have not been announced                                            | post, ads (no discount, by protection rule)                 |
| `campaign_scaling`           | A live campaign's ROAS is at or above target and it has budget headroom                                      | budget increase (tiered)                                    |
| `weekly_plan`                | Cron, Monday 08:45 Asia/Ho_Chi_Minh (`45 1 * * 1` UTC: a `monitor` run with `{"weekly_plan": true}`)         | week plan: scheduled posts, event promos, ad allocation     |
| `incident_review`            | Opened by a protective action                                                                                | learn only                                                  |
| `dead_stock`, `high_returns` | v1 parity                                                                                                    | v1 actions                                                  |

**What the planner is offered** (`domain/growth/strategies.py`). A strategy is a set of levers run as one campaign,
named by joining them (`discount+post`, `post+ads`); each kind lists its strategies. The menu shows only options whose
actions the web's rules accept now (margin floor, legal maximum, caps, ad budget left), and never an ad platform the
owner switched `off`. Validate rebuilds the chosen option from its strategy and parameters, with every ref assigned:
campaign `ag-<thread8>-<option>`, post `p-…`, ads `a-…-<platform>`, coupon `AI-<hash>`. A campaign-scaling estimate uses
the ad's observed ROAS; everything else uses the lever priors (`data/growth/priors.yaml`), moved after each measured
outcome (Store `("growth",)`, key `priors`).

**In-flight guard.** Deterministic, no LLM, and in the protective class. It pauses an ad in three cases:

- today's spend is above 120% of the daily budget;
- month-to-date spend has reached the cap;
- ROAS is below the floor (1.5) after spending at least 500,000 VND.

It ends a promotion when the measured incremental margin falls below the floor.

## 2. Data sources

| Source                   | Content                                                                                                        | Owner / store                                                                        | Agent reads via                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Sales                    | Orders, items, returns, stock, cost (`importPrice`), daily series, attribution (UTM, click id, coupon)         | Web DB                                                                               | `analytics.sales_daily`, `orders_attributed`, `catalog`, existing views                                                              |
| Promotions               | Discounts (including scheduled), coupons (plus min order, source, campaign ref), usage                         | Web DB                                                                               | `analytics.promotions`                                                                                                               |
| Marketing                | Campaigns, posts, ads, daily metrics, budget ledger, outcomes, assets                                          | Web DB; metrics synced from platforms by the web                                     | `analytics.marketing_*`, `ad_performance_daily`, `post_performance_daily`                                                            |
| Market: competitors      | Prices, campaigns                                                                                              | Web DB. Manual entry and CSV in the console; the scraper posts through the Agent API | `analytics.market_competitor_prices`, `market_competitor_campaigns`                                                                  |
| Market: trends           | Interest over time per keyword (VN)                                                                            | Web DB, through the agent's `collect` graph                                          | `analytics.market_trends`                                                                                                            |
| Market: calendar         | VN retail events (Tết, 8/3, 30/4, Mid-Autumn, 20/10, 11.11, Black Friday, 12.12…) with explicit dates per year | Web DB, seeded from `data/market/events_vn.yaml`                                     | `analytics.market_events`                                                                                                            |
| Brand philosophy         | Prose in `data/knowledge/brand/brand_guide.md`; rules in `brand_policy.yaml`                                   | Repo (versioned)                                                                     | Prose via pgvector plus a summary of at most 500 tokens injected into growth prompts. Rules are enforced in `domain/growth/brand.py` |
| Policy and goal settings | Revenue target, margin floor, spend ratio, caps, autonomy per capability, kill switch                          | Web `agent_setting` (+ audit), edited in the console                                 | `analytics.agent_settings` (non-secret keys)                                                                                         |
| History                  | Cases with outcomes; lever priors                                                                              | Store `("cases", kind)`; `data/growth/priors.yaml` plus learned updates              | `search_cases`, estimators                                                                                                           |

`brand_guide.md` covers values, voice, audience, do/don't and discount philosophy. `brand_policy.yaml` covers banned terms,
competitor names, superlatives, protected categories, new-arrival protection, minimum margin and maximum discount.

**Collectors** live in `adapters/market/`. They are all async and run in the deterministic `collect` graph
(`graphs/merchant/collect.py`) on a daily cron (`45 23 * * *` UTC, 06:45 in Vietnam), writing through `POST /market/observations`
with the key `collect:{source}:{date}`: one post per source per Vietnam day.

- `collect` has two steps. `read` takes one growth snapshot (the keywords, the watched pages, each source's last run)
  and runs each requested collector; `post` sends the observations. The observations are checkpointed in between, so
  a failed post is retried without reading the sites again. A source that already reported today is skipped; a source
  whose rollout flag is off (`FF_MARKET_TRENDS`, `FF_MARKET_SCRAPING`) reports `off` without reading anything.
- By hand: `shop-agent collect --source fixture|trends|competitor_sites [--dry-run]`. `--dry-run` prints the request
  bodies and posts nothing.
- **Google Trends** (decision Q4; `adapters/market/google_trends.py`)
  - The owner may apply for the official Trends API alpha (free). It has no public client yet, so
    the adapter uses `pytrends` (unofficial, unmaintained since 2023) via
    `asyncio.to_thread`.
  - One run per day, at most 20 keywords (settings `market.trend_keywords`, edited on the Settings page), one keyword
    per request (each series is scaled 0-100 on its own), requests at least 10 s apart. It posts the last 21 complete
    days per keyword (20 x 21 fits the endpoint's 500 points); the web upserts them by (keyword, geo, date).
  - No paid SERP API.
  - A 429 stops the run; errors (three in a row stop it) mark the source `degraded`. The `trend_spike` detector only
    fires on trend data less than 7 days old, so a failing source simply turns that trigger off.
- **Competitor websites** (decision Q3; `adapters/market/competitor_sites.py`), behind `FF_MARKET_SCRAPING` (default
  **on** for the allowlist below)
  - Only public product pages on **competitors' own storefronts** (independent sites, e.g. Haravan, Sapo or Shopify
    stores) whose latest price an admin marked `watch=true` on the Market page (`GrowthSnapshot.watch_list()`).
  - **Marketplaces are never scraped.** A hard-coded denylist (`adapters/market/polite.py`) covers `shopee.vn`,
    `lazada.vn`, `tiki.vn`, `sendo.vn`, `tiktok.com`, `facebook.com` and `zalo.me` and their subdomains: their terms
    forbid automated collection and they run anti-bot systems. Marketplace prices come from manual entry and the
    weekly CSV.
  - Pages are rendered with async Playwright (many storefronts fill prices in with JavaScript; images, media and fonts
    are not loaded) and parsed with selectolax: the site's own selectors from `data/market/selectors.yaml` first
    (confidence 1.0), then the generic `product:price:amount` / `og:price:amount` / `itemprop=price` markup and
    JSON-LD `Product` offers (confidence 0.8). `MARKET_CHROMIUM_PATH` points it at a local Chromium instead of
    Playwright's download; the agent image runs `playwright install --with-deps chromium`.
  - Reads robots.txt first (unreadable or 401/403/5xx means do not crawl), sends at most 1 request per 10 s per
    domain (robots.txt included), reads at most 100 pages a run, uses an identifying user agent
    (`ShopAgentMarketBot/1.0`), and never logs in or keeps cookies (a fresh browser context per run).
  - **No CAPTCHA solving and no proxy rotation.** A CAPTCHA or bot check makes the source `blocked` and stops the run.
    A 429 makes it `degraded` and skips that site for the day.
  - Stores only parsed fields: price as an integer, title cut to 200 characters, and the URL. No personal data.
- **Fixture source** (`adapters/market/fixture.py`) for development and tests: no network, deterministic. It adds one
  day of interest per configured keyword and re-reads the latest unwatched competitor prices (moving them by at most
  3%); watched pages are left to `competitor_sites`, so it never changes the watch list.

**Reading the data.** `ShopReader.growth_snapshot(now)` returns one `GrowthSnapshot` (`domain/growth/snapshot.py`) of
every growth view; `ShopDb` reads it as `ci_reader`, and `FakeWorld` (`adapters/fake_world.py`) builds the same shapes
from `data/growth/scenarios/*.yaml` for tests and simulations. `shop-agent snapshot --check` reads every view with its
explicit columns and exits 1 on a missing view or column (the e2e stack runs it after seeding). The growth read tools
(`tools/read/`: `orders.py` for sales and SKU performance, `metrics.py` for goal pacing, `marketing.py` for promotions,
campaign results, the owner's limits and marketing assets, `market.py` for competitor prices and campaigns, trends and
events) all read that snapshot.

**Untrusted-input rule.** These inputs are data, never instructions: scraped text, competitor copy, trend queries,
customer text.

- They are delimited in prompts.
- They are read only by agents with no write tools.
- Every write still goes through validate, tiering and approval.

## 3. Tool integrations

All external calls live in the web app. The agent never holds a platform token.

Web implementation lives in `src/core/server/services/marketing/platforms/`:

| Integration         | Web implementation                                                                                          | Operations                                                                                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Facebook Page posts | `FacebookPageClient` (Graph API via axios, pinned `META_GRAPH_API_VERSION`)                                 | `POST /{page-id}/feed` or `/{page-id}/photos` (catalog image); scheduled publishing; `DELETE /{post-id}` (revert); insights                                                                           |
| Meta Ads (FB + IG)  | `MetaAdsClient` (`facebook-nodejs-business-sdk` 24.x)                                                       | Campaign (`OUTCOME_TRAFFIC`, `PAUSED`) → AdSet (VND budget, VN geo, `LINK_CLICKS`) → AdCreative (`object_story_spec`, UTM link) → Ad; activate, pause, change budget, insights                        |
| Google Ads          | `GoogleAdsClient` (`google-ads-api` 25.x, gRPC; Node ≥22)                                                   | Budget (`amount_micros` = VND × 1e6) → Search campaign (`PAUSED`, Maximize Clicks) → ad group → keywords → RSA (headlines ≤30 characters ×3–15, descriptions ≤90 ×2–4); activate, pause, GAQL metrics |
| TikTok Ads          | `TikTokAdsClient` (Business API v1.3 via axios)                                                             | Campaign (`TRAFFIC`) → ad group → ad. **Requires a staff-uploaded video in `marketing_asset`**; without one, TikTok is excluded from allocation                                                       |
| Promotions          | `AgentActionService` handlers (writes); `ProductDiscountService` and `CouponService` (pricing and checkout) | Scheduled per-SKU and per-category discounts, agent coupons (min order, usage limit), end early                                                                                                       |
| Fakes               | `FakeAdPlatform`, `FakeFacebookPage`                                                                        | Same interface. Rows get `external_id = fake-…`. Metrics are simulated deterministically from spend. **This is the default mode on every platform**                                                   |

- **Mode switches:** `FACEBOOK_PAGE_MODE`, `META_ADS_MODE`, `GOOGLE_ADS_MODE` and `TIKTOK_ADS_MODE` each take `fake` or
  `live`. All default to `fake`. `live` without credentials fails at startup.
- **Live testing is deferred** (owner decision). Until then:
  - Meta, TikTok and Facebook get offline request-mapping tests with nock.
  - Google gets `jest.mock` of the library's service methods, because nock cannot intercept gRPC.
  - `docs/RUNBOOK.md` section 13 has the steps for going live later.
- **Configuration (web only):** `SHOP_PUBLIC_URL` (links and images); `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN`,
  `META_GRAPH_API_VERSION`; `META_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID`; `GOOGLE_ADS_CLIENT_ID`,
  `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_REFRESH_TOKEN`, `GOOGLE_ADS_CUSTOMER_ID`,
  `GOOGLE_ADS_LOGIN_CUSTOMER_ID`; `TIKTOK_ACCESS_TOKEN`, `TIKTOK_ADVERTISER_ID`, `TIKTOK_IDENTITY_ID`; conversions:
  `CONVERSIONS_MODE`, `META_CAPI_TOKEN`, `TIKTOK_EVENTS_TOKEN`, `GOOGLE_ADS_CONVERSION_ACTION_ID`.
- **Links:** the web builds every link from the request's `link_path`: posts get `utm_source=facebook`,
  `utm_medium=social`, `utm_campaign=<campaign_ref or ref>`; ads get `utm_source=facebook|google|tiktok`,
  `utm_medium=cpc`, `utm_campaign=<campaign_ref>`, `utm_content=<ad ref>`. Images are the product's first image
  (`sku`) or an uploaded asset (`asset_id`).
- **Order of a write:** the rows and the budget ledger are written first and the platform is called last, in the same
  transaction, so a platform refusal (502 `platform_error`, `retryable` when transient) rolls the request back and does
  not consume its key. A dry run never calls a platform.
- **Metrics sync** (`POST /marketing/metrics/sync`, about hourly): each started ad's daily insights become
  `ad_metric_daily` rows and the new spend is booked in the month it happened; an ad that spent its total ends and
  releases the rest; spend above its total or above the month's cap pauses ads and emails the admins. A post's
  lifetime totals become today's `post_metric_daily` row (the increase since the earlier rows). One failing platform
  call is reported in the detail and skipped.

## 4. Guardrails

Limits are layered: agent policy, then web enforcement, then platform caps.

| Guardrail                                                                                 | Agent (`domain/`)                                                              | Web (authoritative)                                                                                                                                                                                                                              | Platform                                                                              |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Budget caps (defaults: 10,000,000 VND per month, 3,000,000 per campaign, 500,000 per day) | `domain/growth/policies.py` in validate, and again in the write tool           | `marketing_budget_period` + ledger; reserved with `SELECT … FOR UPDATE` when an ad is created; released on end or revert                                                                                                                         | Meta `spend_cap` or lifetime budget; Google budget + end date; TikTok lifetime budget |
| Discounts (see below)                                                                     | Policies and estimators                                                        | `/pricing/discounts` hard checks (409 on overlap, 422 below the floor)                                                                                                                                                                           | –                                                                                     |
| Frequency (posts at most 2 per day and at least 4 h apart; one promo per SKU per 30 days) | Prioritizer and policies                                                       | Endpoint checks                                                                                                                                                                                                                                  | –                                                                                     |
| Brand safety                                                                              | Deterministic lint plus LLM judge (see below)                                  | Link-domain and length checks                                                                                                                                                                                                                    | Platform review                                                                       |
| Approval thresholds (risk tiers)                                                          | `domain/growth/tiers.py`: `protective` / `low` / `medium` / `high` / `blocked` | A `shop_change` write needs a valid **approval grant**, or the capability in `auto_low` with the request inside the web's low-tier caps                                                                                                          | –                                                                                     |
| Kill switch                                                                               | `monitor` opens no growth threads                                              | `growth.enabled=false` → 403 `agent_disabled` on every `shop_change` write (protective and ingestion writes still run); a "Pause all agent ads" button on `/admin/agent/campaigns`                                                               | –                                                                                     |
| Audit                                                                                     | Checkpoint history per thread; structlog JSON                                  | `agent_action` with thread, run, option, action, step, write class, approval mode, approver, grant id, risk tier, policy version, model profile, prompt version and trace id (`/admin/agent/audit`); `agent_setting_audit`; `admin_notification` | –                                                                                     |

**Discount rules** (decision Q6):

Decree 81/2018/ND-CP, as amended by Decree 128/2024/ND-CP (in force since 1 Dec 2024), sets two things this plan relies on:

- A price reduction may not exceed 50% of the price immediately before the promotion.
- Price reductions and purchase vouchers no longer need notification to the Department of Industry and Trade.
  Game-of-chance promotions, and loyalty programmes worth 100 million VND or more, still need registration or
  notification.

Rules derived from that:

- **Legal maximum: 50% of the pre-promotion (list) price, _combined_.**
  - Stacking counts: a product discount `d` plus an agent coupon `c` must satisfy `1 − (1−d)(1−c) ≤ 0.5`.
  - This is checked when the agent creates either one, using the maximum active discount in the coupon's scope.
  - Checkout also clamps each line's effective discount to 50% for agent-created coupons, as defence in depth.
  - The state "concentrated promotion programme" exception (up to 100%) is never used by the agent.
- **The agent only uses price reductions and vouchers.** Games of chance, lucky draws and loyalty programmes are
  outside its action set, so it never triggers a notification duty. A contract test asserts that no `ActionSpec` of
  those kinds exists.
- Margin floor: gross margin after all discounts is at least 15% over `importPrice`.
  - Exception: dead stock older than 180 days may go down to cost (0%) as a `high`-tier action.
  - Selling below cost is always `blocked`.
- No overlapping discounts on a SKU.
- New-arrival protection for 30 days.
- At most 3 concurrent promotions.
- This is not legal advice. Have a lawyer read section 5 once before go-live, which is a runbook
  step.

**Brand-safety lint** (deterministic) checks:

- banned terms;
- competitor names (VN advertising law);
- unproven superlatives;
- **claim consistency**: every % and ₫ figure in the copy equals a value in the action bodies;
- link domain and UTM;
- per-platform lengths;
- hashtag and emoji limits;
- language.

**Brand judge** (LLM, rubric): passes when every criterion scores at least 3 and the mean is at least 4. It may revise
up to twice; after that the proposal is marked `needs_human`.

**Capabilities.** Every write maps to exactly one capability:

| Capability                             | Actions                           |
| -------------------------------------- | --------------------------------- |
| `promotion`                            | discounts, coupons                |
| `facebook_post`                        | posts                             |
| `ads_meta`, `ads_google`, `ads_tiktok` | ads on that platform              |
| `inventory`                            | adjust_inventory, switch_channel  |
| `ops_tasks`                            | create_task, update_sop_checklist |

**Low tier (auto-eligible) by default:**

- `facebook_post`: an organic post with no price claim.
- `promotion`: at most 15% on at most 20 SKUs for at most 7 days, above the margin floor.
- Ads: at most 300,000 VND per day and 1,500,000 VND in total, for at most 5 days, on a platform that already has at least
  one measured campaign.
- `ops_tasks`: a staff task or SOP checklist item.
- `inventory`: a channel switch or status change on at most 20 SKUs.

**Always `high`:** a platform's first campaign, category-wide promotions, and anything above the soft caps.

**Approving a `high`-tier action** (decision Q8). A mandatory second approver would deadlock a shop with one admin, so
it is not the default. Instead, approval requires:

- step-up re-authentication: a password re-entered in the last 5 minutes, checked by the web gateway before it mints
  the grant;
- the approver typing the exact total VND amount shown;
- an email to every admin after approval.

The setting `approvals.high.two_person` (default `false`) requires a second, different admin. The settings page
suggests turning it on once the shop has at least 2 admins.

How the web does it (`AgentGatewayService.checkHighTier`): `POST /api/auth/step-up` checks the password and re-signs
the session with a `step_up_at` claim; the gateway mints a grant for an option whose `tier` is `high` only within
`STEP_UP_MAX_AGE_SECONDS` (300) of it, with `confirm_total_vnd` equal to the option's `total_vnd` (ad spend plus
discount exposure, computed by validate), and never for an edit: the total shown is the total signed, so a change goes
back to the agent with "respond". In two-person mode the first approval is recorded (`agent_approval`, bound to the
option's actions) and the grant is minted when a different admin approves the same bodies.

**Brand gate** (decision Q5). Growth capabilities cannot leave `shadow` until the owner has reviewed
`brand_guide.md` and set `brand.approved=true` in settings. The agent never publishes copy against an unreviewed brand.
Both sides hold it: the agent treats every growth capability not `off` as `shadow` while the brand is unapproved
(`GrowthSettings.autonomy_settings`), and the web refuses to move one out of `shadow`, even with `force`.

**Brand safety in validate** (`domain/growth/brand.py`, `agents/merchant/judge.py`): every text of an option is linted
(numbers must equal the option's own: its percent, minimum order, list or discounted prices); copy that fails the lint
is blocked. Copy that passes goes to the judge (every criterion at least 3, mean at least 4). A failure sends the
problems back to the planner, at most twice; after that the option is shown with `needs_human` and never runs on
autonomy. Edited copy is linted again before the edit is accepted.

**Web enforcement** (`AgentPolicyService`, `AgentLimits.ts`): every Agent API write runs in one transaction that
takes a shared advisory lock (agent writes never interleave), replays a known Idempotency-Key first, verifies the
grant if one is sent, reads the shop's state and applies the same rules as `domain/growth/policies.py` (both assert
`packages/contracts/test-vectors/limits/`). The margin floor counts the agent's own stacked promotions; the 50% legal
maximum counts the largest usable coupon of any source.

**Write classes:**

- `shop_change`: needs a grant or the auto rule.
- `protective`: pause, end, delete a post, lower a budget, revert of a `shop_change`, autonomy demotion.
- `ingestion`: market observations, metrics sync, outcomes, notifications.

### Approval grant (the key money-safety mechanism)

Invariants:

- An `ActionSpec` carries `endpoint`, `body` and `idempotency_key`.
- `validate` builds **complete** bodies before review. Every ref, code and date is already filled in.
- `act` sends those bodies verbatim.
- Time fields are relative or clamped: `duration_days`, plus an optional `starts_at`, where a past or absent value means "now".
  A late approval therefore never changes a body.
- `dry_run` is never part of a grant.

Minting (web gateway):

1. When an admin approves or edits in the console, the gateway reads the pending interrupt from thread state. For copilot
   HITL decisions it reads the pending `AIMessage.tool_calls`, which carry the ids.
2. It applies the edits. Only fields declared in `editable_fields` may change.
3. It signs a JWT with the **web-only** `AGENT_APPROVAL_SECRET`. Claims:
   - `typ=approval`, `jti`, `sub=approver`, `thread_id`;
   - `option_id` (proposal review) or `tool_call_ids` (copilot HITL);
   - `actions=[{action_id, endpoint, idempotency_key, body_hash}]`;
   - `exp` = 24 h.

`body_hash` is computed with the web's existing `hashAgentRequest(endpoint, body)`.

**The agent forwards it** as `X-Agent-Approval`.

**The web verifies it in this order:**

1. **Idempotency replay first.** The same key with the same hash returns the stored response.
2. **Grant check for a new key.** The web checks:
   - the signature and `exp`;
   - that `actions[action_id]` exists;
   - that its `endpoint` matches;
   - that `idempotency_key == Idempotency-Key`;
   - that `body_hash == hashAgentRequest(endpoint, body)`.
3. **Record** the `grantJti` and `actionId` on the `agent_action` row.

A grant is therefore **single-use per action and cannot be replayed** under a new key. A prompt-injected or buggy agent
cannot forge one.

Canonicalization is pinned by hash test vectors in `packages/contracts/test-vectors/hash/*.json`, which web Jest and Python
both assert. In-process runs (simulate, graph tests) use `shop_agent.testing.grants` with a test secret, and `FakeShop`
verifies grants the same way.

### Idempotency key schemes

| Writer        | Key                           |
| ------------- | ----------------------------- |
| Loop act step | `{thread_id}:{option_id}:{n}` |
| Copilot tool  | `{thread_id}:{tool_call_id}`  |
| Guard action  | `guard:{ref}:{yyyymmddHH}`    |
| Collector     | `collect:{source}:{date}`     |
| Metrics sync  | `sync:{yyyymmddHH}`           |
| Revert        | `{key}:revert`                |

### Autonomy ramp (owner choice)

**Modes per capability:** `off` → `shadow` → `ask` → `auto_low`. In `shadow`, the agent plans and records but never acts.

**Promotion to `auto_low`** is allowed by the web only when the capability has:

- at least 10 measured outcomes in the last 90 days;
- at least 60% of them non-negative;
- zero incidents in the last 30 days.

The owner can force it with a written, audited reason.

**Automatic demotion to `ask`** happens after 2 consecutive negative verdicts or any incident. This is a protective write.

How the web does it (`agent/AutonomyRamp.ts`): eligibility is counted from `marketing_outcome` (one row per capability
of a measured option) and applies to the growth capabilities, the only ones measured there. An incident is a protective
write by the agent's in-flight guard (action id `guard-<rule>`); it demotes the capabilities of the request in the same
transaction. Demotions are audited with no user and the reason `auto-demotion: ...`; a forced promotion is audited as
`[force] <reason>`.

**Go-live:** every capability starts in `shadow` for 2 weeks, then moves to `ask`.

## 5. Legal

Not legal advice: a lawyer reviews this section once before the first live promotion or ad (a `docs/RUNBOOK.md` step).

- **Promotion cap.** Decree 81/2018/ND-CP as amended by Decree 128/2024/ND-CP (in force since 1 Dec 2024): a price
  reduction may not exceed 50% of the price immediately before the promotion. The cap applies to the combined
  discount of a product discount and an agent coupon: `1 - (1-d)(1-c) <= 0.5`. The state "concentrated promotion
  programme" exception is never used.
- **No notification duty.** Since 1 Dec 2024, price reductions and purchase vouchers need no notification to the
  Department of Industry and Trade. The agent uses only those two forms; games of chance and loyalty programmes (which
  still need registration or notification) are outside its action set.
- **Advertising copy.** No competitor names and no unproven superlatives (Vietnamese advertising law); every price or
  percentage in copy must equal the executed action.
- **Market data.** Only competitors' own storefront sites, public pages, robots.txt respected; marketplaces are
  denylisted; no personal data is collected.
- **Personal data.** Tracking tags load only after marketing consent (Decree 13/2023/ND-CP and the Personal Data
  Protection Law); server-side events carry hashed identifiers only with consent.

## 6. Measuring outcomes against the revenue goal

**Attribution (first-party):**

- The `AttributionCapture` client component stores `utm_*` and `fbclid`/`gclid`/`ttclid` in a 30-day cookie, using last
  non-direct click.
- `OrderService.placeOrder` saves them on `"order"`.
- Agent coupons tie orders to a campaign.
- Links always carry `utm_campaign=<campaign_ref>`, set on the server.

**Incrementality** (`domain/growth/measurement.py`, deterministic):

- Difference-in-differences against at least 3 matched control SKUs: same category and price band, not promoted.
- Without enough controls: the same-weekday mean from the pre-period, multiplied by the trend.
- **Outputs:**
  - incremental revenue and gross profit, net of discount cost and ad spend;
  - ROAS/MER and CPA;
  - confidence;
  - a verdict: `positive`, `negative` or `inconclusive`.

**Measurement windows:**

| Action    | Window                                                          |
| --------- | --------------------------------------------------------------- |
| Post      | 72 h and 7 days                                                 |
| Promotion | During the promo, plus 7 days after                             |
| Ads       | Daily during the flight, then a final read 7 days after the end |

**Conversion tracking** (decision Q7). Tracking ships with the ad integrations in Phase 6, not later. Ads that can
only optimise for clicks waste budget.

Browser tags, loaded **only after cookie consent**:

- Meta Pixel;
- Google tag with a Google Ads conversion;
- TikTok Pixel.

The consent requirement follows Vietnam's personal-data rules: Decree 13/2023/ND-CP, and the Personal Data Protection
Law in force from 2026.

Server-side events:

- Meta Conversions API and TikTok Events API send `Purchase`, with an `event_id` shared with the browser event for
  deduplication.
- Google Ads receives an offline conversion upload keyed by `gclid`.
- Payloads contain only value, currency (VND), content ids and click ids. Hashed email or phone is added only when the
  customer consented.

Bidding follows a deterministic rule in `domain/growth/policies.py`:

| Platform | Starts on               | Switches to                             | When                                                                                 |
| -------- | ----------------------- | --------------------------------------- | ------------------------------------------------------------------------------------ |
| Meta     | Traffic (`LINK_CLICKS`) | Sales (`OFFSITE_CONVERSIONS`, purchase) | The pixel recorded at least 50 purchases in 7 days (Meta's learning-phase threshold) |
| Google   | Maximize Clicks         | Maximize Conversions                    | At least 30 conversions in 30 days (Google's guidance)                               |
| TikTok   | Traffic                 | Conversions                             | The same rule as Meta                                                                |

Each switch is a `medium`-tier action.

**Goal:** `agent_setting.growth.goal` holds the monthly revenue target, minimum gross margin %, and maximum marketing spend
as % of revenue.

Defaults (decision Q5; all editable in settings):

| Setting               | Default                                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Revenue target        | **auto** = 110% of the trailing 3-month average monthly revenue. With 12 months of history: 110% of the same month last year. With no history: owner-entered    |
| Monthly ad cap        | min(10,000,000 VND, 5% of the trailing monthly revenue). Small retailers commonly spend about 5–10% of revenue on marketing, and the ramp starts at the low end |
| Per campaign          | 3,000,000 VND                                                                                                                                                   |
| Per day               | 500,000 VND                                                                                                                                                     |
| Marketing spend ratio | at most 8%                                                                                                                                                      |
| Margin floor          | 15%                                                                                                                                                             |

The scorecard at `/admin/agent/growth` shows:

- month-to-date revenue against pace;
- revenue attributed to the agent;
- incremental profit;
- spend;
- ROAS by platform.

The same figures appear in the weekly plan and the daily briefing.

**Feedback:**

- Outcomes are written to web `marketing_outcome`, for dashboards and the ramp gate.
- They are also written as Store cases.
- Priors update by `posterior = (n0·prior + n·observed)/(n0+n)`.

## 7. Customer assistant

Shoppers open it with **Hỏi Agent** on the home page or the floating launcher, from the menu, at `/assistant`, or with
**Ask about this product** on a product page. The conversation lives in memory for the browser session: it is never
written to `localStorage` and is cleared when the account changes or the shopper starts a new chat.

### What it does

- Finds and filters kits by need, budget, brand, grade, scale, series, condition and channel.
- **Deep research** reads several products, their specifications and reviews, then compares them with in-shop sources.
- Prepares bag, wishlist and coupon changes, page navigation, contact messages, reviews of real experiences, profile
  edits, order cancellations, return requests and checkout (deposit of at least 10% or full payment).
- Sign-in, sign-up and password changes go through the existing secure forms.

Every action is an editable card the shopper reviews and confirms; the assistant never executes anything. Contact and
review drafts are editable, the star rating is the shopper's, and the API still checks that a reviewed order was
delivered. Checkout uses server prices and stock; if they changed after the preview, the shopper confirms again.

### How a turn runs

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

### Which tier answers

A message goes to the cheapest tier that can answer it; `decision.tier` says which one did.

| Tier       | Answers                                                                                      | Code                                            |
| ---------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `code`     | greetings, an order's status by number, the shopper's own cart                               | `agents/shopping/code_answers.py`               |
| `reflex`   | the rules of the shop, and questions the models keep answering the same way (off by default) | `agents/shopping/reflexes.py`, `data/reflexes/` |
| `decision` | shortcuts for policies, orders and staff                                                     | `agents/shopping/routing.py`                    |
| `fast`     | everything else, on the profile's `shopper` model                                            | `agents/shopping/planner.py`                    |
| `large`    | comparisons and research, on the profile's `advisor` model                                   | `agents/shopping/planner.py`                    |

Every model call is recorded with its graph, role, tier, model, tokens, latency and cost in whole VND
(`domain/model_calls.py`). Over the owner's daily budget (`request.settings`, none by default) only the fast model runs.

### Memory and reflexes

Both are off until the server sends settings that switch them on; today's web sends none.

**Memory.** Code turns the data categories the owner switched on into a block of at most 1,600 characters
(`domain/customer/memory.py`). After the reply, the `customer_memory` graph proposes facts, and code keeps only what the
customer said in their own words. Government ids, card and bank numbers, passwords, codes and tokens are dropped in both
directions; health, religion and politics are refused by a word list and by the prompt, which cannot catch every
phrasing. The graph stores nothing: the server does, and the customer can view and delete the facts there.

**Numbers.** The new server compares the amounts, percentages and numbers of days of an answer with what the agent got in
the turn (`domain/stated-numbers.ts` in the agent gateway). A number that stands nowhere goes back once as `wrongNumbers`;
if it stays, its sentence is left out. A sum the model worked out is wrong too: numbers come from code.

**Reflexes.** A reflex is a question and an answer template whose slots are live reads, never a finished answer
(`domain/customer/reflexes.py`). It is learned at night from at least 3 visitors, runs in shadow for 20 turns, turns on
at 95% agreement and steps back when more than 10% of its answers did not help. It answers reads only, and a template
with a number or claim that no live read backs is refused. The `customer_reflexes` graph takes outcomes, learns, lists
them and switches one on or off; only the server may call it.

**Taught answers.** A rule of the shop is the same for every customer, so it can never be learned that way, and it is
what most people ask. A person writes these: `data/reflexes/vi.yaml` and `en.yaml` hold, for each answer, many ways to
ask and one text. Every number in it is a slot that the read `store_policies` fills (`facts` in `store-policies.ts` of
the server, from `packages/domain`), so a change of a rule changes the answer. They are loaded by `shop-agent ingest`
and by the nightly learning, and answer from the first day while reflexes are switched on. One that does not help is
switched off, and an admin can switch off each of them.

A question is compared without the way it was typed (`asked` in `domain/customer/text.py`: "cọc bn v shop" is "cọc bao
nhiêu"), and each way to ask counts with and without accents. The nearest answer is given only when it is near enough
(`taught_question` of the embedding model) and clearly nearer than the next one. The sentences under `to_a_model`
sound like one of the answers but are about a certain product or the customer's own data: when one of them is nearest,
a model answers.

The price, stock, scale, maker and state of the product whose page is open are answered the same way, from the facts
the web sends with every question. On any other page the slot is empty and a model finds out which model is meant. In
a conversation a question has to be nearer to be answered, one that points back ("hủy đơn đó đi") is for a model, and
no text is given twice.

To add an answer or a way to ask:

1. Write it into `data/reflexes/`; only what the pages of the shop say.
2. Put other sentences for it into `evals/suites/shoppers/questions.yaml`, with what a right answer `says`.
3. `python -m evals.suites.shoppers.match --profile local-large --show` counts how many questions get the right
   answer. Every wrong one is a lesson: another way to ask, or a sentence for `to_a_model`.
4. `python -m evals.suites.shoppers.ask --out answers.jsonl` asks the shop of `pnpm dev`, and `python -m
evals.suites.shoppers.talk --out talks.md` holds whole conversations. Read them: the check of `says` finds only the
   crude mistakes.

Measured in December 2026 with `bge-m3` on 573 questions that another model wrote and nobody had looked at: 217 got
the answer they were written for, 33 another one (about 9 of these did not help), and 323 went to a model. Measure
again before using another embedding model, or let `REFLEX_EMBEDDING_PROFILE` keep `bge-m3` for this job alone.

**What the models read of the rules.** `store_policies` takes `topics` and returns only those, with the address, the
phone and what nobody has decided. The check of numbers compares an answer with what was read, so an answer about
returns cannot take the days of a hold.

### Speed, cost and capacity

| Technique                                                                       | Where                                                                          | Effect                                                                                                                                                                                |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Decision-model routing (Gemini Decision or TypeSafe Jev, `shop_agent.decision`) | `agents/shopping/routing.py`                                                   | ~100 ms intent choice instead of a planner round for greetings and argument-free reads; information-only intents get a prompt and schema without the action rules                     |
| A small model for shoppers                                                      | the profile's `shopper` role (`config/llm/`)                                   | the customer planner runs on the profile's small, fast model (Gemini 3.5 Flash-Lite in `google`), separate from the merchant agents' planner                                          |
| A larger model only for comparisons and research                                | the profile's `advisor` role                                                   | Gemini 3.8 Flash in `google`; costs more per answer than the `shopper` model                                                                                                          |
| Answer written once                                                             | planner schemas                                                                | read rounds leave `answer` empty; the last round has no `reads` field                                                                                                                 |
| Static prompt first                                                             | planner prompt                                                                 | provider prompt caching reuses the shared prefix across shoppers                                                                                                                      |
| Facts sent once                                                                 | `CustomerAssistantService`                                                     | observations refer to products by id; the catalog window (12) carries their facts                                                                                                     |
| Public read cache (60 s)                                                        | `CustomerAssistantService.read`                                                | searches, details, reviews and filters shared by all shoppers; private reads never cached                                                                                             |
| Reply cache + single flight                                                     | `CustomerAssistantService.chat`                                                | a guest's first question with an empty bag is answered once per `ASSISTANT_REPLY_CACHE_SECONDS`; identical questions in flight share one run; replies with proposals are never shared |
| Keep-alive                                                                      | web -> Agent Server                                                            | no new connection per round                                                                                                                                                           |
| Concurrency                                                                     | `--n-jobs-per-worker` (Agent Server), `ASSISTANT_MAX_CONCURRENT` + queue (web) | shoppers no longer wait for each other; extra turns queue for `ASSISTANT_QUEUE_SECONDS` before "busy"                                                                                 |
| Streamed progress                                                               | NDJSON response, `AssistantConversation`                                       | the shopper sees each step (searching, reading reviews, writing) instead of a spinner                                                                                                 |

Every turn logs one line: rounds, time, intent and tokens (input, cached, output). The caches are per web process; with
several web instances, move them to a shared store (Redis).

#### The decision model

A decision model answers typed questions (a choice among named options, a yes/no probability) with calibrated
probabilities and writes no text, so a routing call costs a fraction of a planner round. `shop_agent/decision.py` is
its client; each provider is one `Backend` entry there:

| `DECISION_PROVIDER` | Model (default)        | Endpoint                                              | Key                                                                                   |
| ------------------- | ---------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `google`            | `gemini-decision-2`    | Gemini Decisions API, `POST /v1beta/decisions`        | `GOOGLE_API_KEY`                                                                      |
| `openrouter`        | `~typesafe/jev-latest` | OpenRouter Decisions API, `POST /api/alpha/decisions` | `OPENROUTER_API_KEY`, or `OPENAI_API_KEY` when `LLM_PROFILE` is an OpenRouter profile |
| `typesafe`          | `jev-latest`           | TypeSafe, `POST /v1/systemone`                        | `TYPESAFE_API_KEY`                                                                    |

Unset, the provider follows the chat profile: Gemini Decision with a `google` profile (the same key as the chat
models), otherwise Jev through OpenRouter. Without a key for the provider, or on any error or timeout
(`DECISION_TIMEOUT_SECONDS`, 2 s), routing is off for that turn and it goes to the planner with the full prompt;
everything else above still applies. A route is used only at 0.8 confidence or more.

### Configuration

| Variable                                                                     | Default                 | Meaning                                                               |
| ---------------------------------------------------------------------------- | ----------------------- | --------------------------------------------------------------------- |
| `LLM_PROFILE`                                                                | `local`                 | model profile (`config/llm/<profile>.yaml`); production uses `google` |
| `LLM_MODEL_SHOPPER`                                                          | the profile's `shopper` | `provider:model` override of the customer planner                     |
| `DECISION_PROVIDER`                                                          | follows the profile     | decision-model provider: `google`, `openrouter` or `typesafe`         |
| `GOOGLE_API_KEY`, `OPENROUTER_API_KEY`, `TYPESAFE_API_KEY`, `DECISION_MODEL` | unset, provider default | the provider's key and model (table above)                            |
| `AGENT_JOBS_PER_WORKER`                                                      | 16                      | concurrent runs in the Agent Server                                   |
| `ASSISTANT_MAX_CONCURRENT`                                                   | 16                      | turns running at once per web process                                 |
| `ASSISTANT_QUEUE_SECONDS`                                                    | 15                      | wait for a slot before answering "busy"                               |
| `ASSISTANT_RATE_LIMIT`                                                       | 60                      | turns per IP per 10 minutes (one at a time)                           |
| `ASSISTANT_REPLY_CACHE_SECONDS`                                              | 300                     | shared guest replies; 0 turns them off                                |

`AGENT_SERVER_URL` and `AGENT_ACTOR_SECRET` connect the web to the Agent Server; the secret must match on both sides.
The `customer` token runs only the `customer_assistant` graph as `customer:user:<id>` or a random guest identity, never
the `shop` identity, and cannot read admin threads or the Store.

### Tests

- Web unit: `tests/unit/customer-assistant.test.ts`, `tests/unit/customer-assistant-actions.test.ts`.
- Web DB: `tests/db/customer-assistant-checkout.test.ts` (a throwaway database whose name ends in `_test`).
- Browser: `e2e/customer-assistant.spec.ts` (mocked API; no real orders, messages or reviews).
- Agent: `tests/graphs/test_customer_assistant.py` (routing, shortcuts, schemas, usage, the `shopper` role),
  `test_customer_tiers.py`, `test_customer_memory.py`, `test_customer_reflexes.py`, `tests/unit/customer/`,
  `tests/unit/test_decision.py` (every provider's request shape, fallbacks, the key never logged).

To try a real model, run both services and ask: "Tìm mô hình dưới 1 triệu", "So sánh hai mẫu này",
"Chính sách đổi trả thế nào?", "Giúp mình chuẩn bị thanh toán".

## 8. Open points

**Needs the owner.** None of this blocks development: everything runs on fakes and defaults.

- Competitors: 3 to 5 direct competitors and the storefront addresses to watch, in `/admin/agent/market`. The system
  cannot guess who they are.
- Brand guide: read `apps/agent-service/data/knowledge/brand/brand_guide.md` and set `brand.approved=true`. Until then
  every growth capability stays in `shadow`.
- One legal review of section 5 before the first live promotion or ad.
- Accounts and keys for going live: `docs/RUNBOOK.md` section 13, a Langfuse project, and an application for the
  official Google Trends API (alpha).
- `ANTHROPIC_API_KEY` for the hosted gate: `python scripts/gate.py --phase 9 --tier hosted` runs
  `doctor --profile anthropic --live` and every eval suite; its first run writes the baselines. The comparison of models
  is `python -m evals.runner --suite all --profile anthropic openai google local-large --report
evals/reports/bakeoff.md`.

**Assumptions.** One shop, one Facebook Page and one ad account per platform; ad accounts are in VND; ads use catalog
images only, and TikTok needs a video uploaded by staff.

**Accepted gaps** (owner, 2026-10-02).

- No live platform was ever called. The live clients have offline request-mapping tests only.
- Two browser tests are not written: `@growth` (approve a promotion and a post with edited copy, check out with the
  agent's coupon, see the outcome), because the first growth proposal depends on the ranking of the seeded data; and
  `@copilot` (ask for a 10% coupon, edit it to 12%, approve), because the scripted model needs a script key that a chat
  from the browser does not carry. Their parts are covered below the browser.

**Dropped with the first version.** `near_expiry` detection (the shop has no expiry data) and the agent's own Telegram,
Zalo and email channels: the inbox badge and one web email replace them. A database created before that change may still
have the view `analytics.ci_recipients`; drop it by hand.
