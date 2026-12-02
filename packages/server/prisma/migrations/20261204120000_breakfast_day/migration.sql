-- 든든한 아침: 마지막으로 먹은 게임 날짜 (-1 = 안 먹음)
ALTER TABLE "Character" ADD COLUMN "breakfastDay" INTEGER NOT NULL DEFAULT -1;
