-- AlterTable
ALTER TABLE "Character" ADD COLUMN     "gold" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "inventoryReady" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "InventorySlot" (
    "characterId" TEXT NOT NULL,
    "slotIndex" INTEGER NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "InventorySlot_pkey" PRIMARY KEY ("characterId","slotIndex")
);

-- CreateTable
CREATE TABLE "ShippingItem" (
    "characterId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "ShippingItem_pkey" PRIMARY KEY ("characterId","itemId","day")
);

-- CreateTable
CREATE TABLE "GoldLog" (
    "id" SERIAL NOT NULL,
    "characterId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "balance" INTEGER NOT NULL,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GoldLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GoldLog_characterId_idx" ON "GoldLog"("characterId");

-- AddForeignKey
ALTER TABLE "InventorySlot" ADD CONSTRAINT "InventorySlot_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShippingItem" ADD CONSTRAINT "ShippingItem_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoldLog" ADD CONSTRAINT "GoldLog_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
