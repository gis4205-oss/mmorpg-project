-- 함께 농사 (packages/shared/src/farmHelp.ts): 이 친구에게 내 밭일을 맡김 (기존 친구는 모두 꺼짐)
ALTER TABLE "Friendship" ADD COLUMN "helper" BOOLEAN NOT NULL DEFAULT false;
