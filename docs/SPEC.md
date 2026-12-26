# 게임 명세서 (초안 v0.4)

> 구체적인 수치(작물·채집·낚시·숙련도·가격)는 [GAME_DATA.md](GAME_DATA.md)에 따로 정리합니다.

> 작성일: 2026-11-28 · 상태: 초안 · 범위: 개인/학습용 프로토타입
> `[결정 필요]` 표시는 아직 정하지 않은 항목입니다. 정해진 내용과 남은 항목은 10장에 정리했습니다.

---

## 1. 개요

| 항목      | 내용                                                                                |
| --------- | ----------------------------------------------------------------------------------- |
| 가제      | `[결정 필요]` (임시: _Project Meadow_, 후보는 10.3)                                 |
| 배경      | 바닷가 섬마을 (해변·숲·언덕·등대가 있는 작은 섬)                                    |
| 장르      | 2D 도트 힐링 라이프 시뮬레이션 + 소규모 MMO                                         |
| 플랫폼    | 웹 브라우저 (PC 우선, 휴대폰·태블릿 브라우저는 터치 조작: 조이스틱·버튼)            |
| 시점      | 탑다운 2D, 16×16 픽셀 타일                                                          |
| 목표 규모 | 동시 접속 수십~수백 명, 1개 월드 서버                                               |
| 개발 목적 | 멀티플레이 게임 서버/클라이언트 구조 학습 + 핵심 재미 검증                          |
| 참고 장르 | 농장 생활 시뮬레이션 (예: 스타듀 밸리 류). 세계관·캐릭터·아트·지명은 모두 자체 창작 |

### 1.1 한 줄 컨셉

"작은 섬마을에서 각자 농장을 가꾸고, 함께 채집하고, 장터에서 나누며 쉬어 가는 온라인 마을."

### 1.2 디자인 원칙

1. **경쟁보다 협력** — PvP 없음. 다른 플레이어는 도움이 되는 존재.
2. **조급함 없음** — 접속하지 않아도 손해가 크지 않음. 작물은 시들지 않고 "멈춤" 상태가 됨.
3. **짧게 접속해도 할 일이 있음** — 10~20분 세션 하나로 의미 있는 진행.
4. **작게 만들고 단단하게** — 기능 수보다 하나의 루프가 완성되는 것이 우선.

---

## 2. 핵심 게임 루프

```
 아침 접속
   │
   ▼
 내 농장 돌보기 (물주기·수확) ──► 수확물
   │                               │
   ▼                               ▼
 공용 지역 채집/낚시 ──► 재료 ──► 제작/요리 ──► 판매·선물·마을 의뢰
   │                                              │
   └────────── 골드·호감도·마을 발전도 ◄──────────┘
                     │
                     ▼
         농장 확장 · 새 도구 · 꾸미기 아이템
```

- **개인 루프**: 농사 → 수확 → 판매 → 업그레이드
- **공동 루프**: 마을 의뢰 게시판에 모두가 재료를 기부 → 마을 시설이 해금됨 (다리, 장터, 광장 꾸미기 등)

---

## 3. 게임 시스템

### 3.1 월드 구성 (섬 지도)

```
                 ┌───────────────────────┐
                 │      바람숲 (숲)       │
                 │  연못·버섯·산딸기      │
                 │   ╳ 끊어진 다리 → 깊은숲 (마을 의뢰로 해금)
                 └──────────┬────────────┘
                            │ 북쪽 오솔길
 ┌──────────────┐    ┌──────┴───────────────┐    ┌─────────────────┐
 │   내 농장     │    │     마을 광장         │    │   등대언덕       │
 │ (플레이어별)  ├────┤ 잡화점·게시판·우편함   ├────┤ 들꽃·광석·전망대 │
 │              │서쪽│ 분수·벤치·작업대       │동쪽│ ▲ 등대(의뢰로 복구)│
 └──────────────┘ 문 └──────┬───────────────┘ 길 └─────────────────┘
                            │ 남쪽 계단
                 ┌──────────┴────────────┐
                 │  조개해변 · 선착장      │
                 │ 조개·해초·바다 낚시     │
                 │ ▢ 빈 장터 자리 (의뢰로 해금)
                 └───────────────────────┘
```

| 지역 (맵 id)         | 유형          | 크기 (타일) | 주요 요소                                                             | 연결                                                |
| -------------------- | ------------- | ----------- | --------------------------------------------------------------------- | --------------------------------------------------- |
| 마을 광장 `town`     | 공유          | 60 × 40     | 마을 상점 문, 마을 의뢰 게시판(NPC), 우편함, 공용 작업대, 분수, 벤치  | 서→농장, 북→숲, 동→언덕, 남→해변, 상점 문→마을 상점 |
| 마을 상점 `shops`    | 공유          | 34 × 13     | 가게 주인 여섯 (씨앗·낚시·대장간·목공방·옷·먹거리, GAME_DATA.md 12장) | 아래 문→광장                                        |
| 내 농장 `farm`       | 개인 인스턴스 | 40 × 30     | 집(문으로 들어감), 경작지, 출하함, 보관 상자                          | 동→광장, 집 문→집 안                                |
| 내 집 `house`        | 개인 인스턴스 | 18 × 12     | 마룻바닥, 가구 꾸미기, 방명록 (GAME_DATA.md 21·23장)                  | 아래 문→농장                                        |
| 황금섬 `golden`      | 나만 (워프)   | 28 × 20     | 황금 반짝이 14개, 선착장 (GAME_DATA.md 26장, 10분)                    | 시간 끝·선착장 E→내 섬                              |
| 바람숲 `forest`      | 공유          | 50 × 40     | 나무(도끼), 산딸기·버섯 채집, 연못 낚시                               | 남→광장, (해금 후) 북→깊은숲, 서→습지               |
| 조개해변 `beach`     | 공유          | 60 × 25     | 조개·해초·소라 채집, 바다 낚시, 선착장                                | 북→광장                                             |
| 등대언덕 `hill`      | 공유          | 40 × 40     | 들꽃·돌·구리 광석, 전망대, 등대                                       | 서→광장, 동→동굴                                    |
| 깊은숲 `deep_forest` | 공유 (해금)   | 40 × 30     | 희귀 채집물, 숲속 쉼터                                                | 남→숲                                               |
| 물안개 습지 `marsh`  | 공유          | 50 × 36     | 둥근 연못 다섯, 갈대·연꽃, 물 위 나무길, 습지 물고기                  | 동→숲                                               |
| 바람골 동굴 `cave`   | 공유          | 40 × 30     | 돌바닥, 철 광맥·수정·동굴버섯, 땅속 호수(동굴 물고기), 늘 어두움      | 서→언덕                                             |

- **처음 접속 위치**: 선착장(배를 타고 섬에 도착했다는 설정) → 광장 → 내 농장으로 안내.
- **화면**: 16px 타일을 3배 확대, 기준 해상도 480 × 270 (= 30 × 17 타일이 한 화면). 카메라는 플레이어를 따라감.
- **채집물·낚시 리스폰**: 플레이어별로 따로 계산해서 서로 경쟁하지 않음. 수치는 [GAME_DATA.md](GAME_DATA.md) 참고.
- **밤**: 게임 시각 20:00~05:59에는 화면이 어두워지고 가로등·등대 불빛이 켜짐 (기능 제한은 없음).
- 맵은 Tiled 에디터로 제작, 레이어는 `ground` / `decor` / `collision` / `objects`(포털·NPC·채집 지점) 4개로 통일.
- 맵 이동은 경계 포털(문, 길 끝)로 전환. 포털은 `objects` 레이어에 `target_map`, `target_x`, `target_y` 속성으로 정의.

### 3.2 시간과 계절

- 게임 내 하루 = 실제 **2시간** (게임 1시간 = 실제 5분). 하루에 여러 번 접속하면 아침·낮·저녁·밤을 골고루 보게 됨.
- 모든 플레이어가 **같은 서버 시간**을 공유 (MMO이므로 개인 수면으로 시간 스킵 불가).
- 하루 = 실제 2시간이므로 실제 하루(24시간)에 게임 속 12일이 지남.
- 계절 4개 × 각 28일 → 한 계절 ≈ 실제 56시간(약 2.3일), 1년 ≈ 실제 9.3일. `[결정 필요]` 플레이테스트 후 계절 길이 조정.
- 작물 성장은 게임 날짜 기준. 접속하지 않은 동안 지나간 날은 물을 못 받았으니 성장이 멈출 뿐 손해는 없음 (비 오는 날은 예외적으로 자람).
- 날씨: 맑음 / 비(자동 물주기) / 바람 / 눈(겨울만, 자동 물주기·연못이 얼음). 서버가 하루 단위로 결정. 계절 이펙트는 GAME_DATA.md 25장.

### 3.3 캐릭터

