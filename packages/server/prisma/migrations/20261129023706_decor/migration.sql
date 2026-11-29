-- CreateTable
CREATE TABLE "FarmDecor" (
    "characterId" TEXT NOT NULL,
    "x" INTEGER NOT NULL,
    "y" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "items" JSONB,

    CONSTRAINT "FarmDecor_pkey" PRIMARY KEY ("characterId","x","y")
);

-- AddForeignKey
ALTER TABLE "FarmDecor" ADD CONSTRAINT "FarmDecor_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
