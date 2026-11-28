# mmorpg-project

웹 브라우저에서 즐기는 **2D 도트 힐링 라이프 MMO** 개인/학습용 프로토타입입니다.
농사·채집·제작·꾸미기를 다른 플레이어와 함께 느긋하게 즐기는 게임을 목표로 합니다.

- 기획/기술 명세서: [docs/SPEC.md](docs/SPEC.md)
- 게임 데이터·수치: [docs/GAME_DATA.md](docs/GAME_DATA.md)
- 개발 마일스톤·완료 기준: [docs/MILESTONES.md](docs/MILESTONES.md)
- 현재 단계: **M0 개발 환경**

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

브라우저에서 http://localhost:5173 을 열면 "서버 연결됨 · DB 정상", 게임 시각, 접속자 수가 보입니다.
창을 하나 더 열면 접속자 수가 2명이 됩니다.

## 자주 쓰는 명령

| 명령                                   | 하는 일                                              |
| -------------------------------------- | ---------------------------------------------------- |
| `pnpm dev`                             | 서버·클라이언트 개발 실행 (파일 저장 시 자동 재시작) |
| `pnpm test`                            | 전체 테스트                                          |
| `pnpm lint`                            | ESLint + Prettier 검사                               |
| `pnpm format`                          | Prettier로 자동 정리                                 |
| `pnpm typecheck`                       | 타입 검사                                            |
| `pnpm build`                           | 운영용 빌드                                          |
| `pnpm db:up` / `pnpm db:down`          | 로컬 DB 켜기 / 끄기                                  |
| `pnpm --filter @mmo/server db:migrate` | 스키마 변경 후 새 마이그레이션 만들기                |

## 참고

- Windows에서는 프로젝트를 `C:\dev`처럼 **짧은 경로**에 두세요. 경로가 길면 260자 제한 때문에 빌드 도구(esbuild)가 실행되지 않습니다.
- `.env`의 `WORLD_EPOCH`가 게임 속 1년차 봄 1일 06:00이 되는 실제 시각입니다.
