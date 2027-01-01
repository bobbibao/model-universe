# Runbook

For the shop owner and whoever runs the servers. Sections 1 to 9 run the shop agent: what to do when something must
change now. Then: the new platform (10), the demo (11), local models (12), going live on Facebook and the ad platforms
(13), sign-in (14), the cutover (15), backups (16), connecting Claude or ChatGPT to the shop (17, 18), and versions (19).

Console paths are under `/admin/agent/` in the web app (sidebar group **TÁC TỬ AI**). The design behind each control:
`docs/AGENT.md` section 4 (guardrails, autonomy ramp); the runtime: ADR-0013.

## 1. Stop the agent changing the shop (kill switch)

**Cài đặt tác tử** (`/admin/agent/settings`) → **Công tắc tăng trưởng** off (`growth.enabled=false`), with a reason.

- The web refuses every `shop_change` write with 403 `agent_disabled`: discounts, coupons, posts, new or activated
  ads, budget increases, stock, channels, tasks, checklists. This holds for the copilot's writes too.
- Protective writes still run (pause, end, delete a post, lower a budget, revert), and so do ingestion writes
  (market observations, metrics sync, outcomes). `monitor` opens no growth threads.
- The change is audited (`agent_setting_audit`). Turn it back on the same way.

## 2. Pause every agent ad

**Chiến dịch của tác tử** (`/admin/agent/campaigns`) → **Tạm dừng toàn bộ quảng cáo của tác tử**, or **Tạm dừng** on one ad.
Pausing is protective: it never needs an approval, it is audited, and every admin gets an email. The ads stay paused
until a person approves an activation (a new approval grant). Pair it with the kill switch to stop new ads too.

## 3. Undo an action

Every change has an idempotency key, shown under each entry of **Nhật ký tác tử** (`/admin/agent/audit`) and in the
email sent for a protective write.

- In the copilot (`/admin/agent/copilot`): "Hoàn tác thao tác `<key>`". `revert_action` is protective, so it runs
  without an approval.
- From a shell, with the web's `AGENT_API_TOKEN`:

  ```bash
  KEY='<the idempotency key>'
  curl -sS -X POST "https://<shop>/api/agent/v1/actions/$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe=""))' "$KEY")/revert" \
    -H "Authorization: Bearer $AGENT_API_TOKEN" -H "Idempotency-Key: $KEY:revert" -H 'Content-Type: application/json' -d '{}'
  ```

A revert is idempotent (sending it twice reverts once) and releases any budget the action reserved. **Nhật ký tác tử**
then shows `Đã hoàn tác`.

## 4. Autonomy per capability (the ramp)

