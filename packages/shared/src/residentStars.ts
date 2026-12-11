// 주민 별자리 (docs/GAME_DATA.md 15장 "별자리"): 하트 4 이상인 주민이 말을 걸면 자기 별자리 이야기를 한 번 알려 줌.
// 알려 준 별자리는 맑은 밤(20시~6시) 등대언덕 등대 옆에서 Space로 봄 — 계절과 상관없이, 알려 준 것이 겨울 별자리보다 먼저.
// 본 뒤 그 주민에게 말을 걸면 한 번 반가운 말, 그 뒤로는 가끔 별 이야기. 다섯 다 보면 이웃별 병과 칭호 "이웃별지기".
// 별자리 모양·이름은 이 게임 것 (실제 별자리를 따르지 않음)
import { constellationById, type Constellation } from './stars.ts';
import { residentHearts, type ResidentBond, type ResidentBonds } from './residents.ts';

export type ResidentConstellation = Constellation & {
  /** 알려 주는 주민 */
  resident: string;
  /** 처음 알려 줄 때 하는 말 */
  toldLine: string;
  /** 본 뒤 첫 대화 [0] (한 번), 그 뒤로 가끔 [1] */
  seenLines: readonly [string, string];
};

/** 별자리를 알려 주는 하트 */
export const RESIDENT_STAR_HEARTS = 4;
/** 다섯을 다 보면 주는 꾸미기 */
export const RESIDENT_STAR_REWARD = 'neighbor_star_jar';
export const RESIDENT_STAR_TITLE = '이웃별지기';

export const RESIDENT_CONSTELLATIONS: readonly ResidentConstellation[] = [
  {
    id: 'hill_bloom',
    name: '첫 꽃 자리',
    resident: 'solip',
    stars: [
      [44, 14],
      [26, 30],
      [60, 30],
      [44, 44],
      [52, 64],
      [70, 56],
      [50, 88],
    ],
    lines: [
      [0, 1],
      [1, 3],
      [3, 2],
      [2, 0],
      [3, 4],
      [4, 5],
      [4, 6],
    ],
    story: '봄보다 먼저 피어서, 숲에 봄이 온다고 알려 주는 꽃이래요.',
    toldLine:
      '선생님 수첩 귀퉁이에 꽃 모양 별 그림이 있었어요. 맑은 밤에 등대 옆에서 올려다보면 보인대요.',
    seenLines: [
      '봤어요? 하늘에도 제일 먼저 피는 꽃이 있었네요. 이번엔 당신이 저보다 먼저 찾았어요.',
      '꽃이 다 지는 철에도 그 꽃은 안 져요. 그래서 좋아요.',
    ],
  },
  {
    id: 'retie_knot',
    name: '다시 묶이는 매듭 자리',
    resident: 'mulgyeol',
    stars: [
      [20, 50],
      [36, 32],
      [50, 50],
      [36, 68],
      [64, 32],
      [80, 50],
      [64, 68],
      [30, 88],
      [70, 88],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [2, 4],
      [4, 5],
      [5, 6],
      [6, 2],
      [3, 7],
      [6, 8],
    ],
    story: '풀린 것처럼 보여도 밤마다 다시 묶인대요. 길 잃은 배를 붙잡아 주는 매듭이에요.',
    toldLine:
      '할머니가 그랬어요. 바다에서 길을 잃으면 하늘에 걸린 매듭을 찾으라고요! 맑은 밤에 등대 옆에서 봐요.',
    seenLines: [
      '봤죠? 풀린 데가 하나도 없죠! 할머니 말이 맞았어요.',
      '돛대 끝에 그 별이 걸리면 밤바다도 하나도 안 무서워요.',
    ],
  },
  {
    id: 'barley_ear',
    name: '보리 이삭 자리',
    resident: 'bori',
    stars: [
      [50, 10],
      [50, 30],
      [50, 50],
      [44, 88],
      [36, 22],
      [64, 22],
      [36, 42],
      [64, 42],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [1, 4],
      [1, 5],
      [2, 6],
      [2, 7],
    ],
    story: '하늘 밭에서 겨울에도 여무는 이삭이래요. 끝에 달린 별이 제일 밝아요.',
    toldLine:
      '제 이름이랑 똑같은 별자리가 있대요! 모락 씨가 알려 줬어요. 맑은 밤에 등대언덕에서 꼭 찾아봐요!',
    seenLines: [
      '진짜 있었어요? 하늘에서도 보리가 여무는구나… 오늘 반죽은 더 잘 부풀 것 같아요!',
      '이삭 끝 별, 빵 위에 뿌린 설탕 같지 않아요?',
    ],
  },
  {
    id: 'steam_bowl',
    name: '모락모락 국그릇 자리',
    resident: 'morak',
    stars: [
      [16, 46],
      [84, 46],
      [72, 66],
      [58, 80],
      [42, 80],
      [28, 66],
      [42, 32],
      [52, 20],
      [46, 8],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
      [6, 7],
      [7, 8],
    ],
    story: '추운 밤 늦게 돌아오는 사람을 기다리며 김을 올리는 국그릇이래요.',
    toldLine:
      '식당 문을 닫고 나오면 하늘에 김 오르는 그릇이 떠 있어요. 제 이름처럼요. 맑은 밤에 등대 옆에서 봐요.',
    seenLines: [
      '봤어요? 추운 밤엔 그 그릇이 더 따뜻해 보여요. 하하, 배고파지죠?',
      '창가 등을 끄고 그 별 한 번 보고 들어가요. 그게 제 하루 마무리예요.',
    ],
  },
  {
    id: 'open_logbook',
    name: '펼친 일지 자리',
    resident: 'neoul',
    stars: [
      [50, 30],
      [50, 78],
      [14, 22],
      [14, 70],
      [86, 22],
      [86, 70],
      [24, 40],
      [40, 44],
    ],
    lines: [
      [0, 1],
      [0, 2],
      [2, 3],
      [3, 1],
      [0, 4],
      [4, 5],
      [5, 1],
      [6, 7],
    ],
    story: '밤을 지킨 사람들이 한 줄씩 적어 둔 하늘의 일지래요. 왼쪽 장 첫 줄에 별 둘이 나란해요.',
    toldLine:
      '일지 첫 장 주인이 그랬대요. 별을 오래 보면 하늘에도 일지가 펼쳐진다고요. 맑은 밤에 등대 아래서 봐요.',
    seenLines: [
      '봤군요. 첫 줄 별 둘이 그분이랑 저 같았는데… 이제 한 줄 더 적어야겠어요.',
      '흐린 밤엔 하늘 일지가 쉬는 날이에요. 그럴 땐 제 일지를 써요.',
    ],
  },
];

