#!/bin/sh
# Creates .env with random secrets. Existing files are never overwritten.
set -eu
cd "$(dirname "$0")/.."
[ -e .env ] && { echo ".env already exists"; exit 0; }
rand() { head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' | head -c "${1:-48}"; }
umask 077
for line in $(grep -E '^[A-Z_]+=' env.example); do
  key=${line%%=*}; value=${line#*=}
  case "$key" in
    SECRET_KEY|RUNNER_TOKEN|RENDERER_TOKEN) value=$(rand 48) ;;
    POSTGRES_PASSWORD|REDIS_PASSWORD|MINIO_SECRET_KEY|ADMIN_PASSWORD|SEED_PASSWORD) value=$(rand 24) ;;
    MINIO_ACCESS_KEY) value=danesh$(rand 8) ;;
  esac
  echo "$key=$value"
done > .env
echo "created .env (admin password is inside)"
