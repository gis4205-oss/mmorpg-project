#!/bin/sh
# Proxmox 본체의 백업 키 전용 (~mmo/.ssh/authorized_keys의 command=). /usr/local/bin/mmo-pg-dump 로 설치해서 씀 —
# 저장소 안의 것을 바로 부르면, 코드를 보낼 수 있는 열쇠로 이 파일을 바꿔 서버에서 돌릴 수 있음 (deploy/mmo-ops). DB 덤프를 표준 출력으로 내보내고,
# 끝까지 성공하면 그 시각을 ServerState 'lastBackup'에 남김 → 운영자 웹 대시보드 "DB 백업" (docs/DEPLOY.md)
# 표준 출력은 덤프 파일이 되므로 기록 쪽 출력은 모두 버림
set -e
docker exec mmo-prod-postgres-1 pg_dump -U mmo -d mmo --format=custom
docker exec mmo-prod-postgres-1 psql -U mmo -d mmo -qtAc \
  "insert into \"ServerState\" (key, value, \"updatedAt\") values ('lastBackup', to_jsonb(to_char(now() at time zone 'utc', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')), now()) on conflict (key) do update set value = excluded.value, \"updatedAt\" = now()" \
  >/dev/null 2>&1 || true
