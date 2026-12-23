-- 반려동물 (packages/shared/src/pet.ts): 섬에서 만난 강아지·고양이 한 마리의 종류·무늬·이름·하트
ALTER TABLE "Character" ADD COLUMN "pet" JSONB;
