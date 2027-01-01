#!/usr/bin/env bash
# Runs the new shop, as staging or as the real one, on real accounts: mail, Telegram, payOS, the carriers, maps, Google,
# Gemini, Cloudflare R2 and Tunnel. Both are built and started in the same way, so what works on staging works there.
# Needs Docker. Run it again for a newer version, or after a change of the keys.
#   infra/deploy/start.sh staging <folder> [--new-copy] [--no-build]
#   infra/deploy/start.sh production <folder> [--no-build]
# The folder is private and outside the repository. It holds:
#   mu-old-shop.enc and mu-old-shop.key   the copy of the old shop, encrypted; or copy/ with old.dump, uploads/, images/,
#                                         evidence/
#   keys.env                              keys with the names of infra/platform.env.example; the secrets of a codespace
#                                         with these names count too. TUNNEL_ON_HOST=true instead of a TUNNEL_TOKEN says
#                                         that a cloudflared of this machine brings the visitors to 127.0.0.1:8080
# What is different:
#              staging                                            production
#   address    staging.modeluniverse.vn                           modeluniverse.vn
#   data       a copy, loaded again when the tables changed or    loaded once, after somebody confirmed it, and never
#              with --new-copy; what was done there is lost       touched again
#   customers  who never ordered is a real one and gets no mail   everybody gets mail
#              (protect.sql)
#   parcels    made up, at the real price                         booked and paid
#   stock      a few units of everything that was sold out        as it is
#              (sample-stock.mjs)
#   version    any commit                                         a release, v1.2.3 (docs/RUNBOOK.md, section 19)
# The admin site is at admin.modeluniverse.vn of whichever the tunnel leads to, and nowhere else.
set -euo pipefail

fail() {
  printf '\nDỪNG: %s\n' "$*" >&2
  exit 1
}
step() { printf '\n== %s\n' "$*"; }
target=${1:-}
[[ "$target" == staging || "$target" == production ]] || fail 'ghi staging hoặc production, rồi tới thư mục có keys.env'
[[ -d "${2:-}" ]] || fail 'ghi thư mục có mu-old-shop.enc và keys.env'
private=$(cd "$2" && pwd)
shift 2
is_new_copy=false is_built=false is_fresh=false
for option in "$@"; do
  case $option in
    --new-copy) is_new_copy=true ;;
    --no-build) is_built=true ;;
    *) fail "không có tuỳ chọn $option" ;;
  esac
done
cd "$(dirname "$0")/.."
[[ "$private" != "$(git rev-parse --show-toplevel)"* ]] || fail 'để thư mục này ngoài repo: repo là công khai'
[[ "$target" == staging ]] || ! $is_new_copy || fail '--new-copy xóa hết đơn hàng, chỉ dùng cho staging'
if [[ "$target" == production ]]; then
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] || fail 'có thay đổi chưa commit: shop thật chỉ chạy đúng một bản đã ghi'
  git describe --tags --exact-match --match 'v[0-9]*' >/dev/null 2>&1 ||
    fail 'bản này chưa có tag phiên bản. Chọn một bản, ví dụ: git fetch --tags && git switch --detach v1.1.0'
fi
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

NAMES='TUNNEL_TOKEN ADMIN_EMAIL GOOGLE_API_KEY LLM_DAILY_BUDGET_USD
SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS SMTP_FROM SMTP_REPLY_TO SMTP_FROM_ORDERS SMTP_ORDERS_USER SMTP_ORDERS_PASS
TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID TELEGRAM_CHAT_ORDERS TELEGRAM_CHAT_SHIPPING TELEGRAM_CHAT_PAYMENTS
TELEGRAM_CHAT_REQUESTS TELEGRAM_CHAT_SYSTEM PAYOS_CLIENT_ID PAYOS_API_KEY PAYOS_CHECKSUM_KEY
PAYOS_LINK_MINUTES ORDER_PAYMENT_HOURS SHOP_BANK_NAME SHOP_BANK_ACCOUNT SHOP_BANK_HOLDER
VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY
GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET SUPERAI_TOKEN SUPERAI_PREVIOUS_TOKEN SUPERAI_WEBHOOK_TOKEN
OPENMAP_API_KEY OPENMAP_MAP_KEY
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
is_tunnel_on_host=false
[[ "$(given TUNNEL_ON_HOST)" != true ]] || is_tunnel_on_host=true
if [[ "$target" == staging ]]; then
  shop_url=https://staging.modeluniverse.vn parcels=simulate
