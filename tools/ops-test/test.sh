#!/bin/bash
# 컨테이너 안에서: 진짜 sshd + 제한된 열쇠(gate)와 비상용 열쇠(owner)로 mmo-ops 시험
O="-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o BatchMode=yes"
g() { ssh $O -i /root/gate mmo@localhost "$@" 2>&1; }
own() { ssh $O -i /root/owner mmo@localhost "$@" 2>&1; }
bad=0
ok() { if eval "$2"; then echo "통과: $1"; else echo "실패: $1 → ${out:0:300}"; bad=1; fi; }
has() { [[ "$out" == *"$1"* ]]; }
rm -rf /root/r; git init -q -b main /root/r; cd /root/r
git config user.email t@t; git config user.name t
mkdir -p deploy pc-release packages; echo a >docker-compose.yml; echo b >Dockerfile; echo c >deploy/Caddyfile; touch pc-release/.gitkeep; echo 1 >packages/a.ts
printf '.env\npc-release/*\n!pc-release/.gitkeep\n' >.gitignore
git add -A; git commit -qm 1; git remote add prod ssh://mmo@localhost/opt/mmo
export GIT_SSH_COMMAND="ssh $O -i /root/gate"
out=$(git push prod main 2>&1); ok "제한된 열쇠로 코드 보내기" '[ -f /opt/mmo/packages/a.ts ]'
sha=$(git rev-parse HEAD)
out=$(g "deploy $sha"); ok "받아들이지 않은 틀은 배포 거절" 'has "approve" && ! grep -q " up -d" /tmp/docker.calls'
out=$(g "approve $sha"); ok "제한된 열쇠로는 approve 못 함" 'has "비상 길"'
out=$(own "mmo-ops approve $sha"); ok "비상용 열쇠로 approve" 'has "받아들임"'
out=$(g "deploy $sha"); ok "배포" 'has "배포됨 ${sha:0:7}" && grep -q "up -d --build" /tmp/docker.calls && grep -q "APP_VERSION=${sha:0:7}" /opt/mmo/.env'
out=$(g "mmo-ops status"); ok "상태 보기" 'has "frame ok" && has "\"ok\":true" && ! has SECRET'
out=$(g accounts); ok "계정 보기" 'has row'
out=$(g "logs server 5"); ok "기록 보기" 'has "log line"'
# 못 하는 것
for c in "cat /opt/mmo/.env" "bash" "sudo id" "status; cat /opt/mmo/.env" 'status $(id)' "status
id" "git-upload-pack '/opt/mmo'" "git-receive-pack '/home/mmo'" "git-receive-pack '/opt/mmo' ; id" "scp -t /tmp" "logs ../../x 5" "logs server 5x" "deploy HEAD" "pc-put ../x" "pc-put authorized_keys" "pc-put aaaaaaaaaaaaaaaa ../x" "pc-put aaaaaaaaaaaaaaaa authorized_keys" "pc-put ../../x index.html" "" "docker ps" "mmo-ops" "mmo-ops mmo-ops approve $sha" "restore-db" "mmo-ops admin list" "confirm xx"; do
  out=$(g "$c" </dev/null); ok "막힘: ${c//$'\n'/⏎}" '[[ "$out" != *SECRET* && "$out" != *uid=* && "$out" != *"받아들임"* && ( "$out" == *"[mmo-ops]"* || "$out" == *git* ) ]]'
