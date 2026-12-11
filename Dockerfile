# 운영용 이미지 (docker-compose.yml에서 target으로 골라 씀)
#   build  : 전체 빌드 + DB 마이그레이션 실행용 (prisma CLI 포함)
#   server : 게임 서버 실행용 (운영 의존성만)
#   web    : Caddy + 빌드된 화면 파일

# ── 공통: pnpm + 의존성 목록 ──────────────────────────
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS base
# prisma 마이그레이션 엔진이 openssl을 씀
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g pnpm@10.34.9
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/

# ── 빌드 (+ 마이그레이션 실행용) ───────────────────────
FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
# prisma generate는 설정 파일을 읽을 때 DATABASE_URL이 있어야 함 (접속은 안 함)
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm --filter @mmo/server db:generate \
 && pnpm build

# ── 서버 운영 의존성만 (lockfile 그대로) ───────────────
FROM base AS prod-deps
RUN pnpm install --frozen-lockfile --prod --filter @mmo/server...

# ── 게임 서버 ─────────────────────────────────────────
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS server
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/packages/server/node_modules ./packages/server/node_modules
COPY --from=build /app/packages/server/package.json ./packages/server/package.json
COPY --from=build /app/packages/server/dist ./packages/server/dist
# 운영자 페이지 화면 파일 (dist/index.js 기준 ../admin)
COPY --from=build /app/packages/server/admin ./packages/server/admin
WORKDIR /app/packages/server
USER node
EXPOSE 2567
CMD ["node", "dist/index.js"]

# ── 화면 + 리버스 프록시 ───────────────────────────────
FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/packages/client/dist /srv