const BY_ID = new Map(RESIDENT_CONSTELLATIONS.map((c) => [c.id, c]));
const BY_RESIDENT = new Map(RESIDENT_CONSTELLATIONS.map((c) => [c.resident, c]));

export const isResidentStar = (id: string) => BY_ID.has(id);
export const residentConstellationById = (id: unknown) =>
  typeof id === 'string' ? BY_ID.get(id) : undefined;
export const residentConstellationOf = (residentId: string) => BY_RESIDENT.get(residentId);
/** 겨울 별자리와 주민 별자리 어느 쪽이든 */
export const anyConstellationById = (id: unknown): Constellation | undefined =>
  constellationById(id) ?? residentConstellationById(id);

type Seen = Readonly<Record<string, number>> | undefined;

/** 본 주민 별자리 수 */
export const residentStarCount = (stars: Seen) =>
  RESIDENT_CONSTELLATIONS.filter((c) => stars?.[c.id] !== undefined).length;

/** 다섯을 다 봤는지 (칭호) */
export const allResidentStars = (stars: Seen) =>
  residentStarCount(stars) >= RESIDENT_CONSTELLATIONS.length;

/** 다 봤고 아직 이웃별 병을 안 받았는지 */
export const residentStarRewardDue = (c: {
  stars?: Record<string, number>;
  residentStarsRewarded?: boolean;
}) => !c.residentStarsRewarded && allResidentStars(c.stars);

/** 알려 받았지만 아직 못 본 첫 주민 별자리 (주민 차례) — 있으면 계절과 상관없이 이것을 봄 */
export function pendingResidentStar(
  bonds: ResidentBonds | undefined,
  stars: Seen,
): ResidentConstellation | undefined {
  return RESIDENT_CONSTELLATIONS.find(
    (c) => bonds?.[c.resident]?.starTold !== undefined && stars?.[c.id] === undefined,
  );
}

export type ResidentStarStep = { kind: 'told' | 'seen'; line: string };

/**
 * 말을 걸 때 별 이야기: 하트 4 이상인데 아직 안 알려 줬으면 알려 주기,
 * 본 뒤 아직 반가운 말을 안 했으면 그 말. 없으면 null (다른 이야기가 먼저)
 */
export function residentStarStep(
  residentId: string,
  bond: ResidentBond | undefined,
  stars: Seen,
): ResidentStarStep | null {
  const con = BY_RESIDENT.get(residentId);
  if (!con || !bond) return null;
  const seen = stars?.[con.id] !== undefined;
  if (seen) return bond.starSaid ? null : { kind: 'seen', line: con.seenLines[0] };
  if (bond.starTold === undefined && residentHearts(bond.points) >= RESIDENT_STAR_HEARTS)
    return { kind: 'told', line: con.toldLine };
  return null;
}

/** 이야깃거리 모음에 섞는 별 이야기 (본 뒤 반가운 말까지 한 주민만) */
export function residentStarTalk(
  residentId: string,
  bond: ResidentBond | undefined,
  stars: Seen,
): string | undefined {
  const con = BY_RESIDENT.get(residentId);
  if (!con || !bond?.starSaid || stars?.[con.id] === undefined) return undefined;
  return con.seenLines[1];
}
