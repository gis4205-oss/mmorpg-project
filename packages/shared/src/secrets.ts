// 숨은 길 (docs/GAME_DATA.md 46장): 네 맵 구석의 덤불 울타리 안에 작은 빈터가 있음.
// - 울타리 가운데 한 칸은 지나갈 수 있는 덤불 (맵의 점 secret_gate — 충돌이 없고 그림만 화면이 세움)
// - 안쪽 점 secret에서 살펴보면 누군가 남긴 쪽지와 작은 선물 (한 사람에 한 번), 넷을 다 찾으면 꾸미기와 칭호
// - 찾은 것은 도감 JSON(collection.secrets: id → 시각)에 — DB 바뀜 없음
import type { MapId } from './constants.ts';

export type SecretId = 'cairn' | 'boat' | 'bottle' | 'pinwheel';

export interface SecretSpot {
  id: SecretId;
  map: MapId;
  /** 빈터 이름 */
  name: string;
  /** 살펴보는 것 (안내 글) */
  thing: string;
  /** 쪽지 — 줄마다 한 문단. 마지막 줄은 다음 자리를 가리킴 */
  note: readonly string[];
  gift: { itemId: string; quantity: number };
  /** 덤불 안쪽 빈터 (타일, 양 끝 포함) */
  area: { x0: number; y0: number; x1: number; y1: number };
}

export const SECRETS: readonly SecretSpot[] = [
  {
    id: 'cairn',
    map: 'forest',
    name: '이끼 빈터',
    thing: '이끼 낀 돌탑',
    note: [
      '길을 잃은 줄 알았는데, 쉬어 갈 자리를 찾은 거였다.',
      '여기 돌 하나를 올려 둔다. 다음 사람도 숨을 고르고 가기를.',
      '— 물안개 습지 북동쪽 구석, 덤불 뒤에 배를 매어 두었다.',
    ],
    gift: { itemId: 'golden_mushroom', quantity: 1 },
    area: { x0: 43, y0: 2, x1: 48, y1: 4 },
  },
  {
    id: 'boat',
    map: 'marsh',
    name: '배 매어 둔 곳',
    thing: '낡은 나룻배',
    note: [
      '노가 한 짝뿐이라 멀리는 못 간다.',
      '그래도 앉아 있으면, 가지 않아도 되는 날이 있다는 걸 알게 된다.',
      '— 조개해변 동쪽 끝, 풀숲 안에 병을 하나 묻었다.',
    ],
    gift: { itemId: 'moss_bloom', quantity: 2 },
    area: { x0: 44, y0: 2, x1: 48, y1: 4 },
  },
  {
    id: 'bottle',
    map: 'beach',
    name: '파도 뒤 풀숲',
    thing: '모래에 묻힌 유리병',
    note: [
      '다시 걷기 시작한 뒤로, 좋았던 날마다 조개껍데기를 하나씩 넣었다.',
      '세어 보다 그만두었다. 이렇게 많을 줄 몰랐다.',
      '— 등대언덕 서쪽 맨 위, 바람이 먼저 닿는 자리에 바람개비를 꽂았다.',
    ],
    gift: { itemId: 'pearl', quantity: 1 },
    area: { x0: 53, y0: 2, x1: 58, y1: 4 },
  },
  {
    id: 'pinwheel',
    map: 'hill',
    name: '바람 먼저 닿는 곳',
    thing: '오래된 바람개비',
    note: [
      '떠나는 날 꽂으려고 만들었는데, 돌아온 날에야 꽂았다.',
      '길을 잃었던 숲도, 쉬어 가던 배도 이제는 다 내 자리다. 하나쯤은 당신 자리도 되기를.',
      '— 첫 돌은 바람숲 개울 건너, 동쪽 덤불 너머에 있다.',
    ],
    gift: { itemId: 'crystal', quantity: 1 },
    area: { x0: 1, y0: 2, x1: 5, y1: 4 },
  },
];

/** 넷을 다 찾으면 받는 꾸미기 (한 사람에 하나라 귀속)와 칭호 */
export const SECRET_PRIZE = 'wish_cairn';
export const SECRET_TITLE = '숨은 길 산책자';

/** id → 처음 찾은 시각 (ms) */
export type SecretRecord = Partial<Record<SecretId, number>>;

export const secretOf = (map: string): SecretSpot | undefined => SECRETS.find((s) => s.map === map);
export const secretCount = (r: SecretRecord | undefined) =>
  SECRETS.filter((s) => r?.[s.id] !== undefined).length;
export const secretsDone = (r: SecretRecord | undefined) => secretCount(r) >= SECRETS.length;

/** 이 칸이 덤불 안쪽인지 (울타리 밖에서 손을 뻗어 읽지 않게) */
export const inSecret = (s: SecretSpot, tx: number, ty: number) =>
  tx >= s.area.x0 && tx <= s.area.x1 && ty >= s.area.y0 && ty <= s.area.y1;

/** DB 값 → 기록 (모르는 id·이상한 값은 버림, 하나도 없으면 undefined) */
export function cleanSecrets(raw: unknown): SecretRecord | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: SecretRecord = {};
  for (const s of SECRETS) {
    const at = (raw as Record<string, unknown>)[s.id];
    if (typeof at === 'number' && Number.isFinite(at) && at > 0) out[s.id] = at;
  }
  return Object.keys(out).length ? out : undefined;
}