else
  shop_url=https://modeluniverse.vn parcels=live
  [[ -n "$(given TUNNEL_TOKEN)" ]] || $is_tunnel_on_host ||
    fail 'thiếu TUNNEL_TOKEN, hoặc TUNNEL_ON_HOST=true nếu cloudflared của máy này đưa khách tới 127.0.0.1:8080'
  [[ -n "$(given BACKUP_PUBLIC_KEY)" ]] || fail 'thiếu BACKUP_PUBLIC_KEY: shop thật phải có bản sao lưu mỗi đêm'
fi
has_assistant=true
[[ -n "$(given GOOGLE_API_KEY)" ]] || has_assistant=false
{
  cat "$private/made.env"
  # Refunds are sent by a person; the payOS account for payouts is not in use.
  cat <<ENV
SUPERAI_ORDER_MODE=$parcels
REFUND_PAYOUT_WAY=manual
SHOP_PUBLIC_URL=${DEPLOY_SHOP_URL:-$shop_url}
ADMIN_PUBLIC_URL=${DEPLOY_ADMIN_URL:-https://admin.modeluniverse.vn}
MEDIA_PUBLIC_URL=${DEPLOY_MEDIA_URL:-https://media.modeluniverse.vn}
HTTP_PORT=8080
AGENT_SERVER_URL=http://agent:2026
SHOP_HAS_ASSISTANT=$has_assistant
LLM_PROFILE=google
ENV
  for name in $NAMES; do
    value=$(given "$name")
    [[ -z "$value" ]] || printf "%s='%s'\n" "$name" "$value"
  done
} >"$env_file"
SERVER_TAG=$(git describe --tags --always --match 'v[0-9]*')
export SERVER_TAG COMPOSE_PROFILES=
! $has_assistant || COMPOSE_PROFILES+=,assistant
[[ -z "$(given TUNNEL_TOKEN)" ]] || COMPOSE_PROFILES+=,tunnel
[[ -z "$(given BACKUP_PUBLIC_KEY)" ]] || COMPOSE_PROFILES+=,backup
compose() {
  docker compose --project-name "mu-$target" --file compose.yaml --file deploy/compose.yaml --env-file "$env_file" "$@"
}
psql() { compose exec -T postgres psql --quiet --username mu --set ON_ERROR_STOP=1 "$@"; }
server() {
  compose run --rm --no-deps -T --user "$(id -u):$(id -g)" --volume "$private/copy:/copy:ro" \
    --volume "$private/report:/report" "$@" </dev/null
}

if ! $is_built; then
  step "Dựng bản $SERVER_TAG (lần đầu lâu nhất)"
  compose build
fi

# A key from keys.env wins over this one.
if [[ -z "$(given VAPID_PUBLIC_KEY)" ]] && ! grep -q '^VAPID_PUBLIC_KEY=' "$private/made.env"; then
  # Made once: the browsers that subscribed know them.
  compose run --rm --no-deps -T --workdir /app/apps/server api node --input-type=module -e "
    import webPush from 'web-push';
    const { publicKey, privateKey } = webPush.generateVAPIDKeys();
    console.log('VAPID_PUBLIC_KEY=' + publicKey + '\\nVAPID_PRIVATE_KEY=' + privateKey);" </dev/null 2>/dev/null |
    grep '^VAPID_' >>"$private/made.env" || fail 'chưa tạo được khóa thông báo trình duyệt'
  grep '^VAPID_' "$private/made.env" >>"$env_file"
fi
if [[ "$target" == staging && -n "$(docker ps --all --quiet --filter label=com.docker.compose.project=mu-rehearsal)" ]]; then
  # The same copy, as it ran before this script.
  docker compose --project-name mu-rehearsal down --volumes --remove-orphans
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
  if ! server --env SHOP_PUBLIC_URL=https://modeluniverse.vn api \
    node dist/src/database/load/load-files.js --uploads /copy/uploads --images /copy/images --evidence /copy/evidence \
    >"$private/report/files.json"; then
    [[ -s "$private/report/files.json" ]] || fail 'chưa đưa được file lên R2'
    echo "Có file thiếu hoặc khác: $private/report/files.json"
  fi
  if [[ "$target" == staging ]]; then
    step 'Tách bản thử khỏi shop thật'
    psql --dbname model_universe <deploy/protect.sql >/dev/null
  fi
  psql --dbname postgres --command 'drop database old_shop with (force)' </dev/null
  echo "$tables" >"$private/is-loaded"
}

mkdir -p "$private/report"
step 'Bật cơ sở dữ liệu'
compose up --detach --wait postgres redis
# Until the real shop runs it, a change of a table goes into the first migrations, and staging loads its copy again.
tables=$(cat ../apps/server/src/database/migrations/*.ts | sha256sum | cut -c1-16)
loaded=$(cat "$private/is-loaded" 2>/dev/null || true)
if [[ "$target" == production && -z "$loaded" ]]; then
  cat <<TEXT

Sắp chuyển dữ liệu của shop cũ sang shop mới và mở cho khách.
- Bản chép: $(date -r "$private/copy/old.dump" '+%H:%M %d/%m/%Y'). Đơn đặt sau giờ đó sẽ không có ở shop mới.
- Shop cũ phải tắt trước khi chép.
TEXT
  read -rp 'Gõ MO SHOP để tiếp tục: ' answer
  [[ "$answer" == 'MO SHOP' ]] || fail 'chưa làm gì cả'
fi
if [[ -z "$loaded" ]] || $is_new_copy || [[ "$target" == staging && "$loaded" != "$tables" ]]; then
  rm -f "$private/is-loaded"
  load_copy
  is_fresh=true
fi

step 'Bật shop'
compose up --detach --wait api worker storefront caddy || {
  compose logs --tail 40 api worker storefront caddy
  fail 'shop chưa bật được'
}
[[ "$COMPOSE_PROFILES" != *tunnel* ]] || compose up --detach tunnel
[[ "$COMPOSE_PROFILES" != *backup* ]] || compose up --detach backup
if $has_assistant; then
  compose up --detach --wait agent-setup agent || echo "Trợ lý AI chưa bật được: docker logs mu-$target-agent-1"
fi
docker image prune --force >/dev/null
if [[ "$target" == staging ]] && $is_fresh; then
  step 'Nhập tồn kho mẫu để mua thử'
  compose exec -T api node --input-type=module - <deploy/sample-stock.mjs || echo 'LỖI  chưa nhập được tồn kho mẫu'
fi

step 'Kiểm tra từng dịch vụ'
compose run --rm --no-deps -T api node dist/src/check-setup.js </dev/null || true
if $has_assistant; then
  # Every model of the profile, then the documents of the shop and the schedules of the admins' agent.
  if compose exec -T agent sh -c 'shop-agent doctor --profile google --live && shop-agent ingest && shop-agent sync-crons' \
    </dev/null >"$private/report/assistant.log" 2>&1; then
    echo 'ĐẠT  Gemini trả lời, trợ lý AI đã học tài liệu của shop.'
  else
    echo "LỖI  Trợ lý AI: $(tail -1 "$private/report/assistant.log") (đầy đủ trong $private/report/assistant.log)"
  fi
else
  echo 'Trợ lý AI đang tắt: chưa có GOOGLE_API_KEY.'
fi

step "Kết quả: bản $SERVER_TAG"
url=$(sed -n 's/^SHOP_PUBLIC_URL=//p' "$env_file")
admin_url=$(sed -n 's/^ADMIN_PUBLIC_URL=//p' "$env_file")
is_right=true
expect() {
  local code host=${2#https://}
  local -a way=(--location "$2")
  # The visitors may still be led to the old shop, so the new one is asked directly.
  ! $is_tunnel_on_host || way=(--header "Host: ${host%%/*}" "http://127.0.0.1:8080/${host#*/}")
  code=$(curl --silent --max-time 30 --output /dev/null --write-out '%{http_code}' "${way[@]}" || true)
  [[ "$code" == "$1" ]] && echo "ĐẠT  $2 ($3)" && return
  echo "LỖI  $2 trả lời $code, phải là $1 ($3)"
  is_right=false
}
expect 200 "$url/vi" 'cửa hàng'
expect 200 "$admin_url/admin/" 'trang quản trị'
expect 404 "$url/admin/" 'cửa hàng không có trang quản trị'
$is_right || fail 'xem các dòng LỖI ở trên'
! $is_tunnel_on_host || echo 'Shop mới trả lời ở 127.0.0.1:8080. Khách chỉ vào đó sau khi cloudflared của máy trỏ sang (docs/RUNBOOK.md, mục 15).'
