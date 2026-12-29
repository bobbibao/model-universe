#!/usr/bin/env bash
# Shows the new shop with made-up data: builds it, fills it with the sample shop of `pnpm dev`, and opens it.
# Can run again at any time; it keeps its keys, and its data until the tables or the sample change. Made for GitHub
# Codespaces (.devcontainer), needs Docker.
#   infra/staging/start.sh [--no-build]
# With TUNNEL_TOKEN it is at https://staging.modeluniverse.vn, for everybody. The route of the tunnel is
# http://caddy:8080. Without one, only its owner sees it, at the address of the codespace or at localhost.
set -euo pipefail
cd "$(dirname "$0")/.."

env_file=.env.staging
export SERVER_TAG=staging
is_built=false
[[ "${1:-}" == --no-build ]] && is_built=true

say() { printf '\n== %s\n' "$*"; }
fail() {
  printf '\nDỪNG: %s\n' "$*" >&2
  exit 1
}
compose() { docker compose --project-name mu-staging --file compose.yaml --file staging/compose.yaml --env-file "$env_file" "$@"; }

for _ in {1..30}; do docker info >/dev/null 2>&1 && break || sleep 2; done
docker info >/dev/null 2>&1 || fail 'Docker chưa chạy. Đóng rồi mở lại codespace.'

public_url=http://localhost:8080
[[ -z "${CODESPACE_NAME:-}" ]] ||
  public_url="https://$CODESPACE_NAME-8080.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
# The browser sends files straight to the storage, so its address must be one that the browser reaches too.
storage_url=http://s3:8333
if [[ -n "${TUNNEL_TOKEN:-}" ]]; then
  [[ "$TUNNEL_TOKEN" =~ ^eyJ[A-Za-z0-9_=-]{80,}$ ]] || fail 'TUNNEL_TOKEN không đúng dạng. Chỉ dán chuỗi bắt đầu bằng eyJ, không dán cả câu lệnh.'
  public_url=https://staging.modeluniverse.vn
  storage_url=$public_url
  export COMPOSE_PROFILES=tunnel
else
  export COMPOSE_PROFILES=
fi

secret() { od -An -N24 -tx1 /dev/urandom | tr -d ' \n'; }
if [[ ! -f "$env_file" ]]; then
  # No key of mail, payments, carriers or chat: this shop reaches nobody. Its passwords are made here, because the ones
  # of the seed can be read by everybody.
  (
    umask 077
    cat >"$env_file" <<ENV
POSTGRES_PASSWORD=$(secret)
REDIS_PASSWORD=$(secret)
SECOND_FACTOR_KEY=$(head -c 32 /dev/urandom | base64 -w0)
CART_QUOTE_KEY=$(head -c 32 /dev/urandom | base64 -w0)
CONNECTIONS_KEY=$(head -c 32 /dev/urandom | base64 -w0)
ADMIN_EMAIL=admin@staging.modeluniverse.vn
ADMIN_PASSWORD=$(secret)
SHOP_BANK_NAME=Ngân hàng thử
SHOP_BANK_ACCOUNT=000000000000
SHOP_BANK_HOLDER=MODEL UNIVERSE THU
R2_PRIVATE_ACCESS_KEY_ID=$(secret)
R2_PRIVATE_SECRET_ACCESS_KEY=$(secret)
HTTP_PORT=8081
ENV
  )
fi
# A file from before the connections of Claude and ChatGPT.
grep -q '^CONNECTIONS_KEY=' "$env_file" ||
  echo "CONNECTIONS_KEY=$(head -c 32 /dev/urandom | base64 -w0)" >>"$env_file"
value_of() { sed -n "s/^$1=//p" "$env_file"; }
export SHOP_PUBLIC_URL=$public_url MEDIA_PUBLIC_URL=$public_url/mu-media R2_ENDPOINT=$storage_url SHOP_HAS_ASSISTANT=false
R2_PUBLIC_ACCESS_KEY_ID=$(value_of R2_PRIVATE_ACCESS_KEY_ID)
R2_PUBLIC_SECRET_ACCESS_KEY=$(value_of R2_PRIVATE_SECRET_ACCESS_KEY)
export R2_PUBLIC_ACCESS_KEY_ID R2_PUBLIC_SECRET_ACCESS_KEY

