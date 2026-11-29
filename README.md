# mmorpg-project

웹 브라우저에서 즐기는 **2D 도트 힐링 라이프 MMO** 개인/학습용 프로토타입입니다.
농사·채집·제작·꾸미기를 다른 플레이어와 함께 느긋하게 즐기는 게임을 목표로 합니다.

- 기획/기술 명세서: [docs/SPEC.md](docs/SPEC.md)
- 게임 데이터·수치: [docs/GAME_DATA.md](docs/GAME_DATA.md)
- 개발 마일스톤·완료 기준: [docs/MILESTONES.md](docs/MILESTONES.md)
- 현재 단계: **M5 인벤토리와 상점 → MVP** (씨앗 구매 → 농사 → 판매·출하 → 다시 구매)
- 운영 배포(홈서버): [docs/DEPLOY.md](docs/DEPLOY.md)

## 구조

```
packages/
├─ shared/   클라이언트·서버 공통 (상수, 메시지 형식, 게임 시계)
├─ server/   Colyseus 게임 서버 + Prisma(PostgreSQL)
└─ client/   Phaser 3 + Vite 브라우저 클라이언트
```

## 처음 실행하기

필요한 것: Node.js 24 이상, pnpm 10, Docker Desktop

```powershell
# 1. pnpm 이 없다면 설치
npm install -g pnpm@10

# 2. 패키지 설치
pnpm install

# 3. 환경 변수 파일 만들기
Copy-Item .env.example .env

# 4. 로컬 PostgreSQL 실행 (호스트 포트 5433)
pnpm db:up

# 5. DB 테이블 만들기 + Prisma 클라이언트 생성
pnpm --filter @mmo/server db:deploy
pnpm --filter @mmo/server db:generate

# 6. 서버(2567) + 클라이언트(5173) 동시 실행
pnpm dev
```

브라우저에서 http://localhost:5173 을 열면 로그인 화면이 나옵니다. 가입 → 캐릭터 만들기(이름, 외형 4종) → 마을 광장에서 시작하고, 다음에 들어오면 마지막 위치에서 시작합니다.
다른 사람으로 같이 테스트하려면 다른 브라우저(또는 시크릿 창)에서 다른 아이디로 가입하세요. 같은 계정으로 두 곳에서 접속하면 먼저 접속한 쪽이 끊깁니다.

DB 없이 서버를 켜면(Docker 꺼짐) 계정을 메모리에만 저장하고, 서버를 다시 켜면 사라집니다 (콘솔에 경고 표시).

## 조작

| 키              | 동작                                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| 방향키 / WASD   | 걷기 (대각선 가능)                                                                                         |
| 1 ~ 0           | 툴바 칸 고르기 (괭이·물뿌리개·낫·씨앗 등, 고른 아이템이 할 일을 정함)                                      |
| 스페이스 / 클릭 | 서 있는 칸(흰 테두리)에 도구 사용. 물뿌리개로 연못을 바라보면 물 채우기. 다 자란 작물은 어떤 도구로든 수확 |
| I               | 가방 열기/닫기 (칸을 끌어서 옮기기)                                                                        |
| E               | 잡화점 주인 앞: 씨앗 사기·팔기 / 농장 출하함 앞: 출하 (다음 날 06:00 정산)                                 |
| Enter           | 채팅 입력 (Tab: 근처 ↔ 전체). `/w 이름 내용` 귓속말, `/r 내용` 답장                                        |
| /명령           | 개발 명령: `/time 18:00`, `/day [n]`, `/season`, `/weather rain` (개발 서버에서만, 채팅창에 입력)          |
| F               | 친구 창: 이름으로 추가, 접속 여부, 귓속말, 친구 농장 방문                                                  |
| 다른 사람 클릭  | 귓속말 · 친구 추가 · 거래 신청 · 선물 (툴바에서 고른 물건)                                                 |
| F3              | FPS 표시 켜기/끄기 (개발 모드에서는 기본으로 켜짐)                                                         |

광장 서쪽 길 끝의 문으로 나가면 내 농장, 농장 동쪽 길 끝으로 나가면 다시 광장입니다.
채팅창 위의 그림 버튼은 이모트(손 흔들기·하트·웃음·놀람·슬픔·콧노래)입니다.
내가 친구로 추가한 사람은 친구 창의 "농장 방문"으로 내 농장에 와서 **물주기만** 할 수 있습니다 (수확·갈기·심기는 주인만).

소셜 기능을 혼자 확인할 때는 상대 역할 스크립트를 쓰세요 (개발 서버 전용, 계정 `peer01`):
`pnpm --filter @mmo/server peer <내 캐릭터 이름>` — 마을에서 근처·전체 채팅, 이모트, 귓속말을 보내고 나를 친구로 추가한 뒤 거래를 신청합니다.

## 자주 쓰는 명령

| 명령                                   | 하는 일                                                  |
| -------------------------------------- | -------------------------------------------------------- |
| `pnpm dev`                             | 서버·클라이언트 개발 실행 (파일 저장 시 자동 재시작)     |
| `pnpm test`                            | 전체 테스트                                              |
| `pnpm lint`                            | ESLint + Prettier 검사                                   |
| `pnpm format`                          | Prettier로 자동 정리                                     |
| `pnpm typecheck`                       | 타입 검사                                                |
| `pnpm build`                           | 운영용 빌드                                              |
| `pnpm db:up` / `pnpm db:down`          | 로컬 DB 켜기 / 끄기                                      |
| `pnpm --filter @mmo/server db:migrate` | 스키마 변경 후 새 마이그레이션 만들기                    |
| `pnpm --filter @mmo/server bots 30`    | 테스트 봇 30개 접속 (`bots [수] [맵] [초]`, 계정 bot01…) |
| `pnpm gen:art`                         | 임시 도트(tiles.png, player.png) 다시 그리기             |
| `pnpm gen:maps`                        | town·farm 맵 초안 다시 만들기 (Tiled 수정분 덮어씀!)     |

## 참고

- Windows에서는 프로젝트를 `C:\dev`처럼 **짧은 경로**에 두세요. 경로가 길면 260자 제한 때문에 빌드 도구(esbuild)가 실행되지 않습니다.
- 네트워크 지연 흉내: `.env`에 `SIMULATE_LATENCY_MS=150`을 넣고 `pnpm dev`를 다시 실행하세요.
- 그림·맵 파일과 출처는 [assets/CREDITS.md](assets/CREDITS.md)에 있습니다. 맵은 [Tiled](https://www.mapeditor.org/)로 `packages/shared/maps/*.json`을 열어 고칠 수 있습니다.
- `.env`의 `WORLD_EPOCH`가 게임 속 1년차 봄 1일 06:00이 되는 실제 시각입니다.