- 커스터마이징: 피부톤, 머리 모양/색, 상의, 하의 (프로토타입은 프리셋 조합).
- 능력치 없음. 대신 **숙련도** 4종: 농사 · 채집 · 낚시 · 요리 (레벨 1~10, 새 레시피·씨앗 해금).
- 체력 개념 대신 **기력(에너지)**, 단 **넉넉하게**:
  - 최대 기력 150, 도구 1회 사용에 1~3 소모. 보통의 하루 일과로는 절반도 쓰지 않는 수준.
  - 기력이 0이 되어도 벌점 없음. 걷는 속도만 조금 느려지고 도구 사용이 잠시 멈춤.
  - 게임 속 날이 바뀔 때(실제 2시간마다) 전부 회복, 음식으로 바로 회복 가능.
  - 목적은 제한이 아니라 요리에 쓸모를 주는 것.

### 3.4 농사

- 도구: 괭이(경작) → 씨앗 심기 → 물뿌리개(물주기) → 수확.
- 작물 상태: `빈 땅 → 경작됨 → 심음 → 성장 단계 1..N → 수확 가능`.
- 물을 안 준 날은 성장하지 않을 뿐, **죽지 않음** (디자인 원칙 2).
- 친구가 내 농장에 와서 물을 줄 수 있음 (협력 요소).
- 프로토타입 작물: 계절별 3종 × 4계절 = 12종 (도트는 자체 제작). 목록과 가격은 [GAME_DATA.md](GAME_DATA.md).

### 3.5 채집 · 낚시

- 채집: 공유 지역 오브젝트에 다가가 상호작용 → 획득. 플레이어별 리스폰.
- 낚시: 타이밍 미니게임 1종 (게이지 안에 맞추기). 물고기 희귀도 3단계.

### 3.6 인벤토리 · 제작 · 요리

- 인벤토리 24칸, 아이템 스택 최대 99.
- 제작대에서 레시피 기반 제작 (예: 나무 10 → 울타리 1).
- 요리: 재료 조합 → 기력 회복 음식, 선물용 아이템.

### 3.7 경제

- 화폐: 골드 1종.
- NPC 상점: 씨앗·기본 재료 판매, 수확물 매입 (고정 가격).
- 플레이어 간 거래: **1:1 교환 창** (프로토타입). 경매장은 범위 밖.
- 인플레이션 방지: 고정 매입가 + 꾸미기 아이템 같은 골드 소모처.

### 3.8 소셜

- 채팅: 근처(같은 맵, 화면 거리 안의 사람에게 말풍선) / 전체(모든 맵의 접속한 모두, 나를 차단한 사람은 빼고) / 귓속말.
- 친구 목록, 친구 농장 방문.
- 이모트 4~6종 (손 흔들기, 하트 등).
- 선물: 다른 플레이어에게 아이템 선물 → 소소한 호감 표시.

### 3.9 마을 의뢰 (공동 목표)

- 게시판에 "이번 주 목표: 사과 500개 모으기" 같은 서버 공동 목표.
- 달성 시 모든 기여자 보상 + 마을 시설 영구 해금.
- MMO다운 "함께 만든다"는 감각의 핵심 장치.

### 3.10 NPC

- 프로토타입: 상점 주인 1명, 게시판 관리인 1명. 고정 위치, 간단한 대사.
- 호감도·일정(스케줄) 시스템은 범위 밖 (추후 검토).

---

## 4. 기술 스택 (제안)

| 영역              | 선택                                                | 이유                                                                                                          |
| ----------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 언어              | **TypeScript** (클라이언트·서버 공통)               | 타입·데이터 정의를 양쪽에서 공유                                                                              |
| 클라이언트 렌더링 | **Phaser 3**                                        | 2D 타일맵·스프라이트·카메라 기본 제공, Tiled 맵 직접 로드                                                     |
| UI                | Phaser 내장 + 필요 시 HTML 오버레이                 | 인벤토리·채팅 같은 UI는 DOM이 편함                                                                            |
| 실시간 서버       | **Node.js + Colyseus**                              | 룸(방) 단위 상태 동기화 제공, MMO 학습에 적합                                                                 |
| 웹 API            | Colyseus 내장 Express 라우트                        | 로그인·계정 등 비실시간 요청                                                                                  |
| DB                | **PostgreSQL** + Prisma ORM                         | 플레이어·인벤토리·농장 영속 저장                                                                              |
| 캐시              | (초기 없음) → 필요 시 Redis                         | 서버 1대일 동안은 불필요                                                                                      |
| 맵 제작           | Tiled Map Editor                                    | JSON 내보내기 → 클라·서버 동일 파일 사용                                                                      |
| 아트              | 무료 에셋으로 시작 → 추후 Aseprite 자체 도트로 교체 | 16×16 타일, 캐릭터 4방향 걷기. 상업 이용 가능한 라이선스(CC0 등)만 사용하고 출처는 `assets/CREDITS.md`에 기록 |
| 저장소 구조       | pnpm 워크스페이스 모노레포                          | client / server / shared 패키지                                                                               |
| 배포              | Docker Compose (서버 + DB)                          | 로컬·VPS 동일 환경                                                                                            |

네트워크는 **Colyseus로 확정**. 직접 구현 대신 게임 내용에 집중하고, 동기화 원리는 Colyseus 동작을 보며 학습합니다.

---

## 5. 아키텍처

```
 ┌──────────── 브라우저 ────────────┐
 │  Phaser 클라이언트               │
 │  - 입력 → 서버로 "의도" 전송      │
 │  - 서버 상태 수신 → 보간 렌더링   │
 └──────────────┬──────────────────┘
                │ WebSocket (Colyseus)
 ┌──────────────▼──────────────────┐
 │  게임 서버 (Node.js)             │
 │  ├─ TownRoom   (마을 광장, 공유) │
 │  ├─ WildRoom   (숲/해변, 공유)   │
 │  ├─ FarmRoom   (농장, 플레이어별)│
 │  └─ WorldClock (서버 시간·날씨)  │
 └──────────────┬──────────────────┘
                │ Prisma
 ┌──────────────▼──────────────────┐
 │  PostgreSQL                      │
 └──────────────────────────────────┘
```

### 5.1 원칙

- **서버 권한(Server-authoritative)**: 이동·수확·거래 결과는 서버가 판정. 클라이언트는 "이 칸에 물을 주고 싶다"는 요청만 보냄.
- **맵 = 룸**: 맵마다 Colyseus 룸 1개. 맵 이동 = 룸 나가기 + 들어가기.
  - 들어갈 때 `from`(어느 맵에서 왔는지)은 함께 쓰는 맵(마을·숲·바닷가 등)이면 서버가 확인: 이전 룸이 떠날 때 서버 위치에서 5칸 안에 있던 포털(·섬 비행장)의 목적지를 적어 두고(`SessionRegistry.noteExit`, 60초), 이 맵이 그 목록에 있을 때만 포털 도착 칸에 세움. 아니면 `from`을 무시하고, 마지막에 있던 맵·마을·운영자 이동이 아니면 403 → 클라이언트는 마을로. 섬·집·황금섬은 `onAuth`가 출입을 봄 (DB를 기다리는 동안 내보내졌으면 `onJoin`이 다시 막음). 섬·집에서 `from`이 `town`(비행장 — 친구 창·초대장 비행은 어디서든 이것)이 아니면 같은 확인을 통과할 때만 그 포털 도착 칸, 아니면 비행장 도착 (울타리 안 집 문 앞에 바로 내리지 않게). 떠난 기록에 주인도 적어(`MapExit.owner`) 다른 주인의 섬·집 기록은 안 믿음. 남의 섬·집에 `from` 없이 들어오면 저장된 위치(다른 섬에서 적은 것일 수 있음) 대신 비행장 (테스트는 `visitAt`으로 자리를 정함).
  - 섬 주인이 내보낸 손님(`sim.evicted`)은 마을로 가거나 끊길 때까지 `move`·`hello`만 받음 (`onLive`, 미룬 요청도), 하던 거래는 닫힘.
  - 섬·집 룸은 주인마다 하나 (`ownedRooms.ts`): 룸이 밭·꾸미기의 원본이라 둘이 열리면 물건이 둘이 됨. 가득 차도 룸을 잠그지 않고(잠기면 Colyseus가 새 룸을 엶) 손님 수를 `onJoin`에서 셈 — 손님 7명까지, 넘으면 403 "손님이 가득 찼어요" → 클라이언트는 마을로. 주인과 운영자가 옮긴 사람은 늘 들어감. 이미 열려 있으면 두 번째 룸은 만들지 못하고(409), 새 룸은 닫히는 옛 룸의 마지막 저장이 끝난 뒤에 읽음 (8초 넘으면 503). 옛 룸이 밭을 저장하지 못했으면 3초마다 다시 하며 자리를 쥐고 있음 (10분 뒤 포기). 룸 번호로 바로 들어와도(`joinById`) 요청한 주인이 룸 주인과 다르면 403.
  - 입장 거절 글은 오류 메시지와 함께 닫는 이유(4002, 123바이트까지)에도 실음 (`refusal.ts`): Godot은 닫기와 함께 온 마지막 메시지를 버림.
