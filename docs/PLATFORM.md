# Running the new platform locally

The new platform is `apps/server`, `packages/*` and `tooling/*`. It runs beside today's shop and shares nothing with
it: own containers, own volumes, own ports. Code rules: `AGENTS.md`.

## Start everything

Needs Docker with Compose.

```bash
cp infra/platform.env.example infra/.env.platform    # git-ignored; fill in the two passwords
docker compose -f infra/compose.yaml --env-file infra/.env.platform up --build --wait
curl http://localhost:8080/api/health/ready
```

PostgreSQL and Redis start first, then the migrations run once, then the api and the worker, then Caddy, the only
service with a port (127.0.0.1). Without payOS credentials the shop keeps the manual bank transfer.

| Service | Command in the shared image | Health |
|---|---|---|
| `api` | `node dist/src/main.js` | `/api/health/live`, `/api/health/ready` |
| `worker` | `node dist/src/worker.js` | port 3001, inside the network: `/health/live`, `/health/ready` |
| `migrate` | `node dist/src/database/migrate.js` | exits 0 |

`down` stops the stack and keeps its data; `down --volumes` deletes the data too.

## Check a change

Needs Node 26 (`.node-version`) and pnpm (the version in `package.json`).

```bash
pnpm install --frozen-lockfile
pnpm check           # lint, layers, types, unit tests, build, formatting, unused code
pnpm test:db         # PostgreSQL and Redis in throwaway containers
infra/smoke.sh       # builds the image, starts the whole stack on throwaway volumes, checks it, removes it
```

`.github/workflows/ci.yml` runs the same commands on every pull request.
