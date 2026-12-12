// 꽃 교배 (docs/GAME_DATA.md 10장): 섬 꾸미기 꽃 화단(flower_bed)에 색이 있음 (DecorRecord.paint 칸을 같이 씀).
// 놓으면 섞어 심은 화단(0). E로 기본 세 색(빨강·노랑·하양)과 피워 본 새 색을 차례로 고름.
// 물뿌리개로 화단에 물을 주면(화단마다 하루 한 번) 바로 옆(위아래·좌우) 화단과 색이 짝이 맞을 때 가끔 새 색이 핌
// → 그 화단이 새 색으로 바뀌고 도감(Collection.blooms)에 남음. 물건·골드 보상 없음.
// 색이 있는 화단에서 Space로 꽃다발을 꺾음 (화단마다 하루 한 번, 섬 하루 BOUQUET_MAX개) → 주민에게 주면 친밀도 (주민마다 하루 한 번)
// 꽃다발은 화단 색을 그대로 가짐 (빨간 꽃다발 …). 주민마다 좋아하는 꽃 색이 있어 그 색이면 친밀도를 더 받음
// 좋아하는 꽃을 (다른 날) FAV_VASE_GIFTS번 주면 다음 날 아침 그 주민이 답례 편지에 꽃병(꾸미기)을 넣어 보냄 (한 번)
import type { DecorKind } from './decor.ts';
import type { ResidentBonds } from './residents.ts';

export const FLOWER_BED = 'flower_bed';

export interface FlowerColor {
  name: string;
  /** 도감 한 줄 */
  note: string;
}

/** 화단 색 (번호 = DecorRecord.paint). 0 섞어 심기, 1~3 기본, 4~ 교배로 피움 */
export const FLOWER_COLORS: readonly FlowerColor[] = [
  { name: '섞어 심은 꽃', note: '여러 색을 섞어 심은 화단' },
  { name: '빨간 꽃', note: '처음부터 고를 수 있어요' },
  { name: '노란 꽃', note: '처음부터 고를 수 있어요' },
  { name: '하얀 꽃', note: '처음부터 고를 수 있어요' },
  { name: '분홍 꽃', note: '빨간 꽃과 하얀 꽃 사이에서 피어요' },
  { name: '주황 꽃', note: '빨간 꽃과 노란 꽃 사이에서 피어요' },
  { name: '보라 꽃', note: '분홍 꽃과 주황 꽃 사이에서 드물게 피어요' },
  { name: '하늘색 꽃', note: '보라 꽃과 하얀 꽃 사이에서 아주 드물게 피어요' },
];

/** 처음부터 고를 수 있는 색 */
export const BASE_FLOWERS = [1, 2, 3] as const;

export interface FlowerCross {
  /** 두 화단 색 (순서 없음) */
  a: number;
  b: number;
  child: number;
  /** 물을 줄 때 피어날 확률 */
  chance: number;
}

export const FLOWER_CROSSES: readonly FlowerCross[] = [
  { a: 1, b: 3, child: 4, chance: 0.35 },
  { a: 1, b: 2, child: 5, chance: 0.35 },
  { a: 4, b: 5, child: 6, chance: 0.2 },
  { a: 6, b: 3, child: 7, chance: 0.15 },
];

/** 하루에 물을 주어 교배를 볼 수 있는 화단 수 (밀어 옮겨 같은 날 또 주는 것을 막음) */
export const FLOWER_WATER_MAX = 8;

export const isFlowerBed = (kind: DecorKind | string) => kind === FLOWER_BED;

/** 이 두 색 사이에서 필 수 있는 색 (없으면 null) */
export function crossOf(a: number, b: number): FlowerCross | null {
  return FLOWER_CROSSES.find((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)) ?? null;
}

