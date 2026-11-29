-- AlterTable
ALTER TABLE "Character" ADD COLUMN     "cookingXp" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "farmingXp" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "fishingXp" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "foragingXp" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "GatheredPoint" (
    "characterId" TEXT NOT NULL,
    "pointKey" TEXT NOT NULL,
    "day" INTEGER NOT NULL,

    CONSTRAINT "GatheredPoint_pkey" PRIMARY KEY ("characterId","pointKey")
);

-- AddForeignKey
ALTER TABLE "GatheredPoint" ADD CONSTRAINT "GatheredPoint_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
