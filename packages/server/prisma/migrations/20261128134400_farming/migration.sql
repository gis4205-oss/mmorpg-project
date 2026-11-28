-- AlterTable
ALTER TABLE "Character" ADD COLUMN     "energy" INTEGER NOT NULL DEFAULT 150,
ADD COLUMN     "energyDay" INTEGER NOT NULL DEFAULT -1,
ADD COLUMN     "water" INTEGER NOT NULL DEFAULT 40;

-- CreateTable
CREATE TABLE "FarmTile" (
    "ownerId" TEXT NOT NULL,
    "x" INTEGER NOT NULL,
    "y" INTEGER NOT NULL,
    "crop" TEXT,
    "growth" INTEGER NOT NULL DEFAULT 0,
    "wateredDay" INTEGER NOT NULL DEFAULT -1,
    "withered" BOOLEAN NOT NULL DEFAULT false,
    "day" INTEGER NOT NULL,

    CONSTRAINT "FarmTile_pkey" PRIMARY KEY ("ownerId","x","y")
);

-- AddForeignKey
ALTER TABLE "FarmTile" ADD CONSTRAINT "FarmTile_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
