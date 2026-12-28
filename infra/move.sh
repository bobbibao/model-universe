#!/usr/bin/env bash
# Loads a copy of the old shop into the new one on this machine and opens it, to look at and to compare. The steps are
# 2 to 7 in the header of apps/server/src/database/load/load.ts. Needs Docker; works on Linux, macOS and WSL.
#   infra/move.sh <folder> [--no-build]
# The folder holds what was copied from the old server; the script only adds report/ to it:
#   old.dump   pg_dump --format=custom of its database     uploads/   its UPLOAD_DIR
#   images/    its public/images                           evidence/  its PRIVATE_UPLOAD_DIR
# Run it again for a newer copy: it starts from an empty shop every time. It has no key of mail, payments, carriers or
# chat and its worker stays off, so this shop reaches nobody. To take it away with its data:
#   docker compose --project-name mu-moved down --volumes
set -euo pipefail

fail() {
  printf '\nFAILED: %s\n' "$*" >&2
  exit 1
}
[[ -d "${1:-}" ]] || fail 'name the folder with the copy of the old shop'
copy=$(cd "$1" && pwd)
cd "$(dirname "$0")"
[[ -s "$copy/old.dump" ]] || fail "$copy/old.dump is missing"
for folder in uploads images evidence; do
  [[ -d "$copy/$folder" ]] || fail "$copy/$folder is missing; make an empty folder if the old shop has none"
done
[[ "$copy" != "$(git rev-parse --show-toplevel)"* ]] || fail 'keep the copy outside the repository: it is public'
docker info >/dev/null 2>&1 || fail 'Docker does not run'

old_address=${OLD_SHOP_URL:-https://modeluniverse.vn}
port=${MOVE_PORT:-8090}
env_file=.env.moved
report="$copy/report"
mkdir -p "$report"
step() { printf '\n== %s\n' "$*"; }

if [[ ! -f "$env_file" ]]; then
  secret() { od -An -N24 -tx1 /dev/urandom | tr -d ' \n'; }
  key() { head -c 32 /dev/urandom | base64 | tr -d '\n'; }
  storage_id=$(secret) storage_secret=$(secret)
  (
    umask 077
    cat >"$env_file" <<ENV
POSTGRES_PASSWORD=$(secret)
REDIS_PASSWORD=$(secret)
SECOND_FACTOR_KEY=$(key)
CART_QUOTE_KEY=$(key)
SHOP_BANK_NAME=Ngân hàng thử
SHOP_BANK_ACCOUNT=000000000000
SHOP_BANK_HOLDER=MODEL UNIVERSE THU
R2_ENDPOINT=http://s3:8333
R2_PRIVATE_ACCESS_KEY_ID=$storage_id
R2_PRIVATE_SECRET_ACCESS_KEY=$storage_secret
R2_PUBLIC_ACCESS_KEY_ID=$storage_id
R2_PUBLIC_SECRET_ACCESS_KEY=$storage_secret
ENV
  )
fi
export SERVER_TAG=moved SHOP_HAS_ASSISTANT=false COMPOSE_PROFILES=
local_url=http://localhost:$port
SHOP_PUBLIC_URL=$local_url
# In a GitHub codespace only its owner reaches the port, as long as it stays private.
[[ -z "${CODESPACE_NAME:-}" ]] ||
  SHOP_PUBLIC_URL="https://$CODESPACE_NAME-$port.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
export DOOR_PORT=$port HTTP_PORT=$((port + 1)) SHOP_PUBLIC_URL
export MEDIA_PUBLIC_URL=$SHOP_PUBLIC_URL/mu-media
compose() {
  docker compose --project-name mu-moved --file compose.yaml --file staging/compose.yaml --env-file "$env_file" "$@"
}
psql() { compose exec -T postgres psql --quiet --username mu --set ON_ERROR_STOP=1 "$@"; }
# As the person who runs this, because only they may read the private files.
server() {
  compose run --rm --no-deps -T --user "$(id -u):$(id -g)" --volume "$copy:/copy:ro" --volume "$report:/report" \
    "$@" </dev/null
}

if [[ "${2:-}" != --no-build ]]; then
  step 'Build the new shop (the first time takes long)'
  compose build
fi

step 'Restore the copy beside an empty new shop'
compose down >/dev/null 2>&1 || true
compose up --detach --wait postgres redis s3
psql --dbname postgres </dev/null \
  --command 'drop database if exists old_shop with (force)' --command 'create database old_shop template template0' \
  --command 'drop database if exists model_universe with (force)' \
  --command 'create database model_universe template template0'
compose exec -T postgres pg_restore --username mu --dbname old_shop --no-owner --no-privileges --exit-on-error \
  <"$copy/old.dump"
compose exec -T redis redis-cli flushall </dev/null >/dev/null
server migrate

step 'Load every table and compare both sides'
password=$(sed -n 's/^POSTGRES_PASSWORD=//p' "$env_file")
server migrate node dist/src/database/load/load.js --hold-messages --report /report \
  --source "postgres://mu:$password@postgres:5432/old_shop"

step 'Copy the pictures and the private files'
printf 'fs.mkdir /buckets/%s\n' mu-media mu-private | compose exec -T s3 weed shell >/dev/null
# Rows of the old shop name its own address in front of a picture. Only `api` reaches the storage and the database.
if ! server --env SHOP_PUBLIC_URL="$old_address" api node dist/src/database/load/load-files.js \
  --uploads /copy/uploads --images /copy/images --evidence /copy/evidence >"$report/files.json"; then
  # It writes its report also when files are missing, which were broken in the old shop too; nothing means it failed.
  [[ -s "$report/files.json" ]] || fail 'the files could not be copied'
  echo "Some files are missing or changed: see $report/files.json"
fi

step 'Open the shop, without its worker'
compose up --detach --wait api storefront caddy door
code=$(curl --silent --location --max-time 30 --output /dev/null --write-out '%{http_code}' "$local_url/vi" || true)
[[ "$code" == 200 ]] || fail "$local_url/vi answers $code"

cat <<TEXT

Loaded, and every check of the report is equal.
Shop:    $SHOP_PUBLIC_URL/vi
Admin:   $SHOP_PUBLIC_URL/admin/   (e-mail and password of the old shop; the first time asks for an authenticator app)
Report:  $report
TEXT
