#!/bin/bash
# 잠그기(ops-install.sh)·되돌리기, 배포 중 보내기 막기, publish_live.sh
export DEBIAN_FRONTEND=noninteractive
apt-get install -y -qq sudo >/dev/null 2>&1
O="-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o BatchMode=yes"
g() { ssh $O -i /root/gate mmo@localhost "$@" 2>&1; }
bad=0
ok() { if eval "$2"; then echo "통과: $1"; else echo "실패: $1 → ${out:0:400}"; bad=1; fi; }
has() { [[ "$out" == *"$1"* ]]; }
cat >/usr/bin/docker <<'E'
#!/bin/bash
echo "docker $*" >>/tmp/docker.calls
case "$*" in *PROTOCOL*) echo "PROTOCOL_VERSION = 172";; *pg_dump*) echo PGDMPxx;; *psql*) echo row;; "inspect"*) echo "/x restarts=0";; *" up -d"*) sleep "${SLOW:-$(cat /tmp/slow 2>/dev/null || echo 0)}";; esac
E
K=/home/mmo/.ssh/authorized_keys; S=/etc/sudoers.d/90-cloud-init-users
ssh-keygen -q -t ed25519 -N '' -C pve-backup -f /root/back
ssh-keygen -q -t rsa -N '' -C other -f /root/other
{ cat /root/gate.pub; echo "command=\"/opt/mmo/deploy/pg-dump-backup.sh\",no-port-forwarding,no-pty $(cat /root/back.pub)"; } >$K
echo 'mmo ALL=(ALL) NOPASSWD:ALL' >$S; chmod 440 $S; cp $K /tmp/k0
rm -rf /usr/local/bin/mmo-ops /usr/local/lib/mmo-ops
fp=$(ssh-keygen -lf /root/gate.pub | awk '{print $2}')
I=/src/deploy/ops-install.sh
rm -rf /root/r; git init -q -b main /root/r; cd /root/r; git config user.email t@t; git config user.name t
mkdir -p deploy pc-release; echo a >docker-compose.yml; echo b >Dockerfile; touch pc-release/.gitkeep; cp /src/.gitignore .; git add -A; git commit -qm 1
git remote add prod ssh://mmo@localhost/opt/mmo; export GIT_SSH_COMMAND="ssh $O -i /root/gate"
out=$(g 'sudo -n id'); ok "잠그기 전: sudo 됨" 'has uid=0'
out=$(git push prod main 2>&1); ok "잠그기 전: 보내기" '[ -f /opt/mmo/Dockerfile ]'; sha=$(git rev-parse HEAD)
out=$(bash $I lock "$fp" 2>&1); ok "files 전에는 못 잠금" 'has "먼저 files" && cmp -s $K /tmp/k0'
out=$(bash $I files 2>&1); ok "설치" 'has 설치함'
out=$(bash $I lock "$fp" 2>&1); ok "approve 전에는 못 잠금" 'has approve && cmp -s $K /tmp/k0'
out=$(g "mmo-ops approve $sha"); ok "approve" 'has 받아들임'
out=$(bash $I lock "SHA256:$(printf 'A%.0s' $(seq 43))" 2>&1); ok "모르는 지문은 안 바꿈" 'has "0 개" && cmp -s $K /tmp/k0 && [ -f $S ]'
out=$(OPS_WAIT=2 bash $I lock "$fp" 2>&1); ok "확인이 없으면 스스로 되돌림" 'has "되돌렸어요" && cmp -s $K /tmp/k0 && [ -f $S ]'
out=$(g 'sudo -n id'); ok "되돌린 뒤 그대로 됨" 'has uid=0'
OPS_WAIT=60 bash $I lock "$fp" >/tmp/lk 2>&1 & p=$!; sleep 1; kill -HUP $p; wait $p; out=$(cat /tmp/lk); ok "도중에 접속이 끊기면 되돌림" 'has "되돌렸어요" && cmp -s $K /tmp/k0 && [ -f $S ]'
OPS_WAIT=30 bash $I lock "$fp" >/tmp/lk 2>&1 & p=$!; sleep 1; st=$(g "mmo-ops status"); wait $p; out=$(cat /tmp/lk); ok "확인이 오면 잠김" 'has 확인됐어요 && [ ! -f $S ] && [ "$(stat -c "%U %a" $K)" = "mmo 600" ]'
out=$st; ok "상태에 통신 번호, sudo 꺼짐" 'has "protocol 172" && ! has "암호 없는"'
out=$(g 'sudo -n id'); ok "잠근 뒤: 셸 막힘" '! has uid= && has "[mmo-ops]"'
out=$(ssh $O -i /root/gate mmo@localhost </dev/null 2>&1); ok "잠근 뒤: 말 없이 들어와도 막힘" 'has "[mmo-ops]"'
out=$(su mmo -c 'sudo -n id' 2>&1); ok "잠근 뒤: 암호 없는 sudo 없음" '! has uid=0'
out=$(ssh $O -i /root/back mmo@localhost 2>&1); ok "백업 열쇠는 그대로 덤프" 'has PGDMP && ! has row'
out=$(cat $K); ok "백업 열쇠의 다른 제한 유지" 'has "command=\"/usr/local/bin/mmo-pg-dump\",no-port-forwarding,no-pty ssh-ed25519"'
out=$(bash $I lock "$fp" 2>&1); ok "두 번 잠그지 않음" 'has "이미 잠겨"'
# 배포하는 동안 보내기
echo 4 >/tmp/slow; (g "deploy $sha" >/tmp/d1) & sleep 1.5; echo evil >docker-compose.yml; git commit -qam evil; out=$(git push prod main 2>&1); ok "막힘: 배포 중 보내기" 'has "배포가 돌고" && [ "$(cat /opt/mmo/docker-compose.yml)" = a ]'; wait; out=$(cat /tmp/d1); ok "그 배포는 끝까지" 'has 배포됨'; rm /tmp/slow; git reset -q --hard HEAD~1
echo '!.env' >Dockerfile.dockerignore; git add -A; git commit -qm x; git push -q prod main 2>/dev/null; out=$(g "deploy $(git rev-parse HEAD)"); ok "막힘(틀): Dockerfile.dockerignore" 'has approve'
git revert --no-edit HEAD >/dev/null; git push -q prod main 2>/dev/null
if [ -f /god/tools/publish_live.sh ]; then
# publish_live.sh (진짜 스크립트, 가짜 판)
G=/root/godot; mkdir -p $G/tools $G/scripts $G/build/live; cp /god/tools/publish_live.sh $G/tools/; cd $G; echo 'const PROTOCOL_VERSION := 172' >scripts/game.gd; git init -q; git config user.email t@t; git config user.name t; echo build >.gitignore; git add -A; git commit -qm 1
D=build/live; head -c 9000 /dev/urandom >$D/d; h=$(sha256sum $D/d | cut -c1-64); p=meadow-${h:0:12}.pck; mv $D/d $D/$p; echo zip >$D/Meadow.zip; sha256sum $D/Meadow.zip | cut -c1-64 >$D/Meadow.zip.sha256; echo i >$D/index.html; echo l >$D/THIRD_PARTY_LICENSES.txt
echo "{\"channel\":\"live\",\"commit\":\"$(git rev-parse --short HEAD)\",\"pck\":\"$p\",\"sha256\":\"$h\",\"stamp\":\"s\"}" >$D/version.json
export MEADOW_OPS_HOST=mmo@localhost MEADOW_OPS_KEY=/root/gate MEADOW_OPS_SSH="$O"
out=$(bash tools/publish_live.sh check 2>&1); ok "올리기 전 확인만" 'has "올릴 판" && [ ! -e /opt/mmo/pc-release/version.json ]'
out=$(bash tools/publish_live.sh 2>&1); ok "PC 운영판 올리기" 'has "올림 $p" && cmp -s $D/$p /opt/mmo/pc-release/$p && cmp -s $D/version.json /opt/mmo/pc-release/version.json'
sed -i 's/172/173/' scripts/game.gd; out=$(bash tools/publish_live.sh 2>&1); ok "통신 번호가 다르면 안 올림" 'has "통신 번호가 달라요"'; git checkout -q scripts
git commit -q --allow-empty -m 2; out=$(bash tools/publish_live.sh 2>&1); ok "만든 뒤 커밋이 바뀌면 안 올림" 'has "커밋이 바뀌었어요"'; git reset -q --hard HEAD~1
sed -i 's/"live"/"dev"/' $D/version.json; out=$(bash tools/publish_live.sh 2>&1); ok "운영판이 아니면 안 올림" 'has "운영판이 아니에요"'
fi
out=$(bash $I undo 2>&1); ok "되돌리기" 'has 되돌렸어요 && cmp -s $K /tmp/k0 && [ -f $S ]'
out=$(g 'sudo -n id'); ok "되돌린 뒤 예전처럼" 'has uid=0'
[ $bad = 0 ] && echo "== 모두 통과" || echo "== 실패 있음"
