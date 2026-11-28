#!/bin/sh
# DB 백업: pg_dump → NAS 폴더, 오래된 백업 정리. cron에서 매일 실행 (docs/DEPLOY.md)
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] && . ./.env

BACKUP_DIR=${BACKUP_DIR:-/mnt/nas/mmo-backup}
KEEP_DAYS=${BACKUP_KEEP_DAYS:-14}
mkdir -p "$BACKUP_DIR"

file="$BACKUP_DIR/mmo-$(date +%Y%m%d-%H%M%S).dump"
# 다 써진 다음에만 .dump 이름이 붙도록 (중간에 끊긴 파일을 복구에 쓰지 않게)
docker compose exec -T postgres pg_dump -U mmo -d mmo --format=custom > "$file.part"
mv "$file.part" "$file"
echo "backup: $file ($(du -h "$file" | cut -f1))"

find "$BACKUP_DIR" -name 'mmo-*.dump' -mtime +"$KEEP_DAYS" -print -delete
