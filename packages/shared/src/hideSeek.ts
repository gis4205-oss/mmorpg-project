// 숨바꼭질 (docs/GAME_DATA.md 53장): 마을 광장 팻말에서 모여 하는 짧은 놀이.
// 모이기 → 숨기(숨는 사람은 화분·통·덤불·상자로 변장) → 찾기. 진짜 물건처럼 보이는 가짜와 고양이가 섞여 있어 혼자여도 놀 수 있음.
// 골드·물건은 없음 — 찾은 수·끝까지 숨은 수만 도감 JSON(Collection.hide)에. 판정은 서버 features/hideSeek.ts
import { TILE_SIZE } from './constants.ts';

/** 시작하는 팻말 (마을 칸) — 걸을 수 있는 칸인 것은 shared 시험으로 고정 */
export const HIDE_SIGN = { x: 21, y: 15 } as const;
export const HIDE_SIGN_REACH = 2;
/** 단계마다 시간 */
export const HIDE_GATHER_MS = 20_000;
/** 사람을 모은다는 알림은 마을에 이만큼에 한 번 */
export const HIDE_CALL_MS = 60_000;
export const HIDE_HIDE_MS = 25_000;
export const HIDE_SEEK_MS = 120_000;
/** 팻말에서 이만큼(칸) 안에서 놂. 숨은 사람이 더 멀리 나가 HIDE_OUT_MS가 지나면 들킴 */
export const HIDE_RADIUS = 13;
export const HIDE_OUT_MS = 5000;
export const HIDE_MAX = 12;
/** 숨은 사람이 이보다 적으면 고양이가 채움 */
export const HIDE_CATS = 5;
/** 섞어 두는 진짜 빈 물건 */
export const HIDE_DECOYS = 7;
/** 이 안(칸)에서 들춰 봄 */
export const HIDE_FIND_REACH = 1.8;
/** 빈 물건을 들췄을 때 쉬는 시간 */
export const HIDE_MISS_MS = 2500;

export const HIDE_KINDS = ['pot', 'barrel', 'bush', 'crate'] as const;
export type HideKind = (typeof HIDE_KINDS)[number];
export type HidePhase = 'gather' | 'hide' | 'seek' | 'end';

/** 남에게 보이는 변장 (Player.act) */
export const hideAct = (kind: HideKind) => `hide:${kind}`;

/** 술래 수: 넷마다 하나 (혼자면 그 사람이 술래) */
export const hideSeekers = (n: number) => Math.max(1, Math.floor(n / 4));

/** 팻말 가까이인지 (칸) */
export const nearHideSign = (t: { x: number; y: number }) =>
  Math.max(Math.abs(t.x - HIDE_SIGN.x), Math.abs(t.y - HIDE_SIGN.y)) <= HIDE_SIGN_REACH;
/** 놀이터 안인지 (px) */
export const inHideZone = (p: { x: number; y: number }) =>
  Math.hypot(p.x / TILE_SIZE - HIDE_SIGN.x - 0.5, p.y / TILE_SIZE - HIDE_SIGN.y - 0.5) <=
  HIDE_RADIUS;
/** 들춰 볼 수 있는 거리인지 (px) */
export const canPeek = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y) <= HIDE_FIND_REACH * TILE_SIZE;

/** 도감에 남는 기록 */
// (interface가 아니라 type: DB JSON 칸에 그대로 넣음)
export type HideRecord = {
  games: number;
  /** 술래로 찾은 수 (사람·고양이) */
  found: number;
  /** 끝까지 안 들킨 판 */
  escaped: number;
};
export const HIDE_TITLE = '숨바꼭질 대장';
export const HIDE_TITLE_FOUND = 30;
export const HIDE_TITLE_ESCAPED = 10;
export const hideTitleDone = (r: HideRecord | undefined) =>
  !!r && (r.found >= HIDE_TITLE_FOUND || r.escaped >= HIDE_TITLE_ESCAPED);

export function cleanHide(raw: unknown): HideRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown) =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 ? Math.min(v, 1e6) : 0;
  const out = { games: int(r.games), found: int(r.found), escaped: int(r.escaped) };
  return out.games ? out : undefined;
}
export const addHide = (
  r: HideRecord | undefined,
  found: number,
  escaped: boolean,
): HideRecord => ({
  games: (r?.games ?? 0) + 1,
  found: (r?.found ?? 0) + found,
  escaped: (r?.escaped ?? 0) + (escaped ? 1 : 0),
});

/** 고양이를 찾았을 때 하는 말 */
export const HIDE_CAT_LINES: readonly string[] = [
  '야옹! 들켰다옹.',
  '꼬리가 나왔나 봐요. 고양이였어요!',
  '하품하다가 딱 걸렸어요. 고양이예요!',
  '고양이가 모른 척 발을 핥아요. 그래도 찾았어요!',
  '안에서 갸르릉 소리가 났어요. 고양이예요!',
];
export const HIDE_EMPTY_LINES: Readonly<Record<HideKind, string>> = {
  pot: '그냥 화분이에요. 흙만 들었어요.',
  barrel: '빈 통이에요. 메아리만 살아요.',
  bush: '진짜 덤불이에요. 잎이 간지러워요.',
  crate: '빈 상자예요. 사과 냄새만 남았어요.',
};

/** 끝났을 때 한 줄 (left = 끝까지 숨은 사람 이름, cats = 못 찾은 고양이) */
export function hideEndText(found: number, total: number, left: readonly string[]): string {
  if (found >= total) return `🙈 숨바꼭질 끝! ${total}곳을 모두 찾았어요.`;
  const who = left.length ? ` 끝까지 숨은 사람: ${left.join(', ')}.` : ' 고양이들이 이겼어요.';
  return `🙈 숨바꼭질 끝! ${total}곳 가운데 ${found}곳을 찾았어요.${who}`;
}
