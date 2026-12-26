# 배포 열쇠 문(`deploy/mmo-ops`) 시험

일회용 컨테이너 안에서 진짜 sshd와 임시 열쇠로 돌립니다. 운영 서버에는 닿지 않습니다 (docker는 부른 말만 적는 가짜).

```sh
docker run -d --rm --name mmo-gate-test -v C:/dev:/src:ro -v C:/meadow-godot:/god:ro -v C:/dev/tools/ops-test:/t:ro debian:13-slim sleep 900
docker exec mmo-gate-test bash /t/setup.sh
docker exec mmo-gate-test bash /t/test.sh     # 막히는 것과 되는 것. test2.sh(잠그기·되돌리기·PC판 올리기)는 새 컨테이너에서
docker stop mmo-gate-test
```
