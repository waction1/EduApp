#!/bin/sh
# usage: scripts/restore.sh backups/<timestamp>   (replaces current data)
set -eu
cd "$(dirname "$0")/.."
dir=${1:?backup directory required}
docker compose stop api worker minio
docker compose exec -T postgres pg_restore -U danesh -d danesh --clean --if-exists < "$dir/db.dump"
docker run --rm -i -v danesh_miniodata:/data alpine:3.20 sh -c 'rm -rf /data/* /data/.[!.]* && tar -C /data -xf -' < "$dir/objects.tar"
docker compose up -d