**Cài đặt tác tử** → autonomy, per capability (`promotion`, `facebook_post`, `ads_meta`, `ads_google`, `ads_tiktok`,
`inventory`, `ops_tasks`): `off` → `shadow` (plans, records, never acts) → `ask` (every change waits in **Hộp duyệt**)
→ `auto_low` (low-tier changes inside the web's low caps run without a person).

- Go-live: every capability in `shadow` for 2 weeks, then `ask`. Nothing leaves `shadow` before the owner has read
  `apps/agent-service/data/knowledge/brand/brand_guide.md` and set `brand.approved`.
- The web allows `auto_low` only after at least 10 measured outcomes in 90 days, at least 60% of them non-negative,
  and no incident in 30 days. **Force** overrides that with a written reason, which is audited.
- Two negative verdicts in a row, or any incident (a guard pause), demote the capability to `ask` automatically.
- A high-tier approval needs the admin's password again (step-up) and the typed VND total; set
  `approvals.high.two_person` to require a second admin.

## 5. Knowledge base

- After changing SOPs, the brand guide or the catalog's text: `cd apps/agent-service && uv run shop-agent ingest`
  (compose: `$CP run --rm agent-runtime shop-agent ingest`). It is idempotent.
- After changing the embedding model: `uv run shop-agent ingest --reindex`. The agent refuses to search an index built
  with another model. On Aegra the Store's index is set in `aegra.json` (`ollama:bge-m3`): change both together. A profile that embeds with a hosted provider (`google`) runs on `aegra.hosted.json`, which has no Store index.

## 6. Rotate a secret

| Secret                                             | Where                                      | Effect while it differs                                                                                                                                                                          | Steps                                                                                                                                                 |
| -------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AGENT_API_TOKEN` (web) = `SHOP_API_TOKEN` (agent) | both                                       | the agent's writes get 401 and are retried later with the same keys                                                                                                                              | set both, restart the web, then the agent runtime                                                                                                     |
| `AGENT_ACTOR_SECRET`                               | both                                       | the console cannot reach the Agent Server (502)                                                                                                                                                  | set both, restart both                                                                                                                                |
| `AGENT_APPROVAL_SECRET`                            | web only                                   | a grant signed before the change is refused (403 `approval_required`): a thread acting at that moment records a failed step and reverts its earlier steps; the opportunity can be proposed again | rotate when no thread is acting (**Hoạt động**)                                                                                                       |
| `JWT_SECRET`                                       | web                                        | everyone is signed out                                                                                                                                                                           | set, restart the web                                                                                                                                  |
| `ci_reader` / `shop_agent` database passwords      | Postgres, `SHOP_READ_DSN` / `DATABASE_URL` | the agent cannot read the shop or its own database                                                                                                                                               | re-run `infra/sql/ci_reader.sql` / `infra/sql/shop_agent.sql` with the new password (both set it each run), update the DSN, restart the agent runtime |
| Facebook, Meta, Google, TikTok tokens              | web only                                   | that platform's calls fail (`platform_error`)                                                                                                                                                    | section 13                                                                                                                                            |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`       | agent                                      | traces stop; nothing else changes                                                                                                                                                                | set both (or unset both to turn tracing off), restart the agent runtime                                                                               |

## 7. Go live on an ad platform

One platform at a time, following section 13: credentials in the web's environment only,
`<PLATFORM>_MODE=live` (the web refuses to start live without them), a first campaign with a small budget, approved by
hand. The platform's capability stays in `ask` until the ramp allows more (section 4).

## 8. The runtime (Aegra)

The production Agent Server is Aegra with Postgres (threads, checkpoints, the Store, crons) and Redis (the run queue),
compose profile `prod-like` (`infra/docker-compose.yml`).

- Health: `GET /health` on the runtime; the web shows "Dịch vụ AI hiện không khả dụng" while it is down.
- A crash or restart loses no work: a run whose server died is re-queued once its lease expires (about 30 s) and
  resumes from its last checkpoint; Act resends its steps with the same idempotency keys, which the web answers as
  replays.
- Crons live in the database. After changing a schedule in `shop_agent/ops.py`, run `shop-agent sync-crons` once
  (compose: `$CP run --rm agent-runtime shop-agent sync-crons`); it changes only what differs and never runs a cron
  early.
- Following one change across systems: its trace id on **Nhật ký tác tử** is the id of the run that made it. Search the
  runtime's logs for that `run_id`, or Langfuse (when tracing is on) for the run's trace.

## 9. Before a release

```bash
python scripts/gate.py --phase 9                    # fast + server
python scripts/gate.py --phase 9 --tier db          # scripts/dev/pg-local.sh start, then export what it prints
python scripts/gate.py --phase 9 --tier runtime     # Aegra with Postgres and Redis
python scripts/gate.py --phase 9 --tier security    # secrets in history, Python and Node advisories
python scripts/gate.py --phase 9 --tier hosted      # needs ANTHROPIC_API_KEY: doctor and every eval suite
```

A baseline for a new profile is written once with `--update-baseline`, in its own commit
(`.claude/skills/run-evals/SKILL.md`).

## 10. The new platform on your machine

The new platform is `apps/server` (api and worker), `apps/storefront` (the shop), `apps/admin` (the admin site),
`packages/*` and `tooling/*`. It runs beside today's shop and shares nothing with
it: own containers, own volumes, own ports. Code rules: `AGENTS.md`.

### Start everything

Needs Docker with Compose.

```bash
cp infra/platform.env.example infra/.env.platform    # git-ignored; fill in the passwords and secrets
docker compose -f infra/compose.yaml --env-file infra/.env.platform up --build --wait
curl http://localhost:8080/api/health/ready
```

PostgreSQL and Redis start first, then the migrations run once, then the api and the worker, then the storefront, then
Caddy, the only service with a port (127.0.0.1). The shop is at `/`, the admin site at `/admin/`. Without payOS credentials
the shop keeps the manual bank transfer; without the `R2_*` values nobody can upload files.

| Service   | Command in the shared image         | Health                                                         |
| --------- | ----------------------------------- | -------------------------------------------------------------- |
| `api`     | `node dist/src/main.js`             | `/api/health/live`, `/api/health/ready`                        |
| `worker`  | `node dist/src/worker.js`           | port 3001, inside the network: `/health/live`, `/health/ready` |
| `migrate` | `node dist/src/database/migrate.js` | exits 0                                                        |

The profile `assistant` (`COMPOSE_PROFILES` in the env file) adds the Agent Server for the shopping assistant and the agent
pages of the admin site:

| Service       | What it does                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| `agent-setup` | creates `ci_reader` and the agent's own database, and sets both passwords; runs at every start                |
| `agent`       | Aegra with the graphs of `apps/agent-service`; stops at once without the key of its models (`GOOGLE_API_KEY`) |

```bash
# Once after the first start, and again after a change of the shop's own documents:
docker compose -f infra/compose.yaml --env-file infra/.env.platform run --rm agent \
  sh -c "shop-agent snapshot --check && shop-agent ingest && shop-agent sync-crons"
```

Without a key of a provider the assistant can be tried with a model on this machine: `COMPOSE_PROFILES=assistant,local-llm`,
`LLM_PROFILE=local`, and once `docker compose … exec ollama ollama pull bge-m3` and `… pull qwen3.5:9b` (the model of the
profile, for 8 GB of a graphics card). On 4 cores without one only `LLM_MODEL=ollama:qwen3.5:2b` answers in time, in 30 to 85
seconds, and it makes up product names and rules: good for a look at the pages, never for customers. Products, prices and
steps on the cards come from the server with any model; the sentences are the model's own.

To switch the assistant off: `SHOP_HAS_ASSISTANT=false`, empty `COMPOSE_PROFILES`, `AGENT_SERVER_URL` and
`AGENT_ACTOR_SECRET`, then build and start again. Its memory of customers has a switch of its own on the admin site.

`down` stops the stack and keeps its data; `down --volumes` deletes the data too.

### Check a change

Needs Node and pnpm in the versions of the root `package.json` (`devEngines`, `packageManager`).

```bash
pnpm install --frozen-lockfile
pnpm check           # lint, layers, types, unit tests, build, formatting, unused code
pnpm test:db         # PostgreSQL and Redis in throwaway containers
infra/smoke.sh       # builds the image, starts the whole stack on throwaway volumes, checks it, removes it
```

`.github/workflows/ci.yml` runs the same commands on every pull request.

### Work on it: `pnpm dev`

Needs Node 26, pnpm and a running Docker. One command starts everything, with sample data, and follows every change of
the code (the pages at once, the api and the worker after about three seconds):

```bash
pnpm install
pnpm dev             # the shop http://localhost:6050, the admin site http://localhost:6051/admin/
pnpm dev --reset     # the same with the sample data as new
```

The addresses and accounts are printed once the shop is open. The first start builds the server and the image of the
agent; later ones take seconds. Ctrl+C stops the apps; the data stays, and `docker compose -p mu-dev stop` stops the
containers.

The sample shop is `tooling/dev/sample/shop.sql`. Loading moves its dates, so its last orders are always from the last
days. After a change of a table, or for other sample data, change the shop of `pnpm dev` and write the file again with
`pnpm --filter @mu/dev save-sample`. Everybody can read it: made-up data only.

| Port             | What                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------ |
| 6050, 6051       | storefront, admin site                                                               |
| 6052, 6053       | api, health of the worker                                                            |
| 6054, 6055, 6056 | PostgreSQL (`postgres://mu:dev@localhost:6054/model_universe`), Redis, pictures (S3) |
| 6057             | Agent Server                                                                         |
| 6058             | the models on Google Colab, with `--colab`                                           |

`DATABASE_URL`, in the environment or in `.env` in the root of the repository, names another database to work on. It gets
the tables of the platform, and the sample data only while it has no account and no product. A database with other tables
is refused and stays as it is, and `--reset` never deletes it. Never name the database of a real shop: the worker would
work on its orders and messages.

Nothing leaves the machine: without keys there is no mail, payment, carrier or chat. To try one of them, set its
variables (names in `infra/platform.env.example`) in the same way.

The AI is part of it: the assistant of the customers and the AI area of the admin site. `pnpm dev` prints which models
answer. It takes the first of these that it finds, in the environment or in `.env`:

| Setting                                         | Models                                                                                    |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm dev --colab`                              | `qwen3.8:27b`, or the one in `LLM_MODEL=ollama:<name>`, on a GPU in your own Google Colab |
| `GOOGLE_API_KEY`                                | Gemini, as in the real shop; every answer costs money                                     |
| `OLLAMA_BASE_URL`, or an Ollama on this machine | `qwen3.5:9b`, or the one in `LLM_MODEL=ollama:<name>`, with `bge-m3`                      |
| `LLM_PROFILE=scripted`                          | none: a few answers written beforehand, to try the buttons                                |

`pnpm dev --colab` needs [uv](https://docs.astral.sh/uv/) and Colab Pro. It uses Google's own `google-colab-cli`, which
asks to sign in the first time and keeps the sign-in in the keychain of the machine. It rents an L4. When Google has
none left (HTTP 503) it asks for an A100, which costs more, and then for a T4 with the smaller `qwen3.5:9b`; a model
named in `LLM_MODEL` is never changed, so a T4 is left out then. `pnpm dev --colab=A100` asks for that one first, and
with `--wait` for no other, until Google has one. It runs Ollama there and opens an SSH tunnel to it, so only this
machine reaches the models. The start takes five to seven minutes longer. The model answers two questions at a time, so
a customer does not wait for the work of the admin site. When the line to Colab breaks, the command connects again by
itself. Colab counts compute units until the machine is given back: with Ctrl+C, or by itself after 30 minutes without a
question. It is for development only; the terms of Colab do not allow serving a shop from it.

Without any, greetings, the state of an order and the bag still get an answer, because code writes those. No schedule of
the agent runs here: press **Chạy phát hiện ngay** in the inbox. After a change of `apps/agent-service`, restart it with
`docker compose -p mu-dev restart agent`. `pnpm dev --no-ai` leaves the AI out.

`pnpm --filter @mu/acceptance ai` presses through the AI of both sites like a person, with whatever models the shop has
(`E2E_CHROMIUM_PATH` names a browser other than Chrome, `AI_ANSWER_SECONDS` gives a slow model more time). It needs fresh
data, `pnpm dev --reset`, because an approved discount limits the next ones.

### Staging, and the real shop

`infra/deploy/start.sh` runs both, so what works on staging works there. Its first lines say what is different and what the
private folder holds.

```bash
infra/deploy/start.sh staging /workspaces/rehearsal      # https://staging.modeluniverse.vn
infra/deploy/start.sh production <private folder>        # https://modeluniverse.vn, a release only: sections 15 and 19
```

Staging lives in a GitHub codespace of this repository, which takes the newest version and starts it each time somebody
opens it, and stops some time after nobody uses it any more. It has every real account. Whoever never ordered is a real
customer: the address ends with `.invalid` there, which is nobody's, so no mail reaches them. Parcels are made up. A payment is a
real one.

The admin site is only at `https://admin.modeluniverse.vn`, for whichever of the two the tunnel sends it to. Both routes of
the tunnel, the shop's and the admin site's, say `http://caddy:8080`.

### Compare with today's shop

`tooling/acceptance` keeps what today's shop answered to 1,380 requests and asks another server the same. A difference is
a finding: fix the server, or add it with its reason to `src/recording/intended-differences.ts`; never relax a check.
It needs PostgreSQL 16 with `psql`, `openssl`, and a build of today's shop (`yarn build`, Node 22).

```bash
cd tooling/acceptance
export ACCEPTANCE_DATABASE_URL=postgres://postgres@localhost:5432/acceptance_test
SHOP_NODE=/path/to/node22 pnpm shop               # today's shop at the date of the recordings; port 6150
SHOP_NODE=/path/to/node22 pnpm shop --real-time   # the same shop today, for a browser
```

The database is dropped and created again, so its name must end in `_test`. The next port stands in for payOS, the
carrier and the map, the one after receives the mail; the shop cannot reach anything outside the machine.

| Command                                                            | What it does                                                                                                                            |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm compare --base-url <url> --outside-url <url> [--server new]` | Checks a freshly started server. `--server new` uses the paths and answers of `apps/server`, described in `src/recording/new-server.ts` |
| `pnpm record`                                                      | Writes the recordings again from a freshly started copy of today's shop                                                                 |
| `pnpm inventory`                                                   | Lists every route of today's shop, with callers, inputs, answers, errors and tests, in `.artifacts/ROUTES.md`                           |
| `pnpm e2e`                                                         | Opens the storefront and the admin at 390 and 1440 px (`STORE_URL`, `OUTSIDE_URL`, `E2E_CHROMIUM_PATH`)                                 |
| `pnpm seo --expected <url> --actual <url>`                         | Compares what search engines read on every page of both sitemaps                                                                        |

The flows of the new shop and its admin site run on made-up goods, customers and employees, in CI too. A customer finds a
model, fills the bag, signs up, orders with a transfer by hand, cancels, asks for a return, holds a model and writes to
the shop; an employee opens every page, sends an order, records a deposit and makes a voucher. Every service outside is a
local fake.

```bash
export SHOP_PUBLIC_URL=http://localhost:6250                                   # the pages hold this address
pnpm --filter "@mu/server..." --filter "@mu/storefront..." --filter "@mu/admin..." build
export ACCEPTANCE_DATABASE_URL=postgres://postgres@localhost:5432/flows_test   # dropped and created again
export ACCEPTANCE_REDIS_URL=redis://localhost:6379/9                           # this database is emptied
pnpm --filter @mu/acceptance flows                                             # starts the shop, runs at 390 and 1440 px, stops it
pnpm --filter @mu/acceptance flows:paying                                      # the same with a fake payOS: paying by QR code
```

`pnpm new-shop` in `tooling/acceptance` starts the same shop alone, empty, on port 6250 (the fakes and the processes use
the five after it). `STORE_URL=http://localhost:6250 pnpm flows` then fills and tests that one, once. The machine needs
PostgreSQL with pgvector and `psql`, Redis, `openssl`, and Chrome or `E2E_CHROMIUM_PATH`.

Another server needs the same data and clock: the seed at `SEED_NOW=2026-12-15T03:00:00.000Z`, the accounts and settings
of `src/shop/environment.ts`, and `src/shop/preload.ts` loaded with `node --import`.

## 11. Demo of the agent loop

Detect → Investigate → Improve (validated options with computed VND estimates) → Ask (the owner decides in the inbox) →
Act (through the Agent API, with an approval grant) → Measure → Learn.

`LLM_PROFILE=scripted pnpm dev --reset` starts the shop with a model that answers from a script; `pnpm dev --reset` takes
a real one (section 10). Every amount, quantity and option is computed by the agent's code either way; the model chooses
among the options and writes the analysis. Here the agent measures a minute after a change instead of days
(`DEMO_MEASURE_AFTER_MINUTES`, refused in production), which shows how it works and says nothing about real effects.

1. Sign in to the admin site and open **Vận hành AI → Hộp phê duyệt** (`/admin/ai/inbox`).
2. Click **Chạy phát hiện ngay**. The `monitor` graph opens one thread for each signal. After some seconds two proposals
   wait: **Hàng tồn lâu: 4 mã** and **Tỷ lệ đổi trả cao: 3 mã**.
3. Open the first one: **Phân tích** with the causes and the procedure it follows (SOP-001), **Các phương án** with
   estimates in VND, and **Cần bạn quyết định**.
4. Change **Mức giảm (%)** to 25 and click **Duyệt phương án**; the dialog names the change. The server signs a grant for
   exactly these requests and the agent acts: **Thao tác đã thực hiện** lists "Giảm 25% …", the products have their new
   price in the shop, and **Công việc** has a task for the staff.
5. Open the second one, write a reason under **Ghi chú** and click **Từ chối**. It closes with the result **Bị từ chối**.
6. A minute later click **Chạy phát hiện ngay** again. **Hiệu quả cải tiến** lists the discount, and its page has
   **Kết quả đo lường** and **Bài học**. **Tri thức** keeps the lesson.

`pnpm --filter @mu/acceptance ai` presses through all of this, on GitHub too.

| Situation                                                     | What you see                                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Every option breaks a limit, such as the margin floor         | no proposal; the thread closes with `no_viable_option`                           |
| Agent Server down                                             | the pages of the AI say that it cannot be reached; the shop goes on              |
| `AGENT_ACTOR_SECRET` differs between the server and the agent | the same, and a line in the log of the api                                       |
| The api is down while the agent acts                          | the step is tried again; after the last attempt the earlier steps are taken back |

## 12. Local models (Ollama) for development

The agent runs on local models while you develop and on a hosted model (Claude by default) in production. One setting
switches between them: `LLM_PROFILE` in `apps/agent-service/.env` (ADR-0010). Tests and the gates never call a model;
they use the `scripted` profile.

### 12.1 Install and pull

1. Install Ollama (Windows installer from ollama.com, or `curl -fsSL https://ollama.com/install.sh | sh` on Linux).
2. Pull the default chat model and the embedding model:

   ```bash
   ollama pull qwen3.5:9b
   ollama pull bge-m3
   ```

3. Set these Ollama environment variables (Windows: System Properties > Environment Variables, then restart Ollama):

   | Variable                   | Value  | Why                                                   |
   | -------------------------- | ------ | ----------------------------------------------------- |
   | `OLLAMA_FLASH_ATTENTION`   | `1`    | less memory for long prompts                          |
   | `OLLAMA_KV_CACHE_TYPE`     | `q8_0` | halves the KV cache, so 16k context fits an 8 GB card |
   | `OLLAMA_MAX_LOADED_MODELS` | `2`    | the chat model and the embedding model stay loaded    |
   | `OLLAMA_KEEP_ALIVE`        | `30m`  | no reload between agent runs                          |

### 12.2 Choose a profile

```bash
cd apps/agent-service
uv run shop-agent doctor --suggest-profile     # measures VRAM, RAM and qwen3.5:9b tokens/s, recommends a profile
```

| Profile           | Chat model (all roles) | Size (Q4) | `num_ctx` | Fits                                        | Notes                                                                      |
| ----------------- | ---------------------- | --------- | --------- | ------------------------------------------- | -------------------------------------------------------------------------- |
| `local` (default) | `qwen3.5:9b`           | ~6.6 GB   | 16384     | 8 GB VRAM, or 16 GB RAM with offload (slow) | tools and thinking, strong Vietnamese; thinking is off in tool loops       |
| `local-small`     | `gemma4:e4b`           | ~6 GB RAM | 16384     | 4-6 GB VRAM or CPU                          | plumbing and prompt shape only; weak planner                               |
| `local-large`     | `qwen3.8:27b`          | ~18 GB    | 32768     | 24 GB VRAM or a 32-48 GB Apple-silicon Mac  | closest to hosted quality: copilot, local evals                            |
| (alternative)     | `gpt-oss:20b`          | ~14 GB    | 32768     | 16 GB VRAM                                  | strong tool use, weaker Vietnamese (`LLM_MODEL_<ROLE>=ollama:gpt-oss:20b`) |

Do not use `qwen2.5:3b` (the v1 model; it cannot drive a tool loop) or any model without the `tools` capability.

One model serves every role locally, so Ollama never swaps models. Override a single role with
`LLM_MODEL_PLANNER=ollama:<model>` (also `WRITER`, `JUDGE`, `WORKER`).

### 12.3 Check it

```bash
uv run shop-agent doctor --profile local --live
```

`--live` asks Ollama whether each model has the `tools` capability and a context at least as long as `num_ctx`, sends
one tool-call probe and one structured-output probe, and embeds a sentence. It also fails when the largest prompt or
playbook would use more than 70% of `num_ctx`: Ollama silently drops the start of a prompt that does not fit.

### 12.4 Local evals

```bash
uv run poe eval-local --suite smoke            # the same scenarios the gate runs with the scripted model
```

Local models are for building plumbing and prompts. Copy quality and planning are judged on the production profile
(`--profile anthropic`), which is the release gate (see `.claude/skills/run-evals`).

### 12.5 Hosted models

Set `LLM_PROFILE=anthropic` and `ANTHROPIC_API_KEY` in your environment (never in a file in the repo). Embeddings still
use `bge-m3` through Ollama in every profile: changing the embedding model means re-indexing (`shop-agent ingest
--reindex`). `LLM_DAILY_BUDGET_USD` caps what the hosted models may spend per UTC day.

## 13. Going live with Facebook, Meta Ads, Google Ads and TikTok Ads

Every platform runs on its fake until you switch it (`FACEBOOK_PAGE_MODE`, `META_ADS_MODE`, `GOOGLE_ADS_MODE`,
`TIKTOK_ADS_MODE`, `CONVERSIONS_MODE`, all `fake` by default). The live clients
(`apps/web-ecommerce/src/core/server/services/marketing/platforms/`) are built against the documented APIs and covered
by offline request-mapping tests (`tests/unit/platform-mapping.*.test.ts`), but no live call has been made yet (owner
decision). Go live one platform at a time, with this list.

Credentials live only in the web's environment (`apps/web-ecommerce/.env`, `infra/.env`); the agent never holds them
(`tests/architecture/test_no_platform_secrets.py`). A live mode without its credentials, or without
`SHOP_PUBLIC_URL=https://...`, stops the web at start (`assertMarketingConfig`).

### 13.0 Before any platform

- [ ] A lawyer has read `docs/AGENT.md` section 5 (Legal) once.
- [ ] The owner approved the brand guide (`brand.approved=true` on `/admin/agent/settings`); until then every growth
      capability stays in `shadow`.
- [ ] `SHOP_PUBLIC_URL` is the public https address of the shop: every ad link, post link and image URL is built on it,
      and the platforms fetch the images from it.
- [ ] The monthly ad cap on `/admin/agent/settings` is the amount you accept to spend (auto: min(10,000,000 VND, 5% of
      the trailing monthly revenue)).
- [ ] Each ad account's currency is VND and its time zone is Asia/Ho_Chi_Minh (both are fixed when the account is
      created). The clients send whole VND and Vietnam dates.
