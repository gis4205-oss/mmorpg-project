-- 집 안 꾸미기: 꾸미기가 놓인 맵 (farm | house). 기존 기록은 모두 농장
ALTER TABLE "FarmDecor" DROP CONSTRAINT "FarmDecor_pkey";
ALTER TABLE "FarmDecor" ADD COLUMN "map" TEXT NOT NULL DEFAULT 'farm';
ALTER TABLE "FarmDecor" ADD CONSTRAINT "FarmDecor_pkey" PRIMARY KEY ("characterId", "map", "x", "y");