- **틱 레이트**: 서버 20Hz, 클라이언트는 위치 보간(interpolation)으로 부드럽게 표시.
- **이동 예측**: 내 캐릭터는 클라이언트에서 먼저 움직이고(client-side prediction), 서버 결과와 다르면 보정.
- **저장 시점**: 중요한 행동(거래, 구매)은 즉시 DB 저장. 위치·농장 상태는 주기적(30초) + 로그아웃 시 저장.
  - 떠날 때 세 번까지 해도 저장하지 못하면 (DB가 오래 안 될 때) 가방·꾸미기·밭·기여·골드 기록을 한 묶음으로 맡아 두고 5초마다 다시 저장 (`leftoverSaves.ts`). 그동안 그 계정의 접속과 그 사람 섬·집 열기는 503 "잠시 뒤에 다시", 밭만 따로 저장하지 않음, 운영자의 접속하지 않은 사람 고치기·되돌리기도 미룸. 축제 정산은 접수한 수가 DB에 다 저장될 때까지 12분 안에서 기다림. DB에 쓸 수 있는데 그 저장만 10분 넘게 거절되면 포기하고, 열린 섬·집 룸을 DB대로 되돌린 뒤 로그. 메모리에만 있어 서버가 꺼지면 사라짐 (끌 때 한 번 더 저장)
  - 운영자가 스냅샷으로 되돌리면 손님만 남은 섬·집 룸도 꾸미기·상자·섬 넓이·반려동물을 그때 것으로 바꿈 (`farms.onRestore`). 접속하지 않은 사람 고치기는 그 계정의 접속·나가는 저장과 겹치지 않음 (`sessions.edit`)

### 5.2 모노레포 구조 (예정)

```
mmorpg-project/
├─ packages/
│  ├─ client/     # Phaser + Vite
│  ├─ server/     # Colyseus 룸, API, Prisma
│  └─ shared/     # 아이템·작물 데이터, 메시지 타입, 상수
├─ assets/        # 원본 아트(.aseprite), 맵(.tmx)
├─ docs/          # 명세서
└─ docker-compose.yml
```

### 5.3 배포 환경 (보유 홈서버)

#### 보유 장비

| 장비            | 사양                                                               | 현재 상태                                  |
| --------------- | ------------------------------------------------------------------ | ------------------------------------------ |
| 미니 PC         | AMD Ryzen 7 H 255 (8코어/16스레드), Radeon 780M, RAM 64GB, SSD 1TB | Proxmox VE, 다른 서비스 몇 개 운용 중      |
| Synology DS918+ | Intel Celeron J3455, RAM 8GB(증설)                                 | NAS 운용 중                                |
| 도메인          | `chillguy.co.kr`                                                   | Cloudflare DNS + Cloudflare Tunnel 사용 중 |

프로토타입 목표(동시 접속 수십~수백 명)에는 미니 PC 사양이 충분히 넉넉합니다. 게임 서버 1개 프로세스는 CPU 1~2코어, RAM 1GB 안쪽이면 충분할 것으로 예상합니다.

#### 역할 분담

| 장비                | 역할                                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Proxmox 미니 PC** | 게임 운영. 새 VM 1대 `mmo-prod`에서 Docker Compose로 `caddy`(정적 파일·리버스 프록시) + `server`(Colyseus) + `postgres` 실행 |
| **Synology DS918+** | 백업과 보관. DB 덤프·VM 백업 저장, 원본 아트(.aseprite)·맵(.tmx) 보관                                                        |
| **Cloudflare**      | 외부 공개. 기존 터널에 게임용 호스트 이름만 추가 (공유기 포트 개방 없음, 집 IP 비노출)                                       |

#### 게임 서버 VM (권장 초기값)

| 항목                | 값                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------- |
| OS                  | Debian 12 (Docker 설치)                                                                       |
| vCPU / RAM / 디스크 | 4 / 8GB / 64GB                                                                                |
| 네트워크            | 내부 IP 고정, 외부 포트 개방 없음                                                             |
| 이유                | 이미 운용 중인 다른 서비스와 분리. 업데이트 전 Proxmox 스냅샷을 찍어 두면 문제 시 바로 되돌림 |

필요하면 같은 사양으로 `mmo-dev` VM을 하나 더 만들어 테스트용 서버로 씁니다.

#### 외부 접속 (Cloudflare Tunnel로 확정)

```
 플레이어 브라우저
     │  https://game.chillguy.co.kr      (게임 화면 + WebSocket)
     ▼
 Cloudflare ──(기존 터널)──► cloudflared ──► mmo-prod VM :80 (Caddy)
                                                ├─ /       → 클라이언트 정적 파일
                                                ├─ /api/*  → server (로그인 등)
                                                └─ /ws     → server (Colyseus WebSocket)
```

- 호스트 이름 하나(`game.chillguy.co.kr`)로 화면·API·WebSocket을 모두 제공 → 쿠키·CORS 설정이 단순해짐.
- Cloudflare는 WebSocket을 기본 지원. 연결이 한동안 조용하면 끊길 수 있으므로 Colyseus의 주기적 ping(기본 동작)을 유지.
- 서버가 보는 접속 IP는 Cloudflare 것이므로, 로그인 시도 제한 등은 `CF-Connecting-IP` 헤더로 실제 IP를 판단.
- 테스트 서버(`dev.chillguy.co.kr`)는 **Cloudflare Access**로 초대한 이메일만 들어오게 막아 둠. 공개 전까지는 운영 서버도 같은 방식으로 막을 수 있음.

#### 백업 (NAS)

| 대상         | 방법                                              | 주기 · 보관     |
| ------------ | ------------------------------------------------- | --------------- |
| PostgreSQL   | VM의 cron이 `pg_dump` → NAS 공유 폴더(NFS)로 저장 | 매일, 14일 보관 |
| 게임 서버 VM | Proxmox 백업(vzdump) → NAS를 NFS 저장소로 등록    | 매주, 4개 보관  |
| 원본 아트·맵 | NAS 폴더 + Git 레포                               | 작업할 때마다   |

- 복구 연습: M3(계정·저장) 완료 시 백업에서 DB를 실제로 한 번 복구해 봄.

#### 개발 흐름

- 개발은 각자 PC에서 `pnpm dev` + 로컬 Docker DB.
- 배포는 처음엔 수동: VM에서 `git pull` → `docker compose up -d --build`. 단계별 안내는 [DEPLOY.md](DEPLOY.md).
- 익숙해지면 GitHub Actions로 이미지를 빌드하고 VM에서 받아 실행하는 자동 배포 검토 (범위 밖).

---

## 6. 데이터 모델 (초안)

```
Account     (id, username(unique), passwordHash, createdAt, lastLoginAt,
             role(player|gm|gmplay), mutedUntil, bannedUntil, banReason, tokenVersion)   ← 운영자 도구. 영구 = 9999년
Character   (id, accountId(unique), name(unique), look, currentMap, x, y, facing,
             createdAt, updatedAt)        ← M3 구현. gold·energy는 M4~M5에서 추가
Skill       → Character.farmingXp·foragingXp·fishingXp·cookingXp (M8-1, 레벨은 표로 계산)
GatheredPoint (characterId, pointKey, day)  ← M8-1. 플레이어별 채집 리스폰
InventorySlot (characterId, slotIndex, itemId, quantity)
FarmTile    (characterId, x, y, state, cropId, growthStage, wateredToday, plantedDay)
Friendship  (characterId, friendId, helper, createdAt)   ← M6 구현. 한쪽 방향: 주인이 손님을 추가하면 손님이 주인 농장 방문 가능. helper = 이 친구에게 밭일을 맡김 (farmHelp.ts)
TownProject (id, completedAt)                         ← M7 구현. 의뢰 내용은 shared/data/town_projects.json
Contribution(projectId, characterId, goalIndex, amount) ← 진행률 = 합계 (따로 세지 않음)
Character.bagSize·bagTickets·bagQuestsDone·bagProgress ← 가방 확장
FarmDecor   (characterId, x, y, kind, items)     ← 꾸미기·보관 상자. 가방과 한 트랜잭션으로 저장
Mail        (toCharacterId, fromCharacterId, fromName, text, itemId, quantity, gold, readAt, claimedAt) ← 우편함
Feedback    (accountId, characterName, kind, text, map, tileX, tileY, gameTime, appVersion, client) ← 플레이테스트 의견
AdminAction (actorAccountId, actorName, source(chat|web|cli), action, targetAccountId, targetName,
             params, before, after, reason, requestId(unique), result, error, revertedBy) ← 운영자 기록
ServerState (key, value(Json))                   ← 서버 전체 값 (운영자가 바꾼 게임 시계, 예약 공지·점검, 로그인 틀림·잠김 등)
CharacterSnapshot (id, characterId, kind, takenBy, note, gold, items, data(Json)) ← 운영자 되돌리기용 스냅샷
Character.island                                  ← 내 농장 섬 시드 (shared island.ts, classic = 처음 농장 farm.json). 새 캐릭터는 만들 때 POST /api/character { island } 로 고름
Invitation  (fromId, toId, createdAt, expiresAt)       ← 섬 초대장 (invite.ts). 한 사람에게 한 장, 쓰면 지움
Character.islandStars                             ← 섬 별점 최고 (islandRating.ts, 별 보상을 두 번 받지 않게)
IslandStamp (visitorId, ownerId, createdAt)          ← 섬 여행 수첩 도장 (처음 놀러 간 섬마다 하나)
IslandWeekVisit (week, ownerId, visitorId)           ← 이번 주 예쁜 섬 (주마다 구경 온 사람)
WeeklyIsland (week, ownerId, visitors)               ← 지난주 1등 정산 (한 주에 한 번)
```

