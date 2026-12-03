// 섬 초대장 (docs/ISLAND_DESIGN.md 6장): 섬 주인이 이름으로 보내고, 받은 사람이 더블클릭하면 비행기를 타고 그 섬으로.
// 주인은 방문객을 내보낼 수 있고(그날 다시 못 옴), 주인이 접속하지 않았으면 방문객은 구경만.

/** 초대장이 유효한 시간 */
export const INVITE_TTL_MS = 24 * 60 * 60_000;
/** 초대장으로 들어간 뒤 오가며 다시 들어갈 수 있는 시간 (농장 ↔ 집, 다시 접속) */
export const VISIT_PASS_MS = 3 * 60 * 60_000;
/** 한 사람이 보내 둘 수 있는 초대장 수 */
export const INVITES_SENT_MAX = 20;
/** 비행기 연출 길이 (누르면 건너뜀) */
export const PLANE_MS = 3000;

export const LOOK_ONLY_TEXT = '섬 주인이 없어서 구경만 할 수 있어요.';

/** 받은 초대장 / 보낸 초대장 한 장 */
export interface InviteInfo {
  /** 상대 캐릭터 id (받은 것: 섬 주인, 보낸 것: 받은 사람) */
  characterId: string;
  name: string;
  /** 받은 것: 섬 주인 계정 id·섬 시드 (비행기로 갈 때) */
  owner?: string;
  island?: string;
  sentAt: number;
  expiresAt: number;
}

export interface InvitesMessage {
  received: InviteInfo[];
  sent: InviteInfo[];
}

/** C→S: 이름으로 초대장 보내기 */
export interface InviteSendMessage {
  name: string;
}

/** C→S: 보낸 초대장 취소(characterId = 받은 사람) / 받은 초대장 쓰기(characterId = 섬 주인) */
export interface InviteTargetMessage {
  characterId: string;
}

/** S→C: 초대장을 써서 갈 수 있음 → 비행기 연출 뒤 그 섬으로 */
export interface InviteGoMessage {
  owner: string;
  ownerName: string;
  island: string;
}

/** C→S: 섬 주인이 내 섬의 방문객 내보내기 (같은 룸의 sessionId) */
export interface VisitorKickMessage {
  sessionId: string;
}

/** 남은 시간 글 ("23시간 남음", "40분 남음") */
export function inviteLeft(expiresAt: number, now = Date.now()): string {
  const min = Math.max(0, Math.ceil((expiresAt - now) / 60_000));
  return min >= 60 ? `${Math.floor(min / 60)}시간 남음` : `${min}분 남음`;
}

/** KST 날짜 (내보내기는 "그날" 다시 못 옴) */
export function kstDay(now = Date.now()): string {
  return new Date(now + 9 * 60 * 60_000).toISOString().slice(0, 10);
}

// ── 섬 구경 공개 (docs/ISLAND_DESIGN.md 6장) ──
// 섬 주인이 "오늘 내 섬 공개"를 켜면 친구 창 "섬 구경" 목록에 올라가고, 누구나(차단한 사이 빼고)
// 초대장 없이 비행기로 놀러 갈 수 있음. 오늘(KST)이 끝나면 저절로 꺼짐. 방문객 규칙은 초대장과 같음

/** 섬 구경 목록에 보여 주는 최대 수 (최근에 연 것부터) */
export const OPEN_ISLANDS_MAX = 30;

export interface OpenIslandInfo {
  characterId: string;
  name: string;
  /** 섬 시드 (화면이 섬 이름·미리보기를 만듦) */
  island: string;
  /** 섬 주인이 지금 접속 중 (아니면 구경만) */
  online: boolean;
  openedAt: number;
  /** 섬 별점 (최고, islandRating.ts) */
  stars: number;
}

/** S→C: 섬 구경 목록 + 내 섬이 공개 중인지 */
export interface OpenIslandsMessage {
  islands: OpenIslandInfo[];
  mine: boolean;
}

/** C→S: 오늘 내 섬 공개 켜기·끄기 */
export interface IslandOpenMessage {
  open: boolean;
}

/** 오늘(KST)이 끝나는 시각 */
export function kstDayEnd(now = Date.now()): number {
  const day = 24 * 60 * 60_000;
  const kst = now + 9 * 60 * 60_000;
  return kst - (kst % day) + day - 9 * 60 * 60_000;
}
