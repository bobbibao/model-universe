#!/usr/bin/env bash
# Loads a backup into a database server without tables and compares the number of rows. See docs/RUNBOOK.md.
#   restore.sh [name] < private-key.txt     the newest backup, or the one with this name
set -euo pipefail
cd "$(dirname "$0")"
source ./storage.sh

query() { psql --quiet --no-align --tuples-only -v ON_ERROR_STOP=1 "$@"; }
fail() {
  echo "FAILED: $*" >&2
  exit 1
}

rm -rf /work/*
path=$(rclone lsf --recursive --files-only --include "/*/${1:-model-universe-*.tar.age}" "store:$BACKUP_BUCKET" |
  sort --field-separator=/ --key=2 | tail -1)
[[ -n "$path" ]] || fail 'the bucket has no such backup'
name=$(basename "$path")
echo "Restoring $name."
rclone copy --include "$name" --include "$name.sha256" "store:$BACKUP_BUCKET/$(dirname "$path")" /work
(cd /work && sha256sum --check --quiet "$name.sha256") || fail 'the file changed since it was saved'
mkdir /work/databases
# The private key comes from the standard input and is never written anywhere.
age --decrypt --identity - "/work/$name" | tar --extract --directory /work/databases
rm "/work/$name"

# Tables belong to these roles or grant them something. `agent-setup` gives them their passwords at the next start.
for role in ci_reader shop_agent; do
  [[ "$(query -d postgres -c "SELECT 1 FROM pg_roles WHERE rolname = '$role'")" == 1 ]] ||
    query -d postgres -c "CREATE ROLE $role NOLOGIN"
done

for dump in /work/databases/*.dump; do
  database=$(basename "$dump" .dump)
  if [[ "$(query -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$database'")" != 1 ]]; then
    query -d postgres -c "CREATE DATABASE $database OWNER $database"
  fi
  [[ -z "$(query -d "$database" -f count-rows.sql)" ]] || fail "$database has tables already; restore into an empty one"
  pg_restore --exit-on-error --single-transaction --dbname="$database" "$dump"
  query -d "$database" -f count-rows.sql | diff "/work/databases/$database.rows" - ||
    fail "$database does not have the rows that were saved"
  echo "$database: $(wc -l <"/work/databases/$database.rows") tables, all with the rows that were saved."
done
rm -rf /work/*
