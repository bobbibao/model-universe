#!/usr/bin/env bash
# Takes the first shop (apps/web-ecommerce) out of the repository, with everything that only served it. Run it once, after
# the cutover (docs/RUNBOOK.md, section 15), and look at the changes before the commit. It changes files of this working
# copy only; the history keeps them all.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -z "$(git status --porcelain)" ]] || {
  echo 'Commit or put away your own changes first.' >&2
  exit 1
}

old=apps/web-ecommerce
# The rules of the shop stay, with the two documents they refer to.
mkdir -p docs/model-universe
git mv "$old/docs/business" docs/business
git mv "$old"/docs/model-universe/{business-requirements,pawn-hold-ledgers}.md docs/model-universe/
git mv "$old/docs/testing-online-payment.md" docs/

git rm -rq "$old" scripts/host scripts/start-live-service.bat scripts/start-live-service.ps1 \
  infra/docker-compose.yml infra/docker infra/scripts infra/.env.example

# What compares the new shop with the first one.
git rm -rq apps/server/test/todays-shop packages/domain/tests/legacy-parity.test.ts \
  apps/agent-service/tests/contract/test_todays_shop.py

# Of the acceptance suite the browser flows stay, with what fills their shop.
cd tooling/acceptance
git rm -rq recordings src/inventory src/seo e2e/admin.spec.ts e2e/storefront.spec.ts src/shop/start-shop.ts \
  src/recording/{compare,intended-differences,new-server,record}.ts \
  tests/{differences,new-server,normalize,read-page,recordings,settle-ties,todays-routes}.test.ts
git ls-files src/scenarios | grep -vE '/(fixtures|opening|scenario\.interface)\.ts$' | xargs git rm -q
node -e "
  const { readFileSync, writeFileSync } = require('node:fs');
  const file = JSON.parse(readFileSync('package.json', 'utf8'));
  for (const name of ['shop', 'inventory', 'record', 'compare', 'e2e', 'seo', 'test']) delete file.scripts[name];
  writeFileSync('package.json', JSON.stringify(file, null, 2) + '\n');"
cd ../..

git rm -q scripts/remove-old-shop.sh
echo 'Done. What still names the first shop:'
git grep -nI web-ecommerce -- . ':!docs/business' ':!docs/model-universe' | cut -c1-150 || true
