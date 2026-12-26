#!/bin/bash
# 배포용 열쇠를 mmo-ops 문으로만 쓰게 하기 (운영 VM 에서 root 로, docs/DEPLOY.md "배포용 열쇠"). 사용자 승인 뒤에만.
#   sudo bash /opt/mmo/deploy/ops-install.sh files                : 문과 백업 스크립트를 저장소 밖에 설치 (여러 번 해도 됨)
#   sudo bash /opt/mmo/deploy/ops-install.sh lock <열쇠 지문>     : 그 열쇠를 문으로만, 백업 열쇠는 설치한 스크립트로, 암호 없는 sudo 끄기
#   bash ops-install.sh undo                                      : lock 하기 전으로 (root 로)
# lock 은 바꾼 뒤 그 열쇠로 `mmo-ops status` 가 들어올 때까지 기다리고, WAIT 초 안에 오지 않거나 접속이 끊기면 스스로 되돌림.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C.UTF-8
U=${OPS_USER:-mmo}
H=$(getent passwd "$U" | cut -d: -f6)
KEYS=$H/.ssh/authorized_keys
SUDO=/etc/sudoers.d/90-cloud-init-users
KEEP=/var/lib/mmo-ops-undo
WAIT=${OPS_WAIT:-180}
SRC=$(cd "$(dirname "$0")" && pwd)
die() { echo "[ops-install] $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "root 로 해 주세요."
[ -n "$H" ] || die "$U 사용자가 없어요."

put_keys() { install -o "$U" -g "$U" -m 600 "$1" "$KEYS.new" && mv -f "$KEYS.new" "$KEYS"; }
undo() {
  [ -f "$KEEP/authorized_keys" ] || die "되돌릴 것이 없어요."
  put_keys "$KEEP/authorized_keys"
  if [ -f "$KEEP/sudoers" ]; then install -o root -g root -m 440 "$KEEP/sudoers" "$SUDO"; fi
  echo "[ops-install] 잠그기 전으로 되돌렸어요."
}

case "${1:-}" in
files)
  install -o root -g root -m 755 "$SRC/mmo-ops" /usr/local/bin/mmo-ops
  install -o root -g root -m 755 "$SRC/pg-dump-backup.sh" /usr/local/bin/mmo-pg-dump
  install -d -o root -g root -m 755 /usr/local/lib/mmo-ops
  ln -sfn /usr/local/bin/mmo-ops /usr/local/lib/mmo-ops/pre-receive
  echo "[ops-install] 설치함"
  ;;
lock)
  fp=${2:-}
  [[ $fp =~ ^SHA256:[A-Za-z0-9+/]{43}$ ]] || die "열쇠 지문(ssh-keygen -lf <공개 열쇠>)을 적어 주세요."
  [ -x /usr/local/bin/mmo-ops ] && [ -x /usr/local/bin/mmo-pg-dump ] && [ -e /usr/local/lib/mmo-ops/pre-receive ] || die "먼저 files 를 해 주세요."
  [ -s "$H/.mmo-ops/frame" ] || die "먼저 mmo-ops approve <지금 커밋> 을 해 주세요."
  [ ! -e "$KEEP/locked" ] || die "이미 잠겨 있어요 (undo 뒤에 다시)."
  new=$(mktemp)
  hit=0
  while IFS= read -r line || [ -n "$line" ]; do
    if [[ $line == *ssh-* && $line != \#* ]]; then
      one=$(ssh-keygen -lf /dev/stdin <<<"$line" 2>/dev/null | awk '{print $2}') || one=""
      if [ "$one" = "$fp" ]; then
        # 앞에 붙은 옵션은 버리고 열쇠부터
        line="restrict,command=\"/usr/local/bin/mmo-ops\" $(grep -oE '(ssh-ed25519|ssh-rsa|ecdsa-[a-z0-9-]+) .*' <<<"$line")"
        hit=$((hit + 1))
      else
        line=${line//'command="/opt/mmo/deploy/pg-dump-backup.sh"'/'command="/usr/local/bin/mmo-pg-dump"'}
      fi
    fi
    printf '%s\n' "$line" >>"$new"
  done <"$KEYS"
  [ "$hit" = 1 ] || { rm -f "$new"; die "그 지문의 열쇠가 $hit 개예요. 바꾸지 않았어요."; }
  # 문을 거치지 않는 열쇠가 남으면 알림 (막지는 않음 — 비상용일 수 있음)
  awk '/ssh-|ecdsa-/ && !/^#/ && !/command="/ { print "[ops-install] 제한 없는 열쇠가 남아 있어요: " $NF }' "$new"
  install -d -m 700 "$KEEP"
  cp -p "$KEYS" "$KEEP/authorized_keys"
  rm -f "$KEEP/sudoers"
  if [ -f "$SUDO" ]; then cp -p "$SUDO" "$KEEP/sudoers"; fi
  log=$H/.mmo-ops/log
  before=$(grep -c ' status$' "$log" 2>/dev/null || true)
  done_ok=0
  trap '[ "$done_ok" = 1 ] || undo' EXIT
  trap 'exit 1' HUP INT TERM
  put_keys "$new"
  rm -f "$new" "$SUDO"
  echo "[ops-install] 잠갔어요. ${WAIT}초 안에 그 열쇠로 mmo-ops status 를 해 주세요."
  for _ in $(seq "$WAIT"); do
    now=$(grep -c ' status$' "$log" 2>/dev/null || true)
    if [ "${now:-0}" -gt "${before:-0}" ]; then
      done_ok=1
      touch "$KEEP/locked"
      echo "[ops-install] 확인됐어요. 끝."
      exit 0
    fi
    sleep 1
  done
  die "확인이 오지 않았어요."
  ;;
undo)
  undo
  rm -f "$KEEP/locked"
  ;;
*) die "files · lock <열쇠 지문> · undo" ;;
esac
