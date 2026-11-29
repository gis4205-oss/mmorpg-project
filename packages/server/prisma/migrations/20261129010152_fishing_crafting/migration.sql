-- AlterTable
ALTER TABLE "Character" ADD COLUMN     "farmLevel" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "FarmTile" ADD COLUMN     "sprinkler" BOOLEAN NOT NULL DEFAULT false;
