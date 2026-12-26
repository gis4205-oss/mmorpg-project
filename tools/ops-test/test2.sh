#!/bin/bash
# 잠그기(ops-install.sh)·되돌리기, 배포 중 보내기 막기, publish_live.sh
export DEBIAN_FRONTEND=noninteractive
apt-get install -y -qq sudo >/dev/null 2>&1
O="-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o BatchMode=yes"
g() { ssh $O -i /root/gate mmo@localhost "$@" 2>&1; }
bad=0
ok() { if eval "$2"; then echo "통과: $1"; else echo "실패: $1 → ${out:0:400}"; bad=1; fi; }
has() { [[ "$out" == *"$1"* ]]; }
K=/home/mmo/.ssh/authorized_keys; S=/etc/sudoers.d/90-cloud-init-users
ssh-keygen -q -t ed25519 -N '' -C pve-backup -f /root/back
ssh-keygen -q -t rsa -N '' -C other -f /root/other
{ cat /root/gate.pub; echo "command=\"/opt/mmo/deploy/pg-dump-backup.sh\",no-port-forwarding,no-pty $(cat /root/back.pub)"; } >$K
echo 'mmo ALL=(ALL) NOPASSWD:ALL' >$S; chmod 440 $S; cp $K /tmp/k0
bfp=$(ssh-keygen -lf /root/back.pub | awk '{print $2}')
rm -rf /usr/local/bin/mmo-ops /usr/local/lib/mmo-ops
fp=$(ssh-keygen -lf /root/gate.pub | awk '{print $2}')
I=/src/deploy/ops-install.sh
L=/usr/local/sbin/mmo-ops-install
rm -rf /root/r; git init -q -b main /root/r; cd /root/r; git config user.email t@t; git config user.name t
mkdir -p deploy pc-release; cp /src/deploy/{mmo-ops,ops-install.sh,pg-dump-backup.sh} deploy/; cp /root/sign.pub deploy/pc_sign.pub; echo a >docker-compose.yml; echo b >Dockerfile; touch pc-release/.gitkeep; cp /src/.gitignore .; git add -A; git commit -qm 1
git remote add prod ssh://mmo@localhost/opt/mmo; export GIT_SSH_COMMAND="ssh $O -i /root/gate"
out=$(g 'sudo -n id'); ok "잠그기 전: sudo 됨" 'has uid=0'
out=$(git push prod main 2>&1); ok "잠그기 전: 보내기" '[ -f /opt/mmo/Dockerfile ]'; sha=$(git rev-parse HEAD)
same() { cmp -s $K /tmp/k0 && [ -f $S ] && [ ! -e /var/lib/mmo-ops-undo ]; }
out=$(bash $I lock "$fp" "$bfp" 2>&1); ok "files 전에는 못 잠금" 'has "먼저 files" && same'
out=$(bash $I files HEAD 2>&1); ok "커밋을 40자로 적어야 설치" 'has 40자 && [ ! -e $L ]'
out=$(bash $I files $sha 2>&1); ok "설치" 'has 설치함 && [ "$(stat -c "%U %a" $L)" = "root 755" ]'
out=$($L lock "$fp" "$bfp" 2>&1); ok "approve 전에는 못 잠금" 'has approve && same'
out=$(g "mmo-ops approve $sha"); ok "approve" 'has 받아들임'
no="SHA256:$(printf 'A%.0s' $(seq 43))"
out=$($L lock "$no" "$bfp" 2>&1); ok "모르는 배포 지문은 안 바꿈" 'has "배포 열쇠 0" && same'
out=$($L lock "$fp" "$no" 2>&1); ok "모르는 백업 지문은 안 바꿈" 'has "백업 열쇠 0" && same'
out=$($L lock "$bfp" "$fp" 2>&1); ok "두 지문을 바꿔 적으면 안 바꿈" 'has "그대로 뒀어요" && same'
out=$($L lock "$fp" "$fp" 2>&1); ok "같은 지문은 안 바꿈" 'has "같아요" && same'
out=$(OPS_WAIT=2 $L lock "$fp" "$bfp" 2>&1); ok "확인이 없으면 스스로 되돌림" 'has "되돌렸어요" && same'
out=$(g 'sudo -n id'); ok "되돌린 뒤 그대로 됨" 'has uid=0'
OPS_WAIT=60 $L lock "$fp" "$bfp" >/tmp/lk 2>&1 & p=$!; sleep 1; out=$($L lock "$fp" "$bfp" 2>&1); ok "겹쳐 잠그지 않음" 'has "돌고 있어요"'; g "mmo-ops status" >/dev/null; ssh $O -i /root/back mmo@localhost >/dev/null 2>&1; sleep 2; ok "상태 조회나 백업 접속은 확인이 아님" 'kill -0 $p'; kill -HUP $p; wait $p; out=$(cat /tmp/lk); ok "도중에 접속이 끊기면 되돌림" 'has "되돌렸어요" && same'
OPS_WAIT=60 $L lock "$fp" "$bfp" >/tmp/lk 2>&1 & p=$!; sleep 1; kill -9 $p; wait $p 2>/dev/null; sleep 1.2; out=$($L lock "$fp" "$bfp" 2>&1); ok "강제로 꺼진 뒤 다시 잠가도 원본을 덮지 않음" 'has "하다 만" && cmp -s /var/lib/mmo-ops-undo/authorized_keys /tmp/k0'
out=$($L undo sudo 2>&1); ok "그때는 undo 로 되돌림" '[ "$(head -1 $K)" = "$(head -1 /tmp/k0)" ] && [ -f $S ]'; cp /tmp/k0 $K
OPS_WAIT=30 $L lock "$fp" "$bfp" >/tmp/lk 2>&1 & p=$!; sleep 1; tok=$(grep -oE 'confirm [0-9a-f]{16}' /tmp/lk); out=$(g "mmo-ops confirm 0123456789abcdef"); sleep 1.5; ok "틀린 확인값은 안 됨" 'has "확인값이 다르거나" && kill -0 $p'; c=$(g "mmo-ops $tok"); wait $p; out="$c $(cat /tmp/lk)"; ok "확인이 오면 잠김" 'has "확인됨: 잠겼어요" && has 확인됐어요 && [ ! -f $S ] && [ "$(stat -c "%U %a" $K)" = "mmo 600" ]'
out=$(g "mmo-ops status"); ok "상태에 통신 번호, sudo 꺼짐" 'has "protocol 172" && ! has "암호 없는"'
out=$(g 'sudo -n id'); ok "잠근 뒤: 셸 막힘" '! has uid= && has "[mmo-ops]"'
out=$(ssh $O -i /root/gate mmo@localhost </dev/null 2>&1); ok "잠근 뒤: 말 없이 들어와도 막힘" 'has "[mmo-ops]"'
out=$(su mmo -c 'sudo -n id' 2>&1); ok "잠근 뒤: 암호 없는 sudo 없음" '! has uid=0'
out=$(ssh $O -i /root/back mmo@localhost 2>&1); ok "백업 열쇠는 그대로 덤프" 'has PGDMP && ! has row'
out=$(cat $K); ok "백업 열쇠의 다른 제한 유지" 'has "command=\"/usr/local/bin/mmo-pg-dump\",no-port-forwarding,no-pty ssh-ed25519"'
out=$($L lock "$fp" "$bfp" 2>&1); ok "두 번 잠그지 않음" 'has "이미 잠겼"'
# 배포하는 동안 보내기
echo 4 >/tmp/slow; (g "deploy $sha" >/tmp/d1) & sleep 1.5; echo evil >docker-compose.yml; git commit -qam evil; out=$(git push prod main 2>&1); ok "막힘: 배포 중 보내기" 'has "배포가 돌고" && [ "$(cat /opt/mmo/docker-compose.yml)" = a ]'; wait; out=$(cat /tmp/d1); ok "그 배포는 끝까지" 'has 배포됨'; rm /tmp/slow; git reset -q --hard HEAD~1
echo '!.env' >Dockerfile.dockerignore; git add -A; git commit -qm x; git push -q prod main 2>/dev/null; out=$(g "deploy $(git rev-parse HEAD)"); ok "막힘(틀): Dockerfile.dockerignore" 'has approve'
git revert --no-edit HEAD >/dev/null; git push -q prod main 2>/dev/null
if [ -f /god/tools/publish_live.sh ]; then
# publish_live.sh (진짜 스크립트, 가짜 판)
apt-get install -y -qq openssl >/dev/null 2>&1
G=/root/godot; mkdir -p $G/tools $G/launcher $G/build/live; cp /god/tools/publish_live.sh $G/tools/; cd $G
cp /root/sign.pub launcher/pc_sign.pub
git init -q; git config user.email t@t; git config user.name t; echo build >.gitignore; git add -A; git commit -qm 1
D=build/live; P=/opt/mmo/pc-release/current
mk() { # 도장 통신번호 [커밋]
  set -- "${1%-a}-${3:-$(git rev-parse --short HEAD)}" "$2" "${3:-}"
  rm -f $D/meadow-*; head -c 9000 /dev/urandom >$D/d; h=$(sha256sum $D/d | cut -c1-64); p=meadow-${h:0:12}.pck; mv $D/d $D/$p; echo zip >$D/Meadow.zip; sha256sum $D/Meadow.zip | cut -c1-64 >$D/Meadow.zip.sha256; echo i >$D/index.html; echo l >$D/THIRD_PARTY_LICENSES.txt
  sig=$(printf 'meadow-pc-live|%s|9000|%s|264192|%s|%s' $p $h "$1" "$2" | openssl dgst -sha256 -sign /root/sign.key | base64 -w0)
  echo "{\"channel\":\"live\",\"commit\":\"${3:-$(git rev-parse --short HEAD)}\",\"engine\":264192,\"pck\":\"$p\",\"protocol\":$2,\"sha256\":\"$h\",\"sig\":\"$sig\",\"size\":9000,\"stamp\":\"$1\"}" >$D/version.json; }