- 아이템·작물·레시피 같은 **정적 데이터는 DB가 아닌 `shared/` 패키지의 JSON/TS 파일**로 관리 (버전 관리 쉬움).
- **저장 데이터 버전**: `Character.saveVersion` = `packages/shared/src/saveData.ts`의 `SAVE_VERSION` (지금 1). 저장 모양을 바꾸면 버전을 올리고 `server/src/saveMigrate.ts`의 `MIGRATIONS`에 옛 버전 → 새 버전 함수를 더합니다. 불러올 때 올리고, 다음 저장 때 새 버전으로 씁니다. 스냅샷 JSON에도 `v`가 남습니다.
- **아이템 id를 바꿀 때**: 그냥 바꾸지 말고 `ITEM_ID_RENAMES`에 `옛 id: 새 id`를 더합니다 (지우지 않음). 가방·출하함·상자·꾸미기·도감·화로·가방 의뢰·주민 부탁·편지의 옛 id가 불러올 때 새 id로 바뀝니다. 목록에 없는 꾸미기는 화면에 없지만 DB에서 지우지 않습니다 (상자째 사라지지 않게). 작물 id를 바꿀 때는 `CROP_ID_RENAMES`에 더합니다 (농장 밭을 불러올 때 바뀜). 목록에 없는 작물은 시든 덩굴이 되어 치울 수 있습니다.

---

## 7. 네트워크 메시지

Colyseus 룸 메시지 전체. `packages/shared/src/messages.ts`의 `MESSAGE` 주석에서 만든 표라 손으로 고치지 않습니다 — 주석을 고친 뒤 `packages/server`에서 `node scripts/specMessages.ts`를 돌리면 다시 쓰이고, 테스트(`server/test/specMessages.test.ts`)가 표와 코드가 같은지 확인합니다. 위치·외형·타일·꾸미기 같은 상태는 메시지가 아니라 Colyseus 상태 동기화(`server/src/rooms/schema.ts`)로 갑니다.

<!-- 메시지 표: messages.ts에서 만듦 (packages/server/scripts/specMessages.ts) -->

#### 기본

| 방향 | 메시지            | 내용                                                                                                    |
| ---- | ----------------- | ------------------------------------------------------------------------------------------------------- |
| C→S  | `hello`           | 준비 완료, 접속 정보 요청                                                                               |
| S→C  | `welcome`         | hello에 대한 답                                                                                         |
| C→S  | `move`            | 이동 입력 (MoveMessage). 위치는 보내지 않음 — 서버가 계산                                               |
| C→S  | `useTool`         | 도구 사용 (UseToolMessage)                                                                              |
| C→S  | `dev`             | 채팅창의 "/" 운영자 명령 (/지급 등, gm.ts). 권한은 서버가 확인, 결과는 gmReply                          |
| S→C  | `notice`          | 화면 알림 (NoticeMessage)                                                                               |
| S→C  | `clock`           | 서버 시계가 바뀜 (개발 명령). ClockMessage                                                              |
| C→S  | `moveItem`        | 인벤토리 칸 옮기기 (MoveItemMessage)                                                                    |
| C→S  | `buy`             | 잡화점에서 사기 (BuyMessage)                                                                            |
| C→S  | `sell`            | 잡화점에 팔기 (SellMessage)                                                                             |
| C→S  | `ship`            | 출하함에 넣기 (ShipMessage)                                                                             |
| C→S  | `block`           | 이 사람 차단 (BlockMessage) — 귓속말·채팅·이모트·편지·방명록·거래·선물을 받지 않음                      |
| C→S  | `unblock`         | 차단 풀기 (BlockMessage)                                                                                |
| C↔S  | `blocks`          | C→S 차단 목록 요청(내용 없음), S→C BlocksMessage                                                        |
| C→S  | `report`          | 운영자에게 신고 (ReportMessage)                                                                         |
| C→S  | `unship`          | 출하함에 넣은 것 되찾기 (UnshipMessage, 아침 6시 전까지)                                                |
| S→C  | `shipReport`      | 아침 출하 정산에서 팔린 것 (ShipReportMessage). 06시, 접속하기 전·맵을 옮기는 사이 정산된 것은 hello 뒤 |
| C→S  | `discard`         | 가방 칸 버리기 (DiscardMessage)                                                                         |
| C→S  | `sortBag`         | 가방 정리 (내용 없음, 툴바 칸은 그대로)                                                                 |
| S→C  | `inventory`       | 내 인벤토리 전체. 클라이언트가 같은 이름으로 요청하면 다시 보냄. InventoryMessage                       |
| S→C  | `inventoryUpdate` | 바뀐 칸·골드만. InventoryUpdateMessage                                                                  |

#### 소셜 (M6)

| 방향 | 메시지  | 내용                                                                |
| ---- | ------- | ------------------------------------------------------------------- |
| C↔S  | `chat`  | 채팅. C→S ChatSendMessage, S→C ChatMessage                          |
| C↔S  | `emote` | 이모트. C→S EmoteSendMessage, S→C EmoteMessage (근처 사람에게)      |
| S→C  | `act`   | 근처 사람이 도구를 휘두름 (ActMessage) → 그 캐릭터의 도구 쓰는 동작 |

#### 함께 채집 (spawns.ts)

| 방향 | 메시지        | 내용                                                                 |
| ---- | ------------- | -------------------------------------------------------------------- |
| C→S  | `spawnHit`    | 반짝이는 희귀 채집물 줍기·큰 나무 치기 (SpawnHitMessage)             |
| S→C  | `spawnPicked` | 내가 이 희귀 채집물을 주웠음 (SpawnPickedMessage) → 내 화면에서 숨김 |

#### 캐릭터 옷 (docs/GAME_DATA.md 10장)

| 방향 | 메시지        | 내용                                                                                                                                    |
| ---- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| C↔S  | `wardrobe`    | C→S 옷장 요청(내용 없음), S→C WardrobeMessage                                                                                           |
| C→S  | `outfitBuy`   | 잡화점에서 옷 사기 (OutfitBuyMessage)                                                                                                   |
| C→S  | `outfitWear`  | 옷장에서 골라 입기 (OutfitWearMessage)                                                                                                  |
| C↔S  | `titles`      | C→S 칭호 요청(내용 없음) 또는 고르기(TitlePickMessage), S→C 얻은 칭호·고른 것 (TitlesMessage, playerTitle.ts). 새 칭호를 얻을 때도 보냄 |
| C↔S  | `houseStyle`  | C→S 집 고치기 상태 요청(내용 없음) 또는 사기·바꾸기(HouseStyleBuyMessage), S→C HouseStyleMessage (houseStyle.ts)                        |
| C→S  | `houseFund`   | 잡화점 "집 늘리기" 탭에서 저금통 넣기·꺼내기·공사 시작 (HouseFundMessage, houseLevel.ts). 결과는 S→C houseStyle                         |
| C↔S  | `market`      | C→S 오늘 시세 요청(내용 없음), S→C 오늘의 귀한 것·남은 웃돈 (MarketMessage, market.ts). 접속·06시·팔 때도 보냄                          |
| C→S  | `marketFav`   | 오늘의 귀한 것 가운데 하나 찜하기 (MarketFavMessage, market.ts) — 답은 market                                                           |
| C↔S  | `maintenance` | C→S 점검 예정 요청(내용 없음), S→C MaintenanceMessage (정하거나 취소하면 모두에게)                                                      |

#### 마을 축제 (festival.ts, docs/GAME_DATA.md 20장)

