#!/usr/bin/env bash
# Builds the new platform, starts it on throwaway volumes, checks it and removes it again. Used by CI and by people.
#   infra/smoke.sh            build first
#   infra/smoke.sh --no-build use the images model-universe/*:${SERVER_TAG:-local}
set -euo pipefail
cd "$(dirname "$0")"

project="mu-smoke-$$"
env_file=$(mktemp)
storage="$project-storage"
clean_up() {
  docker rm --force "$storage" >/dev/null 2>&1
  for name in "$project-restored" "$project"; do
    docker compose --project-name "$name" --file compose.yaml --env-file "$env_file" --profile '*' down --volumes --remove-orphans >/dev/null 2>&1
  done
  rm -f "$env_file"
}
trap clean_up EXIT
compose() { docker compose --project-name "$project" --file compose.yaml --env-file "$env_file" "$@"; }
fail() {
  echo "FAILED: $*" >&2
  compose ps --all >&2
  compose logs --tail 100 >&2
  exit 1
}

secret() { od -An -N24 -tx1 /dev/urandom | tr -d ' \n'; }
port=${SMOKE_PORT:-18080}
# Made up for this run and gone with it; payOS stays unconfigured.
cat >"$env_file" <<ENV
POSTGRES_PASSWORD=$(secret)
REDIS_PASSWORD=$(secret)
SHOP_PUBLIC_URL=http://localhost:$port
HTTP_PORT=$port
CI_READER_PASSWORD=$(secret)
SHOP_AGENT_PASSWORD=$(secret)
ENV

[[ "${1:-}" == --no-build ]] || compose build
compose up --detach --wait --wait-timeout 180 || fail 'the stack did not become healthy'

base="http://127.0.0.1:$port"
for check in live ready; do
  curl --fail --silent --show-error "$base/api/health/$check" || fail "api $check"
  echo
  compose exec -T worker node -e "fetch('http://127.0.0.1:3001/health/$check').then(async (r) => { console.log(await r.text()); process.exit(r.ok ? 0 : 1) })" ||
    fail "worker $check"
done
status() { curl --silent --output /dev/null --write-out '%{http_code}' "$base$1"; }
location() { curl --silent --output /dev/null --write-out '%{redirect_url}' "$base$1"; }
[[ "$(location /)" == "$base/vi" ]] || fail "the shop must start at /vi, not at $(location /)"
[[ "$(status /vi)" == 200 && "$(status /vi/cua-hang)" == 200 ]] || fail 'the pages of the shop are missing'
curl --silent "$base/vi/about" | grep -q "rel=\"canonical\" href=\"http://localhost:$port/vi/about\"" || fail 'a page has the wrong address'
[[ "$(status /admin/)" == 200 && "$(status /admin/orders/1)" == 200 ]] || fail 'the admin site is missing'
[[ "$(location '/vi/admin/orders?q=7')" == "$base/admin/orders?q=7" ]] || fail "an old admin address leads to $(location '/vi/admin/orders?q=7')"
[[ "$(location /vi/admin/products/new)" == "$base/admin/products/create"* ]] || fail 'the old address of a new product is lost'
[[ "$(curl --silent --output /dev/null --write-out '%{redirect_url}' --header 'Host: admin.example.com' "$base/")" == */admin/ ]] || fail 'the admin host does not start at the admin site'
[[ "$(status /admin/assets/none.js)" == 404 ]] || fail 'a missing file must be 404'
[[ "$(status /api/v1/does-not-exist)" == 404 ]] || fail 'an unknown route must be 404'
[[ "$(status '/_next/image?url=https%3A%2F%2Fexample.com%2Fa.png&w=640&q=75')" == 404 ]] || fail 'the shop fetches pictures of any address'
# Two megabytes pass the door to the api, which asks who is there first; other addresses do not take that much.
posted() { head -c 2000000 /dev/zero | curl --silent --output /dev/null --write-out '%{http_code}' --header 'Content-Type: application/octet-stream' --data-binary @- "$base$1"; }
for path in /api/v1/partners/listings/photos /api/v1/admin/products/pictures /api/v1/admin/parts/pictures; do
  [[ "$(posted $path)" == 401 ]] || fail "photos do not pass the door: $path"