export MEADOW_OPS_HOST=mmo@localhost MEADOW_OPS_KEY=/root/gate MEADOW_OPS_SSH="$O"
pub() { out=$(bash tools/publish_live.sh "$@" 2>&1); }
mk 2026-12-20T10:00:00Z-a 172
pub check; ok "올리기 전 확인만" 'has "올릴 판" && [ ! -e $P ]'
pub --check; ok "잘못 적은 인자는 안 올림" 'has "쓰는 법" && [ ! -e $P ]'
pub; ok "PC 운영판 올리기" 'has "올림 $p" && cmp -s $D/$p $P/$p && cmp -s $D/version.json $P/version.json'; p1=$p
mk 2026-12-20T11:00:00Z-a 173; pub; ok "통신 번호가 다르면 안 올림" 'has "통신 번호가 달라요"'
mk 2026-12-20T09:00:00Z-a 172; pub check; ok "더 오래된 판은 안 올림" 'has "더 새것"'
mk 2026-12-20T11:00:00Z-a 172 abc1234; pub; ok "다른 커밋으로 만들었으면 안 올림" 'has "커밋이 바뀌었어요"'
mk 2026-12-20T11:00:00Z-a 172; sed -i "s/\"commit\":\"[^\"]*\"/\"commit\":\"$(git rev-parse --short HEAD)\"/;s/Z-[0-9a-f]*/Z-abc1234/" $D/version.json; pub; ok "커밋 칸만 고친 판은 안 올림" 'has "커밋이 바뀌었어요"'
mk 2026-12-20T11:00:00Z-a 172; sed -i 's/"protocol":172/"protocol":171/' $D/version.json; pub; ok "서명과 다르면 안 올림" 'has "서명이 맞지"'
mk 2026-12-20T11:00:00Z-a 172; sed -i 's/"live"/"dev"/' $D/version.json; pub; ok "운영판이 아니면 안 올림" 'has "운영판이 아니에요"'
ok "그동안 서버의 판은 그대로" 'grep -q $p1 $P/version.json'
# 바꿔 끼운 뒤 답만 끊김
mk 2026-12-20T12:00:00Z-a 172; mkdir -p /root/bin; printf '#!/bin/bash\n/usr/bin/ssh "$@"; r=$?; [[ "$*" == *pc-publish* ]] && exit 255; exit $r\n' >/root/bin/ssh; chmod +x /root/bin/ssh
out=$(PATH=/root/bin:$PATH bash tools/publish_live.sh 2>&1); ok "답만 끊기면 다시 물어 확인" 'has "바뀌어 있어요: $p" && grep -q $p $P/version.json'
fi
# DB 복구만 되는 임시 열쇠
ssh-keygen -q -t ed25519 -N '' -C mmo-restore -f /root/rest
out=$($L open "$(cat /root/rest.pub)" 2>&1); ok "복구 열쇠 더하기" 'has 더했어요'
R() { ssh $O -i /root/rest mmo@localhost "$@" 2>&1; }
out=$(echo nope | R); ok "덤프가 아니면 안 바꿈" 'has "아무것도 바꾸지" && ! grep -q "docker stop" /tmp/docker.calls'
out=$(echo PGDMP-real | R); ok "DB 되살리기" 'has 되살렸어요 && grep -q PGDMP-real /tmp/restored && [ "$(grep -E "^docker (stop|start)" /tmp/docker.calls | tr "\n" " ")" = "docker stop mmo-prod-server-1 docker start mmo-prod-server-1 " ] && ! ls /home/mmo/.mmo-ops/restore.* 2>/dev/null'
out=$(R id </dev/null); ok "복구 열쇠로 다른 것은 못 함" '! has uid= && has "DB 복구만"'
for c in "mmo-ops status" "deploy $sha" "git-receive-pack '/opt/mmo'" "restore-db"; do out=$(R "$c" </dev/null); ok "복구 열쇠로 막힘: $c" 'has "DB 복구만"'; done
out=$($L close 2>&1); out="$out $(echo PGDMP | R)"; ok "복구 열쇠 빼기" 'has 뺐어요 && has denied'
out=$(su mmo -c 'mmo-ops admin 목록' 2>&1); ok "비상 길의 admin" 'grep -q "run --rm -T migrate .* admin 목록" /tmp/docker.calls'
(flock 9; sleep 3) 9>/home/mmo/.mmo-ops/lock & sleep 0.5; out=$(su mmo -c 'mmo-ops admin 목록' 2>&1); ok "보내는 중에는 admin 안 함" 'has "돌고 있어요"'; wait
# 되돌리기
out=$($L undo 2>&1); ok "되돌리기: 열쇠만" 'has 풀었어요 && [ "$(head -1 $K)" = "$(head -1 /tmp/k0)" ] && [ ! -f $S ]'
out=$(ssh $O -i /root/back mmo@localhost 2>&1); ok "되돌린 뒤에도 백업 됨" 'has PGDMP'
OPS_WAIT=30 $L lock "$fp" "$bfp" >/tmp/lk 2>&1 & p=$!; sleep 1; g "mmo-ops $(grep -oE 'confirm [0-9a-f]{16}' /tmp/lk)" >/dev/null; wait $p; sed -i 1d $K; out=$($L undo sudo 2>&1); ok "그 사이 지운 열쇠는 되살리지 않음" 'has "되살리지 않았어요" && ! grep -qF "$(cut -d" " -f2 /root/gate.pub)" $K'
[ $bad = 0 ] && echo "== 모두 통과" || echo "== 실패 있음"
