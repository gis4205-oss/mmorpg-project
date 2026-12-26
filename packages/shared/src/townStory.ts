// 마을 이야기 「첫 등불의 씨앗」 (docs/STORY.md 1장, GAME_DATA.md 19장): 여덟 장, 하루에 한 장.
// 진행은 도감 JSON Collection.town (DB 바꿈 없음). 장마다 누구에게 말을 걸지·조건을 여기서 정하고, 서버 townStory.ts가 판정
import { residentHearts, type ResidentBonds } from './residents.ts';
import type { Season } from './gameClock.ts';
import type { SkyEvent } from './sky.ts';
import type { Weather } from './weather.ts';

// (Prisma JSON에 넣으려면 interface가 아닌 type)
export type TownStoryProgress = {
  /** 마친 장 수 (0~TOWN_CHAPTERS.length) */
  ch: number;
  /** 마지막으로 장을 마친 날 (requestDay) — 다음 장은 그다음 날부터 */
  day: number;
  /** 3장 '다섯 집 표시'에서 표시를 들은 주민 */
  met?: string[];
  /** 끝에 오는 편지를 보냄 (서버 claimServerState — 다시 접속해도 한 통) */
  sent?: true;
};

/** 장을 여는 조건 (서버가 만든 사실로 판정) */
export interface TownFacts {
  bonds: ResidentBonds | undefined;
  /** 본 별자리 id */
  stars: readonly string[];
  /** 가방에 구리 주괴가 있는지 */
  copper: boolean;
  /** 게임 시각 (0~23) */
  hour: number;
  /** 2부: 오늘 날씨 */
  weather?: Weather;
  /** 2부: 도감에 있는 아이템 id (잡아 본 물고기 등) */
  found?: readonly string[];
  /** 2부: 가방에 든 수 */
  count?: (itemId: string) => number;
  /** 2부: 가방에 꽃다발(아무 색)이 있는지 */
  bouquet?: boolean;
  /** 주민 이야기 둘째 장·3부: 지금 게임 계절 */
  season?: Season;
  /** 주민 이야기 둘째 장: 오늘 하늘 일 (무지개·안개) */
  sky?: SkyEvent;
  /** 5부: 연을 띄워 본 가장 높은 기록 (m) */
  kite?: number;
  /** 5부: 말을 건 맵 */
  place?: string;
  /** 5부: 가방에 요리가 있는지 */
  dish?: boolean;
}

export interface TownChapter {
  title: string;
  /** 말을 걸 주민 (없으면 다른 데서 — 6장은 동굴에 들어가면) */
  who?: string;
  /** 3장: 이 주민들에게 한 번씩 */
  each?: readonly string[];
  /** 이 장을 마칠 때 하는 말 (each면 주민마다) */
  line?: string;
  lines?: Readonly<Record<string, string>>;
  /** 열리지 않았으면 귀띔 (null이면 그냥 그날의 말) */
  hint?: (f: TownFacts) => string | null;
  /** 조건 (없으면 언제든) */
  ok?: (f: TownFacts) => boolean;
  /** 도감 '이야기' 탭: 다음에 할 일 */
  todo: string;
  /** 마칠 때 알림 */
  notice: string;
}

const hearts = (f: TownFacts, id: string) => residentHearts(f.bonds?.[id]?.points ?? 0);

/** 다섯 집 (편지 스티커와 같은 기호 — residentLetters.ts LETTER_STICKERS) */
export const TOWN_RESIDENTS = ['solip', 'mulgyeol', 'bori', 'morak', 'neoul'] as const;
/** 끝 장: 다섯 주민 모두 이 하트 이상 */
export const TOWN_FINAL_HEARTS = 3;
/** 끝 장: 게임 시각 이 사이 (아침) */
export const TOWN_MORNING = [6, 11] as const;
/** 끝: 다섯 주민 친밀도 + */
export const TOWN_POINTS = 30;
export const TOWN_TITLE = '등불을 이은 사람';
/** 끝에 받는 한정 벽지 (houseStyle.ts) */
export const TOWN_STYLE = 'wall_lantern';
export const TOWN_STORY_NAME = '첫 등불의 씨앗';
/** 7장에서 쓰는 것 */
export const TOWN_KEY_ITEM = 'copper_bar';
/** 6장: 이 맵에 들어가면 상자를 찾음 */
export const TOWN_BOX_MAP = 'cave';
/** 끝에 오는 편지 (우편, 한 번 — 서버 claimServerState `town-story:<캐릭터>`) */
export const TOWN_LETTER_FROM = '마을 다섯 집';
export const TOWN_LETTER =
  '첫 밤, 우리는 언덕에 등불 하나를 걸었습니다. 바다에서 길을 잃은 사람이 이 불을 보고 섬에 닿기를 바라면서요. ' +
  '씨앗 다섯 봉지는 다섯 집이 하나씩 맡깁니다. 우리가 떠난 뒤에도 누군가 이 상자를 열어, 이 등불을 이어 켜 주기를. ' +
  '— 약초 집, 그물 집, 빵 굽는 집, 국 끓이는 집, 불 지키는 집';

