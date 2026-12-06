-- 오늘의 귀한 것 (packages/shared/src/market.ts): 하루 웃돈 기록, 출하함은 넣은 때 값으로 고정

-- AlterTable
ALTER TABLE "Character" ADD COLUMN     "marketBonus" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "marketDay" INTEGER NOT NULL DEFAULT -1;

-- AlterTable
ALTER TABLE "ShippingItem" ADD COLUMN     "value" INTEGER;
