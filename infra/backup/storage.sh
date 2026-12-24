# The bucket as the rclone remote `store:`, for backup.sh and restore.sh.
: "${BACKUP_S3_ENDPOINT:?set it in infra/.env.platform}" "${BACKUP_BUCKET:?set it in infra/.env.platform}"
export RCLONE_CONFIG_STORE_TYPE=s3
export RCLONE_CONFIG_STORE_PROVIDER=Cloudflare
export RCLONE_CONFIG_STORE_REGION=auto
export RCLONE_CONFIG_STORE_ENDPOINT="$BACKUP_S3_ENDPOINT"
export RCLONE_CONFIG_STORE_ACCESS_KEY_ID="${BACKUP_ACCESS_KEY_ID:?set it in infra/.env.platform}"
export RCLONE_CONFIG_STORE_SECRET_ACCESS_KEY="${BACKUP_SECRET_ACCESS_KEY:?set it in infra/.env.platform}"
# The token may use the bucket, not ask for the list of them or create one.
export RCLONE_CONFIG_STORE_NO_CHECK_BUCKET=true
export RCLONE_CONFIG=/dev/null