export const TOWN_CHAPTERS: readonly TownChapter[] = [
  {
    title: '등대 벽 틈의 종이',
    who: 'neoul',
    ok: (f) => hearts(f, 'neoul') >= 2,
    line: '등불 틀을 고치다 벽 틈에서 이게 나왔어요. 글씨가 너무 오래돼서 저는 못 읽겠어요. 모락 씨라면 옛 글씨를 잘 알 텐데요.',
    todo: '등대지기 너울에게 말을 걸어요 (너울 ♥2부터).',
    notice: '너울에게 낡은 종이를 받았어요. 식당 주인 모락에게 보여 줘요.',
  },
  {
    title: '첫 주인의 글씨',
    who: 'morak',
    ok: (f) => hearts(f, 'morak') >= 2,
    line: '어? 우리 식당 첫 장부랑 글씨가 똑같아요. 첫 주인 할머니 글씨예요! "다섯 집이 하나씩 맡겼다." 그 아래 표시가 다섯 개 있어요. ♨는 우리 식당 거고요. 끝줄엔 "씨앗은 하늘 주머니 아래"… 이건 무슨 뜻일까요?',
    todo: '식당 주인 모락에게 종이를 보여 줘요 (모락 ♥2).',
    notice: '종이 아래 표시 다섯 개(✿ ≋ ☼ ♨ ✦). 나머지 넷을 솔잎·물결·보리·너울에게 물어봐요.',
  },
  {
    title: '다섯 집 표시',
    each: ['solip', 'mulgyeol', 'bori', 'neoul'],
    lines: {
      solip: '✿ 이거, 숲 입구 오래된 말뚝에 새겨진 꽃이랑 똑같아요. 약초 집 표시였나 봐요.',
      mulgyeol: '≋ 이거, 할머니가 그물 끝에 늘 매던 매듭 모양이에요!',
      bori: '☼ 우리 빵집 옛 간판에 있던 해님이네요! 다락에 아직 있을 거예요.',
      neoul:
        '✦ 등대 꼭대기 문고리에 새겨진 별이에요. 매일 잡으면서도 몰랐네요. 모락 씨가 읽어 준 종이 끝줄, "씨앗은 하늘 주머니 아래"였죠? 별 이야기 같아요.',
    },
    todo: '솔잎·물결·보리·너울에게 종이의 표시를 물어봐요.',
    notice: '다섯 집이 모두 마을을 처음 세운 집이었어요. "씨앗은 하늘 주머니 아래"… 무슨 뜻일까요?',
  },
  {
    title: '하늘 주머니',
    who: 'neoul',
    ok: (f) => f.stars.includes('seed_pouch'),
    hint: () => '"하늘 주머니"라… 겨울 맑은 밤에 등대 곁에서 별을 보면 알 수 있을지도 몰라요.',
    line: '하늘 주머니라면 씨앗 주머니 자리 말이에요! 겨울에 그 별자리가 기우는 쪽이 바람골 동굴이에요. 솔잎 씨가 동굴 길을 잘 알아요.',
    todo: '겨울 맑은 밤, 등대 곁에서 별자리 "씨앗 주머니 자리"를 보고 너울에게 말해요.',
    notice: '씨앗 주머니 자리가 기우는 쪽은 바람골 동굴. 약초꾼 솔잎에게 길을 물어봐요.',
  },
  {
    title: '둥근 이끼',
    who: 'solip',
    ok: (f) => hearts(f, 'solip') >= 3,
    line: '동굴 안쪽 물방울 떨어지는 데, 이끼가 유난히 둥글게 자란 자리가 있어요. 거기 한번 들여다봐요.',
    todo: '약초꾼 솔잎에게 동굴 길을 물어봐요 (솔잎 ♥3).',
    notice: '바람골 동굴 안쪽, 둥글게 자란 이끼 자리를 찾아가 봐요.',
  },
  {
    title: '동굴 속 작은 상자',
    todo: '바람골 동굴에 들어가 봐요.',
    notice:
      '둥글게 자란 이끼 아래에서 작은 나무 상자를 찾았어요! 자물쇠가 녹슬어 꿈쩍도 안 해요. 등대지기 너울에게 가져가 봐요.',
  },
  {
    title: '녹슨 자물쇠',
    who: 'neoul',
    ok: (f) => hearts(f, 'neoul') >= 3 && f.copper,
    hint: (f) =>
      hearts(f, 'neoul') >= 3 && !f.copper
        ? '이 자물쇠, 구리로 열쇠를 깎으면 열릴 것 같아요. 구리 주괴 하나만 구해 줄래요?'
        : null,
    line: '구리라면 열쇠를 깎을 수 있어요. 등대 부품 깎던 솜씨로요. …다 됐어요. 그래도 상자는 다 같이 있을 때 열어요. 다섯 집 거니까요. 아침에 보리 씨네 빵집 앞에서 만나요.',
    todo: '구리 주괴를 가지고 너울에게 가요 (너울 ♥3).',
    notice: '너울이 구리로 열쇠를 깎았어요. 아침에 빵집 보리에게 가 봐요 (다섯 주민 모두 ♥3).',
  },
  {
    title: '다섯 집의 아침 모임',
    who: 'bori',
    ok: (f) =>
      TOWN_RESIDENTS.every((id) => hearts(f, id) >= TOWN_FINAL_HEARTS) &&
      f.hour >= TOWN_MORNING[0] &&
      f.hour < TOWN_MORNING[1],
    hint: (f) =>
      !TOWN_RESIDENTS.every((id) => hearts(f, id) >= TOWN_FINAL_HEARTS)
        ? '다섯 집이 다 모여야 열 수 있어요. 아직 덜 친한 분이 있나 봐요.'
        : '아침에 다 같이 모이면 열기로 했잖아요. 해 뜨고 오전에 와요!',
    line: '씨앗 다섯 봉지랑… 편지예요! 모락 씨가 읽어 준대요. "우리가 떠난 뒤에도 누군가 이 등불을 이어 켜 주길." …같이 심어요. 오늘 아침, 광장에요!',
    todo: '아침(06~11시)에 빵집 보리에게 가요 (다섯 주민 모두 ♥3).',
    notice: '상자를 열었어요! 다섯 집의 옛 편지가 우편함에 와요.',
  },
];

