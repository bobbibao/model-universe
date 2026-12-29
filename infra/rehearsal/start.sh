#!/usr/bin/env bash
# Runs the new shop as in production with a copy of the real one, on real accounts: mail, Telegram, payOS, carriers'
# prices, maps, sign-in with Google, Cloudflare R2 and Tunnel. Made for a GitHub codespace of this branch, needs Docker.
#   infra/rehearsal/start.sh <folder> [--new-copy] [--no-build]
# The folder is private and outside the repository. It holds:
#   mu-old-shop.enc and mu-old-shop.key   the copy, encrypted; or copy/ with old.dump, uploads/, images/, evidence/
#   keys.env                              keys with the names of infra/platform.env.example; the secrets of the codespace
#                                         with these names count too
# It loads the copy the first time, after a change of the tables and with --new-copy, which throws away what was done in
# the rehearsal. The real shop goes on: protect.sql keeps this one from closing its payments and parcels. No parcel is booked, no refund sent and
# nothing posted or advertised from here.
set -euo pipefail

fail() {
  printf '\nDỪNG: %s\n' "$*" >&2
  exit 1
}
step() { printf '\n== %s\n' "$*"; }
[[ -d "${1:-}" ]] || fail 'ghi thư mục có copy/ và keys.env'
private=$(cd "$1" && pwd)
shift
is_new_copy=false is_built=false
for option in "$@"; do
  case $option in
    --new-copy) is_new_copy=true ;;
    --no-build) is_built=true ;;
    *) fail "không có tuỳ chọn $option" ;;
  esac
done
cd "$(dirname "$0")/.."
[[ "$private" != "$(git rev-parse --show-toplevel)"* ]] || fail 'để thư mục này ngoài repo: repo là công khai'
umask 077
if [[ ! -s "$private/copy/old.dump" ]]; then
  [[ -s "$private/mu-old-shop.enc" && -s "$private/mu-old-shop.key" ]] ||
    fail "thiếu mu-old-shop.enc hoặc mu-old-shop.key trong $private"
  mkdir -p "$private/copy"
  MU_BUNDLE_KEY=$(tr -d '\r\n' <"$private/mu-old-shop.key") openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
    -pass env:MU_BUNDLE_KEY -in "$private/mu-old-shop.enc" | tar -xzf - -C "$private/copy" ||
    fail 'không giải mã được gói: sai khóa, hoặc file chép chưa đủ'
fi
touch "$private/keys.env"
docker info >/dev/null 2>&1 || fail 'Docker chưa chạy'

NAMES='TUNNEL_TOKEN MAIL_ONLY_TO ADMIN_EMAIL
SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS SMTP_FROM SMTP_REPLY_TO SMTP_FROM_ORDERS SMTP_ORDERS_USER SMTP_ORDERS_PASS
TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID TELEGRAM_CHAT_ORDERS TELEGRAM_CHAT_SHIPPING TELEGRAM_CHAT_PAYMENTS
TELEGRAM_CHAT_REQUESTS TELEGRAM_CHAT_SYSTEM PAYOS_CLIENT_ID PAYOS_API_KEY PAYOS_CHECKSUM_KEY
SHOP_BANK_NAME SHOP_BANK_ACCOUNT SHOP_BANK_HOLDER
GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET SUPERAI_TOKEN OPENMAP_API_KEY OPENMAP_MAP_KEY
R2_ENDPOINT R2_PRIVATE_BUCKET R2_PRIVATE_ACCESS_KEY_ID R2_PRIVATE_SECRET_ACCESS_KEY
R2_PUBLIC_BUCKET R2_PUBLIC_ACCESS_KEY_ID R2_PUBLIC_SECRET_ACCESS_KEY
BACKUP_S3_ENDPOINT BACKUP_BUCKET BACKUP_ACCESS_KEY_ID BACKUP_SECRET_ACCESS_KEY BACKUP_PUBLIC_KEY'
# A shell that came in over ssh does not get the secrets of the codespace; this file has them, in base64.
SECRETS=${CODESPACE_SECRETS:-/workspaces/.codespaces/shared/.env-secrets}
from_file() {
  [[ -r "$2" ]] || return 0
  sed -n "s/^$1=//p" "$2" | tail -1 | tr -d '\r' | sed -E "s/^(['\"])(.*)\1\$/\2/"
}
given() {
  local value
  value=$(from_file "$1" "$private/keys.env")
  value=${value:-${!1:-}}
  [[ -n "$value" ]] || value=$(from_file "$1" "$SECRETS" | base64 --decode 2>/dev/null) || value=
  printf '%s' "$value"
}
for name in R2_ENDPOINT R2_PRIVATE_ACCESS_KEY_ID R2_PRIVATE_SECRET_ACCESS_KEY R2_PUBLIC_ACCESS_KEY_ID \
  R2_PUBLIC_SECRET_ACCESS_KEY; do
  [[ -n "$(given $name)" ]] || fail "thiếu $name (kho ảnh Cloudflare R2)"
