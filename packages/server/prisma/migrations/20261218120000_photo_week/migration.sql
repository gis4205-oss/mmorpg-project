-- AlterTable
ALTER TABLE "PhotoHeart" ADD COLUMN     "label" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "week" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "weekLikes" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "PhotoHeart_week_weekLikes_idx" ON "PhotoHeart"("week", "weekLikes");