/** 고를 수 있는 색: 섞어 심기·기본 세 색 + 피워 본 색 (번호 차례) */
export function flowerChoices(blooms: Readonly<Record<string, number>> | undefined): number[] {
  const out: number[] = [0, ...BASE_FLOWERS];
  for (let i = BASE_FLOWERS.length + 1; i < FLOWER_COLORS.length; i++)
    if (blooms?.[String(i)] !== undefined) out.push(i);
  return out;
}

/** E로 다음 색 (고를 수 없는 색에 있으면 처음부터) */
export function nextFlower(cur: number, blooms: Readonly<Record<string, number>> | undefined) {
  const list = flowerChoices(blooms);
  const i = list.indexOf(cur);
  return list[(i + 1) % list.length]!;
}

/** DB·메시지 값 → 화단 색 (모르는 값은 0) */
export const cleanFlower = (raw: unknown): number =>
  Number.isInteger(raw) && (raw as number) > 0 && (raw as number) < FLOWER_COLORS.length
    ? (raw as number)
    : 0;

/**
 * 물을 준 화단 둘레(위아래·좌우)의 화단 색으로 필 수 있는 색들 (같은 색은 한 번만, 이 화단 색이 이미 그것이면 뺌).
 * neighbors = 바로 옆 화단들의 색
 */
export function crossesAround(color: number, neighbors: readonly number[]): FlowerCross[] {
  const out: FlowerCross[] = [];
  for (const n of neighbors) {
    const c = crossOf(color, n);
    if (c && c.child !== color && !out.some((o) => o.child === c.child)) out.push(c);
  }
  return out;
}

/** 굴린 수(0~1)로 피어날 색 하나 (어려운 것부터 — 하나만). 안 피면 null */
export function rollBloom(crosses: readonly FlowerCross[], roll: () => number): number | null {
  for (const c of [...crosses].sort((x, y) => x.chance - y.chance))
    if (roll() < c.chance) return c.child;
  return null;
}

/** 예전 꽃다발 (색 없음 — 색 꽃다발이 생기기 전에 꺾은 것, 채집물 10G) */
export const BOUQUET = 'bouquet';
/** 색 꽃다발 (번호 = 화단 색 - 1): 빨강·노랑·하양·분홍·주황·보라·하늘 */
export const BOUQUET_IDS = [
  'bouquet_red',
  'bouquet_yellow',
  'bouquet_white',
  'bouquet_pink',
  'bouquet_orange',
  'bouquet_purple',
  'bouquet_sky',
] as const;
/** 이 화단 색에서 꺾은 꽃다발 */
export const bouquetFor = (paint: number): string => BOUQUET_IDS[paint - 1] ?? BOUQUET;
/** 꽃다발인지 (예전 것 포함) */
export const isBouquet = (id: string | null | undefined): boolean =>
  id === BOUQUET || (BOUQUET_IDS as readonly string[]).includes(id ?? '');
/** 꽃다발의 화단 색 (예전 꽃다발은 0) */
export const bouquetColor = (id: string | null | undefined): number =>
  (BOUQUET_IDS as readonly string[]).indexOf(id ?? '') + 1;
/** 섬에서 하루에 꺾을 수 있는 꽃다발 수 (화단을 많이 놓아 골드를 쌓지 못하게) */
export const BOUQUET_MAX = 3;
/** 꽃다발을 받은 주민 친밀도 (주민마다 하루 한 번) */
export const BOUQUET_POINTS = 10;

/** 꽃다발을 꺾을 수 있는 화단 색 (섞어 심은 화단은 안 됨) */
export const canPickBouquet = (paint: number | undefined) => (paint ?? 0) > 0;

