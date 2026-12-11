// 이번 주 예쁜 섬 (docs/GAME_DATA.md 28장): 주(KST 월요일 0시부터)마다 구경 온 사람 수로 순위,
// 지난주 1등에게 편지로 골드. 섬 여행 수첩 도장: 다른 섬에 처음 놀러 갈 때마다 도장 하나, 모으면 보상

export const PRETTY_TOP = 5;
/** 게시판 "이번 주 사랑받은 사진" 수 (보상 없음, 구경 거리) */
export const PHOTO_WEEK_TOP = 3;
/** 지난주 1등 보상 (편지) */
export const PRETTY_PRIZE = 1000;
/** 도장 n곳을 모으면 받는 골드 */
export const STAMP_REWARDS: Readonly<Record<number, number>> = { 10: 500, 25: 1500, 50: 4000 };
/**
 * 방문으로 세는 손님의 숙련도 XP 합 (갓 만든 부캐로 도장·예쁜 섬 1등을 쉽게 쌓지 못하게).
 * 이보다 적으면 방문 기록·도장이 없음
 */
export const VISIT_MIN_XP = 100;
/** 처음 놀러 온 손님이 섬 주인에게 두고 가는 방문 기념품 (주인 우편함으로, 손님 가방에서는 안 빠짐) */
export const VISIT_GIFT = { itemId: 'wildflower', quantity: 1 } as const;

export interface PrettyIslandRow {
  name: string;
  /** 섬 별점 (최고) */
  stars: number;
  /** 이번 주 구경 온 사람 수 */
  visitors: number;
}

/** S→C: 마을 게시판 "예쁜 섬" 탭 */
export interface PrettyIslandsMessage {
  week: string;
  top: PrettyIslandRow[];
  /** 지난주 1등 (없으면 null) */
  last: { name: string; visitors: number } | null;
  /** 내 섬 여행 수첩 도장 수 */
  stamps: number;
  /** 이번 주 손님 ♥를 가장 많이 받은 사진 (photoFrame.ts 사진 글, 많은 차례) */
  photos?: { name: string; photo: string; hearts: number }[];
  /** 내 사진 액자를 마을 게시판에서 모두에게 보이는지 (끄면 내 집에 들어올 수 있는 사람에게만) */
  photoPublic?: boolean;
}

/** C→S 내 사진을 게시판에 모두에게 보이기 켜기·끄기 */
export interface PhotoPublicMessage {
  on: boolean;
}

/** 사진 공개를 바꾸는 간격 (눌러 대며 DB를 두드리지 않게) */
export const PHOTO_PUBLIC_GAP_MS = 2000;

const DAY = 24 * 60 * 60_000;
const KST = 9 * 60 * 60_000;

/** 이번 주(KST 월요일 0시) 시작 시각 */
export function weekStart(now = Date.now()): number {
  const k = now + KST;
  const dayStart = k - (k % DAY);
  const dow = new Date(dayStart).getUTCDay(); // 0 = 일요일
  const back = (dow + 6) % 7;
  return dayStart - back * DAY - KST;
}

/** 주 이름 = 그 주 월요일 날짜 (KST, "2026-11-30") */
export function weekKey(now = Date.now()): string {
  return new Date(weekStart(now) + KST).toISOString().slice(0, 10);
}

/** 도장 수 before → after가 되면서 새로 받는 골드 */
export function stampRewards(before: number, after: number): { stamps: number; gold: number }[] {
  return Object.entries(STAMP_REWARDS)
    .map(([n, gold]) => ({ stamps: Number(n), gold }))
    .filter((r) => r.stamps > before && r.stamps <= after);
}