| 방향 | 메시지          | 내용                                                             |
| ---- | --------------- | ---------------------------------------------------------------- |
| C↔S  | `festival`      | C→S 축제 요청(내용 없음), S→C FestivalMessage (시작·끝·출품마다) |
| C→S  | `festivalEnter` | 게시판에서 출품 (FestivalEnterMessage)                           |

#### 침대에서 자기 (sleep.ts, docs/GAME_DATA.md 22장)

| 방향 | 메시지      | 내용                                                                               |
| ---- | ----------- | ---------------------------------------------------------------------------------- |
| C↔S  | `sleep`     | C→S 침대에서 자기 (SleepMessage), S→C 잔 결과 (SleptMessage)                       |
| S→C  | `breakfast` | 든든한 아침을 먹음 (BreakfastMessage, breakfast.ts)                                |
| S→C  | `boosts`    | 오늘의 작은 운과 지금 음식 덤 (BoostsMessage, boosts.ts). 접속·06시·요리를 먹을 때 |

#### 집 구경 방명록 (houseVisit.ts, docs/GAME_DATA.md 23장)

| 방향 | 메시지        | 내용                                                                                       |
| ---- | ------------- | ------------------------------------------------------------------------------------------ |
| C↔S  | `guestbook`   | C→S 방명록 요청(내용 없음), S→C GuestbookMessage (바뀔 때마다 집 안 모두에게)              |
| C→S  | `guestLike`   | ♥ 누르기/거두기 (GuestLikeMessage)                                                         |
| C→S  | `guestNote`   | 한마디 남기기 (GuestNoteMessage, 빈 글 = 지우기)                                           |
| C→S  | `guestErase`  | 집 주인이 한 줄 지우기 (GuestEraseMessage)                                                 |
| C→S  | `guestReply`  | 집 주인이 한 줄에 답글 달기 (GuestReplyMessage, 빈 글 = 답글 지우기)                       |
| C↔S  | `guestVisits` | C→S 내가 남긴 방명록 글 요청(내용 없음), S→C GuestVisitsMessage                            |
| C→S  | `decorTurn`   | 내 집 가구 돌리기 (DecorTurnMessage, (x, y) = 가구가 차지한 칸 하나)                       |
| C→S  | `photoFrame`  | 내 집 사진 액자에 사진 걸기 (PhotoFrameMessage)                                            |
| C↔S  | `photoLike`   | 손님이 사진이 걸린 액자에 ♥ (PhotoLikeMessage — C→S 액자 칸, S→C 방 모두에게 칸·누른 사람) |
| C→S  | `decorPush`   | 내 집 가구를 바라보는 쪽으로 한 칸 밀기 (DecorPushMessage)                                 |

#### 주민과 친해지기 (residents.ts, docs/GAME_DATA.md 19장)

| 방향 | 메시지            | 내용                                                                                               |
| ---- | ----------------- | -------------------------------------------------------------------------------------------------- |
| C↔S  | `residents`       | C→S 주민 친밀도 요청(내용 없음), S→C ResidentsMessage                                              |
| S→C  | `residentTalk`    | 주민이 한 말 (말풍선) ResidentTalkMessage                                                          |
| C→S  | `residentChoice`  | 고르기 대화에서 대답 고르기 (ResidentChoiceMessage)                                                |
| C→S  | `residentGift`    | 평소 선물 — 든 물건 하나를 주민에게 (ResidentGiftMessage, 주민마다 게임 하루 한 번)                |
| S→C  | `residentGiftAsk` | 말을 건 뒤 든 물건을 평소 선물로 줄 수 있음 — 화면이 "선물할까요?"를 물음 (ResidentGiftMessage)    |
| S→C  | `palScene`        | 단짝 이웃 약속의 하루를 엶 (PalSceneMessage, residentPal.ts) — 고른 말은 residentChoice(heart 0)   |
| S→C  | `palSceneEnd`     | 고른 뒤의 이야기 (PalSceneEndMessage) — 이때 이미 저장에 실림                                      |
| C→S  | `plateText`       | 문패에 글 새기기 (PlateTextMessage, houseStyle.ts — 마을 상점 목공방에서, 빈 글이면 지움)          |
| C→S  | `errand`          | 가게 주인 심부름 맡기·마치기 (ErrandMessage, keeperStories.ts) — 진행은 residents 메시지의 errands |

#### 주민 부탁 (requests.ts, docs/GAME_DATA.md 18장)

| 방향 | 메시지          | 내용                                                 |
| ---- | --------------- | ---------------------------------------------------- |
| C↔S  | `requests`      | C→S 오늘의 부탁 요청(내용 없음), S→C RequestsMessage |
| C→S  | `requestTurnIn` | 게시판에서 부탁 들어주기 (RequestTurnInMessage)      |

#### 운영자 이벤트 (events.ts, docs/GAME_DATA.md 17장)

| 방향 | 메시지  | 내용                                                                                   |
| ---- | ------- | -------------------------------------------------------------------------------------- |
| C↔S  | `event` | C→S 이벤트 요청(내용 없음), S→C 지금 진행 중인 이벤트 (요청·시작·끝날 때) EventMessage |

#### 친해지기 (critters.ts, docs/GAME_DATA.md 16장)

| 방향 | 메시지     | 내용                                                                  |
| ---- | ---------- | --------------------------------------------------------------------- |
| C↔S  | `critters` | C→S 동물 친구 요청(내용 없음), S→C CrittersMessage (먹이를 줄 때마다) |

#### 반려동물 (pet.ts, docs/GAME_DATA.md 31장)

| 방향 | 메시지          | 내용                                                                                                                |
| ---- | --------------- | ------------------------------------------------------------------------------------------------------------------- |
| C↔S  | `pet`           | C→S 내 반려동물 요청(내용 없음), S→C PetMessage (만나거나 돌볼 때마다)                                              |
| C→S  | `petAdopt`      | 바구니의 아이를 가족으로 맞기 (PetAdoptMessage) — 답은 pet                                                          |
| S→C  | `petHappy`      | 방 모두에게: 누군가 쓰다듬거나 간식을 줌 → 머리 위 하트 (PetHappyMessage). 쓰다듬기·간식은 spawnHit                 |
| C→S  | `petTrick`      | 내 반려동물에게 재주 시키기·연습 (PetTrickMessage) — 연습이면 답은 pet. S→C: 방 모두에게 재주를 보임 (PetTrickShow) |
| C→S  | `petCollar`     | 목줄 고르기 (PetCollarMessage) — 답은 pet                                                                           |
| C→S  | `petClothesBuy` | 옷가게에서 반려동물 옷 사기 (PetClothesBuyMessage) — 답은 pet                                                       |
| C→S  | `petWear`       | 반려동물 옷 입히기·벗기기 (PetWearMessage) — 답은 pet                                                               |
| C→S  | `knitWear`      | 털실로 짠 입을 것을 옷장(반려동물 옷장)에 넣기 (KnitWearMessage, knit.ts) — 답은 wardrobe 또는 pet                  |

#### 닭장 (coop.ts, docs/GAME_DATA.md 40장)

| 방향 | 메시지    | 내용                                                                                                        |
| ---- | --------- | ----------------------------------------------------------------------------------------------------------- |
| C↔S  | `coop`    | C→S 내 닭장 요청(내용 없음), S→C CoopMessage (바뀔 때마다)                                                  |
| C→S  | `coopAct` | 짓기·넓히기(level)·병아리·모이·알·보내기 (CoopActMessage) — 답은 coop. 쓰다듬기는 spawnHit, 하트는 petHappy |

#### 외양간 (barn.ts, docs/GAME_DATA.md 47장)

| 방향 | 메시지    | 내용                                                                                                          |
| ---- | --------- | ------------------------------------------------------------------------------------------------------------- |
| C↔S  | `barn`    | C→S 내 외양간 요청(내용 없음), S→C BarnMessage (바뀔 때마다)                                                  |
| C→S  | `barnAct` | 짓기·넓히기(level)·데려오기·여물·거두기·보내기 (BarnActMessage) — 답은 barn. 빗질은 spawnHit, 하트는 petHappy |

#### 유리 온실 (greenhouse.ts, docs/GAME_DATA.md 42장)

| 방향 | 메시지          | 내용                                                                                            |
| ---- | --------------- | ----------------------------------------------------------------------------------------------- |
| C↔S  | `greenhouse`    | C→S 내 온실 요청(내용 없음), S→C GreenhouseMessage (바뀔 때마다)                                |
| C→S  | `greenhouseAct` | 짓기·넓히기(level)·심기·과일나무 화분·물통·거두기·뽑기 (GreenhouseActMessage) — 답은 greenhouse |

#### 도감 (collection.ts, docs/GAME_DATA.md 15장)