if ! $is_built; then
  say 'Dựng bản mới (lần đầu lâu nhất)'
  compose build || fail 'không dựng được bản mới'
fi

sql() { compose exec -T postgres psql --quiet --username mu --set ON_ERROR_STOP=1 "$@" >/dev/null; }

fill() {
  say 'Nạp dữ liệu mẫu'
  compose stop api worker >/dev/null 2>&1 || true
  sql --dbname postgres \
    --command 'drop database if exists model_universe with (force)' \
    --command 'create database model_universe template template0' </dev/null
  compose run --rm --no-deps -T migrate </dev/null

  local sample
  # Whole before the first row is written: without its last line the shop would open with a password that is public.
  sample=$(
    ADMIN_EMAIL=$(value_of ADMIN_EMAIL) ADMIN_PASSWORD=$(value_of ADMIN_PASSWORD) \
      compose run --rm --no-deps -T --env ADMIN_EMAIL --env ADMIN_PASSWORD --volume "$(cd .. && pwd):/shop:ro" \
      api node /shop/infra/staging/print-sample.js </dev/null
  )
  sql --dbname model_universe --single-transaction <<<"$sample"

  # Says nothing about a bucket that is there already.
  printf 'fs.mkdir /buckets/%s\n' mu-media mu-private | compose exec -T s3 weed shell >/dev/null
  compose exec -T redis redis-cli flushall </dev/null >/dev/null
  sed -i '/^IS_FILLED=/d' "$env_file"
  echo "IS_FILLED=$data_version" >>"$env_file"
}

say 'Bật cơ sở dữ liệu và kho ảnh'
compose up --detach --wait postgres redis s3 || fail 'cơ sở dữ liệu không bật được'
# A table that changed since the last time has no migration of its own yet, so the sample shop is loaded again.
data_version=$(cat ../apps/server/src/database/migrations/*.ts ../tooling/dev/sample/shop.sql | sha256sum | cut -c1-16)
if [[ "$(value_of IS_FILLED)" != "$data_version" ]]; then
  # Not `fill || fail`: that would go on after a step that failed.
  trap 'printf "\nDỪNG: chưa nạp được dữ liệu mẫu. Chạy lại: bash infra/staging/start.sh\n" >&2' EXIT
  fill
  trap - EXIT
fi

say 'Bật shop'
compose up --detach --wait || {
  compose logs --tail 40 api worker storefront caddy door
  fail 'shop chưa bật được'
}

status() { curl --silent --location --max-time 20 --output /dev/null --write-out '%{http_code}' "$1" || true; }
say 'Kết quả'
echo "$(status http://localhost:8080/vi)  shop trên máy này"
if [[ -n "${TUNNEL_TOKEN:-}" ]]; then
  for _ in {1..12}; do [[ "$(status "$public_url/api/health/ready")" == 200 ]] && break || sleep 5; done
  code=$(status "$public_url/api/health/ready")
  echo "$code  $public_url"
  [[ "$code" == 200 ]] || {
    compose logs --tail 8 tunnel | sed -E 's/eyJ[A-Za-z0-9_=-]+/eyJ.../g'
    echo 'Chưa vào được từ ngoài. Trên Cloudflare, route staging.modeluniverse.vn của tunnel phải là http://caddy:8080,'
    echo 'và tunnel này không được chạy cùng lúc ở máy khác.'
  }
fi
cat <<TEXT

Shop:      $public_url
Quản trị:  $public_url/admin/
  Email:     $(value_of ADMIN_EMAIL)
  Mật khẩu:  $(value_of ADMIN_PASSWORD)
  Lần đầu vào cần một ứng dụng xác thực trên điện thoại, như Google Authenticator.
Khách mẫu: customer1@example.com / Customer@123

Dữ liệu là dữ liệu mẫu. Shop này không gửi email, không thu tiền thật. Dừng máy khi xem xong để khỏi tốn giờ miễn phí.
TEXT
