// 겨울 밤 별자리 보기 (docs/GAME_DATA.md 15장 "별자리"): 겨울 맑은 밤(20시~6시) 등대언덕 등대 옆에서
// Space를 누르면 오늘 밤의 별자리를 봄 (날마다 차례로 돌아 여섯 밤이면 한 바퀴). 처음 본 별자리는 도감에 기록,
// 여섯 개를 다 보면 작은 망원경 (서버가 한 번만 줌). 별자리 모양·이름은 이 게임 것 (실제 별자리를 따르지 않음)
import { DAYS_PER_SEASON, type GameTime } from './gameClock.ts';
import type { Weather } from './weather.ts';

export interface Constellation {
  id: string;
  name: string;
  /** 별 자리 (0~100 네모 안, 왼쪽 위가 0,0) */
  stars: readonly (readonly [number, number])[];
  /** 이어 그리는 선 (stars 번호 둘) */
  lines: readonly (readonly [number, number])[];
  /** 짧은 이야기 (별 보기 창·도감) */
  story: string;
}

export const CONSTELLATIONS: readonly Constellation[] = [
  {
    id: 'lantern',
    name: '등불 자리',
    stars: [
      [50, 10],
      [34, 26],
      [66, 26],
      [31, 72],
      [69, 72],
      [50, 50],
    ],
    lines: [
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 3],
      [2, 4],
      [3, 4],
    ],
    story: '바다에 나간 배가 길을 잃지 않게, 누군가 하늘에 걸어 둔 등불이래요.',
  },
  {
    id: 'whale_tail',
    name: '고래 꼬리 자리',
    stars: [
      [14, 74],
      [34, 66],
      [54, 58],
      [70, 28],
      [90, 50],
      [80, 40],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [2, 4],
      [3, 5],
      [5, 4],
    ],
    story: '겨울 바다로 잠수하는 고래가 꼬리만 하늘에 남겨 두었대요.',
  },
  {
    id: 'seed_pouch',
    name: '씨앗 주머니 자리',
    stars: [
      [40, 14],
      [60, 14],
      [50, 30],
      [28, 56],
      [36, 84],
      [64, 84],
      [72, 56],
    ],
    lines: [
      [0, 2],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 2],
    ],
    story: '봄에 뿌릴 씨앗을 겨우내 하늘에 맡겨 둔 주머니예요.',
  },
  {
    id: 'sleepy_cat',
    name: '졸린 고양이 자리',
    stars: [
      [22, 32],
      [32, 20],
      [42, 34],
      [58, 44],
      [80, 50],
      [86, 68],
      [58, 76],
      [32, 70],
      [14, 84],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 0],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 0],
      [7, 8],
    ],
    story: '난롯가에서 동그랗게 몸을 만 고양이가 꿈속에서 올라갔대요.',
  },
  {
    id: 'paper_boat',
    name: '종이배 자리',
    stars: [
      [12, 60],
      [88, 60],
      [72, 80],
      [28, 80],
      [50, 16],
      [36, 60],
      [64, 60],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
      [4, 6],
    ],
    story: '아이들이 냇물에 띄운 종이배가 흘러흘러 하늘까지 갔대요.',
  },
  {
    id: 'teapot',
    name: '찻주전자 자리',
    stars: [
      [50, 18],
      [30, 38],
      [70, 38],
      [74, 72],
      [26, 72],
      [92, 36],
      [12, 50],
    ],
    lines: [
      [0, 1],
      [0, 2],
      [1, 4],
      [2, 3],
      [3, 4],
      [2, 5],
      [1, 6],
      [6, 4],
    ],
    story: '추운 밤 언 손을 녹이라고 따뜻한 차를 끓여 둔 주전자래요.',
  },
];

const BY_ID = new Map(CONSTELLATIONS.map((c) => [c.id, c]));
export const constellationById = (id: unknown): Constellation | undefined =>
  typeof id === 'string' ? BY_ID.get(id) : undefined;

/** 별을 보는 곳: 등대언덕 등대 아래(맵 point 'lighthouse')에서 이만큼 칸 안 */
export const STARGAZE_MAP = 'hill' as const;
export const STARGAZE_REACH = 4;
/** 여섯 개를 다 보면 주는 꾸미기 */
export const STAR_REWARD = 'telescope';

/** 별이 보이는 날씨 (눈·비가 아님) */
export const clearSky = (weather: Weather) => weather !== 'snow' && weather !== 'rain';

/**
 * 오늘 밤의 별자리 (게임 날짜는 6시에 바뀌니 20시~다음 날 6시가 같은 밤).
 * 이 계절에 지나간 맑은 밤 수로 차례를 정함 — 눈 오는 날에는 넘어가지 않아, 맑은 밤이 여섯 번이면 다 봄
 * (날짜로만 돌리면 어떤 해엔 한 별자리가 눈 오는 날에만 걸림). weatherOf가 없으면 날짜로
 */
export function tonightConstellation(
  absoluteDay: number,
  weatherOf?: (absoluteDay: number) => Weather,
): Constellation {
  const n = CONSTELLATIONS.length;
  const mod = (v: number, m: number) => ((v % m) + m) % m;
  let k = absoluteDay;
  if (weatherOf) {
    k = 0;
    for (let d = absoluteDay - mod(absoluteDay, DAYS_PER_SEASON); d < absoluteDay; d++)
      if (clearSky(weatherOf(d))) k++;
  }
  return CONSTELLATIONS[mod(k, n)]!;
}

/**
 * 지금 별을 볼 수 있으면 null, 아니면 이유 (맵·자리는 따로).
 * 주민이 알려 준 별자리가 남았으면(residentPending) 겨울이 아니어도 봄
 */
export function stargazeProblem(
  t: Pick<GameTime, 'season' | 'isNight'>,
  weather: Weather,
  residentPending = false,
) {
  if (t.season !== 'winter' && !residentPending) return '별자리는 겨울 밤에 잘 보여요.';
  if (!t.isNight) return '별은 밤(20시~6시)에 볼 수 있어요.';
  if (!clearSky(weather)) return '구름이 껴서 별이 안 보여요. 맑은 밤에 다시 와요.';
  return null;
}

/** 등대 옆인지 (칸 단위, 가로세로 STARGAZE_REACH 안) */
export function nearStargazeSpot(
  tile: { x: number; y: number },
  spot: { tileX: number; tileY: number } | undefined,
): boolean {
  return (
    !!spot &&
    Math.max(Math.abs(tile.x - spot.tileX), Math.abs(tile.y - spot.tileY)) <= STARGAZE_REACH
  );
}
