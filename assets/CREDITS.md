# 출처 · 라이선스 (Credits)

이 게임의 그림·맵·소리·이름·설정은 모두 이 프로젝트에서 직접 만들었습니다. 다른 사람이 만든 것은 아래 표에 적은 글꼴과 npm 라이브러리뿐입니다.
All art, maps, sounds, names and settings were made for this project. The only third-party parts are the font and the npm libraries listed below.

## 이 프로젝트가 만든 것 (Made for this project)

| 무엇                     | 어떻게 만들었나                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| 도트 그림 (PNG)          | 코드로 한 점씩 그림 — `packages/client/scripts/gen-art.mjs`, `scripts/lib/*.mjs`, `src/art/*.ts`. 이미지 생성 도구·외부 에셋은 안 씀 |
| 맵                       | `packages/client/scripts/gen-maps.mjs`로 만든 Tiled JSON (`packages/shared/maps/*.json`)                                             |
| 소리·음악                | 파일 없이 브라우저 Web Audio로 그때그때 합성 — `packages/client/src/audio/`                                                          |
| 이름·대사·설정·게임 수치 | 직접 씀 — `docs/GAME_DATA.md`, `packages/shared/`                                                                                    |

## 글꼴 (Font)

| 글꼴                                             | 만든 사람  | 라이선스    | 쓰는 곳                                                                                                                                                                                                                                             |
| ------------------------------------------------ | ---------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Galmuri](https://github.com/quiple/galmuri) 2.x | Lee Minseo | SIL OFL 1.1 | 도트 글자 (Galmuri14·Galmuri11 Bold, npm `galmuri`). 게임 안에서는 `MeadowPixel`이라는 이름으로 불러 씀(고치지 않음). 전문: [Galmuri-OFL.md](../packages/client/public/licenses/Galmuri-OFL.md) (웹 빌드에도 `licenses/Galmuri-OFL.md`로 함께 나감) |

## 라이브러리 (npm)

저장소에는 들어 있지 않고 `pnpm install`로 받습니다. 주요한 것만 적습니다 (전체는 각 `package.json`).
브라우저로 내려가는 라이브러리(Phaser·Colyseus SDK·msgpackr·ws 등)의 저작권 고지 전문은 웹 빌드가 `licenses/third-party.md`로 함께 냅니다 (`packages/client/vite.config.ts`의 `build.license`).

| 라이브러리                                                 | 라이선스                           |
| ---------------------------------------------------------- | ---------------------------------- |
| Phaser 3                                                   | MIT                                |
| Colyseus (`colyseus`, `@colyseus/*`)                       | MIT                                |
| Express                                                    | MIT                                |
| Prisma (`prisma`, `@prisma/client`, `@prisma/adapter-pg`)  | Apache-2.0                         |
| jose                                                       | MIT                                |
| @node-rs/argon2                                            | MIT                                |
| Vite · Vitest · TypeScript · ESLint · Prettier (개발 도구) | MIT · MIT · Apache-2.0 · MIT · MIT |

## 외부 에셋을 쓰게 되면

위 표에 출처 URL과 라이선스를 더합니다. 상업적 이용이 가능한 라이선스(CC0, OFL 등)만 씁니다.
