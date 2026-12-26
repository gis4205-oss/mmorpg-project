#!/bin/bash
# 배포용 열쇠를 mmo-ops 문으로만 쓰게 하기 (운영 VM 에서 root 로, docs/DEPLOY.md "배포용 열쇠"). 사용자 승인 뒤에만.
# files 가 이 파일도 /usr/local/sbin/mmo-ops-install 로 복사함 — 그 뒤로는 그 복사본만 씀.
# 저장소(/opt/mmo) 안의 것은 배포 열쇠로 바꿀 수 있으므로 root 로 돌리면 안 됨.
#   files <커밋 40자>                    : 그 커밋의 문·백업·설치 스크립트를 저장소 밖에 (확인한 커밋만)
#   lock <배포 열쇠 지문> <백업 열쇠 지문>: 배포 열쇠는 문으로만, 백업 열쇠는 설치한 스크립트로, 암호 없는 sudo 끄기
#   undo [sudo]                          : 배포 열쇠의 제한을 풂 (sudo 를 붙이면 암호 없는 sudo 도). 그 사이 지운 열쇠는 되살리지 않음
#   open <공개 열쇠> · close             : DB 복구만 되는 임시 열쇠를 더하기 · 빼기
# lock 은 바꾼 뒤 그 열쇠로 확인값이 돌아올 때까지 기다리고, WAIT 초 안에 오지 않거나 끊기면 스스로 되돌림.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C.UTF-8
U=${OPS_USER:-mmo}
ROOT=/opt/mmo
KEEP=/var/lib/mmo-ops-undo
SUDO=/etc/sudoers.d/90-cloud-init-users
WAIT=${OPS_WAIT:-180}
GATE='restrict,command="/usr/local/bin/mmo-ops"'
DUMP='command="/usr/local/bin/mmo-pg-dump"'
TOKEN=/run/mmo-ops-lock.token
RESTORE='restrict,command="/usr/local/bin/mmo-ops restore-db"'
die() { echo "[ops-install] $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "root 로 해 주세요."
H=$(getent passwd "$U" | cut -d: -f6)
[ -n "$H" ] || die "$U 사용자가 없어요."
KEYS=$H/.ssh/authorized_keys
exec 8>/run/mmo-ops-install.lock
flock -n 8 || die "다른 설치·잠그기가 돌고 있어요."

put_keys() { install -o "$U" -g "$U" -m 600 "$1" "$KEYS.new" && mv -f "$KEYS.new" "$KEYS"; }
# 열쇠 줄의 지문 (열쇠가 아니면 빈칸)
fp_of() { [[ $1 == \#* ]] || ssh-keygen -lf /dev/stdin <<<"$1" 2>/dev/null | awk '{ print $2 }' || true; }
# 앞의 옵션을 뺀 열쇠
body_of() { grep -oE '(sk-)?(ssh|ecdsa)-[A-Za-z0-9@.-]+ AAAA.*$' <<<"$1"; }

case "${1:-}" in
files)
  sha=${2:-}
  [[ $sha =~ ^[0-9a-f]{40}$ ]] || die "확인한 커밋을 40자로 적어 주세요."
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  command -v openssl >/dev/null || die "openssl 이 없어요 (PC 운영판의 서명 확인에 씀)."
  for f in mmo-ops pg-dump-backup.sh ops-install.sh pc_sign.pub; do
    runuser -u "$U" -- git -C "$ROOT" show "$sha:deploy/$f" >"$tmp/$f"
    [ -s "$tmp/$f" ] || die "$f 를 읽지 못했어요."
    if [ "$f" = pc_sign.pub ]; then openssl pkey -pubin -in "$tmp/$f" -noout; else bash -n "$tmp/$f"; fi || die "$f 가 이상해요."
  done
  install -o root -g root -m 755 "$tmp/mmo-ops" /usr/local/bin/mmo-ops
  install -o root -g root -m 755 "$tmp/pg-dump-backup.sh" /usr/local/bin/mmo-pg-dump
  install -o root -g root -m 755 "$tmp/ops-install.sh" /usr/local/sbin/mmo-ops-install
  install -d -o root -g root -m 755 /usr/local/lib/mmo-ops
  install -o root -g root -m 644 "$tmp/pc_sign.pub" /usr/local/lib/mmo-ops/pc_sign.pub
  ln -sfn /usr/local/bin/mmo-ops /usr/local/lib/mmo-ops/pre-receive
  echo "[ops-install] 설치함 ${sha:0:7}"
  ;;
lock)
  fp=${2:-} back=${3:-}
  re='^SHA256:[A-Za-z0-9+/]{43}$'
  [[ $fp =~ $re && $back =~ $re ]] || die "배포 열쇠와 백업 열쇠의 지문(ssh-keygen -lf <공개 열쇠>)을 차례로 적어 주세요."
  [ "$fp" != "$back" ] || die "두 지문이 같아요."
  [ -x /usr/local/bin/mmo-ops ] && [ -x /usr/local/bin/mmo-pg-dump ] && [ -x /usr/local/sbin/mmo-ops-install ] &&
    [ -e /usr/local/lib/mmo-ops/pre-receive ] || die "먼저 files 를 해 주세요."
  [ -s "$H/.mmo-ops/frame" ] || die "먼저 mmo-ops approve <지금 커밋> 을 해 주세요."
  # 원본이 남아 있으면 이미 잠겼거나 하다 만 것: 덮어쓰면 되돌릴 수 없으므로 멈춤
  [ ! -e "$KEEP" ] || die "이미 잠겼거나 하다 만 잠그기가 있어요. 먼저 undo sudo 를 해 주세요."
  new=$(mktemp)
  nd=0 nb=0 orig=""
  while IFS= read -r line || [ -n "$line" ]; do
    one=$(fp_of "$line")
    if [ -n "$one" ] && [ "$one" = "$fp" ]; then
      orig=$line
      line="$GATE $(body_of "$line")"
      [ "$(fp_of "$line")" = "$fp" ] || die "배포 열쇠 줄을 바꾸지 못했어요. 그대로 뒀어요."
      nd=$((nd + 1))
    elif [ -n "$one" ] && [ "$one" = "$back" ]; then
      line=$(sed -E 's|command="/opt/mmo/deploy/pg-dump-backup\.sh"|command="/usr/local/bin/mmo-pg-dump"|' <<<"$line")
      [[ $line == *"$DUMP"* && $(fp_of "$line") = "$back" ]] || die "백업 열쇠의 명령이 예상과 달라요. 그대로 뒀어요."
      nb=$((nb + 1))
    elif [ -n "$one" ] && [[ $line != *command=\"* ]]; then
      echo "[ops-install] 제한 없는 다른 열쇠가 남아 있어요: $one"
    fi
    printf '%s\n' "$line" >>"$new"
  done <"$KEYS"
  [ "$nd" = 1 ] && [ "$nb" = 1 ] || die "배포 열쇠 $nd 개, 백업 열쇠 $nb 개를 찾았어요 (하나씩이어야 함). 그대로 뒀어요."
  # 원본을 다 적은 뒤에만 바꾸기 시작
  rm -rf "$KEEP.tmp"
  install -d -m 700 "$KEEP.tmp"
  cp -p "$KEYS" "$KEEP.tmp/authorized_keys"
  printf '%s\n' "$orig" >"$KEEP.tmp/line"
  printf '%s\n' "$fp" >"$KEEP.tmp/fp"
  if [ -f "$SUDO" ]; then cp -p "$SUDO" "$KEEP.tmp/sudoers"; fi
  sync
  mv "$KEEP.tmp" "$KEEP"
  ok=0
  revert() {
    [ "$ok" = 1 ] && return
    rm -f "$TOKEN"
    put_keys "$KEEP/authorized_keys"
    if [ -f "$KEEP/sudoers" ]; then install -o root -g root -m 440 "$KEEP/sudoers" "$SUDO"; fi
    rm -rf "$KEEP"
    echo "[ops-install] 잠그기 전으로 되돌렸어요."
  }
  trap revert EXIT
  trap 'exit 1' HUP INT TERM PIPE
  rm -f "$H/.mmo-ops/confirm"
  token=$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')
  # 문이 견줄 지문만 적음 (확인값 자체는 이 화면에만)
  sha256sum <<<"$token" | cut -c1-64 >"$TOKEN"
  chmod 644 "$TOKEN"
  put_keys "$new"
  rm -f "$new" "$SUDO"
  echo "[ops-install] 잠갔어요. ${WAIT}초 안에 배포 열쇠로: mmo-ops confirm $token"
  for _ in $(seq "$WAIT"); do
    if [ "$(cat "$H/.mmo-ops/confirm" 2>/dev/null)" = "$token" ]; then
      ok=1
      echo ok >"$TOKEN"
      echo "[ops-install] 확인됐어요. 끝."
      exit 0
    fi
    sleep 1
  done
  die "확인이 오지 않았어요."
  ;;
undo)
  [ -f "$KEEP/fp" ] || die "되돌릴 것이 없어요."
  fp=$(cat "$KEEP/fp")
  new=$(mktemp)
  n=0
  while IFS= read -r line || [ -n "$line" ]; do
    if [ "$(fp_of "$line")" = "$fp" ]; then
      line=$(cat "$KEEP/line")
      n=$((n + 1))
    fi
    printf '%s\n' "$line" >>"$new"
  done <"$KEYS"
  put_keys "$new"
  rm -f "$new"
  [ "$n" -gt 0 ] && echo "[ops-install] 배포 열쇠의 제한을 풀었어요." || echo "[ops-install] 배포 열쇠는 이미 지워져 있어서 되살리지 않았어요."
  if [ "${2:-}" = sudo ] && [ -f "$KEEP/sudoers" ]; then
    install -o root -g root -m 440 "$KEEP/sudoers" "$SUDO"
    echo "[ops-install] 암호 없는 sudo 를 다시 켰어요."
  fi
  rm -rf "$KEEP"
  ;;
open)
  key=${2:-}
  [[ $key =~ ^ssh-ed25519\ AAAA[A-Za-z0-9+/=]+(\ [A-Za-z0-9@._-]+)?$ ]] && [ -n "$(fp_of "$key")" ] || die "ssh-ed25519 공개 열쇠 한 줄을 적어 주세요."
  ! grep -qF "${key#ssh-ed25519 }" "$KEYS" || die "이미 있는 열쇠예요."
  new=$(mktemp)
  { cat "$KEYS"; [ -z "$(tail -c1 "$KEYS")" ] || echo; printf '%s %s\n' "$RESTORE" "$key"; } >"$new"
  put_keys "$new"
  rm -f "$new"
  echo "[ops-install] DB 복구만 되는 열쇠를 더했어요. 끝나면 close."
  ;;
close)
  new=$(mktemp)
  grep -vF "$RESTORE " "$KEYS" >"$new" || true
  [ -s "$new" ] || die "남는 열쇠가 없어서 그만뒀어요."
  put_keys "$new"
  rm -f "$new"
  echo "[ops-install] 임시 열쇠를 뺐어요."
  ;;
*) die "files <커밋> · lock <배포 지문> <백업 지문> · undo [sudo] · open <공개 열쇠> · close" ;;
esac
