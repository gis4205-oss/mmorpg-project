-- CreateTable
CREATE TABLE "CharacterSnapshot" (
    "id" SERIAL NOT NULL,
    "characterId" TEXT NOT NULL,
    "characterName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "takenBy" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "gold" INTEGER NOT NULL,
    "items" INTEGER NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "CharacterSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CharacterSnapshot_characterId_createdAt_idx" ON "CharacterSnapshot"("characterId", "createdAt");

-- AddForeignKey
ALTER TABLE "CharacterSnapshot" ADD CONSTRAINT "CharacterSnapshot_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

