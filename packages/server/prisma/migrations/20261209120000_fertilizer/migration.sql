-- 비료: 뿌린 칸은 수확 때 2개 나올 확률 +20%, 수확하면 다 씀 (packages/shared/src/farm.ts)
ALTER TABLE "FarmTile" ADD COLUMN     "fertilized" BOOLEAN NOT NULL DEFAULT false;
