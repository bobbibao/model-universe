#!/usr/bin/env bash
# Today's shop (6150) and the new api (6181) with the same rows, to compare the look of the storefronts.
# Needs: `yarn build` in apps/web-ecommerce with Node 22 (SHOP_NODE), `pnpm --filter "@mu/server..." build`, Docker, psql,
# PostgreSQL with pgvector at PG (postgres://postgres@localhost:55432) and Redis at REDIS (redis://localhost:56379/5).
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); S=${S:-$(mktemp -d)}; mkdir -p "$S/log" "$S/load"
A=$R/tooling/acceptance; T=$R
export ACCEPTANCE_DATABASE_URL=postgres://postgres@localhost:55432/acceptance_test
cd $A; SHOP_NODE=${SHOP_NODE:-node} nohup node src/shop/start-shop.ts --real-time >$S/log/old-shop.log 2>&1 & echo $! >$S/old.pid
for i in $(seq 120); do curl -sf -o /dev/null http://localhost:6150/vi && break; sleep 1; done; curl -s -o /dev/null -w 'old %{http_code}\n' http://localhost:6150/vi
P="psql -qv ON_ERROR_STOP=1 -h localhost -p 55432 -U postgres"
$P -c "DROP DATABASE IF EXISTS parity_new WITH (FORCE)" -c "CREATE DATABASE parity_new"
export DATABASE_URL=postgres://postgres@localhost:55432/parity_new
cd $T/apps/server
node dist/src/database/migrate.js | tail -1 | cut -c1-200
node dist/src/database/load/load.js --source postgres://postgres@localhost:55432/acceptance_test --hold-messages --report $S/load | tail -12 | cut -c1-300
docker rm -f parity-s3 >/dev/null 2>&1
cat >$S/s3.json <<J
{"identities":[{"name":"server","credentials":[{"accessKey":"parity","secretKey":"parity-secret"}],"actions":["Admin","Read","Write","List"]},{"name":"anonymous","actions":["Read:mu-media"]}]}
J
docker run -d --name parity-s3 -p 127.0.0.1:6185:8333 -v $S/s3.json:/etc/s3.json:ro chrislusf/seaweedfs:4.59 server -dir=/data -ip.bind=0.0.0.0 -s3 -s3.config=/etc/s3.json >/dev/null
export R2_ENDPOINT=http://127.0.0.1:6185 R2_PRIVATE_BUCKET=mu-private R2_PUBLIC_BUCKET=mu-media R2_PRIVATE_ACCESS_KEY_ID=parity R2_PRIVATE_SECRET_ACCESS_KEY=parity-secret R2_PUBLIC_ACCESS_KEY_ID=parity R2_PUBLIC_SECRET_ACCESS_KEY=parity-secret MEDIA_PUBLIC_URL=http://localhost:6185/mu-media SHOP_PUBLIC_URL=http://localhost:6180
for i in $(seq 40); do curl -s -o /dev/null http://127.0.0.1:6185/ && break; sleep 1; done
node -e "const{S3Client,CreateBucketCommand:C}=require('@aws-sdk/client-s3');const c=new S3Client({region:'auto',endpoint:'http://127.0.0.1:6185',forcePathStyle:true,credentials:{accessKeyId:'parity',secretAccessKey:'parity-secret'},maxAttempts:20});(async()=>{for(const Bucket of['mu-private','mu-media'])await c.send(new C({Bucket}))})()"
W=$(ls -td /tmp/mu-acceptance-*/ | head -1); mkdir -p $W/uploads $W/private-uploads
node dist/src/database/load/load-files.js --uploads $W/uploads --images $R/apps/web-ecommerce/public/images --evidence $W/private-uploads | tail -5 | cut -c1-300

export DATABASE_URL=postgres://postgres@localhost:55432/parity_new REDIS_URL=redis://localhost:56379/5 NODE_ENV=production LOG_LEVEL=warn DISABLE_BACKGROUND_JOBS=true SHOP_PUBLIC_URL=http://localhost:6180 ADMIN_EMAIL=admin@test.example ADMIN_PASSWORD=Test-admin-password SECOND_FACTOR_KEY=$B CART_QUOTE_KEY=$B PAYOS_CLIENT_ID=acceptance PAYOS_API_KEY=acceptance PAYOS_CHECKSUM_KEY=$K PAYOS_BASE_URL=http://127.0.0.1:6151 SUPERAI_ORDER_MODE=simulate SUPERAI_WEBHOOK_TOKEN=$K GEOCODER_URL=http://127.0.0.1:6151/map SHOP_BANK_NAME='Test Bank' SHOP_BANK_ACCOUNT=000000000000 SHOP_BANK_HOLDER='MODEL UNIVERSE TEST' R2_ENDPOINT=http://127.0.0.1:6185 R2_PRIVATE_BUCKET=mu-private R2_PUBLIC_BUCKET=mu-media R2_PRIVATE_ACCESS_KEY_ID=parity R2_PRIVATE_SECRET_ACCESS_KEY=parity-secret R2_PUBLIC_ACCESS_KEY_ID=parity R2_PUBLIC_SECRET_ACCESS_KEY=parity-secret MEDIA_PUBLIC_URL=http://localhost:6185/mu-media
cd $T/apps/server; PORT=6181 nohup node dist/src/main.js >$S/log/p-api.log 2>&1 & echo $! >$S/p-api.pid
for i in $(seq 60); do curl -sf -o /dev/null http://localhost:6181/api/health/ready && break; sleep 1; done; echo "today http://localhost:6150, api http://localhost:6181"