done
[[ "$(posted /api/v1/contact)" == 413 ]] || fail 'any address takes large files'
[[ "$(curl --silent --output /dev/null --write-out '%{http_code} %{redirect_url}' --header 'Host: www.example.com' "$base/vi/about?a=1")" == '301 https://example.com/vi/about?a=1' ]] ||
  fail 'the address with www does not lead to the shop'
headers=$(curl --silent --head "$base/api/health/live")
[[ "${headers,,}" == *'x-content-type-options: nosniff'* ]] || fail 'the security headers are missing'
frames() { curl --silent --head "$base$1" | tr -d '\r' | grep -i '^x-frame-options:' | cut -d' ' -f2; }
[[ "$(frames /admin/)" == DENY && "$(frames /api/v1/admin/shipping/print-batches/1/labels.pdf)" == SAMEORIGIN ]] ||
  fail 'only the labels may lie in a frame, and only in one of the shop'
robots() { curl --silent --head --header "Host: $1" "$base/vi" | grep -ic '^x-robots-tag: noindex'; }
[[ "$(robots staging.example.com)" == 1 && "$(robots www.example.com)" == 0 ]] || fail 'search engines may show staging, or not the shop'

picture=/uploads/products/a%20b.webp
[[ "$(status $picture)" == 404 ]] || fail 'without a media host an old picture must be 404'
MEDIA_PUBLIC_URL=https://media.example compose up --detach --no-deps --wait caddy >/dev/null 2>&1 || fail 'the proxy does not start with a media host'
for path in $picture /images/catalog/a.webp; do
  [[ "$(status $path) $(location $path)" == "301 https://media.example$path" ]] || fail "an old picture must move to the media host: $path"
done
[[ "$(status /images/store/og-cover.jpg)" == 200 ]] || fail 'a picture of the pages must stay'

# With a host of its own the admin site is there and nowhere else.
ADMIN_PUBLIC_URL=http://admin.example.com compose up --detach --no-deps --wait caddy >/dev/null 2>&1 || fail 'the proxy does not start with an admin host'
at() { curl --silent --output /dev/null --write-out '%{http_code} %{redirect_url}' --header "Host: $1" "$base$2"; }
for path in /admin /admin/ /admin/orders/1 /vi/admin/orders /api/v1/admin/auth/me /api/mcp/admin; do
  [[ "$(at shop.example.com $path)" == '404 ' ]] || fail "the shop still answers at $path: $(at shop.example.com $path)"
done
[[ "$(at shop.example.com /vi)" == '200 ' && "$(at admin.example.com /admin/)" == '200 ' ]] || fail 'the shop or the admin site is missing'
[[ "$(at admin.example.com /api/v1/admin/auth/me)" == '200 ' ]] || fail 'the admin site has no api'
[[ "$(at admin.example.com /)" == "302 $base/admin/" ]] || fail "the admin host starts at $(at admin.example.com /)"
[[ "$(at admin.example.com /vi/su-kien/5)" == "302 http://localhost:$port/vi/su-kien/5" ]] || fail "a link to the shop leads to $(at admin.example.com /vi/su-kien/5)"

again=$(compose run --rm migrate 2>/dev/null) || fail 'the migrations do not run a second time'
[[ "$again" == *none* ]] || fail "the second migration run was not empty: $again"

# A backup goes to a local storage with the S3 interface, encrypted, and comes back into an empty database server.
identity='{"identities":[{"name":"backup","credentials":[{"accessKey":"smoke","secretKey":"smoke-secret"}],"actions":["Admin"]}]}'
docker run --detach --rm --name "$storage" --network "${project}_app" --entrypoint sh chrislusf/seaweedfs:4.59 \
  -c "echo '$identity' > /etc/s3.json && exec weed server -ip.bind=0.0.0.0 -dir=/data -s3 -s3.config=/etc/s3.json" >/dev/null
