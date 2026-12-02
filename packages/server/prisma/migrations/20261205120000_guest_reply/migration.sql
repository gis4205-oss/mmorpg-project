-- 방명록 답글: 주인이 손님 한마디에 다는 답 (빈 글 = 없음)
ALTER TABLE "HouseGuest" ADD COLUMN "reply" TEXT NOT NULL DEFAULT '';
