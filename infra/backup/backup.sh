#!/usr/bin/env bash
# Saves the databases once a night (infra/compose.yaml, profile `backup`), and at once when a night was missed.
#   backup.sh        wait for the hour, every day
#   backup.sh once   save them now
# Only the private key, which is not on this server, can read what goes out.
set -euo pipefail
cd "$(dirname "$0")"
source ./storage.sh
: "${BACKUP_PUBLIC_KEY:?set it in infra/.env.platform}" "${BACKUP_AT:=02:00}"

query() { psql --quiet --no-align --tuples-only -v ON_ERROR_STOP=1 "$@"; }

# The dump and the numbers of rows see the same moment, however busy the shop is.
save_database() {
  local database=$1 folder=$2 snapshot
  coproc session { query -d "$database"; }
  local session_pid=$! input=${session[1]}
  echo 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT pg_export_snapshot();' >&"$input"
  read -r -t 60 snapshot <&"${session[0]}"
  pg_dump --format=custom --snapshot="$snapshot" --file="$folder/$database.dump" "$database"
  printf '%s\n' "\\o $folder/$database.rows" '\i count-rows.sql' '\q' >&"$input"
  wait "$session_pid"
  # An archive that cannot be read is not a backup.
  pg_restore --list "$folder/$database.dump" >/dev/null
}

save_all() {
  local name folder file database month
  name="model-universe-$(date --utc +%Y%m%dT%H%M%SZ).tar.age"
  # What a stopped run left behind.
  rm -rf /work/*
  folder=/work/databases
  file="/work/$name"
  mkdir "$folder"
  for database in model_universe shop_agent; do
    [[ "$(query -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$database'")" == 1 ]] || continue
    save_database "$database" "$folder"
  done
  tar --create --directory "$folder" . | age --encrypt --recipient "$BACKUP_PUBLIC_KEY" --output "$file"
  rm -rf "$folder"
  (cd /work && sha256sum "$name" >"$name.sha256")

  rclone copy /work "store:$BACKUP_BUCKET/daily"
  # The first one of a month is also kept for a year.
  month=$(date --utc +%Y%m)
  if [[ -z "$(rclone lsf --recursive --files-only --include "/monthly/model-universe-$month*" "store:$BACKUP_BUCKET")" ]]; then
    rclone copy /work "store:$BACKUP_BUCKET/monthly"
  fi
  rclone check --one-way /work "store:$BACKUP_BUCKET/daily"

  # Last: the worker tells the owner when no new line comes.
  query -d model_universe -c "INSERT INTO platform.backup_run (name, size_bytes, sha256, finished_at)
    VALUES ('$name', $(stat --format=%s "$file"), '$(cut -d' ' -f1 "$file.sha256")', now())"
  rm -rf /work/*
  echo "Saved $name."
}

# The last time it should have run.
last_slot() {
  local today
  today=$(date --date="today $BACKUP_AT" +%s)
  if ((today <= $(date +%s))); then echo "$today"; else date --date="yesterday $BACKUP_AT" +%s; fi
}
is_due() {
  [[ "$(query -d model_universe -c "SELECT count(*) FROM platform.backup_run WHERE finished_at >= to_timestamp($(last_slot))")" == 0 ]]
}

case "${1:-}" in
once) save_all ;;
'')
  while true; do
    # In a process of its own, so that its first failure ends it.
    if is_due && ! ./backup.sh once; then
      echo 'The backup failed; the next try is in 30 minutes.' >&2
      sleep 1800
    fi
    sleep 60
  done
  ;;
*)
  echo 'Usage: backup.sh [once]' >&2
  exit 2
  ;;
esac
