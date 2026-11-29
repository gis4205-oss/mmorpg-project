-- CreateTable
CREATE TABLE "TownProject" (
    "id" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "TownProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contribution" (
    "projectId" TEXT NOT NULL,
    "characterId" TEXT NOT NULL,
    "goalIndex" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contribution_pkey" PRIMARY KEY ("projectId","characterId","goalIndex")
);

-- CreateIndex
CREATE INDEX "Contribution_characterId_idx" ON "Contribution"("characterId");

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TownProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
