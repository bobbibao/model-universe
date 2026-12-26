# Runbook

For the shop owner and whoever runs the servers. Sections 1 to 9 run the shop agent: what to do when something must
change now. Then: the new platform (10), the demo (11), local models (12), going live on Facebook and the ad platforms
(13), sign-in (14) and the cutover (15).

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

| Secret | Where | Effect while it differs | Steps |
|---|---|---|---|
| `AGENT_API_TOKEN` (web) = `SHOP_API_TOKEN` (agent) | both | the agent's writes get 401 and are retried later with the same keys | set both, restart the web, then the agent runtime |
| `AGENT_ACTOR_SECRET` | both | the console cannot reach the Agent Server (502) | set both, restart both |
| `AGENT_APPROVAL_SECRET` | web only | a grant signed before the change is refused (403 `approval_required`): a thread acting at that moment records a failed step and reverts its earlier steps; the opportunity can be proposed again | rotate when no thread is acting (**Hoạt động**) |
| `JWT_SECRET` | web | everyone is signed out | set, restart the web |
| `ci_reader` / `shop_agent` database passwords | Postgres, `SHOP_READ_DSN` / `DATABASE_URL` | the agent cannot read the shop or its own database | re-run `infra/sql/ci_reader.sql` / `infra/sql/shop_agent.sql` with the new password (both set it each run), update the DSN, restart the agent runtime |
| Facebook, Meta, Google, TikTok tokens | web only | that platform's calls fail (`platform_error`) | section 13 |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | agent | traces stop; nothing else changes | set both (or unset both to turn tracing off), restart the agent runtime |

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

| Service | Command in the shared image | Health |
|---|---|---|
| `api` | `node dist/src/main.js` | `/api/health/live`, `/api/health/ready` |
| `worker` | `node dist/src/worker.js` | port 3001, inside the network: `/health/live`, `/health/ready` |
| `migrate` | `node dist/src/database/migrate.js` | exits 0 |

The profile `assistant` (`COMPOSE_PROFILES` in the env file) adds the Agent Server for the shopping assistant and the agent
pages of the admin site:

| Service | What it does |
|---|---|
| `agent-setup` | creates `ci_reader` and the agent's own database, and sets both passwords; runs at every start |
| `agent` | Aegra with the graphs of `apps/agent-service`; stops at once without the key of its models (`GOOGLE_API_KEY`) |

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

The addresses and accounts are printed once the shop is open. The first start takes some minutes, because it builds the
tools that make the sample data out of the development seed of today's shop; later ones take seconds. Ctrl+C stops the
apps; the data stays, and `docker compose -p mu-dev stop` stops the containers.

| Port | What |
|---|---|
| 6050, 6051 | storefront, admin site |
| 6052, 6053 | api, health of the worker |
| 6054, 6055, 6056 | PostgreSQL (`postgres://mu:dev@localhost:6054/model_universe`), Redis, pictures (S3) |
| 6057 | Agent Server |
| 6058 | the models on Google Colab, with `--colab` |

`DATABASE_URL`, in the environment or in `.env` in the root of the repository, names another database to work on. It gets
the tables of the platform, and the sample data only while it has no account and no product. A database with other tables
is refused and stays as it is, and `--reset` never deletes it. Never name the database of a real shop: the worker would
work on its orders and messages.

Nothing leaves the machine: without keys there is no mail, payment, carrier or chat. To try one of them, set its
variables (names in `infra/platform.env.example`) in the same way.

The AI is part of it: the assistant of the customers and the AI area of the admin site. `pnpm dev` prints which models
answer. It takes the first of these that it finds, in the environment or in `.env`:

| Setting | Models |
|---|---|
| `pnpm dev --colab` | `qwen3.8:27b`, or the one in `LLM_MODEL=ollama:<name>`, on a GPU in your own Google Colab |
| `GOOGLE_API_KEY` | Gemini, as in the real shop; every answer costs money |
| `OLLAMA_BASE_URL`, or an Ollama on this machine | `qwen3.5:9b`, or the one in `LLM_MODEL=ollama:<name>`, with `bge-m3` |
| `LLM_PROFILE=scripted` | none: a few answers written beforehand, to try the buttons |

