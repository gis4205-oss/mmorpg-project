// 연날리기 (docs/GAME_DATA.md 51장). 목공방에서 산 연을 들고 언덕·바닷가·내 섬에서 날림.
// 바람이 한 번씩 불 때(신호가 닿는 순간) 줄을 당기면 높이 오르고, 때를 놓치면 조금 내려옴. 움직이면 줄을 감음.
// 높이의 끝은 맵과 날씨로 (바람 부는 언덕이 가장 높음). 골드는 없음 — 하루 한 번 기력, 100m를 처음 넘으면 별연
import type { MapId } from './constants.ts';
import type { Weather } from './weather.ts';

export const KITE_IDS = [
  'shield_kite',
  'ray_kite',
  'butterfly_kite',
  'fish_kite',
  'moon_kite',
  'star_kite',
] as const;
export type KiteId = (typeof KITE_IDS)[number];
export const isKite = (v: unknown): v is KiteId => KITE_IDS.includes(v as KiteId);

/** 맵마다 연이 오를 수 있는 끝 (m) — [맑은 날, 바람 부는 날] */
const CAPS: Partial<Record<MapId, readonly [number, number]>> = {
  hill: [80, 120],
  beach: [60, 100],
  farm: [40, 80],
};
/** 지금 여기서 연이 오를 수 있는 끝 (m, 0 = 못 날림) */
export function kiteCap(map: MapId, weather: Weather): number {
  const c = CAPS[map];
  if (!c || weather === 'rain' || weather === 'snow') return 0;
  return weather === 'wind' ? c[1] : c[0];
}
/** 못 날리는 까닭 (날릴 수 있으면 null) */
export function kiteProblem(map: MapId, weather: Weather): string | null {
  if (!CAPS[map]) return '연은 등대언덕이나 바닷가, 내 섬처럼 탁 트인 곳에서 날려요.';
  if (weather === 'rain') return '비에 젖으면 연이 못 떠요. 갠 날에 날려요.';
  if (weather === 'snow') return '눈이 연에 쌓여요. 그친 날에 날려요.';
  return null;
}

/** 처음 띄운 높이이자 가장 낮은 높이 */
export const KITE_START = 10;
/** 신호를 보내고 바람이 닿기까지 */
export const KITE_LEAD_MS = 1200;
/** 다음 신호까지 쉬는 시간 [가장 짧게, 가장 길게] */
export const KITE_REST_MS = [1500, 3500] as const;
/** 바람이 닿은 때에서 이만큼 안이면 딱 맞음·괜찮음 */
export const KITE_PERFECT_MS = 160;
export const KITE_GOOD_MS = 420;
/** 당긴 소식이 늦게 와도 이만큼까지는 화면에서 잰 때를 믿음 */
export const KITE_LATE_MS = 1500;
/** 등급마다 오르내림: 빗나감·괜찮음·딱 맞음 */
export const KITE_STEP = [-6, 8, 14] as const;
/** 신호를 그냥 보냈을 때 */
export const KITE_MISS = -3;

export type KiteGrade = 0 | 1 | 2;
/** off = 바람이 닿은 때와의 차이 (ms, 먼저 당기면 음수) */
export function kiteGrade(off: number): KiteGrade {
  const d = Math.abs(off);
  return d <= KITE_PERFECT_MS ? 2 : d <= KITE_GOOD_MS ? 1 : 0;
}
export const kiteMove = (h: number, step: number, cap: number): number =>
  Math.max(KITE_START, Math.min(cap, h + step));

/** 이 높이를 넘으면 게임 하루 한 번 기력 */
export const KITE_ENERGY_AT = 60;
export const KITE_ENERGY = 10;
/** 이 높이를 처음 넘으면 별연 (0G, 귀속) */
export const KITE_GIFT_AT = 100;
export const KITE_GIFT: KiteId = 'star_kite';
/** 이 높이를 넘으면 칭호 (바람 부는 언덕의 끝) */
export const KITE_TITLE_AT = 120;
export const KITE_TITLE = '바람을 읽는 사람';

/** 도감에 남는 기록 */
// (interface가 아니라 type: DB JSON 칸에 그대로 넣음)
export type KiteRecord = {
  /** 가장 높이 띄운 높이 (m) */
  best: number;
  /** 마지막으로 기력을 받은 게임 날짜 */
  day?: number;
  /** 별연을 받음 */
  gift?: true;
};

const count = (v: unknown, max: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 ? Math.min(v, max) : null;

export function cleanKite(raw: unknown): KiteRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const best = count(r.best, KITE_TITLE_AT);
  if (!best) return undefined;
  const day = count(r.day, 1e9);
  return { best, ...(day !== null ? { day } : {}), ...(r.gift === true ? { gift: true } : {}) };
}
export const kiteTitleDone = (r: KiteRecord | undefined) => (r?.best ?? 0) >= KITE_TITLE_AT;

// ── 남에게 보이는 몸짓 (Player.act) ── 'kite:<연>:<높이>' · 'hide:<물건>' (hideSeek.ts) · ''

export const kiteAct = (id: KiteId, h: number) => `kite:${id}:${Math.round(h)}`;