/** 꽃다발을 받은 주민의 말 (없으면 BOUQUET_THANKS_DEFAULT) */
export const BOUQUET_THANKS: Readonly<Record<string, string>> = {
  solip: '직접 키운 꽃이에요? 줄기가 튼튼한 걸 보니 정성껏 돌봤네요. 숲 오두막 창가에 둘게요.',
  mulgyeol: '꽃다발이라니! 배에 걸어 두면 바다에서도 향이 나겠어요. 고마워요!',
  bori: '어머, 예뻐라. 가게 계산대 옆에 꽂아 둘게요. 손님들이 다 물어보겠어요.',
  morak: '꽃은 오랜만에 받아 보네요. 식탁마다 한 송이씩 나눠 꽂아야겠어요.',
  neoul: '등대에는 꽃이 귀해요. 불빛 옆에 두면 밤새 같이 있어 줄 거예요.',
};
export const BOUQUET_THANKS_DEFAULT = '고마워요. 오래 보고 싶은 꽃이에요.';

/** 좋아하는 꽃 색이면 더 받는 친밀도 (BOUQUET_POINTS에 더함) */
export const BOUQUET_FAV_BONUS = 10;

export interface FavFlower {
  /** 좋아하는 화단 색 (FLOWER_COLORS 번호) */
  color: number;
  /** 다른 색 꽃다발을 받았을 때 덧붙이는 귀띔 (아직 좋아하는 색을 모를 때) */
  hint: string;
  /** 좋아하는 색 꽃다발을 받았을 때 */
  thanks: string;
  /** 내 집 꽃병에 좋아하는 색 꽃이 싱싱할 때 (주민 대화, 소문으로 들음) */
  vase: string;
}

/** 주민마다 좋아하는 꽃 색 */
export const FAV_FLOWERS: Readonly<Record<string, FavFlower>> = {
  solip: {
    color: 3,
    hint: '숲속에서는 하얀 꽃이 제일 먼저 눈에 들어오더라고요.',
    thanks: '하얀 꽃! 제가 제일 좋아하는 색이에요. 어떻게 알았어요? 오두막 창가가 환해지겠어요.',
    vase: '집 꽃병에 하얀 꽃을 꽂아 뒀다면서요? 지나가던 다람쥐가 알려 줬어요. 숲속 아침 같겠네요.',
  },
  mulgyeol: {
    color: 7,
    hint: '바다 같은 색 꽃이 있다면 좋겠는데… 그런 꽃도 피울 수 있을까요?',
    thanks: '바다랑 똑같은 색이에요! 이런 꽃이 정말 있었네요. 배 키에 꼭 묶어 둘게요.',
    vase: '집에 하늘빛 꽃이 피어 있다는 소문 들었어요. 바다 한 조각을 들여놓은 거네요!',
  },
  bori: {
    color: 2,
    hint: '갓 구운 빵 껍질 같은 노란 꽃을 보면 괜히 기분이 좋아져요.',
    thanks: '노란 꽃! 갓 구운 빵 색이랑 꼭 닮았어요. 오늘 빵이 더 맛있게 구워지겠어요.',
    vase: '집 꽃병에 노란 꽃이 있다면서요? 아침 빵 냄새랑 참 잘 어울릴 거예요.',
  },
  morak: {
    color: 5,
    hint: '저녁 아궁이 불빛 같은 색을 좋아해요. 그런 꽃도 있으려나요.',
    thanks: '주황 꽃이네요. 아궁이 불빛 같아서 보기만 해도 따뜻해요. 정말 고마워요.',
    vase: '집 식탁에 주황 꽃을 꽂아 뒀다고요? 밥상이 한결 따뜻해 보이겠어요.',
  },
  neoul: {
    color: 6,
    hint: '해 지고 등불 켜기 전, 하늘이 보랏빛일 때가 제일 좋아요.',
    thanks: '보라 꽃… 해 질 녘 하늘 색이에요. 등대 창가에 두고 저녁마다 볼게요.',
    vase: '등대에서 보니 그 집 창가가 보랏빛이던데요. 보라 꽃을 꽂아 둔 거죠?',
  },
};

// ── 꽃 선물 답례 (docs/GAME_DATA.md 10장) ──
/** 좋아하는 꽃 꽃다발을 이만큼 주면 (꽃다발은 주민마다 하루 한 번) 다음 날 답례 편지 */
export const FAV_VASE_GIFTS = 3;