export type TownStep =
  | { kind: 'done'; line: string; ch: number }
  | { kind: 'met'; line: string; ch: number; last: boolean }
  | { kind: 'hint'; line: string }
  | null;

/** 이 주민에게 말을 걸 때 마을 이야기가 나아가는지 (day: requestDay). 귀띔은 이틀에 하루 */
export function townStep(
  p: TownStoryProgress | undefined,
  residentId: string,
  day: number,
  f: TownFacts,
  chapters: readonly TownChapter[] = TOWN_CHAPTERS,
): TownStep {
  const ch = p?.ch ?? 0;
  const c = chapters[ch];
  if (!c) return null;
  if (ch > 0 && p && p.day >= day) return null;
  if (c.each) {
    if (!c.each.includes(residentId) || p?.met?.includes(residentId)) return null;
    const met = (p?.met?.length ?? 0) + 1;
    return { kind: 'met', line: c.lines![residentId]!, ch, last: met >= c.each.length };
  }
  if (c.who !== residentId) return null;
  if (!c.ok || c.ok(f)) return { kind: 'done', line: c.line!, ch };
  const hint = c.hint?.(f);
  return hint && (day + ch) % 2 === 0 ? { kind: 'hint', line: hint } : null;
}

/** 6장: 동굴에 들어가면 */
export const townBoxDue = (p: TownStoryProgress | undefined, day: number) =>
  (p?.ch ?? 0) === 5 && !!p && p.day < day;

export const townDone = (p: TownStoryProgress | undefined) => (p?.ch ?? 0) >= TOWN_CHAPTERS.length;

/** 끝 편지를 보낼 때 (다 마쳤고 아직 안 보냄) */
export const townLetterDue = (p: TownStoryProgress | undefined) => townDone(p) && !p?.sent;

/** DB 값 → 진행 (2부는 chapters에 2부 장 목록) */
export function cleanTownStory(
  raw: unknown,
  chapters: readonly TownChapter[] = TOWN_CHAPTERS,
): TownStoryProgress | undefined {
  const r = raw as Partial<TownStoryProgress> | null;
  if (!r || typeof r !== 'object' || !Number.isInteger(r.ch) || !Number.isInteger(r.day))
    return undefined;
  const ch = Math.max(0, Math.min(chapters.length, r.ch as number));
  const each = chapters.find((c) => c.each)?.each ?? [];
  const eachAt = chapters.findIndex((c) => c.each);
  const met = Array.isArray(r.met)
    ? [...new Set(r.met.filter((id): id is string => typeof id === 'string' && each.includes(id)))]
    : [];
  return {
    ch,
    day: r.day as number,
    ...(met.length && ch === eachAt ? { met } : {}),
    ...(r.sent === true ? { sent: true as const } : {}),
  };
}
