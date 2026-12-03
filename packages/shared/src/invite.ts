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
