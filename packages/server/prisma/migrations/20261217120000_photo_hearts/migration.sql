-- CreateTable
CREATE TABLE "PhotoHeart" (
    "ownerId" TEXT NOT NULL,
    "photo" TEXT NOT NULL,
    "likes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PhotoHeart_pkey" PRIMARY KEY ("ownerId","photo")
);

-- AddForeignKey
ALTER TABLE "PhotoHeart" ADD CONSTRAINT "PhotoHeart_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