done

env_file="$private/platform.env"
secret() { od -An -N24 -tx1 /dev/urandom | tr -d ' \n'; }
key() { head -c 32 /dev/urandom | base64 | tr -d '\n'; }
if [[ ! -f "$private/made.env" ]]; then
  cat >"$private/made.env" <<ENV
POSTGRES_PASSWORD=$(secret)
REDIS_PASSWORD=$(secret)
SECOND_FACTOR_KEY=$(key)
CART_QUOTE_KEY=$(key)
AGENT_ACTOR_SECRET=$(secret)
AGENT_API_TOKEN=$(secret)
AGENT_APPROVAL_SECRET=$(secret)
CI_READER_PASSWORD=$(secret)
SHOP_AGENT_PASSWORD=$(secret)
ENV
fi
grep -q '^CONNECTIONS_KEY=' "$private/made.env" || echo "CONNECTIONS_KEY=$(key)" >>"$private/made.env"
{
  cat "$private/made.env"
  # Never a real parcel, and never money sent by the server.
  cat <<ENV
SUPERAI_ORDER_MODE=simulate
REFUND_PAYOUT_WAY=manual
SHOP_PUBLIC_URL=${REHEARSAL_URL:-https://staging.modeluniverse.vn}
MEDIA_PUBLIC_URL=${REHEARSAL_MEDIA_URL:-https://media.modeluniverse.vn}
HTTP_PORT=8080
AGENT_SERVER_URL=http://agent:2026
SHOP_HAS_ASSISTANT=true
LLM_PROFILE=local-large
LLM_MODEL=ollama:qwen3.8:27b
ENV
  for name in $NAMES; do
    value=$(given "$name")
    [[ -z "$value" ]] || printf "%s='%s'\n" "$name" "$value"
  done
} >"$env_file"
export SERVER_TAG=rehearsal COMPOSE_PROFILES=assistant
[[ -z "$(given TUNNEL_TOKEN)" ]] || COMPOSE_PROFILES+=,tunnel
[[ -z "$(given BACKUP_PUBLIC_KEY)" ]] || COMPOSE_PROFILES+=,backup
compose() {
  docker compose --project-name mu-rehearsal --file compose.yaml --file rehearsal/compose.yaml --env-file "$env_file" "$@"
}
psql() { compose exec -T postgres psql --quiet --username mu --set ON_ERROR_STOP=1 "$@"; }
server() {
  compose run --rm --no-deps -T --user "$(id -u):$(id -g)" --volume "$private/copy:/copy:ro" \
    --volume "$private/report:/report" "$@" </dev/null
}

if ! $is_built; then
  step 'Dựng bản mới nhất (lần đầu lâu nhất)'
  compose build
fi

if ! grep -q '^VAPID_PUBLIC_KEY=' "$private/made.env"; then
  # Their own: the browsers of the real shop know its keys.
  compose run --rm --no-deps -T --workdir /app/apps/server api node --input-type=module -e "
    import webPush from 'web-push';
    const { publicKey, privateKey } = webPush.generateVAPIDKeys();
    console.log('VAPID_PUBLIC_KEY=' + publicKey + '\\nVAPID_PRIVATE_KEY=' + privateKey);" </dev/null 2>/dev/null |
    grep '^VAPID_' >>"$private/made.env" || fail 'chưa tạo được khóa thông báo trình duyệt'
  grep '^VAPID_' "$private/made.env" >>"$env_file"
fi

load_copy() {
  step 'Khôi phục dữ liệu của shop thật vào một bản riêng'
  compose stop tunnel caddy storefront agent worker api >/dev/null 2>&1 || true
  psql --dbname postgres </dev/null \
    --command 'drop database if exists old_shop with (force)' --command 'create database old_shop template template0' \
    --command 'drop database if exists model_universe with (force)' \
    --command 'create database model_universe template template0'
  compose exec -T postgres pg_restore --username mu --dbname old_shop --no-owner --no-privileges --exit-on-error \
    <"$private/copy/old.dump"
  compose exec -T redis redis-cli flushall </dev/null >/dev/null
  server migrate
  step 'Chuyển từng bảng và đối chiếu hai bên'
  local password
  password=$(sed -n 's/^POSTGRES_PASSWORD=//p' "$private/made.env")
  server migrate node dist/src/database/load/load.js --hold-messages --report /report \
    --source "postgres://mu:$password@postgres:5432/old_shop"
  step 'Đưa ảnh và giấy tờ lên R2'
  if ! server --env SHOP_PUBLIC_URL="${OLD_SHOP_URL:-https://modeluniverse.vn}" api \
    node dist/src/database/load/load-files.js --uploads /copy/uploads --images /copy/images --evidence /copy/evidence \
    >"$private/report/files.json"; then
    [[ -s "$private/report/files.json" ]] || fail 'chưa đưa được file lên R2'
    echo "Có file thiếu hoặc khác: $private/report/files.json"
  fi
  step 'Tách bản thử khỏi shop thật'
  psql --dbname model_universe <rehearsal/protect.sql >/dev/null
  psql --dbname postgres --command 'drop database old_shop with (force)' </dev/null
  echo "$tables" >"$private/is-loaded"
}

mkdir -p "$private/report"
step 'Bật cơ sở dữ liệu'
compose up --detach --wait postgres redis
# A table that changed has no migration of its own yet, so the copy is loaded again.
tables=$(cat ../apps/server/src/database/migrations/*.ts | sha256sum | cut -c1-16)
if $is_new_copy || [[ "$(cat "$private/is-loaded" 2>/dev/null)" != "$tables" ]]; then
  rm -f "$private/is-loaded"
  load_copy
fi

step 'Bật shop'
compose up --detach --wait api worker storefront caddy || {
  compose logs --tail 40 api worker storefront caddy
  fail 'shop chưa bật được'
}
[[ "$COMPOSE_PROFILES" != *tunnel* ]] || compose up --detach tunnel
[[ "$COMPOSE_PROFILES" != *backup* ]] || compose up --detach backup
compose up --detach --wait agent-setup agent || echo 'Phần AI chưa bật được: xem docker logs mu-rehearsal-agent-1'

step 'Kiểm tra từng dịch vụ'
compose run --rm --no-deps -T api node dist/src/check-setup.js </dev/null || true
if curl --silent --fail --max-time 5 --output /dev/null http://localhost:6058/api/version; then
  compose exec -T agent sh -c 'shop-agent ingest && shop-agent sync-crons' </dev/null || echo 'AI chưa nạp xong kiến thức'
else
  echo 'Chưa có GPU: chạy  node infra/rehearsal/gpu.ts  ở một terminal khác.'
fi

step 'Kết quả'
url=$(sed -n 's/^SHOP_PUBLIC_URL=//p' "$env_file")
echo "$(curl --silent --location --max-time 30 --output /dev/null --write-out '%{http_code}' http://localhost:8080/vi || true)  trên máy này"
echo "$(curl --silent --location --max-time 30 --output /dev/null --write-out '%{http_code}' "$url/vi" || true)  $url"
