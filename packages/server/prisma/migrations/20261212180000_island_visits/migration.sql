-- CreateTable
CREATE TABLE "IslandStamp" (
    "visitorId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IslandStamp_pkey" PRIMARY KEY ("visitorId","ownerId")
);

-- CreateTable
CREATE TABLE "IslandWeekVisit" (
    "week" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IslandWeekVisit_pkey" PRIMARY KEY ("week","ownerId","visitorId")
);

-- CreateTable
CREATE TABLE "WeeklyIsland" (
    "week" TEXT NOT NULL,
    "ownerId" TEXT,
    "visitors" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeeklyIsland_pkey" PRIMARY KEY ("week")
);

-- CreateIndex
CREATE INDEX "IslandStamp_ownerId_idx" ON "IslandStamp"("ownerId");

-- CreateIndex
CREATE INDEX "IslandWeekVisit_week_idx" ON "IslandWeekVisit"("week");

-- AddForeignKey
ALTER TABLE "IslandStamp" ADD CONSTRAINT "IslandStamp_visitorId_fkey" FOREIGN KEY ("visitorId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IslandStamp" ADD CONSTRAINT "IslandStamp_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IslandWeekVisit" ADD CONSTRAINT "IslandWeekVisit_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