| 방향 | 메시지         | 내용                                                                                       |
| ---- | -------------- | ------------------------------------------------------------------------------------------ |
| C↔S  | `collection`   | C→S 도감 요청(내용 없음), S→C CollectionMessage (새로 기록될 때마다)                       |
| S→C  | `dayLog`       | 「오늘 하루」 (DayLog) — 도감을 물을 때와, 오늘 한 일이 늘 때마다 (정보 판의 작은 그림)    |
| C→S  | `letterKeep`   | 편지 모음첩의 한 통에 아끼는 편지 ★ 켜고 끄기 (LetterKeepMessage) — 답은 CollectionMessage |
| C↔S  | `friends`      | C→S 친구 목록 요청(내용 없음), S→C FriendsMessage                                          |
| C→S  | `friendAdd`    | 이름으로 친구 추가 (FriendAddMessage)                                                      |
| C→S  | `friendRemove` | 친구 삭제 (FriendRemoveMessage)                                                            |
| C→S  | `friendHelper` | 친구에게 밭일 맡기기·거두기 (FriendHelperMessage) — 답은 friends·notice                    |
| S→C  | `farmHelp`     | 섬 주인에게, 친구가 거둬 내 가방에 넣어 줌 (FarmHelpMessage). 바로 뒤에 inventoryUpdate    |
| C→S  | `tradeRequest` | 같은 맵의 사람에게 거래 신청 (TradeRequestMessage)                                         |
| S→C  | `tradeInvite`  | 거래 신청이 왔음 (TradeInviteMessage)                                                      |
| C→S  | `tradeAnswer`  | 거래 신청에 답 (TradeAnswerMessage)                                                        |
| C→S  | `tradeOffer`   | 내가 올린 내용 전체를 바꿈 (TradeOfferMessage). 바뀌면 양쪽 확인이 풀림                    |
| C→S  | `tradeConfirm` | 확인. 양쪽 다 확인하면 서버가 한 번에 교환                                                 |
| C→S  | `tradeCancel`  | 거래 취소                                                                                  |
| S→C  | `tradeState`   | 거래 창 내용 (TradeStateMessage)                                                           |
| S→C  | `tradeClosed`  | 거래가 끝남 (TradeClosedMessage)                                                           |
| C→S  | `gift`         | 같은 맵의 사람에게 선물 (GiftMessage)                                                      |

#### 마을 의뢰 (M7)

| 방향 | 메시지        | 내용                                                                                                              |
| ---- | ------------- | ----------------------------------------------------------------------------------------------------------------- |
| C↔S  | `projects`    | C→S 게시판 내용 요청(내용 없음), S→C ProjectsMessage (기여가 생기면 모두에게)                                     |
| C→S  | `contribute`  | 게시판지기 앞에서 기여 (ContributeMessage)                                                                        |
| C↔S  | `museum`      | C→S 마을 전시 요청(내용 없음), S→C 처음 맡긴 사람들 (MuseumMessage, museum.ts — 바뀌면 마을 모두에게)             |
| C→S  | `exhibit`     | 마을회관 앞에서 가방의 물건 하나를 전시실에 맡김 (ExhibitMessage)                                                 |
| C↔S  | `traps`       | C→S 내 통발 요청(내용 없음), S→C 자리마다 통발 수와 건질 수 있는 날 (TrapsMessage, traps.ts — 놓거나 건지면 다시) |
| C→S  | `trapSet`     | 물가 통발 자리에 가진 미끼만큼 통발 놓기 (TrapMessage)                                                            |
| C→S  | `trapPull`    | 놓아 둔 통발 건지기 (TrapMessage — 다음 날 06:00부터)                                                             |
| S→C  | `trapCatch`   | 건진 통발에 든 것 (TrapCatchMessage)                                                                              |
| C→S  | `rope`        | 동굴 구덩이에 밧줄 걸기 (RopeMessage, caveFloors.ts)                                                              |
| S→C  | `ropeHung`    | 밧줄을 걸었음 — 이제 그 층으로 내려갈 수 있음 (RopeHungMessage)                                                   |
| C→S  | `secret`      | 숨은 길 안쪽에서 살펴보기 (SecretMessage, secrets.ts) — 처음이면 선물과 secretFound                               |
| S→C  | `secretFound` | 숨은 자리를 처음 찾음 (SecretFoundMessage)                                                                        |

#### 채집·숙련도 (M8)

| 방향 | 메시지      | 내용                                                                       |
| ---- | ----------- | -------------------------------------------------------------------------- |
| C→S  | `gather`    | 채집 지점에서 채집 (GatherMessage). 도끼·곡괭이는 여러 번                  |
| S→C  | `gatherHit` | 도구로 한 번 쳤음 (GatherHitMessage)                                       |
| C↔S  | `gathered`  | C→S 요청(내용 없음), S→C 이 맵에서 오늘 이미 채집한 지점 (GatheredMessage) |
| C↔S  | `skills`    | C→S 요청(내용 없음), S→C 내 숙련도 경험치·고른 특기 (SkillsMessage)        |
| C→S  | `skillPerk` | 숙련도 특기 고르기 (SkillPerkMessage, perks.ts) — 답은 skills              |

#### 낚시·요리·제작·업그레이드 (M8-2)