export interface FavVase {
  /** 편지에 넣는 꾸미기 (팔 수 없음, 집 안·밖 어디든) */
  item: string;
  /** 답례 편지 */
  letter: string;
}

/** 주민마다 답례 꽃병 (그 주민이 좋아하는 꽃 색) */
export const FAV_VASES: Readonly<Record<string, FavVase>> = {
  solip: {
    item: 'fav_vase_white',
    letter:
      '하얀 꽃을 세 번이나 받았어요. 덕분에 오두막 창가가 늘 환했어요. 숲에서 주운 이끼 빛 흙으로 꽃병을 하나 구웠어요. 그 집에도 하얀 꽃이 오래 머물면 좋겠어요.',
  },
  mulgyeol: {
    item: 'fav_vase_sky',
    letter:
      '바다색 꽃, 이번이 세 번째예요! 배에 꽂아 둔 꽃이 아직도 싱싱해요. 답례로 파도 무늬 꽃병을 보내요. 꽃을 꽂으면 작은 바다가 생겨요.',
  },
  bori: {
    item: 'fav_vase_yellow',
    letter:
      '노란 꽃이 계산대 옆에서 손님을 맞아 줬어요. 세 번이나 고마워요! 빵 굽는 화덕에서 같이 구운 꽃병이에요. 노란 꽃을 꽂으면 빵 냄새가 날지도 몰라요.',
  },
  morak: {
    item: 'fav_vase_orange',
    letter:
      '주황 꽃을 받을 때마다 식당이 저녁처럼 따뜻했어요. 세 번째 꽃다발에 답하고 싶어서, 장독 굽는 집에 부탁해 작은 꽃병을 받아 왔어요. 식탁 위에 하나 두세요.',
  },
  neoul: {
    item: 'fav_vase_purple',
    letter:
      '보라 꽃 세 다발, 등대 창가에 나란히 두고 저녁마다 봤어요. 해 질 녘 하늘 빛 유약을 바른 꽃병을 보내요. 불 켜기 전 잠깐, 그 집 창가도 보랏빛이 되길.',
  },
};

/** 답례 꽃병 아이템 id */
export const FAV_VASE_IDS: readonly string[] = Object.values(FAV_VASES).map((v) => v.item);

/** 이 주민의 답례 편지를 보낼 때인지 (좋아하는 꽃 FAV_VASE_GIFTS번, 마지막으로 준 다음 날부터, 한 번) */
export function flowerThanksDue(
  b: { favGifts?: number; vaseSent?: boolean; bouquetDay?: number } | undefined,
  today: number,
): boolean {
  return (
    !!b &&
    !b.vaseSent &&
    (b.favGifts ?? 0) >= FAV_VASE_GIFTS &&
    b.bouquetDay !== undefined &&
    // 세 번째 뒤에 또 줬으면 (꽃다발은 하루 한 번이라) 세 번째는 이미 지난날
    (b.bouquetDay < today || (b.favGifts ?? 0) > FAV_VASE_GIFTS)
  );
}

// ── 답례 꽃병에 꽃 꽂기 (GAME_DATA.md 10장): 색 꽃다발을 들고 꽃병을 바라보고 Space ──
/** 꽂은 꽃이 싱싱한 날 수 (이 날이 지나면 시듦 — 다시 꽂으면 됨) */
export const VASE_FRESH_DAYS = 7;
/** 답례 꽃병인지 */
export const isFavVase = (kind: string): boolean => FAV_VASE_IDS.includes(kind);
export interface VaseBloom {
  /** 꽂은 꽃다발 색 (화단 색 1~7) — 섞어 꽂았으면 먼저 꽂은 색 */
  color: number;
  /** 섞어 꽂은 둘째 색 (color와 다름) */
  mix?: number;
  /** 마지막으로 꽂은 게임 날짜 */
  day: number;
}
/** 꽃병 label("색:날짜" 또는 "색+색:날짜") → 꽂은 꽃 (없거나 잘못된 값이면 undefined) */
export function vaseBloom(kind: string, label: unknown): VaseBloom | undefined {
  if (!isFavVase(kind) || typeof label !== 'string') return undefined;
  const m = /^([1-7])(?:\+([1-7]))?:(\d{1,6})$/.exec(label);
  if (!m) return undefined;
  const color = Number(m[1]);
  const mix = m[2] ? Number(m[2]) : undefined;
  if (mix === color) return undefined;
  return { color, ...(mix ? { mix } : {}), day: Number(m[3]) };
}
export const encodeVaseBloom = (b: VaseBloom): string =>
  `${b.color}${b.mix ? `+${b.mix}` : ''}:${b.day}`;