- [ ] You know the two stop buttons: `/admin/agent/campaigns` ("Tạm dừng toàn bộ quảng cáo của tác tử") and the kill
      switch (`growth.enabled` on the settings page).

### 13.1 Facebook Page posts (`FACEBOOK_PAGE_MODE=live`)

- [ ] Business Manager: a system user with the Page assigned; a Page access token with `pages_manage_posts`,
      `pages_read_engagement` and `pages_show_list` (`read_insights` for the post metrics).
- [ ] `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN`; `META_GRAPH_API_VERSION` (default `v24.0`).
- [ ] Check the post metric names for this API version: `GET /{post-id}?fields=insights.metric(post_media_view,
post_total_media_view_unique,post_clicks)` on a real post must answer the three metrics (`POST_METRICS` in
      `FacebookGraphPage.ts`). Meta renamed post impression metrics in 2025; adjust the list if it answers an error.
- [ ] First test: approve one post scheduled a day ahead, check it in Meta Business Suite (scheduled posts), then
      revert the action and check that it is gone.

### 13.2 Meta Ads (`META_ADS_MODE=live`)

- [ ] A Meta sandbox ad account first (Marketing API > Tools), then the real ad account; the system user has the
      `ads_management` permission on it and on the Page.
- [ ] `META_ACCESS_TOKEN` (system user token), `META_AD_ACCOUNT_ID` (digits, without `act_`), `FACEBOOK_PAGE_ID`.
- [ ] VND amounts: VND has no minor unit, so `daily_budget` is sent as whole VND. Create one ad and check that the ad set
      shows the same daily budget in Ads Manager (not 100x).
