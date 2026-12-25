#!/usr/bin/env bash
# Shows the new shop with made-up data: builds it, fills it from the development seed of today's shop, and opens it.
# Can run again at any time; it keeps its keys and its data. Made for GitHub Codespaces (.devcontainer), needs Docker.
#   infra/staging/start.sh [--no-build]
# With TUNNEL_TOKEN it is at https://staging.modeluniverse.vn, for everybody. The route of the tunnel is
# http://caddy:8080. Without one, only its owner sees it, at the address of the codespace or at localhost.
set -euo pipefail
cd "$(dirname "$0")/.."

env_file=.env.staging
loader_dir=${STAGING_WORK_DIR:-$HOME/mu-staging}/loader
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
value_of() { sed -n "s/^$1=//p" "$env_file"; }
export SHOP_PUBLIC_URL=$public_url MEDIA_PUBLIC_URL=$public_url/mu-media R2_ENDPOINT=$storage_url SHOP_HAS_ASSISTANT=false
R2_PUBLIC_ACCESS_KEY_ID=$(value_of R2_PRIVATE_ACCESS_KEY_ID)
R2_PUBLIC_SECRET_ACCESS_KEY=$(value_of R2_PRIVATE_SECRET_ACCESS_KEY)
export R2_PUBLIC_ACCESS_KEY_ID R2_PUBLIC_SECRET_ACCESS_KEY

if ! $is_built; then
  say 'Dựng bản mới (lần đầu lâu nhất)'
  compose build || fail 'không dựng được bản mới'
fi

sql() { compose exec -T postgres psql --quiet --username mu --set ON_ERROR_STOP=1 "$@" </dev/null; }
# The branch of the loader has the platform of the same time, and the steps of the move.
load() { SERVER_TAG=loader compose run --rm --no-deps -T --env R2_ENDPOINT=http://s3:8333 "$@" </dev/null; }

fill() {
  if ! $is_built; then
    say 'Dựng công cụ nạp dữ liệu mẫu'
    if [[ -d "$loader_dir" ]]; then git -C "$loader_dir" pull --ff-only --quiet; else
      git clone --quiet --depth 1 --branch tools/import-old-shop https://github.com/bobbibao/model-universe.git "$loader_dir"
    fi
    docker build --file "$loader_dir/apps/server/Dockerfile" --tag model-universe/server:loader "$loader_dir"
    # Only what the seed needs of today's shop, not its pages.
    docker build --file - --tag model-universe/sample:staging ../apps/web-ecommerce <<'DOCKERFILE'
FROM node:22
WORKDIR /app
RUN corepack enable
COPY package.json yarn.lock .yarnrc.yml ./
RUN yarn install --immutable
COPY . .
CMD ["yarn", "seed-ci"]
DOCKERFILE
  fi

  say 'Nạp dữ liệu mẫu'
  compose stop api worker >/dev/null 2>&1 || true
  sql --dbname postgres \
    --command 'drop database if exists old_shop_test with (force)' --command 'create database old_shop_test template template0' \
    --command 'drop database if exists model_universe with (force)' --command 'create database model_universe template template0'
  local database_password admin_password
  database_password=$(value_of POSTGRES_PASSWORD) admin_password=$(value_of ADMIN_PASSWORD)
  DB_PASSWORD=$database_password ADMIN_PASSWORD=$admin_password JWT_SECRET=$(secret) docker run --rm --network mu-staging_data \
    --env DB_PASSWORD --env ADMIN_PASSWORD --env JWT_SECRET --env "ADMIN_EMAIL=$(value_of ADMIN_EMAIL)" \
    --env DB_HOST=postgres --env DB_PORT=5432 --env DB_USERNAME=mu --env DB_NAME=old_shop_test --env NODE_ENV=production \
    --env TS_NODE_TRANSPILE_ONLY=true --env SEED_RANDOM_SEED=7 --env SEED_PARTNERS=false --env LOG_LEVEL=error model-universe/sample:staging
  load migrate
  load migrate node dist/src/database/load/load.js --hold-messages --report /tmp \
    --source "postgres://mu:$database_password@postgres:5432/old_shop_test"
  sql --dbname postgres --command 'drop database old_shop_test with (force)'

  local bucket
  for bucket in mu-media mu-private; do
    load api node -e "
      const { CreateBucketCommand, S3Client } = require('@aws-sdk/client-s3');
      const { R2_PRIVATE_ACCESS_KEY_ID: accessKeyId, R2_PRIVATE_SECRET_ACCESS_KEY: secretAccessKey, R2_ENDPOINT: endpoint } = process.env;
      new S3Client({ region: 'auto', endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey }, maxAttempts: 20 })
        .send(new CreateBucketCommand({ Bucket: '$bucket' }))
        .catch((error) => { if (!/BucketAlready/.test(error.name)) { console.error(error); process.exit(1); } });"
  done
  mkdir -p "$loader_dir/none"
  load --volume "$(cd ../apps/web-ecommerce/public/images && pwd):/old/images:ro" --volume "$loader_dir/none:/old/none:ro" api \
    node dist/src/database/load/load-files.js --uploads /old/none --images /old/images --evidence /old/none
  compose exec -T redis redis-cli flushall </dev/null >/dev/null
  echo IS_FILLED=true >>"$env_file"
}

say 'Bật cơ sở dữ liệu và kho ảnh'
compose up --detach --wait postgres redis s3 || fail 'cơ sở dữ liệu không bật được'
if [[ -z "$(value_of IS_FILLED)" ]]; then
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
