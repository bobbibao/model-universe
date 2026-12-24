#!/usr/bin/env bash
# What the Agent Server needs in the platform's database server (infra/compose.yaml, service agent-setup). Safe to repeat.
set -euo pipefail
: "${CI_READER_PASSWORD:?set it in infra/.env.platform}" "${SHOP_AGENT_PASSWORD:?set it in infra/.env.platform}"
cd "$(dirname "$0")"
psql --quiet -d model_universe -v web_role="$PGUSER" -v ci_reader_password="$CI_READER_PASSWORD" -f ci_reader.sql
psql --quiet -d postgres -v agent_password="$SHOP_AGENT_PASSWORD" -f shop_agent.sql
# The agent's role is no superuser and cannot create extensions itself.
psql --quiet -d shop_agent -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS vector'
