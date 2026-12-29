#!/bin/sh
# Database dump + object storage archive into backups/<timestamp>/
set -eu
cd "$(dirname "$0")/.."
dir="backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$dir"
chmod 700 backups "$dir"
docker compose exec -T postgres pg_dump -U danesh -Fc danesh > "$dir/db.dump"
docker run --rm -v danesh_miniodata:/data:ro alpine:3.20 tar -C /data -cf - . > "$dir/objects.tar"
echo "$dir"