`pnpm dev --colab` needs [uv](https://docs.astral.sh/uv/) and Colab Pro. It uses Google's own `google-colab-cli`, which
asks to sign in the first time and keeps the sign-in in the keychain of the machine. It rents an L4, runs Ollama there and
opens an SSH tunnel to it, so only this machine reaches the models. The start takes five to seven minutes longer. The
model answers two questions at a time, so a customer does not wait for the work of the admin site. When the line to Colab
breaks, the command connects again by itself. Colab counts compute units until the machine is given back: with Ctrl+C, or
by itself after 30 minutes without a question. It is for development only; the terms of Colab do not allow serving a shop
from it.

Without any, greetings, the state of an order and the bag still get an answer, because code writes those. No schedule of
the agent runs here: press **Chạy phát hiện ngay** in the inbox. After a change of `apps/agent-service`, restart it with
`docker compose -p mu-dev restart agent`. `pnpm dev --no-ai` leaves the AI out.

`pnpm --filter @mu/acceptance ai` presses through the AI of both sites like a person, with whatever models the shop has
(`E2E_CHROMIUM_PATH` names a browser other than Chrome, `AI_ANSWER_SECONDS` gives a slow model more time). It needs fresh
data, `pnpm dev --reset`, because an approved discount limits the next ones.

### Show it online with made-up data

`infra/staging/start.sh` builds the platform, fills it from the development seed of today's shop and opens it. It is made
for a GitHub codespace of this repository (`.devcontainer`), which runs it by itself. With the secret `TUNNEL_TOKEN` the
shop is at `https://staging.modeluniverse.vn`, for everybody (route of the tunnel: `http://caddy:8080`); without it only
the owner of the codespace sees it. It sends no mail and takes no money. The admin account is printed at the end.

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

| Command | What it does |
|---|---|
| `pnpm compare --base-url <url> --outside-url <url> [--server new]` | Checks a freshly started server. `--server new` uses the paths and answers of `apps/server`, described in `src/recording/new-server.ts` |
| `pnpm record` | Writes the recordings again from a freshly started copy of today's shop |
| `pnpm inventory` | Lists every route of today's shop, with callers, inputs, answers, errors and tests, in `.artifacts/ROUTES.md` |
| `pnpm e2e` | Opens the storefront and the admin at 390 and 1440 px (`STORE_URL`, `OUTSIDE_URL`, `E2E_CHROMIUM_PATH`) |
| `pnpm seo --expected <url> --actual <url>` | Compares what search engines read on every page of both sitemaps |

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
```

`pnpm new-shop` in `tooling/acceptance` starts the same shop alone, empty, on port 6250 (the fakes and the processes use
the five after it). `STORE_URL=http://localhost:6250 pnpm flows` then fills and tests that one, once. The machine needs
PostgreSQL with pgvector and `psql`, Redis, `openssl`, and Chrome or `E2E_CHROMIUM_PATH`.

Another server needs the same data and clock: the seed at `SEED_NOW=2026-12-15T03:00:00.000Z`, the accounts and settings
of `src/shop/environment.ts`, and `src/shop/preload.ts` loaded with `node --import`.

## 11. Demo of the agent loop

The closed loop on v2: the web shop (`apps/web-ecommerce`), the Agent Server running the LangGraph graphs
(`apps/agent-service`), and a model. The same flow is automated as a browser test,
`apps/web-ecommerce/e2e/agent-demo.spec.ts` (tag `@demo`), run locally against either setup below (section 11.3).

Detect → Investigate → Improve (validated options with computed VND estimates) → Ask (the admin decides in the
inbox) → Act (through the web Agent API, with an approval grant) → Measure → Learn.

### 11.1 Set up

#### A. Compose (Docker)

```bash
cp infra/.env.example infra/.env        # replace every <value>; letters and digits only
# For the scripted demo add: LLM_PROFILE=scripted and DEMO_MEASURE_AFTER_MINUTES=1
CE="docker compose -f infra/docker-compose.yml --env-file infra/.env --profile e2e"
$CE run --rm seed                       # drops and reseeds the shop tables
$CE up -d --wait db web agent-server
$CE run --rm ingest                     # indexes SOPs, brand guide and catalog; creates the crons
```

The shop is on http://localhost:6050 (admin: `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `infra/.env`), the Agent Server on
http://localhost:2024 (LangGraph Studio: the URL `langgraph dev` prints in `$CE logs agent-server`).

#### B. Without Docker (Windows Git Bash, Linux, macOS)

1. PostgreSQL with pgvector. Create the roles once, as a superuser:
   `psql -d <web db> -v web_role=<web DB user> -v ci_reader_password=<secret A> -f infra/sql/ci_reader.sql`,
   `psql -d postgres -v agent_password=<secret B> -f infra/sql/shop_agent.sql`, then
   `psql -d shop_agent -c 'CREATE EXTENSION IF NOT EXISTS vector'`.
2. Web: `apps/web-ecommerce/.env` from `.env.example` (`DB_*`, `JWT_SECRET`, `ADMIN_*`, `AGENT_SERVER_URL`,
   `AGENT_API_TOKEN`, `AGENT_ACTOR_SECRET`, `AGENT_APPROVAL_SECRET`); `yarn install`, `yarn seed-ci` (drops and reseeds
   the shop tables, creates the views), `yarn dev`.
3. Agent: `apps/agent-service/.env` from `.env.example` (`DATABASE_URL`, `SHOP_READ_DSN`, `SHOP_API_TOKEN` = the web's
   `AGENT_API_TOKEN`, `AGENT_ACTOR_SECRET` = the web's, `LLM_PROFILE`, `DEMO_MEASURE_AFTER_MINUTES=1`);
   `uv sync --frozen --all-extras`, `uv run shop-agent ingest`, `uv run poe dev` (serves on 2024 and creates the crons).

#### The model

- `LLM_PROFILE=scripted`: deterministic texts, no model needed. The automated demo uses it.
- `LLM_PROFILE=local`: Ollama on your machine (section 12; `shop-agent doctor --suggest-profile` picks the
  profile for your hardware).
- `LLM_PROFILE=anthropic`: hosted, with `ANTHROPIC_API_KEY` in your environment.

Whatever the model, every amount, quantity and option is computed by the agent's code; the model chooses among
options and writes the analysis.

### 11.2 Demo script

1. Sign in as the admin and open **Hộp duyệt** (`/admin/agent/inbox`, sidebar group **TÁC TỬ AI**).
2. Click **Chạy phát hiện ngay**. The `monitor` graph detects and opens one thread per signal; the threads investigate
   in the background and the inbox refreshes every 10 s. Two proposals appear under **Chờ duyệt**: **Hàng tồn lâu: N
   mã** and **Tỷ lệ đổi trả cao: N mã** (N depends on the seed). The **Tác tử AI** badge in the header counts them (it polls every 60 s).
3. Open the dead-stock proposal: **Phân tích** (causes, "SOP-001" as the referenced procedure), **Các phương án** with
   estimates in VND ("Thu hồi ước tính ... ₫"), and the decision panel **Cần bạn quyết định**.
4. Change **Mức giảm (%)** from 20 to 25, click **Duyệt phương án đã chọn** and confirm: the dialog names the change
   ("Mức giảm (%) 20 → 25"). The web signs an approval grant over the exact requests that will run; the thread acts
   and moves to **Đang đo lường**. **Thao tác đã thực hiện** lists "Giảm 25% trong ... [thành công]" and a task. The
   storefront shows the sale price (`/search?q=<one of the SKUs>`: "-25%"), and **Công việc từ tác tử**
   (`/admin/agent/tasks`) lists "Ưu tiên hiển thị các mã đang giảm giá".
5. Open the high-returns proposal, write a note (e.g. "Nhà cung cấp in sai bảng size") and click **Từ chối**. The thread
   learns from the note and closes: **Đã đóng**, result **Bị từ chối**.
6. After `DEMO_MEASURE_AFTER_MINUTES`, the next `monitor` tick (the dev cron runs every minute, or click **Chạy phát
   hiện ngay**) measures and learns: the dead-stock thread closes with a verdict, **Hiệu quả cải tiến**
   (`/admin/agent/impact`) lists it, and its page shows **Kết quả đo lường** and **Bài học**.
7. Optional: open a thread in LangGraph Studio to see every checkpoint; **Tri thức** (`/admin/agent/knowledge`) lists
   the cases the agent learned.

### 11.3 The automated demo

```bash
# With the stack running (section 11.1) and a throwaway database (the test writes a discount, a task and cases):
cd apps/web-ecommerce
export E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... E2E_ALLOW_WRITES=1
yarn e2e --grep @demo            # about 2 minutes, including the one-minute measurement wait
```

It uses the installed Chrome (`E2E_BROWSER_CHANNEL` picks another channel; `E2E_CHROMIUM_PATH` launches a given
Chromium binary). It needs a fresh stack: reseed the shop and restart the Agent Server first (section 11.4). Report:
`e2e/.report/index.html`; failures keep a screenshot and a trace in `e2e/.results/`.

### 11.4 Reset between demos

Reseed the shop (`$CE run --rm seed`, or `yarn seed-ci`), then give the Agent Server a fresh state: the dev server
keeps threads, the Store and crons under `.langgraph_api/` in its working directory (compose: recreate the container,
`$CE up -d --force-recreate --wait agent-server`; without Docker: stop `poe dev`, delete
`apps/agent-service/.langgraph_api/`, start it again). Then run the ingest again (`$CE run --rm ingest`, or
`uv run shop-agent ingest && uv run shop-agent sync-crons`): it also recreates the crons.

### 11.5 What a failure looks like

| Situation | What you see |
|---|---|
| Agent Server down | a toast "Dịch vụ AI hiện không khả dụng, vui lòng thử lại sau." (the gateway answers 503) |
| `AGENT_ACTOR_SECRET` differs between web and agent | a toast "Không xác thực được với dịch vụ AI." (502) and a web log line |
| Analytics views missing (web never started on this database) | `shop-agent ingest` and `monitor` runs fail with "analytics views missing: the web app has not created them yet" |
| Web down while the thread acts | the step is retried; after the last attempt the earlier steps are reverted and the thread records the failure |

### 11.6 Known limits

- The Agent Server is `langgraph dev` (in-memory runtime, persistence best effort) in development and in the e2e
  stack. The production runtime is Aegra (compose profile `prod-like`, ADR-0013); `@demo` also passes against it.
- A one-minute measurement window measures mechanics, not real effects.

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

   | Variable | Value | Why |
   |---|---|---|
   | `OLLAMA_FLASH_ATTENTION` | `1` | less memory for long prompts |
   | `OLLAMA_KV_CACHE_TYPE` | `q8_0` | halves the KV cache, so 16k context fits an 8 GB card |
   | `OLLAMA_MAX_LOADED_MODELS` | `2` | the chat model and the embedding model stay loaded |
   | `OLLAMA_KEEP_ALIVE` | `30m` | no reload between agent runs |

### 12.2 Choose a profile

```bash
cd apps/agent-service
uv run shop-agent doctor --suggest-profile     # measures VRAM, RAM and qwen3.5:9b tokens/s, recommends a profile
```

| Profile | Chat model (all roles) | Size (Q4) | `num_ctx` | Fits | Notes |
|---|---|---|---|---|---|
| `local` (default) | `qwen3.5:9b` | ~6.6 GB | 16384 | 8 GB VRAM, or 16 GB RAM with offload (slow) | tools and thinking, strong Vietnamese; thinking is off in tool loops |
| `local-small` | `gemma4:e4b` | ~6 GB RAM | 16384 | 4-6 GB VRAM or CPU | plumbing and prompt shape only; weak planner |
| `local-large` | `qwen3.8:27b` | ~18 GB | 32768 | 24 GB VRAM or a 32-48 GB Apple-silicon Mac | closest to hosted quality: copilot, local evals |
| (alternative) | `gpt-oss:20b` | ~14 GB | 32768 | 16 GB VRAM | strong tool use, weaker Vietnamese (`LLM_MODEL_<ROLE>=ollama:gpt-oss:20b`) |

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

Before the switch:

- [ ] The business rules in `apps/web-ecommerce/docs/business/` are in `docs/`, next to `docs/BUSINESS_RULES.md`. They
      are the rules of the shop, not of the old program.
- [ ] The old data and files are converted with the scripts on the branch `tools/import-old-shop`; the header of
      `apps/server/src/database/load/load.ts` there has every step in order. The new tables differ from the old ones, so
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
- [ ] `admin.<shop>` leads to the same Caddy as the shop. `/vi/admin/*` already goes to the new pages.
- [ ] Refunds are paid by hand (`REFUND_PAYOUT_WAY=manual`). Only for `payos`: the payout keys (`PAYOS_PAYOUT_*`) are
      set, and the IPv4 address of the new machine is on the payout allowlist.

Removal list. The live shop still uses all of this; it goes away only after the switch:

- `apps/web-ecommerce/`, with its own documents
- `scripts/host/` and `scripts/start-live-service.*`
- `infra/docker-compose.yml`, `infra/docker/`, `infra/scripts/` and `infra/.env.example`, after the agent's demo
  (section 11) runs on the new platform
- `packages/domain/tests/legacy-parity.test.ts`, which compares money rules with the old program
- the acceptance suite with its recorded answers, once the new platform gives the same answers
- the web checks in `scripts/gate.py`, the hook `prettier-web` in `.pre-commit-config.yaml` and the lines about the web
  app in `CLAUDE.md`, `.claude/` and `README.md`
- the column "Today" in `docs/GLOSSARY.md`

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