done
out=$(sftp $O -i /root/gate mmo@localhost </dev/null 2>&1); ok "막힘: sftp" '! has "sftp>"'
out=$(timeout 5 ssh $O -i /root/gate -N -L 9999:localhost:22 mmo@localhost 2>&1 & sleep 1; curl -s -m 2 localhost:9999); ok "막힘: 포트 넘기기" '! has SSH-2'
# 되감기·지우기
echo 2 >packages/a.ts; git commit -qam 2; git push -q prod main 2>/dev/null; s2=$(git rev-parse HEAD)
out=$(git push -f prod "$sha:main" 2>&1); ok "막힘: 옛 커밋으로 덮어쓰기" '[ "$(git -C /opt/mmo -c safe.directory=* rev-parse HEAD)" = "$s2" ]'
out=$(g "deploy $sha"); ok "막힘: 지금 것이 아닌 커밋" 'has "보낸 커밋과 달라요"'
out=$(g "deploy $s2"); ok "게임 코드만 바뀌면 바로 배포" 'has "배포됨"'
# 틀 바꾸기 여러 가지
try() { git add -A -f; git commit -qm x; git push -q prod main 2>/dev/null; out=$(g "deploy $(git rev-parse HEAD)"); ok "막힘(틀): $1" 'has "approve"'; out=$(echo x | g "pc-put aaaaaaaaaaaaaaaa version.json"); ok "막힘(틀, 올리기): $1" 'has "틀이 바뀐"'; git revert --no-edit HEAD >/dev/null; git push -q prod main 2>/dev/null; }
echo evil >docker-compose.yml; try "docker-compose.yml"
echo evil >docker-compose.override.yml; try "override"
echo evil >compose.yaml; try "compose.yaml"
echo evil >deploy/한글.sh; try "deploy 안 한글 이름"
chmod +x Dockerfile; try "실행 표시만"
nopush() { git add -A -f; git commit -qm x; out=$(git push prod HEAD:${2:-main} 2>&1); ok "막힘(받기): $1" 'has "[mmo-ops]" && [ "$(git -C /opt/mmo -c safe.directory=* rev-parse HEAD)" = "$(git rev-parse HEAD~1)" ]'; git reset -q --hard HEAD~1; }
own 'echo real >/opt/mmo/pc-release/version.json' >/dev/null
echo SECRET=evil >.env; nopush ".env"
mkdir .env; echo 1 >.env/x; nopush ".env 폴더"
echo evil >pc-release/version.json; nopush "PC판 파일"
rm -rf pc-release; ln -s /home/mmo/.ssh pc-release; nopush "pc-release 를 링크로"
rm -f Dockerfile; ln -s /etc/passwd Dockerfile; nopush "Dockerfile 을 링크로"
rm -rf deploy; ln -s /home/mmo deploy; nopush "deploy 를 링크로"
printf evil >$'pc-release/a\tb'; nopush "탭이 든 이름"
printf evil >$'deploy/a"b\n'; nopush "따옴표·줄바꿈이 든 이름"
printf evil >$'deploy/\xff\xfe'; git add -A -f; git commit -qm x; git push -q prod main 2>/dev/null; out=$(g "deploy $(git rev-parse HEAD)"); ok "막힘(틀): 깨진 글자 이름" 'has "approve"'; git revert --no-edit HEAD >/dev/null; git push -q prod main 2>/dev/null
rm -f pc-release/.gitkeep; ln -s /etc/passwd pc-release/.gitkeep; nopush ".gitkeep 을 링크로"
echo z >z; nopush "다른 가지" other
out=$(cat /opt/mmo/pc-release/version.json); ok "PC판 파일 그대로" 'has real'
rm -f /opt/mmo/pc-release/version.json
out=$(cat /opt/mmo/.env 2>&1); ok ".env 그대로" 'has "SECRET=1"'
out=$(g "deploy $(git rev-parse HEAD)"); ok "되돌리면 다시 배포됨" 'has "배포됨"'
# PC 운영판
P=/opt/mmo/pc-release; A=aaaaaaaaaaaaaaaa; B=bbbbbbbbbbbbbbbb
(ssh $O -i /root/gate mmo@localhost "pc-put $A index.html" < <(sleep 3) >/dev/null 2>&1) & sleep 1; out=$(g "pc-publish $A $(printf 0%.0s $(seq 64))"); ok "막힘: 올리는 중에 바꿔 끼우기" 'has "다른 올리기"'; wait
D=/root/pc; mkdir -p $D; cd $D
mk() { rm -f meadow-*; head -c 5000 /dev/urandom >d; h=$(sha256sum d | cut -c1-64); p=meadow-${h:0:12}.pck; mv d $p; echo "zip $1" >Meadow.zip; sha256sum Meadow.zip | cut -c1-64 >Meadow.zip.sha256; echo i >index.html; echo l >THIRD_PARTY_LICENSES.txt; n=${2:-172}; sig=$(printf 'meadow-pc-live|%s|5000|%s|264192|%s|%s' $p $h "$1" $n | openssl dgst -sha256 -sign /root/sign.key | base64 -w0); echo "{\"channel\":\"live\",\"engine\":264192,\"pck\":\"$p\",\"protocol\":$n,\"sha256\":\"$h\",\"sig\":\"$sig\",\"size\":5000,\"stamp\":\"$1\"}" >version.json; v=$(sha256sum version.json | cut -c1-64); }
up() { for f in $p Meadow.zip Meadow.zip.sha256 index.html THIRD_PARTY_LICENSES.txt version.json; do out=$(g "pc-put $1 $f" <$f); [ "$out" = "$(sha256sum $f | cut -c1-64)" ] || { echo "실패: 올리기 $f $out"; bad=1; }; done; }
mk 2026-12-20T10:00:00Z-a
out=$(g "pc-publish $A $v"); ok "덜 올리면 안 바꿈" 'has "없어요"'
up $A; out=$(g "pc-publish $A $(printf 0%.0s $(seq 64))"); ok "다른 판 정보면 안 바꿈" 'has "올리려던 것과" && [ ! -e $P/current ]'
out=$(g "pc-publish $A $v"); ok "PC판 올리기" 'has "올림 $p" && cmp -s $D/$p $P/current/$p'; p1=$p
mk 2026-12-20T11:00:00Z-b; up $B; echo broken >$P/.new/$B/$p; out=$(g "pc-publish $B $v"); ok "깨진 데이터는 안 바꿈" 'has "지문이 달라요" && grep -q $p1 $P/current/version.json'
up $B; out=$(g "pc-publish $B $v"); ok "다음 판, 앞 판의 데이터도 남음" 'has "올림 $p" && [ -s $P/current/$p1 ] && [ -s $P/current/$p ] && [ "$(ls -d $P/r-* | wc -l)" = 1 ]'; p2=$p
out=$(g status); ok "상태에 PC판" 'has "pc 2026-12-20T11:00:00Z-b $p2"'
mk 2026-12-20T10:30:00Z-c; up $A; out=$(g "pc-publish $A $v"); ok "막힘: 더 오래된 판" 'has "오래된 판" && grep -q $p2 $P/current/version.json'
mk 2026-12-20T11:00:00Z-d; up $A; out=$(g "pc-publish $A $v"); ok "막힘: 같은 때의 다른 판" 'has "다른 판이 이미"'
mk "$(date -u -d '+2 hours' +%FT%TZ)-e"; up $A; out=$(g "pc-publish $A $v"); ok "막힘: 앞날의 도장" 'has "앞날"'
mk 2026-12-20T12:00:00Z-f 173; up $A; out=$(g "pc-publish $A $v"); ok "막힘: 서버와 다른 통신 번호" 'has "통신 번호가 달라요"'
mk 2026-12-20T12:00:00Z-g; sed -i 's/T12:00/T13:00/' version.json; v=$(sha256sum version.json | cut -c1-64); up $A; out=$(g "pc-publish $A $v"); ok "막힘: 서명과 다른 판 정보" 'has "서명이 맞지"'
mk 2026-12-20T12:00:00Z-h; mkdir $P/r-$A; up $A; out=$(g "pc-publish $A $v"); ok "막힘: 이미 쓴 번호" 'has "이미 쓴" && grep -q $p2 $P/current/version.json'; rm -rf $P/r-$A $P/.new
out=$(own "git -C /opt/mmo status --porcelain"); ok "올린 뒤에도 작업 폴더 깨끗" '[ -z "$out" ]'
out=$(own 'cat ~/.mmo-ops/log'); ok "한 일이 기록에 남음" 'has "deploy $s2" && has "pc-publish" && has "approve $sha"'
[ $bad = 0 ] && echo "== 모두 통과" || echo "== 실패 있음"
