#!/usr/bin/env bash
# Builds the new platform, starts it on throwaway volumes, checks it and removes it again. Used by CI and by people.
#   infra/smoke.sh            build first
#   infra/smoke.sh --no-build use the images model-universe/*:${SERVER_TAG:-local}
set -euo pipefail
cd "$(dirname "$0")"

project="mu-smoke-$$"
env_file=$(mktemp)
trap 'compose down --volumes --remove-orphans >/dev/null 2>&1; rm -f "$env_file"' EXIT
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
headers=$(curl --silent --head "$base/api/health/live")
[[ "${headers,,}" == *'x-content-type-options: nosniff'* ]] || fail 'the security headers are missing'

picture=/uploads/products/a%20b.webp
[[ "$(status $picture)" == 404 ]] || fail 'without a media host an old picture must be 404'
MEDIA_PUBLIC_URL=https://media.example compose up --detach --no-deps --wait caddy >/dev/null 2>&1 || fail 'the proxy does not start with a media host'
for path in $picture /images/catalog/a.webp; do
  [[ "$(status $path) $(location $path)" == "301 https://media.example$path" ]] || fail "an old picture must move to the media host: $path"
done
[[ "$(status /images/store/og-cover.jpg)" == 200 ]] || fail 'a picture of the pages must stay'

again=$(compose run --rm migrate 2>/dev/null) || fail 'the migrations do not run a second time'
[[ "$again" == *none* ]] || fail "the second migration run was not empty: $again"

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
