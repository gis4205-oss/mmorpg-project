#!/bin/sh
# DB 복구: 백업 파일을 지금 DB에 덮어씀. 사용: deploy/restore.sh /mnt/nas/mmo-backup/mmo-....dump
# ⚠ 현재 DB 내용이 백업 시점으로 바뀝니다. 먼저 지금 DB를 한 번 더 백업해 두세요.
set -eu
cd "$(dirname "$0")/.."
file=${1:?사용법: deploy/restore.sh <백업 파일>}
[ -f "$file" ] || { echo "파일이 없습니다: $file" >&2; exit 1; }

echo "게임 서버를 멈추고 $file 로 복구합니다..."
docker compose stop server
docker compose exec -T postgres pg_restore -U mmo -d mmo --clean --if-exists --no-owner < "$file"
docker compose start server
echo "복구 완료. 로그인해서 확인해 보세요."
