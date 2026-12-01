-- CreateTable
CREATE TABLE "HouseGuest" (
    "ownerId" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "liked" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HouseGuest_pkey" PRIMARY KEY ("ownerId","guestId")
);

-- CreateIndex
CREATE INDEX "HouseGuest_guestId_idx" ON "HouseGuest"("guestId");

-- AddForeignKey
ALTER TABLE "HouseGuest" ADD CONSTRAINT "HouseGuest_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HouseGuest" ADD CONSTRAINT "HouseGuest_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
