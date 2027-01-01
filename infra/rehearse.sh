#!/usr/bin/env bash
# Rehearses the move from the old shop on throwaway volumes: a made-up old shop is dumped, restored and loaded into an
# empty platform, its files are copied into two local buckets, and a browser looks at the old records. Prints how long
# every step takes. The steps are those in the header of apps/server/src/database/load/load.ts.
#   infra/rehearse.sh [--no-build] [--scale 10]    needs Docker, and pnpm install for the browser (E2E_CHROMIUM_PATH)
set -euo pipefail
cd "$(dirname "$0")"

scale=1 is_built=false
while (($#)); do
  case $1 in
    --no-build) is_built=true ;;
    --scale) scale=$2 && shift ;;
    *) echo "Unknown option $1" >&2 && exit 1 ;;
  esac
  shift
done

project="mu-rehearsal-$$"
work=$(mktemp -d)
env_file="$work/env"
trap 'docker rm --force --volumes "$project-s3" >/dev/null 2>&1; compose down --volumes --remove-orphans >/dev/null 2>&1; docker network rm "${project}_media" >/dev/null 2>&1; rm -rf "$work"' EXIT
compose() { docker compose --project-name "$project" --file compose.yaml --env-file "$env_file" "$@"; }
fail() {
  echo "FAILED: $*" >&2
  compose logs --tail 60 >&2
  exit 1
}
times=()
step() {
  local name=$1 start=$EPOCHREALTIME
  shift
  "$@" || fail "$name"
  times+=("$(printf '%7.1f s  %s' "$(bc <<<"$EPOCHREALTIME - $start")" "$name")")
  echo "${times[-1]}"
}

secret() { od -An -N24 -tx1 /dev/urandom | tr -d ' \n'; }
key() { head -c 32 /dev/urandom | base64 -w0; }
port=${REHEARSAL_PORT:-18090}
media_port=$((port + 1))
database_password=$(secret) password=$(secret) s3_key=$(secret) s3_secret=$(secret)
# No key of mail, payments, carriers or chat: nothing leaves this machine.
cat >"$env_file" <<ENV
POSTGRES_PASSWORD=$database_password
REDIS_PASSWORD=$(secret)
SHOP_PUBLIC_URL=http://localhost:$port
HTTP_PORT=$port
SECOND_FACTOR_KEY=$(key)
CART_QUOTE_KEY=$(key)
R2_ENDPOINT=http://s3:8333
R2_PRIVATE_ACCESS_KEY_ID=$s3_key
R2_PRIVATE_SECRET_ACCESS_KEY=$s3_secret
R2_PUBLIC_ACCESS_KEY_ID=$s3_key
R2_PUBLIC_SECRET_ACCESS_KEY=$s3_secret
MEDIA_PUBLIC_URL=http://localhost:$media_port/mu-media
ENV

$is_built || compose build
psql() { compose exec -T postgres psql --quiet --username mu --set ON_ERROR_STOP=1 "$@"; }
in_postgres() { compose exec -T postgres sh -c "$1"; }
server() { compose run --rm --no-deps -T --volume "$work:/work" migrate "$@"; }

echo "== A made-up old shop, $scale x 1,000 customers"
compose up --detach --wait postgres redis >/dev/null 2>&1 || fail 'the databases do not start'
psql --dbname postgres --command 'create database made_up template template0' --command 'create database old_shop template template0'
rows=../apps/server/test/database/load
psql --dbname made_up <"$rows/old-shop.sql" >/dev/null
psql --dbname made_up --set scale="$scale" --set password="$password" <"$rows/made-up-shop.sql" >/dev/null
mkdir -m 777 "$work/uploads" "$work/images" "$work/evidence" "$work/report"
chmod 755 "$work"
server node -e "
  const { createHash, randomBytes } = require('node:crypto');
  const { mkdirSync, writeFileSync } = require('node:fs');
  mkdirSync('/work/uploads/products');
  for (let n = 1; n <= 500 * $scale; n += 1)
    writeFileSync('/work/uploads/products/p' + n + '.webp', Buffer.concat([Buffer.from('RIFF0000WEBP'), randomBytes(150_000)]));
  for (let n = 1; n <= 100 * $scale; n += 1) {
    const name = createHash('md5').update('evidence ' + n).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})/, '\$1-\$2-\$3-\$4-');
    writeFileSync('/work/evidence/' + name + '.png', 'evidence ' + n);
  }" 2>/dev/null || fail 'the made-up files'