/** 꽂힌 색 (하나 또는 둘) */
export const vaseColors = (b: VaseBloom): number[] => (b.mix ? [b.color, b.mix] : [b.color]);
/** 오늘 꽂힌 꽃이 싱싱한지 (꽂은 날부터 VASE_FRESH_DAYS일) */
export const vaseFresh = (b: VaseBloom | undefined, today: number): boolean =>
  !!b && today >= b.day && today - b.day < VASE_FRESH_DAYS;

export type VasePut =
  | {
      bloom: VaseBloom;
      /** 싱싱한 꽃 곁에 섞어 꽂음 */
      mixed: boolean;
      /** 정리한 색 (섞인 둘 중 먼저 꽂은 색, 또는 시든 꽃) */
      dropped?: number;
    }
  | { problem: string };

/**
 * 꽃병에 색 꽃다발 하나를 꽂으면: 싱싱한 꽃이 한 색이면 섞어 두 색, 두 색이면 먼저 꽂은 색을 정리하고 섞음,
 * 시들었거나 비었으면 새로. 같은 색이 싱싱하면 꽂지 않음. 꽂을 때마다 그날부터 다시 싱싱
 */
export function putInVase(before: VaseBloom | undefined, color: number, today: number): VasePut {
  if (before && vaseFresh(before, today)) {
    if (vaseColors(before).includes(color)) return { problem: '같은 색 꽃이 아직 싱싱해요.' };
    if (!before.mix) return { bloom: { color: before.color, mix: color, day: today }, mixed: true };
    return {
      bloom: { color: before.mix, mix: color, day: today },
      mixed: true,
      dropped: before.color,
    };
  }
  return {
    bloom: { color, day: today },
    mixed: false,
    ...(before ? { dropped: before.color } : {}),
  };
}

/** 주민이 좋아하는 색 꽃이 내 꾸미기의 꽃병 어디에든 싱싱하게 꽂혀 있으면 그 이야기 (주민 대화) */
export function favVaseLine(
  residentId: string,
  decor: readonly { kind: string; label?: string }[],
  today: number,
): string | undefined {
  const fav = FAV_FLOWERS[residentId];
  if (!fav) return undefined;
  const has = decor.some((d) => {
    const b = vaseBloom(d.kind, d.label);
    return !!b && vaseFresh(b, today) && vaseColors(b).includes(fav.color);
  });
  return has ? fav.vase : undefined;
}

/** 좋아하는 꽃을 다섯 주민 모두 알아냄 (꽃다발을 건네 favKnown) → 칭호 */
export const FLOWER_HEART_TITLE = '꽃 마음 아는 이';
/** 답례 꽃병 다섯을 모두 받음 (vaseSent) → 칭호 */
export const VASE_OWNER_TITLE = '다섯 꽃병 주인';
export const allFavKnown = (bonds: ResidentBonds | undefined): boolean =>
  Object.keys(FAV_FLOWERS).every((id) => !!bonds?.[id]?.favKnown);
export const allVasesSent = (bonds: ResidentBonds | undefined): boolean =>
  Object.keys(FAV_VASES).every((id) => !!bonds?.[id]?.vaseSent);
