-- 신고 처리: 상태(새 신고·처리함·무시)와 처리한 운영자·시각·메모
-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "handledAt" TIMESTAMP(3),
ADD COLUMN     "handledBy" TEXT,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'open';

-- CreateIndex
CREATE INDEX "Report_status_idx" ON "Report"("status");