# SeaweedFS has the S3 interface and checks every signature, like R2; the public bucket can be read by everybody.
cat >"$work/s3.json" <<JSON
{"identities": [
  {"name": "server", "credentials": [{"accessKey": "$s3_key", "secretKey": "$s3_secret"}], "actions": ["Admin", "Read", "Write", "List"]},
  {"name": "anonymous", "actions": ["Read:mu-media"]}
]}
JSON
chmod 644 "$work/s3.json"
docker network create "${project}_media" >/dev/null
docker create --name "$project-s3" --network "${project}_media" --publish "127.0.0.1:$media_port:8333" \
  --volume "$work/s3.json:/etc/s3.json:ro" chrislusf/seaweedfs:4.59 server -dir=/data -ip.bind=0.0.0.0 -s3 -s3.config=/etc/s3.json >/dev/null
docker network connect --alias s3 "${project}_data" "$project-s3"
docker start "$project-s3" >/dev/null
server node -e "
  const { S3Client, CreateBucketCommand } = require('@aws-sdk/client-s3');
  const { R2_ENDPOINT: endpoint, R2_PUBLIC_ACCESS_KEY_ID: accessKeyId, R2_PUBLIC_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  const client = new S3Client({ region: 'auto', endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey }, maxAttempts: 20 });
  (async () => { for (const Bucket of ['mu-private', 'mu-media']) await client.send(new CreateBucketCommand({ Bucket })); })();
" || fail 'the buckets'

echo '== The move'
old_url="postgres://mu:$database_password@postgres:5432/old_shop"
start_all=$EPOCHREALTIME
step 'dump the old database' in_postgres 'pg_dump --username mu --format custom --file /tmp/old.dump made_up'
step 'restore it beside the new one' in_postgres 'pg_restore --username mu --dbname old_shop --no-owner --jobs 4 /tmp/old.dump'
step 'create the tables of the platform' server node dist/src/database/migrate.js
step 'load every table and compare' server node dist/src/database/load/load.js --source "$old_url" --hold-messages --report /work/report
step 'copy the files and write the addresses' server node dist/src/database/load/load-files.js \
  --uploads /work/uploads --images /work/images --evidence /work/evidence
step 'copy the files again, nothing new' server node dist/src/database/load/load-files.js \
  --uploads /work/uploads --images /work/images --evidence /work/evidence
step 'start the shop without the worker' compose up --detach --wait --wait-timeout 180 api storefront caddy
echo "$(printf '%7.1f s  in all' "$(bc <<<"$EPOCHREALTIME - $start_all")")"

echo '== What the browser finds'
REHEARSAL_PASSWORD=$password STORE_URL="http://localhost:$port" MEDIA_URL="http://localhost:$media_port/mu-media" SERVER=new \
  pnpm --dir ../tooling/acceptance exec playwright test --config e2e/rehearsal/playwright.config.ts --trace off || fail 'the browser'

compose up --detach --wait --wait-timeout 180 worker >/dev/null 2>&1 || fail 'the worker does not start'
# A new message shows that the job of the worker ran; the old ones that were waiting must not have moved.
sql() { psql --dbname model_universe --tuples-only --no-align --command "$1"; }
sql "insert into notifications.notification_delivery (scheduled_at, channel, source_type, source_id, recipient, subject, body, created_at, updated_at)
  values (now(), 'email', 'customer_notification', 0, 'new@test.example', 'New', 'New', now(), now())"
for _ in {1..50}; do
  new=$(sql "select status from notifications.notification_delivery where recipient = 'new@test.example'")
  [[ $new == pending || $new == sending ]] && sleep 2 || break
done
[[ $new == skipped ]] || fail "the worker did not take a new message: $new"
held=$(sql "select count(*) from notifications.notification_delivery where status = 'skipped' and last_error like 'Not sent:%'")
[[ $held == $((50 * scale)) ]] || fail "only $held of the old messages were held back"
# pino levels 50 and 60 are error and fatal. (The assistant is not set up here, which the api notes as a warning.)
errors=$(compose logs --no-log-prefix api worker | grep -E '"level":(50|60)' || true)
[[ -z "$errors" ]] || fail "errors in the logs: $errors"

printf '\nRehearsal passed. Rows x %s:\n' "$scale"
printf '%s\n' "${times[@]}"