- [ ] Conversions: `NEXT_PUBLIC_META_PIXEL_ID` set and the Pixel receiving `Purchase` (Events Manager > Test events).
      An ad with `objective=conversions` without a pixel is refused before any call.
- [ ] The objective switch (`/marketing/ads/{ref}/optimization`) pauses the campaign and creates a replacement (a
      campaign's objective cannot change). Check once that the old campaign is paused and the new one delivers. The
      metrics sync reads the current campaign only: the switch day's spend on the old campaign is not booked again.
- [ ] First test: a 50,000 VND/day ad for 1 day on the sandbox account; activate, sync, pause, revert.

### 13.3 Google Ads (`GOOGLE_ADS_MODE=live`)

- [ ] A Google Ads test manager account and a developer token with at least Basic access; an OAuth client and a
      refresh token for a user with access to the customer.
- [ ] `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_REFRESH_TOKEN`,
      `GOOGLE_ADS_CUSTOMER_ID` (digits, no dashes), `GOOGLE_ADS_LOGIN_CUSTOMER_ID` (the manager account, when used).
- [ ] The library is `google-ads-api` 25.x (API v25, gRPC; Node 22). Check that the campaign's `start_date_time` /
      `end_date_time` (`yyyy-MM-dd HH:mm:ss`, account time zone) are accepted; a start in the past is left out.
- [ ] Amounts are micros: a 200,000 VND budget is `amount_micros = 200000000000`. Check the budget shown in the UI.
- [ ] Offline conversions: a conversion action of type "Import > Clicks" and its id in
      `GOOGLE_ADS_CONVERSION_ACTION_ID`; `NEXT_PUBLIC_GOOGLE_TAG_ID` and `NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_LABEL` set.
      Uploads use `partial_failure=true`; a refused conversion is recorded as `failed` in `conversion_event`.
- [ ] First test on the test account: create (paused), activate, sync (GAQL), change the budget, pause, revert.

### 13.4 TikTok Ads (`TIKTOK_ADS_MODE=live`)

- [ ] A TikTok for Business developer app approved for the Marketing API; an advertiser account; an access token for it.
- [ ] `TIKTOK_ACCESS_TOKEN`, `TIKTOK_ADVERTISER_ID`, and `TIKTOK_IDENTITY_ID`: a custom identity (name and avatar shown
      on the ad), created once in TikTok Ads Manager or with `/identity/create/`.
- [ ] A staff-uploaded video in `marketing_asset` (TikTok has no image ads); the client uploads it by URL from
      `SHOP_PUBLIC_URL` and uses its cover as the ad's image.
- [ ] Check the Business API v1.3 endpoints the client calls (`/file/video/ad/upload/`, `/file/image/ad/upload/`,
      `/campaign/create/`, `/adgroup/create/`, `/ad/create/`, `/campaign/status/update/`, `/adgroup/budget/update/`,
      `/report/integrated/get/`) against the current API reference, and that `schedule_start_time` is UTC.
- [ ] Report metrics: `spend`, `impressions`, `clicks`, `complete_payment`, `complete_payment_roas` (the value is
      spend x ROAS). Check them on a delivering ad.
- [ ] Conversions: `NEXT_PUBLIC_TIKTOK_PIXEL_ID` and `TIKTOK_EVENTS_TOKEN` (Events API) for `CONVERSIONS_MODE=live`.
- [ ] First test: a 1-day ad at the minimum daily budget; activate, sync, pause, revert.

### 13.5 Server-side conversions (`CONVERSIONS_MODE=live`)

- [ ] For each configured tag, its server token: `META_CAPI_TOKEN`, `TIKTOK_EVENTS_TOKEN`, and the Google Ads
      credentials plus `GOOGLE_ADS_CONVERSION_ACTION_ID`.
- [ ] Place one order with `?fbclid=...` / `?gclid=...` / `?ttclid=...` on the landing URL and marketing consent: each
      platform shows one purchase (browser and server deduplicated by `event_id` = the order id). Without consent the
      payloads carry no hashed email or phone (`conversion_event.payload`).

### 13.6 After going live

- [ ] Keep the platform's capability in `ask` for at least two weeks (`/admin/agent/settings`); `auto_low` needs 10
      measured outcomes (`docs/AGENT.md` section 4, autonomy ramp).
- [ ] Watch `/admin/agent/campaigns` and `/admin/agent/audit` daily for the first week.

## 14. Password recovery and Google sign-in

Existing email/password sessions and registration remain available. No new auth framework or runtime dependency is required.

### Configure

Set these in `infra/.env` for Compose, or `apps/web-ecommerce/.env` for a local server:

```dotenv
SHOP_PUBLIC_URL=http://localhost:6050
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Create a **Web application** OAuth client in Google Cloud / Google Auth Platform. Add the exact redirect URI
`http://localhost:6050/api/auth/google/callback` (production: your HTTPS shop origin followed by `/api/auth/google/callback`).
Configure the consent screen and test users while the Google app is in testing. Both Google credentials are server-only.
The Google button appears when both are configured; restart/rebuild the web service after editing them.

Follow Google's [OpenID Connect server flow](https://developers.google.com/identity/openid-connect/openid-connect).
This implementation checks state, PKCE, nonce, signature, issuer, audience, authorized party, expiration and verified email.
No Google access or refresh tokens are stored. An existing account can be linked by verified Gmail / Workspace email;
Google is not authoritative for a third-party mailbox, so an existing such account must use its password.
New Google customers receive the USER role and can complete their contact details at checkout / in their profile.
They can use email recovery to set a password (also needed for password step-up). Locked accounts cannot sign in.

### Email recovery

Configure the existing `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. For local testing use Compose
`--profile mail` with `SMTP_HOST=mailpit`, `SMTP_PORT=1025`; read mail at `http://localhost:8025`.
Recovery links are not written to application logs, including in development.

`/vi/auth/forgot-password` and `/en/auth/forgot-password` send a generic response whether or not an active account exists.
A link expires after 15 minutes and works once; resending after the 60-second cooldown invalidates the previous link.
Only a SHA-256 digest is stored in the existing verification table. The random 256-bit credential travels in the URL
fragment and is removed from browser history after reading; reset pages are noindex and send no referrer.
Successful recovery invalidates all older web sessions through `user.sessionVersion` and requires a fresh login.
Email delivery failures are logged without account/token details; the generic response remains unchanged.

The server applies request limits to recovery requests and Google initiation, using the same per-process approach as
the existing login limiter. Email resend cooldowns also use a database lock across processes. With multiple replicas,
enforce the request limits at the reverse proxy as well.

The additive migration runs on normal server startup; existing accounts/sessions remain valid until password recovery.

### Verify

`yarn type-check`, `yarn test`; the Postgres suite `tests/db/auth-recovery.test.ts` requires a dedicated `*_test`
database via `TEST_DB_*` and recreates its user/verification tables. It tests migration idempotence, concurrent reset
and resend, expiry, session revocation, Google signed claims and account linking without calling real Google APIs.
`e2e/auth-recovery-ui.spec.ts` tests the UI with mocked APIs against an isolated Next preview.

## 15. Cutover: from today's shop to the new platform

The switch itself is `infra/deploy/start.sh production <folder>`, with a copy made after the old shop was turned off and the
same commit that staging runs. It asks before it starts, and a later run only brings a newer version.

Before the switch:

- [ ] The old data and files are converted by `start.sh`; the header of
      `apps/server/src/database/load/load.ts` has every step in order. The new tables differ from the old ones, so
      restoring a dump is not enough. The whole move was rehearsed with a fresh copy and without the keys of mail, payOS,
      SuperAI, Facebook and Telegram: the worker sends what is still waiting to be sent.
- [ ] Both R2 buckets have a CORS rule that allows `PUT` from the address of the shop, and the public one its own domain.
- [ ] Every value of `infra/platform.env.example` is set or left empty on purpose. A copy of `SECOND_FACTOR_KEY` is kept
      outside the server: without it no employee can sign in.
- [ ] The settings are tried out, before the start and again once the shop runs:
      `docker compose -f infra/compose.yaml --env-file infra/.env.platform run --rm --no-deps api node dist/src/check-setup.js`.
      It writes one line for each part in Vietnamese (`ĐẠT`, `LỖI`, `BỎ TRỐNG` or `LƯU Ý`, and what to do) and exits 1 when
      something is wrong. It signs in to each outside system and only reads; R2 gets one tiny object in `setup-check/`,
      which it deletes. It cannot prove `PAYOS_CHECKSUM_KEY` (pay one small order) or the keys of the backup (section 16).
- [ ] Every employee has an authenticator app at hand; the first sign-in sets it up.
- [ ] `ADMIN_PUBLIC_URL` names the host of the admin site, and it leads to the same Caddy as the shop. The shop itself has
      no `/admin` then. Applications that were connected to another address have to be connected again.
- [ ] Refunds are paid by hand (`REFUND_PAYOUT_WAY=manual`). Only for `payos`: the payout keys (`PAYOS_PAYOUT_*`) are
      set, and the IPv4 address of the new machine is on the payout allowlist.

### On the machine of the old shop

Both shops fit on one machine: the old one answers at `127.0.0.1:6050`, the new one at `127.0.0.1:8080`, and the
`cloudflared` of the machine decides which of them visitors reach. So the new shop can be built and rehearsed while the old
one works, and the way back is one line.

On Windows the new shop runs in Docker Desktop, and the script in the shell of a Linux distribution in WSL, with the
repository cloned inside that distribution (`git clone` on the Windows side may change the line ends).

1. Days before: clone, take the release (section 19), fill `keys.env` with `TUNNEL_ON_HOST=true`, and rehearse with a copy
   as staging, under `DEPLOY_SHOP_URL` and `DEPLOY_ADMIN_URL` of its own. Look at the memory with both shops running.
2. On the day: stop what starts the old shop again by itself, then the old web server. Its database stays on.
3. Make the last copy of the database, the uploads and the evidence, and put it in the private folder.
4. `infra/deploy/start.sh production <folder>`. It loads the copy, compares both sides, and asks the new shop directly.
5. In the `config.yml` of the tunnel, send the shop to `http://127.0.0.1:8080`, add the host of the admin site in front of
   the last rule, and start `cloudflared` again. The webhook of payOS keeps its address.
6. Pay one small order, then look at the orders, the mail and the alerts.

The way back, until the first order in the new shop: the old line in `config.yml`, `cloudflared` again, the old web server
again. After that, orders exist which the old shop does not know.

### Remove the old shop

The live shop still uses it, so it goes away only after the switch, and when nobody wants the way back any more:

```bash
bash scripts/remove-old-shop.sh
```

It keeps the rules of the shop (`docs/business/`) and the browser flows, and takes out the old program, what started it and
what compared it with the new one. The new platform needs none of that: tried on 2026-12-27 in a copy, where the checks,
the 1,408 database tests, the build and the tests of the agent passed afterwards.

Then by hand, with the list the script prints:

- `pnpm knip` names the helpers that nobody calls any more
- the web checks in `scripts/gate.py`, the hook `prettier-web` in `.pre-commit-config.yaml` and the column "Today" in
  `docs/GLOSSARY.md`
- the parts of this file about the old shop: sections 7, 13 and 14 name its paths, and "Compare with today's shop"
- the lines about it in `CLAUDE.md`, `README.md`, `docs/` and `packages/contracts/`. In the tokens of the agent
  `web-ecommerce` is only a name that both sides know; it may stay.

## 16. Backups of the new platform

The service `backup` (`infra/backup`, compose profile `backup`) saves the databases `model_universe` and `shop_agent` every
night at 02:00, Vietnam time, and at once when a night was missed. It encrypts them for a key whose private half is not on
the server, so a stolen server cannot read old backups. At most one day of data is lost. Pictures and evidence are not in
the backups: they are in their own buckets.

### Set up

1. Make the key pair on your own computer, not on the server: `age-keygen -o mu-backup-key.txt`. Keep the file in two safe
   places, for example a password manager and a USB stick. **Without it no backup can be read.**
2. Keep a copy of `infra/.env.platform` in the same places. A restored shop needs the same `SECOND_FACTOR_KEY`, or nobody
   signs in at the admin site.
3. Make the private bucket `mu-backups` on Cloudflare R2, with a token that reads and writes objects of this bucket only.
4. Give the bucket two lifecycle rules: delete `daily/` after 30 days and `monthly/` after 365 days. The service deletes
   nothing itself. A bucket lock of 30 days on both prefixes keeps somebody with the token from deleting them.
5. Fill in `BACKUP_*` in `infra/.env.platform`, add `backup` to `COMPOSE_PROFILES`, and start the platform again. The first
   backup starts at once: `docker compose -f infra/compose.yaml --env-file infra/.env.platform logs backup`.

When no backup was finished for 26 hours, the Telegram topic `system` and the page of incidents tell it, once.
A backup outside the schedule, for example before a release:
`docker compose -f infra/compose.yaml --env-file infra/.env.platform exec backup /opt/backup/backup.sh once`

### Restore

On a machine without data of the platform: a new server, or this one after its volume `postgres` was put aside. It needs
the repository, `infra/.env.platform` and the private key.

```bash
alias mu='docker compose -f infra/compose.yaml --env-file infra/.env.platform'
mu build backup migrate
mu up --detach --wait postgres
# The newest backup; a name of the bucket after `backup` takes another one.
mu --profile backup run --rm --no-deps -T --entrypoint /opt/backup/restore.sh backup < mu-backup-key.txt
mu up --build --detach --wait
```

The script refuses a database that has tables. It checks the sum of the file, loads it, and compares the rows of every
table with those that were saved; a difference ends it with `FAILED`. Afterwards look at the last orders and payments: what
payOS and the carrier did since the backup has to be entered by hand. Delete the private key from the machine.

Try it twice a year on another machine. `infra/smoke.sh` does the same on every change, with made-up data.

## 17. Claude and ChatGPT for the people who run the shop

An admin connects Claude, Claude Code or ChatGPT to `<shop>/api/mcp/admin`. The application then works in the name of
that admin, with what the admin allowed. It is another endpoint than `/api/mcp`, which is for everybody and needs no
sign-in, and than `/api/mcp/account`, which is for customers (section 18).

| Tool                                     | What it answers                                                                                                |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `list_shop_products`, `get_shop_product` | Products as the admin site shows them, drafts and archived ones too, without the import price and the supplier |
| `get_stock_history`                      | How many there are, and the latest corrections by hand, without their notes and who made them                  |
| `list_catalog_choices`                   | Categories, brands, scales and conditions                                                                      |
| `list_orders`, `get_order`               | Number, state, total and lines of orders, never the customer                                                   |
| `get_connection`                         | What the connection may do, and when it ends                                                                   |
| `list_proposals`                         | Prices and stock corrections that wait, and what became of the earlier ones                                    |

Everything else the admin site shows and does, an application finds first and then runs. In "How many orders wait to be
sent?" it calls the first tool with "orders waiting", and the second with `AdminOrder.stats`.

| Tool             | What it does                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `find_operation` | Finds operations of our API by a few words, with what each one takes and which tool runs it                                                   |
| `read_…`         | Runs one that reads, as the admin of the connection. A file comes as a link                                                                   |
| `change_…`       | Does everyday work at once, such as adding a supplier                                                                                         |
| `prepare_change` | Changes nothing. Says in Vietnamese what will happen, with the numbers of the shop                                                            |
| `confirm_…`      | Does what was prepared, once, within ten minutes, if nothing changed since. See "Confirm with a code"                                         |
| `keep_photo`     | Keeps a photo for the papers of the shop, such as the receipt of a refund: one attached in ChatGPT, or one from a link. Only the shop sees it |

The three with "…" are there once for each area an admin allows, so that Claude shows a line for each and a person can
allow, ask or block area by area:

| Area                                          | To read           | At once                 | After a yes          |
| --------------------------------------------- | ----------------- | ----------------------- | -------------------- |
| Products, stock and prices                    | `read_products`   | `change_products`       | `confirm_products`   |
| Orders, shipping and returns                  | `read_orders`     | `change_orders`         | `confirm_orders`     |
| Money, refunds and reports                    | `read_money`      | `change_money`          | `confirm_money`      |
| Trade-in, pawn, reservations and partners     | `read_trade`      | nothing is done at once | `confirm_trade`      |
| Promotions, ads and the market                | `read_promotions` | `change_promotions`     | `confirm_promotions` |
| The AI area                                   | `read_assistant`  | `change_assistant`      | `confirm_assistant`  |
| Accounts, contacts, notices and the audit log | `read_accounts`   | `change_accounts`       | `confirm_accounts`   |

None does the work of another area: the shop refuses it and names the right tool.

Prices, stock, cancelling, deleting, publishing, what customers are told and money are always prepared first. The lists are
in `change-rules.policy.ts`. The limits of the shop, such as those of refunds and budgets, are the same as on the admin
site. Signing in, roles, scopes and the connections stay on the admin site.

An application also decides the proposals of the shop agent. One that costs something needs its total and the code of the
authenticator app; to edit an option, use the inbox.

The page where an admin allows a connection has two boxes for each area, to see and to change: products, orders, money, trade-in and pawns,
promotions, the AI area, and accounts with the logs. **Personal data of customers and partners has a box of its own, and
it is off at first.** Without it the application sees "[ẩn]" in place of names, phone numbers, addresses, bank accounts and
messages. What is allowed there can be narrowed later, see the next part.

For products there are seven more, which are easier for an assistant. None of them deletes, publishes or changes a price.

| Tool                                    | What it changes                                                                                                                               |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `add_product`                           | Makes a draft, with pictures from links. It goes on sale on the page of the product, or with `AdminProduct.edit` after a confirmation         |
| `edit_product`                          | Names, texts, brand, scale, category, condition and pictures. **On sale, customers see it at once**                                           |
| `upload_product_images`                 | Nothing on any product: it stores pictures attached to the conversation and answers their addresses                                           |
| `change_product_pictures`               | The pictures of one product and nothing else: add, another main one, other ones, their order, take out. **On sale, customers see it at once** |
| `propose_price`, `propose_stock_change` | Nothing yet: it waits for an admin, see "Approve a proposal"                                                                                  |
| `undo_change`                           | Takes back a draft, an edit or an open proposal, if nobody changed it since                                                                   |

### Turn it on

1. Set `CONNECTIONS_KEY` in `infra/.env.platform` (`openssl rand -base64 32`) and start the api again. A shop made by
   `infra/deploy/start.sh` or `pnpm dev` has a key of its own already. `check-setup` says whether the key is right.
2. The owner opens **Vận hành AI**, **Ứng dụng kết nối** (`/admin/ai/connections`) and turns the switch on. It is off at
   first, and only the owner may change it.

While it is off, the endpoint, its metadata and the sign-in answer 404, and tokens given before open nothing.

### Connect an application

The address is on that page. In each case the application opens the shop in a browser. Sign in there as an admin, look at
the name and at the host the answer goes to, choose what it may do, and enter the password.

- **Claude Code:** `claude mcp add --transport http model-universe-admin https://admin.modeluniverse.vn/api/mcp/admin`,
  then `/mcp` in a session, the server, **Authenticate**.
- **Claude** (web, desktop, phone): in its settings, under the connectors, add a custom one with the address.
- **ChatGPT:** in its settings, turn on the developer mode of the apps, then add one with the address and OAuth. The tests
  go through its sign-in with the document on its site; with a real account it is not tried yet, see below.
- **On your machine:** `pnpm dev`, then Claude Code with `http://localhost:6050/api/mcp/admin`. The api reads the
  document of Claude Code from claude.ai, so it needs the internet. Claude and ChatGPT on the web cannot reach your machine.

Then ask the application: "Check the connection to the shop." It calls `get_connection`. Then: "Which products are about
to sell out?"

### Change what a connection may do

**Vận hành AI**, **Ứng dụng kết nối**, **Chỉnh** beside the connection (`/admin/ai/connections/<number>`). The page has a
line for each area under **Chỉ xem** and under **Thay đổi**, and one above them for all: **Cho phép** or **Chặn**.

- It counts from the next call on, in every tool and for every application, whatever the application itself is set to.
  The application keeps its connection and need not connect again. A blocked area answers "it lacks orders:read".
- It opens again only what the admin had allowed when they connected. For more, connect again.
- To block needs no password. To open something again needs it, as when connecting.
- Who blocks seeing an area blocks changing it too. What was prepared there before is not done any more.
- An admin changes their own connections, the owner those of all. Each change is in the audit log
  (`connections.changeScopes`). No application can do it.
- "Ask me first" is not on this page: the shop does not see whether somebody said yes in the application, so only the
  application can keep that promise. The confirmations and codes of the shop stay, whatever is allowed here.

### Choose when the application asks first

Claude and ChatGPT draw their own page for this. The shop only says of each tool what it is called and whether it reads,
changes or overwrites something. An admin has 17 tools that read and 21 that change something. Claude chooses among tools
less well from 30 to 50 on, so think twice before adding more, and block what is not needed.

- **Claude** (web or desktop): **Customize**, **Connectors**, the connection of the shop, **Tool permissions**. There
  are two groups, read-only and write/delete. Each group and each tool gets **Always allow**, **Needs approval** (also
  called **Always ask**) or **Blocked**.
- **ChatGPT** has one choice for the whole connection, not one for each tool: **Settings**, **Plugins**, the connection,
  **Permission**. It is **Always ask**, **Allow read-only tools**, **Allow low-risk tools** or, where offered, **Allow
  all tools**. In the developer mode the page of the connection also turns single tools off.
- **Keep the tools `confirm_…` at asking.** They do every change that is prepared, from a price to an order. The shop does
  not see whether a person said yes, only that the change was prepared. Where a code is needed, it still wants the code.
- The tools `change_…`, `edit_product` and `change_product_pictures` take effect at once, so think twice there too.
- `prepare_change` reads for all areas and changes nothing. What an application may do in one area, such as money, is
  chosen on the page of the shop, see above.

After an update of the shop that changes the tools, press **Refresh** in ChatGPT. When Claude still shows the old ones,
disconnect there and connect again. `read_shop`, `change_shop` and `confirm_change` were the tools for all areas; for admins
they only answer that the connection has to be refreshed.

### Pictures from a conversation

In ChatGPT an admin attaches pictures and says what they are for: "Add these to Zeta", "Make this the main picture", "Add
a new product with these". ChatGPT calls `upload_product_images` and then the tool for the product, and asks before each.

- A receipt or another paper goes to `keep_photo`, one photo at a time. It never gets a public address.
- **After an update of the shop that changes the tools, ChatGPT keeps the old ones.** On its page of plugins open the
  connection, press **Refresh**, and start a new conversation. The tool has to be in the list there.
- Up to 10 pictures at a time, JPG, PNG or WebP, up to 5 MB each. A HEIC photo of an iPhone has to be a JPG first.
- The same picture sent twice is stored once. What no product takes within a day is deleted by the daily job
  `remove-unused-pictures`; a picture that a product showed once stays, so that `undo_change` can bring it back.
- Only ChatGPT hands over files. Claude has no way to give an attached file to a tool; there, give a public address.
- "The tool failed internally" comes from ChatGPT itself, and the shop never heard of the call: refresh the connection.

### Approve a proposal

**Vận hành AI**, **Đề xuất từ ứng dụng** (`/admin/ai/connections/proposals`). The inbox of the AI area says how many wait.
Each shows the product, the numbers before and after as the shop computed them, and why the application proposes it.

- **Duyệt** applies it at once, under the rules of the price list and of the stock corrections. It is in the ledger of the
  stock in the name of whoever approves.
- **"Số liệu đã đổi, không duyệt được"**: somebody changed the price, or sold one, since. Reject it and ask the application
  to read the product again.
- A product has one open proposal for its price and one for its stock. A second one needs the first one decided or undone.

### Confirm with a code

Where the shop pays or commits a budget, and for the settings of the agent and the policies, the application sends the
person to `/admin/ai/connections/confirm/…`. The page works on a phone, asks for the sign-in when there is none, and shows
the one change with its numbers. **Xác nhận** with the code of the authenticator app does it, **Từ chối** drops it. Then
the person goes back to the application, which hears what became of it. A code entered in a chat does nothing.

### See what applications did

**Ứng dụng kết nối** lists it under the connections: what, which application, for whom and when. It comes from the audit
log, where every line has the application (`application`, `connection_id`): `adminMcp.run` is a change through the bridge,
and the module that did it writes its own line beside it.

### Take a change back

A change of the tools `change_…` and `confirm_…` is taken back like on the admin site: with another change.

For the tools for products, tell the application "take that back". It works for what the same admin had changed, by any application, and is refused
when the product says something else by now; then change it on its page. A draft that is taken back stays in the shop,
hidden, and its SKU stays taken. An approved price or count is taken back with a new proposal.

What an application did is in the audit log as `adminMcp.add`, `.edit`, `.upload`, `.propose_price`, `.propose_stock`, `.undo`,
`.approved` and `.rejected`, with the person, the application and the number of the change. The table
`admin_mcp.product_change` keeps what each one changed, before and after, and no row of it can be changed.

### When something is wrong

| What you see                                                          | Why                                                                                                                                                                                      |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "it lacks orders:read" or another right                               | The admin did not tick that area, or somebody blocked it since. Open it with **Chỉnh**; when the page says it was not allowed when connecting, withdraw the connection and connect again |
| "read_shop is no longer there"                                        | The application still knows the tools of before. Refresh the connection there, and begin a new conversation                                                                              |
| An application does not find something of the admin site              | Its operation has a poor summary (`@ApiOperation`), or is left out in `exceptions.policy.ts`                                                                                             |
| 404 at every address                                                  | The switch is off, or the key is missing                                                                                                                                                 |
| "Cửa hàng không nhận ứng dụng này"                                    | The application is not on the list (`known-application.policy.ts`), or its document could not be read, which the log of the api says                                                     |
| "Yêu cầu kết nối đã hết hạn"                                          | More than 15 minutes went by, or the page was opened in another browser                                                                                                                  |
| The application asks to sign in again                                 | 90 days are over, nobody used it for 30 days, somebody withdrew it, or the admin has a new password, role or authenticator app                                                           |
| "Read it again before you change it"                                  | Somebody changed the texts since the application read the product. It reads again and asks again                                                                                         |
| "Give this older product its place in the catalog"                    | An older product. Open it on the admin site and save it once                                                                                                                             |
| "Something changed since"                                             | An order, a price or a count is another one than when the change was prepared. The application prepares it again                                                                         |
| "This confirmation is over"                                           | Ten minutes went by, it was refused, or it belongs to another connection. Prepare it again                                                                                               |
| "This is still being done, or its answer got lost"                    | The shop failed in the middle. Look at the record on the admin site before you do it again                                                                                               |
| 429                                                                   | More than 60 changes of one connection within 15 minutes, or too many wrong codes                                                                                                        |
| A picture is refused                                                  | It is not public over https, over 5 MB, slower than 10 seconds, or no JPG, PNG or WebP                                                                                                   |
| `INVALID_FILE_REFERENCE`                                              | The application sent a name or a path instead of the file, or an address the shop does not have. Attach the picture again                                                                |
| `FILE_DOWNLOAD_FAILED`                                                | The link to the attached file was over, or the site of the picture did not answer. Send it again                                                                                         |
| `FILE_TOO_LARGE`, `UNSUPPORTED_IMAGE_FORMAT`, `INVALID_IMAGE_CONTENT` | Over 5 MB; no JPG, PNG or WebP; broken or cut off                                                                                                                                        |
| `CONTENT_VERSION_CONFLICT`                                            | Somebody changed the product meanwhile. The application reads it again                                                                                                                   |
| `MEDIA_UPLOAD_FAILED`, `PRODUCT_IMAGE_UPDATE_FAILED`                  | The shop failed, and nothing was changed. The incidents on the admin site say why                                                                                                        |

ChatGPT has to identify itself with the address `https://chatgpt.com/oauth/client.json`, and signs every request for a
token with a key from `https://chatgpt.com/oauth/jwks.json`. When the connection fails at the end, after the password,
look in the log of the api for "The document or the keys of an application" or "says something else than we know": its
site was out of reach, or ChatGPT has a new address for its keys, which then belongs into `known-application.policy.ts`.
"An application did not prove who it is" says what was wrong with a signature. Its page for the connection shows which
address it uses; one with letters of its own in it (`/oauth/<id>/client.json`) is not ours, and means that it did not
find `authorization_response_iss_parameter_supported` in our metadata.

### End a connection

**Rút** on the same page ends one at once, with all its tokens. The owner sees and ends all of them, another admin their
own. The switch of admins ends them all. Every new connection is in the audit log, and the admins get a notice of it.

## 18. Claude and ChatGPT for customers

A customer connects an application to `<shop>/api/mcp/account`. It then works with what is theirs, as the site would.

| Tool                                                                           | What it does                                                                                                                                       |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search_products`, `get_product`, `list_product_filters`, `get_store_policies` | The same as at `/api/mcp`, for everybody                                                                                                           |
| `price_cart`                                                                   | What a cart costs now, with the delivery to an address of theirs and the best vouchers                                                             |
| `prepare_order`                                                                | Prepares the order; `confirm_change` then holds the goods and answers the payment                                                                  |
| `pay_order`                                                                    | The link and the QR code of payOS while money is due, and whether it came                                                                          |
| `my_orders`, `follow_order`                                                    | Their orders, and one in full with its parcels                                                                                                     |
| `return_order`                                                                 | What can go back until when. A new return needs a video, so it leads to the page of the orders                                                     |
| `my_points`, `spend_points`                                                    | Points, tier, rewards and vouchers. Spending is prepared, and `confirm_change` does it                                                             |
| `find_operation`, `read_shop`, `change_shop`, `prepare_change`, `keep_photo`   | Everything else of the site, as in section 17: reservations, trade-in, pawns, listings of partners, reviews, addresses, wishlist and notifications |

**Turn it on:** the owner opens **Vận hành AI**, **Ứng dụng kết nối**. Both switches are off at first.

- **Khách kết nối ứng dụng của họ**: the endpoint, and who may sign in there. Off stops every customer at once.
- **Khách làm được mọi việc như trên web**: the last row of the table. Off leaves the tools above it.

Neither touches the connections of admins, and the switch of admins does not touch customers.

**Connect:** the customer finds the address and the steps under **Tài khoản**, **Tài khoản & bảo mật**, **Ứng dụng đã kết
nối** (`/vi/account/connections`). The application opens the site, which asks them to sign in when they are not, names the
account, and lets them choose what the application may see and change. They hear of each new connection by email and in
their notifications, and end it on the same page. A new password ends all of them.

**Paying:** the money goes from the bank of the customer to payOS, as on the site, and an order is there once payOS says that
the money came. The answer has the QR code as a picture. Claude can show it; ChatGPT often leaves pictures of a tool
out, and then the link in the answer opens the same code. When a customer says they paid and `pay_order` still says
`OPEN`, look at the payments on the admin site and in the account at payOS, never at a screenshot.

**What they did** is in the list of the owner under the connections, and in the audit log as `accountMcp.run`. The limits
are those of the site: prices, stock, points, codes, deadlines and the approval of staff are the same.

## 19. Versions: release, deploy, go back

`main` is always fit to be released: every change comes through a pull request whose checks are green. A release is a tag on
a commit of `main`; the real shop runs a tag and nothing else. Numbers say how careful to be: `v1.1.1` repairs, `v1.2.0`
adds something, `v2.0.0` needs work by hand.

| Tag      | What                                                               |
| -------- | ------------------------------------------------------------------ |
| `v1.0.0` | the first shop (`apps/web-ecommerce`), as it ran before the switch |
| `v1.1.0` | the new platform                                                   |

Make a release:

1. In a pull request: the version in `package.json`, and what changed in `CHANGELOG.md`.
2. After the merge: `git switch main && git pull --ff-only`, then
   `git tag -a v1.1.0 -m "v1.1.0: the new platform" && git push origin v1.1.0`. A tag never moves; a mistake is the next
   number.

Bring it to the shop: make a backup (section 16), then
`git fetch --tags && git switch --detach v1.1.0 && infra/deploy/start.sh production <folder>`.

Go back to the version before: `git switch --detach <its tag> && infra/deploy/start.sh production <folder> --no-build`. Its
images are still there. It does not take back a change of the tables: when a release changed those, its entry in
`CHANGELOG.md` says so, and the way back is the next number or the backup.

Something urgent: a branch `fix/...` from `main`, a pull request, and the next number. Nothing is changed on the server.
