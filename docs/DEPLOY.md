# 운영 배포 가이드 (홈서버)

[SPEC.md 5.3](SPEC.md)의 구성을 실제로 올리는 순서입니다. 처음 한 번은 위에서부터 차례대로 하고, 이후 업데이트는 [7. 업데이트](#7-업데이트)만 보면 됩니다.

```
플레이어 ─https─► Cloudflare ─(기존 터널)─► cloudflared ─http─► mmo-prod VM :80 (Caddy)
                                                              ├─ /       화면 파일
                                                              ├─ /api/*  server:2567 (로그인)
                                                              ├─ /admin* server:2567 (웹 관리 페이지)
                                                              └─ /ws/*   server:2567 (게임 접속)
                                                       server ── postgres (같은 VM, Docker)
매일 04:00 pg_dump ──► NAS (NFS)        매주 vzdump ──► NAS (Proxmox 백업 저장소)
```

| 파일                                       | 하는 일                                             |
| ------------------------------------------ | --------------------------------------------------- |
| `Dockerfile`                               | 서버·화면 이미지 빌드                               |
| `docker-compose.yml`                       | postgres + migrate(테이블 갱신) + server + caddy    |
| `deploy/Caddyfile`                         | 화면 파일 제공, `/api`·`/ws`·`/admin`을 서버로 전달 |
| `deploy/env.production.example`            | 운영 `.env` 견본                                    |
| `deploy/backup.sh` / `deploy/restore.sh`   | DB 백업 / 복구                                      |
| `deploy/mmo-ops` / `deploy/ops-install.sh` | 배포 열쇠로 할 수 있는 일을 정한 문 / 설치·잠그기   |

> 이 구성은 개발 PC의 Docker에서 그대로 띄워 확인했습니다: 가입·로그인, `/ws` 경유 게임 접속, `CF-Connecting-IP` 기준 로그인 제한, 백업 → DB 삭제 → 복구 후 로그인.

---

## 0. 지금 실제로 올라가 있는 구성 (2026-11-28 설치)

아래 1~6장의 일반 안내와 달리, 실제 홈서버에는 이렇게 설치되어 있습니다.

| 항목                      | 값                                                                                                                                       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Proxmox 본체              | `pve-k12` (192.168.0.30)                                                                                                                 |
| 게임 VM                   | **105 `mmo-prod`**, Debian 13 클라우드 이미지 + cloud-init, 4 vCPU / 8GB / 64GB, 부팅 시 자동 시작                                       |
| VM 주소·사용자            | 192.168.0.60 (고정), 사용자 `mmo` (SSH 키 로그인만)                                                                                      |
| 코드 위치                 | `/opt/mmo` — GitHub에서 받지 않고 개발 PC에서 `git push prod`로 보냄 (배포 키 없음)                                                      |
| 비밀값                    | `/opt/mmo/.env` (권한 600, VM 안에서 생성, 어디에도 복사하지 않음)                                                                       |
| DB 매일 백업              | Proxmox 본체 cron 04:30 → `/usr/local/bin/mmo-db-backup.sh` → NAS `proxmox-backup/mmo-db/`, 14일 보관, 로그 `/var/log/mmo-db-backup.log` |
| VM 매주 백업              | Proxmox 백업 작업 `backup-vm105-mmo-prod`, 일요일 03:00, `nas-backup`, 최근 4개                                                          |
| 이전 VM 104 `mmorpg-test` | 지우기 전 백업: `nas-backup`의 `vzdump-qemu-104-2026_11_28-22_09_47.vma.zst`                                                             |
| 외부 공개                 | **아직 안 함 (테스트 기간)**. 집 네트워크에서만 `http://192.168.0.60` 으로 접속. `game.chillguy.co.kr` DNS 없음                          |

### 공개로 바꿀 때

Cloudflare 대시보드 → Networking → **Tunnels** → `nas-tunnel` → **Routes** → Add route → **Published application**

| 항목               | 값                        |
| ------------------ | ------------------------- |
| Subdomain / Domain | `game` / `chillguy.co.kr` |
| Service URL        | `http://192.168.0.60:80`  |

(같은 터널의 `chat.chillguy.co.kr`이 `http://192.168.0.35:8065`로 연결되어 있어서, 이 터널에서 집 내부 주소로 연결됩니다.)
공개 전에 회원가입 횟수 제한을 추가하거나 Cloudflare Access로 접속할 사람을 제한하세요.
관리 페이지(`/admin`, `/api/admin`)는 공개 전에 꼭 Cloudflare Access로 막고, `.env`에 아래 세 값을 넣은 뒤 `docker compose up -d`로 다시 시작합니다 (단계별 설명: [GM_GUIDE.md 6장](GM_GUIDE.md#6-공개-전-보안)).

| 항목                    | 값                                                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------------- |
| `CF_ACCESS_TEAM_DOMAIN` | Zero Trust 팀 주소 (예: `myteam.cloudflareaccess.com`)                                         |
| `CF_ACCESS_AUD`         | Access 애플리케이션의 AUD 태그                                                                 |
| `CLOUDFLARED_IP`        | cloudflared가 도는 기계의 집 안 주소 (예: `192.168.0.35/32`). 이 주소만 Cloudflare 헤더를 믿음 |

- 두 CF 값이 있으면 집 안 주소(`192.168.0.60/admin`)로는 관리 페이지에 들어갈 수 없습니다 (Cloudflare 헤더가 없어서). 하나만 넣으면 서버가 켜지지 않습니다.
- `CLOUDFLARED_IP`가 없으면 Caddy가 모든 Cloudflare 헤더를 지웁니다. 집 네트워크 전용일 때는 이대로가 안전합니다 (꾸민 헤더로 로그인 제한을 피하지 못함).
- 서버가 켜질 때 로그에 `[admin] /admin: Cloudflare Access 확인 켜짐/꺼짐`이 나옵니다.
- 운영자 계정의 로그인을 모두 끊기: `docker compose run --rm -T migrate pnpm --silent --filter @mmo/server admin 로그아웃 <아이디>`

> 테스트 기간 참고: 집 안에서 접속하면 Cloudflare 헤더가 없어서 서버가 모든 접속을 Caddy의 주소 하나로 봅니다. 그래서 누군가 비밀번호를 5번 틀리면 1분 동안 **모든 사람**의 로그인이 막힙니다. 공개(Cloudflare 경유) 후에는 사람마다 따로 계산됩니다.

NAS의 NFS 공유는 Proxmox 본체(192.168.0.30)만 허용되어 있어서, VM이 직접 NAS에 쓰지 않고 **Proxmox 본체가 VM에서 백업을 받아 NAS에 저장**합니다. 본체의 백업용 키(`/root/.ssh/mmo_backup`)는 VM에서 `pg_dump` 한 가지만 실행할 수 있게 제한되어 있습니다 (`~mmo/.ssh/authorized_keys`의 `command=`).

이 `command=`는 `deploy/pg-dump-backup.sh`를 가리킵니다. 이 스크립트는 덤프를 내보내고, 끝까지 성공하면 그 시각을 DB(`ServerState` `lastBackup`)에 남깁니다. 운영자 웹 대시보드의 "DB 백업"이 이 시각을 보여 주고, 26시간이 넘으면 경고합니다. 본체 스크립트는 고치지 않아도 됩니다. 아래 "배포용 열쇠"를 잠그면 저장소 안의 것 대신 `/usr/local/bin/mmo-pg-dump`(root 소유 복사본)를 부르게 바뀝니다.

### 배포용 열쇠 (개발 PC가 뚫렸을 때를 대비)

개발 PC의 배포 열쇠(`codex_pve_ed25519`)로 할 수 있는 일을 `/usr/local/bin/mmo-ops`(원본 `deploy/mmo-ops`, root 소유) 하나로 묶습니다. 셸·파일 복사·포트 넘기기·`.env` 읽기·DB 조회·관리자 권한은 되지 않습니다.

| 할 수 있는 일                  | 방법 (개발 PC에서)                                                |
| ------------------------------ | ----------------------------------------------------------------- |
| 코드 보내기 (`main`, 앞으로만) | `git push prod main`                                              |
| 배포                           | `ssh … mmo@192.168.0.60 "mmo-ops deploy <커밋 40자>"`             |
| 상태·계정 목록·기록 보기       | `mmo-ops status` · `mmo-ops accounts` · `mmo-ops logs server 100` |
| PC 운영판 올리기               | `C:\meadow-godot` 의 `bash tools/publish_live.sh`                 |

**틀**: `docker-compose.yml`·`Dockerfile`·`deploy/`·`.dockerignore`처럼 컨테이너 밖에 영향을 줄 수 있는 파일입니다. 이 파일들이 지난번에 받아들인 것과 다르면 배포가 거절됩니다. 내용을 확인한 뒤 **비상 길**로 받아들입니다.

**비상 길**: Proxmox 관리 화면(`https://192.168.0.30:8006`) → `pve-k12` → Shell. 개발 PC의 배포 열쇠와 상관없는 길이라, 개발 PC에 비상용 열쇠를 따로 두지 않습니다.

```sh
qm guest exec 105 -- runuser -l mmo -c 'mmo-ops approve <커밋 40자>'       # 바뀐 틀 받아들이기
qm guest exec 105 --timeout 120 -- runuser -l mmo -c 'mmo-ops admin 목록'  # 운영자 지정·해제도 같은 방법
qm guest exec 105 -- /usr/local/sbin/mmo-ops-install undo                   # 배포 열쇠의 제한 풀기 (undo sudo 면 암호 없는 sudo 도)
```

> 비상 길에서 `/opt/mmo` 안의 스크립트를 직접 돌리지 마세요. 그 폴더는 배포 열쇠로 바꿀 수 있어서, 거절된 코드가 관리자 권한으로 돌 수 있습니다. 저장소 밖에 설치된 `mmo-ops`와 `mmo-ops-install`만 씁니다.

**잠그기** (한 번만, 사용자 승인 뒤):

```sh
# 0. Proxmox 셸에서 qm guest exec 105 -- id 가 uid=0 을 보여 주는지 먼저 확인 (비상 길이 살아 있는지)
# 1. VM 에서 (아직 제한이 없는 배포 열쇠로)
sha=$(git -C /opt/mmo rev-parse HEAD)                       # 검토하고 배포한 커밋인지 확인
sudo bash /opt/mmo/deploy/ops-install.sh files $sha
mmo-ops approve $sha
sudo mmo-ops-install lock <배포 열쇠 지문> <백업 열쇠 지문>   # 지문: ssh-keygen -lf (VM 의 ~/.ssh/authorized_keys 로 둘 다 나옴)
# 2. 3분 안에 개발 PC에서 새 접속으로, 화면에 나온 대로 mmo-ops confirm <확인값> — 오지 않으면 스스로 되돌아감
# 3. 다음 날 새벽 백업이 남았는지 확인 (운영자 대시보드 "DB 백업")
```

- `lock`이 바꾸는 것: 배포 열쇠 줄(`restrict,command=`), 백업 열쇠의 `command=`, 암호 없는 sudo(`/etc/sudoers.d/90-cloud-init-users`) 끄기. 예전 것은 `/var/lib/mmo-ops-undo`에 있습니다.
- `undo`는 배포 열쇠 한 줄만 되돌립니다. 그 사이 지우거나 바꾼 열쇠는 되살리지 않습니다.
- `deploy/`의 문·백업·설치 스크립트를 고쳐 배포해도 설치된 것은 그대로입니다. 확인한 커밋으로 비상 길에서 `mmo-ops-install files <커밋 40자>`를 해야 바뀝니다.
- Proxmox에서 이 VM의 cloud-init 설정(사용자·열쇠·IP)을 바꾸면 cloud-init이 다시 돌아 암호 없는 sudo와 제한 없는 열쇠가 되살아날 수 있습니다. `mmo-ops status`의 "암호 없는 sudo 가 켜져 있음"으로 알 수 있습니다.
- 옛 커밋으로 덮어쓰기는 막혀 있습니다. 되돌릴 때는 `git revert`로 새 커밋을 만들어 보냅니다.
- 한 일은 VM의 `~mmo/.mmo-ops/log`에 남습니다.
- 시험: `tools/ops-test/` (일회용 컨테이너에서 진짜 sshd로).

**막지 못하는 것** (알고 쓰기):

- 이 열쇠로 게임 서버 코드는 배포할 수 있습니다. 열쇠를 훔친 사람이 나쁜 코드를 배포하면 게임 DB를 읽거나 바꿀 수 있습니다. DB는 NAS 백업으로 되살립니다.
- 그 코드는 컨테이너 안에서 돌지만, 컨테이너는 집 안 네트워크와 인터넷에 닿습니다. 다른 기기로 말을 거는 것까지는 막지 않습니다.
- PC 운영판의 서명 열쇠(`C:\tools\meadow-pc-sign`)도 같은 개발 PC에 있습니다. 배포 열쇠만 새면 게임 데이터는 바꿔치기할 수 없지만(런처가 서명을 확인), 처음 받는 런처 zip은 서명으로 지키지 못합니다.
- 개발 PC에 Proxmox 본체로 들어가는 열쇠가 있으면 이 문을 돌아갈 수 있습니다.

### PC 운영판 (런처와 게임 데이터)

`http://192.168.0.60/pc/`. 파일은 이미지에 넣지 않고 VM의 `/opt/mmo/pc-release/`에 둡니다 (저장소에는 빈 폴더만). 판마다 폴더(`r-…`)가 따로고, 지금 판을 가리키는 링크 `current`를 한 번에 바꿉니다. Caddy는 `current`만 읽기 전용으로 보여 줍니다. 서버를 먼저 배포한 뒤 `C:\meadow-godot`에서 `bash tools/export.sh live` → `bash tools/publish_live.sh` (그 저장소의 `docs/BUILD.md`). 통신 번호·서명(`deploy/pc_sign.pub`, 문을 설치할 때 함께 설치)이 맞지 않거나 지금보다 오래된 판이면 문이 받지 않습니다.

### 업데이트 (개발 PC에서)

```powershell
git push prod main
ssh -i $HOME/.ssh/codex_pve_ed25519 mmo@192.168.0.60 "mmo-ops deploy $(git rev-parse main)"
```

(문을 설치하기 전이면 `mmo-ops deploy …` 대신 `cd /opt/mmo && docker compose up -d --build`)

`prod` 원격과 접속 키(`codex_pve_ed25519`)는 개발 PC의 이 레포 설정에 들어 있습니다 (`git remote -v`, `git config core.sshCommand`).

### 복구 (Proxmox 본체에서)

```sh
ls -t /mnt/pve/nas-backup/mmo-db/          # 복구할 파일 고르기
# 배포 열쇠를 잠근 뒤: DB 복구만 되는 임시 열쇠를 만들어 쓰고 뺌 (배포 열쇠의 제한은 그대로)
ssh-keygen -q -t ed25519 -N '' -C mmo-restore -f /root/.ssh/mmo_restore
qm guest exec 105 -- /usr/local/sbin/mmo-ops-install open "$(cat /root/.ssh/mmo_restore.pub)"
ssh -i /root/.ssh/mmo_restore mmo@192.168.0.60 < /mnt/pve/nas-backup/mmo-db/mmo-<날짜>.dump
qm guest exec 105 -- /usr/local/sbin/mmo-ops-install close
rm /root/.ssh/mmo_restore /root/.ssh/mmo_restore.pub

# 잠그기 전이면: 아래는 개발 PC처럼 VM에 접속할 수 있는 곳에서 실행 (본체의 백업 키는 pg_dump만 가능)
ssh root@192.168.0.30 "cat /mnt/pve/nas-backup/mmo-db/mmo-<날짜>.dump" | ssh mmo@192.168.0.60 "cd /opt/mmo && docker compose stop server && docker compose exec -T postgres pg_restore -U mmo -d mmo --clean --if-exists --no-owner && docker compose start server"
```

2026-11-28에 이 방법으로 실제 복구 연습을 했습니다: 확인용 계정 → NAS 백업 → DB 완전 삭제(로그인 401) → 복구 → 로그인 200.

---

## 1. VM 만들기 (Proxmox)

1. Debian 12/13 ISO로 VM 생성: 이름 `mmo-prod`, **vCPU 4 / RAM 8GB / 디스크 64GB**, 네트워크는 기존 브리지(vmbr0).
2. 설치할 때 SSH 서버만 선택 (데스크톱 환경 X).
3. 공유기 DHCP 예약이나 VM 안의 고정 IP로 **내부 IP를 고정**합니다. 아래에서는 예시로 `192.168.0.50`이라고 씁니다.
4. 외부 포트 개방은 하지 않습니다. 밖에서는 Cloudflare Tunnel로만 들어옵니다.

## 2. Docker 설치

VM에 SSH로 접속해서 Docker 공식 저장소로 설치합니다.

```sh
sudo apt-get update && sudo apt-get install -y ca-certificates curl git nfs-common
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update && sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo usermod -aG docker $USER   # 다시 로그인하면 sudo 없이 docker 사용
```

## 3. 코드 받기와 설정

레포가 Private이므로 VM용 **배포 키(읽기 전용)**를 씁니다.

```sh
ssh-keygen -t ed25519 -f ~/.ssh/mmo_deploy -N ''
cat ~/.ssh/mmo_deploy.pub
```

GitHub 레포 → Settings → Deploy keys → Add deploy key에 위 공개키를 붙여 넣습니다 (Allow write access는 끔).

```sh
cat >> ~/.ssh/config <<'EOF'
Host github-mmo
  HostName github.com
  IdentityFile ~/.ssh/mmo_deploy
EOF
sudo mkdir -p /opt/mmo && sudo chown $USER /opt/mmo
git clone git@github-mmo:gis4205-oss/mmorpg-project.git /opt/mmo
cd /opt/mmo
cp deploy/env.production.example .env
```

`.env`를 열어 값을 채웁니다. 비밀값은 `openssl rand -hex 32`로 만들고, 아무 데도 공유하지 마세요.

| 항목                | 값                                                                          |
| ------------------- | --------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` 결과                                                 |
| `JWT_SECRET`        | `openssl rand -hex 32` 결과                                                 |
| `WORLD_EPOCH`       | 공개 시작일 (예: `2026-12-01T00:00:00+09:00`). **한 번 정하면 바꾸지 않기** |
| 나머지              | 견본 그대로                                                                 |

## 4. 처음 실행

```sh
cd /opt/mmo
docker compose up -d --build     # 처음 빌드는 몇 분 걸림
docker compose ps                # migrate는 Exited (0), 나머지는 running
curl -s localhost/health         # {"ok":true,"db":"ok","store":"postgres"}
```

같은 집 네트워크의 PC 브라우저에서 `http://192.168.0.50`을 열어 가입·접속이 되는지 먼저 확인합니다.

## 5. Cloudflare Tunnel에 연결

기존 터널에 호스트 이름만 하나 추가합니다.

**대시보드로 관리하는 터널이면** (Zero Trust → Networks → Tunnels → 기존 터널 → Public Hostname → Add)

| 항목               | 값                         |
| ------------------ | -------------------------- |
| Subdomain / Domain | `game` / `chillguy.co.kr`  |
| Service            | `HTTP` → `192.168.0.50:80` |

**config.yml로 관리하는 터널이면** `ingress`의 마지막 `- service: http_status:404` 줄 **위에** 추가하고 cloudflared를 재시작합니다.

```yaml
- hostname: game.chillguy.co.kr
  service: http://192.168.0.50:80
```

확인할 것:

- cloudflared가 돌고 있는 기계에서 `curl http://192.168.0.50/health`가 되는지 (방화벽·VLAN 확인)
- Cloudflare 대시보드 → SSL/TLS 모드는 기존 설정 그대로 두면 됩니다 (터널은 cloudflared가 암호화)
- WebSocket은 Cloudflare가 기본으로 허용합니다

마지막으로 **휴대폰 데이터망(와이파이 끔)**에서 `https://game.chillguy.co.kr`에 접속해 가입 → 캐릭터 만들기 → 걷기까지 해 봅니다.

> 공개 전에 아는 사람만 들어오게 하려면 Zero Trust → Access → Applications에서 `game.chillguy.co.kr`에 이메일 허용 정책을 걸면 됩니다 (테스트 서버 `dev.chillguy.co.kr`도 같은 방식).

## 6. NAS 백업

### 6-1. NAS 공유 폴더 (NFS)

1. DSM → 제어판 → 파일 서비스 → NFS 켜기.
2. 공유 폴더 `mmo-backup` 만들기 → 편집 → NFS 권한 → 생성: 호스트 `192.168.0.50`, 읽기/쓰기, Squash는 "모든 사용자를 admin에 매핑".
3. VM에서 마운트 (NAS IP는 예시 `192.168.0.10`):

```sh
sudo mkdir -p /mnt/nas/mmo-backup
echo '192.168.0.10:/volume1/mmo-backup /mnt/nas/mmo-backup nfs defaults,_netdev,nofail 0 0' | sudo tee -a /etc/fstab
sudo mount -a && df -h /mnt/nas/mmo-backup
```

### 6-2. DB 매일 백업 (14일 보관)

```sh
cd /opt/mmo && sh deploy/backup.sh      # 한 번 직접 실행해서 파일이 생기는지 확인
crontab -e
# 매일 04:00
0 4 * * * cd /opt/mmo && sh deploy/backup.sh >> /var/log/mmo-backup.log 2>&1
```

`deploy/backup.sh`는 `.env`의 `BACKUP_DIR`, `BACKUP_KEEP_DAYS`를 읽습니다.

### 6-3. VM 매주 백업 (4개 보관)

1. Proxmox → Datacenter → Storage → Add → NFS: NAS의 다른 공유 폴더(예: `proxmox-backup`)를 Content `VZDump backup file`로 등록.
2. Datacenter → Backup → Add: 대상 `mmo-prod`, 저장소 위에서 만든 것, 일정 `sun 03:00`, 모드 `Snapshot`, Retention `Keep Last = 4`.

## 7. 업데이트

```sh
cd /opt/mmo
# Proxmox에서 mmo-prod 스냅샷을 먼저 찍어 두면 문제 시 바로 되돌릴 수 있음
# 서버만 옛 버전으로 되돌렸다면: 그 사이 찍힌 캐릭터 스냅샷에는 새 기능(닭장·온실)이 빠져 있음 →
#   그것으로 복원하지 말고 되돌리기 전에 찍힌 것을 쓸 것 (잘못 복원했으면 '복원 전' 스냅샷으로 돌아감)
# 옛 버전은 모르는 새 물건(양털 등)과 새 반려동물 옷을 저장하면서 버림 → 새 물건이 나온 뒤에는 서버만 되돌리지 말고
#   고친 버전을 앞으로 배포하거나, 꼭 되돌려야 하면 DB도 배포 전 백업으로 함께 되돌릴 것
git pull
docker compose up -d --build
docker compose logs -f server    # 오류 없는지 확인 (Ctrl+C로 빠져나옴)
```

서버 상태(접속자·CPU·메모리·이벤트 루프 지연)는 5분마다 로그에 한 줄씩 남습니다 (`STATS_LOG_SEC`로 간격 조정, 0이면 끔):

```sh
docker compose logs --since 1h server | grep stats
```

플레이테스트 의견 뽑기 ([playtest/README.md](playtest/README.md)):

```sh
docker compose run --rm -T migrate pnpm --silent --filter @mmo/server feedback 2026-11-29 > feedback.md
```

운영자 지정·해제와 목록 ([GM_GUIDE.md](GM_GUIDE.md)):

```sh
docker compose run --rm -T migrate pnpm --silent --filter @mmo/server admin 운영자 <아이디>      # 웹 관리 페이지용 (캐릭터 없는 계정). 해제: admin 해제 <아이디>
docker compose run --rm -T migrate pnpm --silent --filter @mmo/server admin 게임운영자 <아이디>  # 게임 안 운영자 (운영 모드)
docker compose run --rm -T migrate pnpm --silent --filter @mmo/server admin 목록
```

웹 관리 페이지는 `http://192.168.0.60/admin` (운영자 페이지용 계정으로 로그인, 게임 캐릭터가 있는 계정은 못 들어감). Caddy가 `/admin*`을 서버로 넘깁니다.

서버가 종료 신호를 받으면 접속자 위치를 저장하고 꺼집니다. 갑자기 꺼져도 잃는 진행은 최대 30초입니다 (30초마다 자동 저장).

## 8. 복구 연습 (M3 완료 기준)

실제로 한 번 해 봐야 백업을 믿을 수 있습니다. 공개 전, 사람이 없을 때 하세요.

```sh
cd /opt/mmo
sh deploy/backup.sh                                  # 1. 지금 상태 백업
docker compose down -v                               # 2. ⚠ DB를 완전히 지움 (빈 DB 만들기)
docker compose up -d                                 # 3. 빈 DB로 다시 시작 → 로그인 안 되는 것 확인
sh deploy/restore.sh /mnt/nas/mmo-backup/mmo-<가장 최근>.dump   # 4. 복구
```

브라우저에서 원래 계정으로 로그인되고, 마지막 위치에서 시작하면 성공입니다.

## 문제 해결

| 증상                                                    | 확인할 것                                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `docker compose up`이 `.env에 ...를 넣어 주세요`로 멈춤 | `.env`에 `POSTGRES_PASSWORD`, `JWT_SECRET`이 있는지                              |
| `migrate`가 실패                                        | `docker compose logs migrate`. DB 비밀번호에 특수문자가 있으면 hex 값으로 바꾸기 |
| 화면은 뜨는데 "서버에 연결할 수 없습니다"               | `curl localhost/health`, `docker compose logs server`                            |
| 로그인하면 바로 끊김                                    | 시계가 크게 틀린지(`timedatectl`), 같은 계정으로 다른 창에서 접속 중인지         |
| 모든 사람의 로그인이 한꺼번에 막힘                      | `.env`의 `TRUST_PROXY=cloudflare`가 빠졌는지 (빠지면 모두 같은 IP로 보임)        |