| 방향 | 메시지          | 내용                                                                                                                                   |
| ---- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| C→S  | `fishCast`      | 낚싯대 던지기 (FishCastMessage)                                                                                                        |
| S→C  | `fishStart`     | 입질까지 기다릴 시간과 미니게임 시드 (FishStartMessage)                                                                                |
| C→S  | `fishResult`    | 미니게임에서 누르고 뗀 틱들 (FishResultMessage). 서버가 다시 돌려서 판정                                                               |
| S→C  | `fishEnd`       | 낚시 결과 (FishEndMessage)                                                                                                             |
| S→C  | `bugs`          | 이 맵에 지금 있는 곤충 가운데 내가 아직 안 잡은 것 (BugsMessage, bugs.ts) — 들어올 때와 시간대가 바뀔 때                               |
| C→S  | `bugCatch`      | 잠자리채 휘두르기 (BugCatchMessage)                                                                                                    |
| S→C  | `bugResult`     | 잡았는지 (BugResultMessage)                                                                                                            |
| S→C  | `birds`         | 이 맵에 지금 있는 새 가운데 내게서 아직 안 날아간 것 (BirdsMessage, birds.ts) — 들어올 때와 시간대가 바뀔 때                           |
| C→S  | `birdWatch`     | 쌍안경으로 지켜보기 시작 (BirdWatchMessage)                                                                                            |
| S→C  | `birdResult`    | 보았는지·날아갔는지 (BirdResultMessage)                                                                                                |
| C↔S  | `note`          | 악기 한 음. C→S NoteSendMessage, S→C NoteMessage (근처 사람에게, instruments.ts)                                                       |
| C→S  | `craft`         | 화덕·작업대에서 요리·제작 (CraftMessage)                                                                                               |
| C→S  | `smelt`         | 광장 작업대 화로(광석)·절임 항아리(작물·열매)에 넣기 (SmeltMessage — 설비는 recipeId로 앎)                                             |
| C→S  | `smelting`      | 화로·항아리 상태 요청 / S→C: 들어 있는 것 (SmeltingMessage — 두 설비가 한 목록)                                                        |
| C→S  | `eat`           | 음식 먹기 (EatMessage)                                                                                                                 |
| C→S  | `sitFire`       | 모닥불 바로 옆에서 앉기 (내용 없음 — 움직이면 일어남, shared campfireSit.ts)                                                           |
| C→S  | `drinkTea`      | 비 오는 저녁 처마 찻집에서 차 한 잔 (DrinkTeaMessage, shared teaStall.ts)                                                              |
| C→S  | `sitEaves`      | 비 오는 저녁 처마 밑 빈 의자에 앉기 (내용 없음 — 가장 가까운 빈 의자로 옮겨 앉음, 움직이면 일어남)                                     |
| C→S  | `upgrade`       | 잡화점에서 도구 업그레이드 (UpgradeMessage)                                                                                            |
| C→S  | `expand`        | 잡화점에서 농장 확장 (ExpandMessage)                                                                                                   |
| C→S  | `chestOpen`     | 내 농장의 보관 상자 열기 (ChestOpenMessage)                                                                                            |
| C→S  | `chestMove`     | 가방 칸 ↔ 상자 칸 옮기기 (ChestMoveMessage)                                                                                            |
| C→S  | `chestLabel`    | 상자 이름표 붙이기 (ChestLabelMessage, 빈 글 = 떼기)                                                                                   |
| S→C  | `chest`         | 상자 내용 (ChestMessage)                                                                                                               |
| C→S  | `bagTicket`     | 가방 확장권 쓰기 (BagTicketMessage)                                                                                                    |
| C→S  | `bagQuest`      | 잡화점 주인 특수 의뢰에 아이템 내기 (BagQuestMessage)                                                                                  |
| C→S  | `feedback`      | 플레이테스트 의견 (FeedbackMessage). 서버가 notice로 답함                                                                              |
| C→S  | `mailOpen`      | 우편함 열기 (받은 편지를 모두 읽음으로). 서버가 mail로 답함                                                                            |
| C→S  | `mailSend`      | 편지 보내기 (MailSendMessage)                                                                                                          |
| C→S  | `mailClaim`     | 편지에 든 물건·골드 받기 (MailClaimMessage)                                                                                            |
| C→S  | `mailDelete`    | 편지 지우기 (MailDeleteMessage, 받을 것이 남았으면 거부)                                                                               |
| C→S  | `residentReply` | 주민 편지에 고르는 말로 답장 (ResidentReplyMessage, 편지마다 한 번)                                                                    |
| S→C  | `mail`          | 받은 편지 목록 (MailMessage)                                                                                                           |
| S→C  | `mailbox`       | 안 읽은 편지 수 (MailboxMessage). 접속할 때와 새 편지가 왔을 때. C→S: (내용 없음) 다시 요청                                            |
| S→C  | `gmReply`       | 운영자 명령 결과 여러 줄 (GmReplyMessage). 채팅창에 시스템 줄로                                                                        |
| S→C  | `adminMove`     | 운영자가 다른 맵으로 옮김 (AdminMoveMessage). 클라이언트가 그 맵으로 이동                                                              |
| C↔S  | `invites`       | C→S 초대장 목록 요청(내용 없음), S→C InvitesMessage (invite.ts)                                                                        |
| C→S  | `inviteSend`    | 이름으로 섬 초대장 보내기 (InviteSendMessage)                                                                                          |
| C→S  | `inviteCancel`  | 보낸 초대장 취소 (InviteTargetMessage, 받은 사람)                                                                                      |
| C→S  | `inviteUse`     | 받은 초대장 쓰기 (InviteTargetMessage, 섬 주인) → S→C inviteGo                                                                         |
| S→C  | `inviteGo`      | 초대장으로 갈 수 있음 (InviteGoMessage) → 비행기 연출 뒤 그 섬으로                                                                     |
| C→S  | `visitorKick`   | 섬 주인이 방문객 내보내기 (VisitorKickMessage)                                                                                         |
| C→S  | `golden`        | 내 섬의 황금 워프를 밟음 / 황금섬 선착장에서 돌아가기 (GoldenMessage, golden.ts)                                                       |
| C→S  | `islandMove`    | 잡화점에서 섬 이사 (IslandMoveMessage, island.ts). 결과는 notice + islandMoved                                                         |
| S→C  | `islandMoved`   | 섬 이사 끝 ({ island: 새 시드 })                                                                                                       |
| C→S  | `islandOpen`    | 오늘 내 섬 공개 켜기·끄기 (IslandOpenMessage, invite.ts) → S→C openIslands                                                             |
| C↔S  | `openIslands`   | C→S 섬 구경 목록 요청(내용 없음), S→C OpenIslandsMessage                                                                               |
| C→S  | `islandVisit`   | 공개한 섬으로 놀러 가기 (InviteTargetMessage, 섬 주인) → S→C inviteGo                                                                  |
| C↔S  | `prettyIslands` | C→S 이번 주 예쁜 섬 요청(내용 없음), S→C PrettyIslandsMessage (prettyIsland.ts)                                                        |
| C→S  | `photoPublic`   | 내 사진 액자를 마을 게시판에서 모두에게 보이기 켜기·끄기 (PhotoPublicMessage) → S→C prettyIslands 다시                                 |
| C→S  | `letterCover`   | 편지 모음첩 표지·스티커 고르기 (residentLetters.ts LetterCoverChoice) → S→C collection                                                 |
| S→C  | `treeShaken`    | 맵 모두에게 열매나무를 흔든 모습 (TreeShakenMessage) — 나무가 흔들리고 열매가 떨어짐                                                   |
| S→C  | `snowGathered`  | 눈 오는 날 맨손으로 땅을 봐서 눈덩이를 하나 얻음 (SnowGatheredMessage) — 눈 가루 효과·"+1 눈덩이"                                      |
| C↔S  | `harvest`       | C→S 가을 수확제 상태 요청(내용 없음) 또는 바구니에 내기 (HarvestOfferMessage), S→C HarvestMessage (harvest.ts)                         |
| C↔S  | `starlight`     | C→S 겨울 별빛 축제 상태 요청(내용 없음) 또는 트리에 걸기 (HarvestOfferMessage), S→C HarvestMessage (starlight.ts — 수확제와 같은 모양) |
| C↔S  | `blossom`       | 봄 꽃 축제 꽃수레 (springSummerFest.ts — 수확제와 같은 모양)                                                                           |
| C↔S  | `seaside`       | 여름 바닷가 축제 모래성 (springSummerFest.ts — 수확제와 같은 모양)                                                                     |
| C↔S  | `stargaze`      | C→S 별 보기 (내용 없음, 겨울 맑은 밤 등대언덕 등대 옆), S→C 오늘 밤의 별자리 (StargazeMessage) — stars.ts                              |
| C↔S  | `leafLantern`   | C→S 잎등 띄우기 (내용 없음, 잎등 밤 광장 등불나무 2칸 안), S→C 마을 룸 모두에게 누가 띄웠는지 (LeafLanternMessage) — leafLantern.ts    |
| C↔S  | `festLantern`   | C→S 축제 등불 달기 (내용 없음, 계절 축제 때 광장 등불나무 2칸 안), S→C 마을 룸 모두에게 (FestLanternMessage) — festLantern.ts          |
| C→S  | `picnic`        | 계절 소풍 도시락 나누기 (HarvestOfferMessage — 든 요리 칸, 소풍 날 11~15시 돗자리 2칸 안) — picnic.ts                                  |
| C↔S  | `snowball`      | C→S 들고 있는 눈덩이 던지기 (SnowThrowMessage), S→C 근처 모두에게 날아간 눈덩이 (SnowThrownMessage) — snowball.ts                      |
| C↔S  | `derby`         | C→S 낚시 대회 상황 요청 (내용 없음), S→C 대회 날 순위 (DerbyMessage — 접속한 모두에게, 기록이 바뀌거나 시작·끝날 때) — derby.ts        |
| C→S  | `kite`          | 연 띄우기·감기 (KiteMessage) — 높이는 Player.act로 모두에게 (kite.ts)                                                                  |
| S→C  | `kiteGust`      | 바람 신호 (KiteGustMessage) — in 뒤에 바람이 닿음                                                                                      |
| C→S  | `kitePull`      | 줄 당기기 (KitePullMessage)                                                                                                            |
| S→C  | `kiteResult`    | 당긴 결과 (KiteResultMessage)                                                                                                          |
| C↔S  | `cookoff`       | C→S 요리 대회 상황 요청 (내용 없음), S→C 대회 날 순위 (CookoffMessage — 접속한 모두에게) — cookoff.ts                                  |
| C→S  | `cookoffEnter`  | 심사 상에 든 요리 내기 (CookoffEnterMessage)                                                                                           |
| C↔S  | `hide`          | C→S 팻말에서 숨바꼭질 끼기·빠지기 (내용 없음), S→C 지금 판 (HideMessage — 마을에 있는 모두에게) — hideSeek.ts                          |
| C→S  | `hideFind`      | 술래가 들춰 보기 (HideFindMessage)                                                                                                     |

<!-- 메시지 표 끝 -->

프로토콜 버전: `packages/shared/src/constants.ts`의 `PROTOCOL_VERSION` (2026-12 기준 174 — 새 관찰·연날리기·요리 대회·숨바꼭질·단짝 이웃(주민 사이 pal·MESSAGE.palScene·palSceneEnd)·하루 기록 알림(MESSAGE.dayLog)·곤충 채집·계절 물고기 여덟과 주민이 알아보는 왕 작물·벌통·깊은 동굴·새 옷·주민이 알아보는 새 놀이와 달걀·우유·양털 부탁·외양간·마을 의뢰 주민들의 손길·유리 온실·스프링클러 한도·닭장 넓히기·달걀 요리·닭장·넓은 스프링클러·반짝 작물·비료 세 갈래·모닥불 굽기·저녁 모임·함께 앉기·처마 모임·찻집·처마 밑 의자·우산 산책·눈 쓸기·함께 걷기·찻집 단골 수첩·마을 상점(가게 주인 여섯)·세트 가구 아홉·가구 도감 보상·문패·세트 맞추기 도움·가게 주인 심부름·문패 글·주민끼리 심부름·가구 칠·꽃 교배·사진 액자·주민 답장·사진 ♥·꽃다발·칠 색 여덟·좋아하는 꽃·칠 견본 벽지·방명록 사진 ♥·계절 답장·꽃 선물 답례·사진 모음·편지 모음첩·꽃병에 꽃 꽂기·편지 ★·편지 친구·이번 주 사랑받은 사진·사진 공개·꽃병 섞어 꽂기·편지 모음첩 표지·스티커·마을 이야기·주민 이야기·주민 이야기 꾸밈 다섯·광장 첫 등불 나무·주민 별자리·등대 복구 뒤 한마디·마을 이야기 2부·주민 이야기 둘째 장(주민 사이 tale2)·마을 이야기 3부(도감 town3, 마을 룸 seasonLanterns)·축제 날 이야기(도감 fest, 축제 부탁)·잎등 띄우기(MESSAGE.leafLantern, 마을 룸 leafNight·leafTonight)·계절 소풍·소풍 좋아하는 도시락·돗자리 풍성·낚시 대회·아침 인사 산책·절임 항아리·주민 평소 선물·반려동물·함께 농사·오늘의 작은 운과 음식 덤·마을 전시실·통발·왕 작물·동굴 층·섬 설비(건조대·벌통)·숙련도 Lv10 특기·출하 정산 내역(shipReport)·닭장·칭호 고르기(MESSAGE.titles), 기능이 바뀔 때마다 올림). 운영자 명령은 채팅창의 `/명령`을 `dev` 메시지로 보냅니다 (권한은 서버가 매번 확인).

