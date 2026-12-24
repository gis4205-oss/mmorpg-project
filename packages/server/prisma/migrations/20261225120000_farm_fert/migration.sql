-- 비료 갈래와 물 거른 날 (packages/shared/src/farm.ts FERT·starChanceFor). 기본값 0이라 지금 있는 밭은 그대로
ALTER TABLE "FarmTile" ADD COLUMN "fert" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "FarmTile" ADD COLUMN "missed" INTEGER NOT NULL DEFAULT 0;