key=$(compose --profile backup run --rm --no-deps -T --entrypoint age-keygen backup 2>/dev/null)
cat >>"$env_file" <<ENV
BACKUP_PUBLIC_KEY=$(sed -n 's/^# public key: //p' <<<"$key")
BACKUP_S3_ENDPOINT=http://$storage:8333
BACKUP_BUCKET=mu-backups
BACKUP_ACCESS_KEY_ID=smoke
BACKUP_SECRET_ACCESS_KEY=smoke-secret
ENV
in_backup() { compose --profile backup run --rm --no-deps -T --entrypoint bash backup -c "cd /opt/backup && source ./storage.sh && $1"; }
for _ in {1..30}; do in_backup 'rclone mkdir store:mu-backups' >/dev/null 2>&1 && break || sleep 2; done
sql() { compose exec -T postgres psql -U mu -d "${2:-model_universe}" -Atc "$1"; }
# With the database of the agent, which another role owns.
compose --profile assistant run --rm --no-deps agent-setup >/dev/null 2>&1 || fail 'the database of the agent was not made'
sql 'SET ROLE shop_agent; CREATE TABLE smoke AS SELECT generate_series(1, 3) AS id' shop_agent >/dev/null
compose --profile backup up --detach backup >/dev/null 2>&1
for _ in {1..60}; do [[ "$(sql 'SELECT count(*) FROM platform.backup_run')" == 1 ]] && break || sleep 2; done
saved=$(sql 'SELECT name FROM platform.backup_run')
[[ -n "$saved" ]] || fail "no backup was made: $(compose --profile backup logs --tail 20 backup)"
[[ "$(in_backup 'rclone lsf --recursive --files-only store:mu-backups' | sort | tr '\n' ' ')" == \
  "daily/$saved daily/$saved.sha256 monthly/$saved monthly/$saved.sha256 " ]] || fail 'the bucket does not have the backup'
[[ "$(in_backup "rclone cat --count 21 store:mu-backups/daily/$saved")" == age-encryption.org/v1 ]] || fail 'the backup is not encrypted'
refusal=$(compose --profile backup run --rm --no-deps -T --entrypoint /opt/backup/restore.sh backup <<<"$key" 2>&1) &&
  fail 'a restore must refuse a database that has tables'
[[ "$refusal" == *'has tables already'* ]] || fail "a restore was refused for another reason: $refusal"
restored() { docker compose --project-name "$project-restored" --file compose.yaml --env-file "$env_file" --profile backup "$@"; }
restored up --detach --wait postgres >/dev/null 2>&1 || fail 'the second database server did not start'
restored run --rm --no-deps -T --entrypoint true backup >/dev/null 2>&1
docker network connect "$project-restored_app" "$storage"
restored run --rm --no-deps -T --entrypoint /opt/backup/restore.sh backup <<<"$key" || fail 'the backup could not be restored'
[[ "$(restored exec -T postgres psql -U mu -d shop_agent -Atc "SELECT tableowner FROM pg_tables WHERE tablename = 'smoke'")" == shop_agent ]] ||
  fail 'the tables of the agent changed their owner'
again=$(restored run --rm migrate 2>/dev/null) || fail 'the migrations do not run on a restored database'
[[ "$again" == *none* ]] || fail "a restored database misses migrations: $again"

# pino levels 50 and 60 are error and fatal.
errors=$(compose logs --no-log-prefix api worker storefront | grep -E '"level":(50|60)|Error:' || true)
[[ -z "$errors" ]] || fail "errors in the logs: $errors"

# SIGTERM must reach Node: a clean stop exits 0 or 143 and never waits for the kill (137).
compose stop api worker >/dev/null 2>&1
for service in api worker; do
  code=$(docker inspect --format '{{.State.ExitCode}}' "$(compose ps --all --quiet "$service")")
  [[ "$code" == 0 || "$code" == 143 ]] || fail "$service stopped with exit code $code"
done
echo 'Smoke test passed.'