---

## 8. 보안 · 운영 (최소한)

- 로그인: **아이디 + 비밀번호**. 아이디 4~16자(영문·숫자), 비밀번호 8자 이상.
- 비밀번호는 argon2 해시로만 저장, 로그인 성공 시 JWT 발급 → Colyseus 룸 입장 시 검증.
- 로그인 시도 제한 (`auth/limiter.ts`·`loginGuard.ts`): 게임(IP 5번→1분, 계정 10번→5분)과 웹 관리 페이지(15분에 IP 5번·계정 10번→15분)가 따로 셈. 확인하는 동안 자리를 차지해, 한꺼번에 보내도 그 수만큼만 맞춰 봄. 게임 로그인은 `gm` 계정을, 관리 페이지는 `gm`이 아닌 계정을 틀린 것과 똑같이 거절
- 운영자 역할: `gm`은 웹 관리 페이지 전용(캐릭터 없음, 토큰 2시간), `gmplay`는 게임 안 운영자. `gmplay`의 채팅 명령은 웹에서 켠 운영 모드(30분, 켤 때의 토큰·IP에 묶임, 메모리에만) 동안 `FIELD_COMMANDS`만
- 비밀번호 바꾸기: 소리 창 "비밀번호 바꾸기" → `POST /api/password` { current, next } (로그인한 토큰 필요). 지금 비밀번호 확인은 로그인과 같은 시도 제한, 바꾸면 `tokenVersion`을 올려 다른 기기의 토큰은 모두 못 씀(다음 맵 이동·재접속 때 로그아웃), 이 기기는 새 토큰.
- 로그인 실패 5회 시 잠시 대기 (무차별 대입 방지). 이메일이 없으므로 비밀번호 찾기는 프로토타입 범위 밖.
- 서버에서 모든 행동 검증: 거리 체크(너무 먼 타일 상호작용 거부), 쿨다운, 인벤토리 수량.
- 채팅 길이 제한·도배 방지(5초에 5번·같은 말 3번 — 계정마다 하나라 맵을 옮겨도 이어짐, `chatLimiterFor`), 간단한 금칙어 필터. 보이지 않는 문자·글 방향 바꾸기 문자는 사람이 쓴 글을 받는 모든 곳에서 같은 규칙(`replaceHidden`)으로 거름.
- 로그: 거래·골드 변동은 별도 로그 테이블 (복구·디버깅용).

---

## 9. 개발 마일스톤

> 단계별 작업 목록과 완료 체크리스트, 예상 기간은 [MILESTONES.md](MILESTONES.md)에 있습니다.

| 단계                  | 목표                                      | 완료 기준                        |
| --------------------- | ----------------------------------------- | -------------------------------- |
| **M0** 환경           | 모노레포, 빌드, Docker DB                 | `pnpm dev`로 클라·서버 동시 실행 |
| **M1** 혼자 걷기      | 타일맵 로드, 캐릭터 4방향 이동, 충돌      | 마을 맵을 걸어 다닐 수 있음      |
| **M2** 함께 걷기      | Colyseus 연결, 다른 플레이어 표시, 보간   | 브라우저 2개에서 서로 보임       |
| **M3** 계정·저장      | 회원가입/로그인, 위치 저장                | 재접속 시 마지막 위치에서 시작   |
| **M4** 농사           | 농장 룸, 경작·심기·물주기·수확, 서버 시간 | 하루가 지나면 작물이 자람        |
| **M5** 인벤토리·상점  | 인벤토리 UI, NPC 상점 매매                | 수확물 팔고 씨앗 구매            |
| **M6** 소셜           | 채팅, 이모트, 친구 농장 방문              | 친구 농장에 물 주기 가능         |
| **M7** 공동 목표      | 마을 의뢰 게시판                          | 기부로 시설 해금                 |
| **M8** 채집·낚시·요리 | 공유 지역, 미니게임, 레시피               | 핵심 루프 완성 → 플레이테스트    |

**MVP = M0 ~ M5** (혼자서도 농사 루프가 돌고, 다른 사람이 보이는 상태)

### 범위 밖 (프로토타입에서 하지 않음)

- 전투, 던전, PvP
- 경매장, 길드
- 결혼·NPC 호감도·스케줄
- 서버 여러 대(샤딩), 모바일 앱
- 결제/유료화

---

## 10. 결정 사항

### 10.1 확정 (2026-11-28)

| #   | 항목           | 결정                                                               | 반영 위치 |
| --- | -------------- | ------------------------------------------------------------------ | --------- |
| 1   | 세계관         | 바닷가 섬마을                                                      | 1장       |
| 2   | 게임 시간      | 실제 2시간 = 게임 하루                                             | 3.2       |
| 3   | 기력 시스템    | 있지만 넉넉하게 (0이 되어도 벌점 없음)                             | 3.3       |
| 4   | 네트워크       | Colyseus 사용                                                      | 4장       |
| 5   | 농장 형태      | 개인 농장 (플레이어별 인스턴스, 친구 초대)                         | 3.1       |
| 6   | 아트           | 무료 에셋으로 시작, 추후 자체 도트로 교체                          | 4장       |
| 7   | 로그인         | 아이디 + 비밀번호                                                  | 6장, 8장  |
| 8   | 배포·외부 접속 | Proxmox VM + Cloudflare Tunnel (`game.chillguy.co.kr`), 백업은 NAS | 5.3       |

### 10.2 남은 항목

| #   | 질문             | 비고                                                                      |
| --- | ---------------- | ------------------------------------------------------------------------- |
| 1   | 게임 제목        | 10.3 후보 중 선택                                                         |
| 2   | 계절 길이        | 28일(실제 약 2.3일)이 적당한지 플레이테스트 후 조정                       |
| 3   | 사용할 무료 에셋 | M1은 코드로 그린 임시 도트로 진행 (`pnpm gen:art`). 실제 에셋은 추후 선정 |

### 10.3 게임 제목 후보

| #   | 한국어            | 영어            | 뜻과 느낌                                                     |
| --- | ----------------- | --------------- | ------------------------------------------------------------- |
| 1   | **쉼표섬** (추천) | Comma Isle      | 바쁜 일상 사이의 쉼표. 힐링이라는 정체성이 이름에 바로 드러남 |
| 2   | 느린섬            | Slowtide Island | 서두르지 않는 섬. "조급함 없음" 원칙과 맞닿음                 |
| 3   | 물결마을          | Ripple Village  | 파도와, 함께 사는 사람들 사이에 퍼지는 잔잔한 영향            |
| 4   | 소금바람          | Saltbreeze      | 바닷바람이 부는 섬마을의 공기. 감성적이고 짧음                |
| 5   | 칠링 아일랜드     | Chilling Island | 도메인 `chillguy.co.kr`과 이어지는 가벼운 이름                |

- 정하기 전에 같은 이름의 게임·상표가 있는지 검색으로 확인 (특히 영어 이름).
- 제목이 정해지면 서브도메인을 제목에 맞출 수도 있음 (예: `comma.chillguy.co.kr`).

---

## 변경 이력

- v0.1 (2026-11-28): 초안 작성
- v0.2 (2026-11-28): 결정 사항 7개 반영 (세계관, 게임 시간, 기력, 네트워크, 농장 형태, 아트, 로그인), 홈서버 배포 환경(5.3) 추가
- v0.3 (2026-11-28): 실제 장비 사양 반영, 배포 구성·Cloudflare Tunnel·NAS 백업 상세화, 게임 제목 후보(10.3) 추가
- v0.4 (2026-11-28): 섬 지도·지역 구성(3.1) 상세화, 최대 기력 150으로 조정, 수치 문서 GAME_DATA.md 분리
