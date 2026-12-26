// 마을 이야기 5부 「여섯째 자리」 (docs/STORY.md 3-9장): 4부를 마친 다음 날부터 여덟 장, 하루에 한 장.
// 등대 유리 아래 테(그을음에 덮여 있던 자리)에는 집 표시 판을 끼우는 홈이 여섯 — 다섯 집이 나중에 올 이웃 몫으로 하나를 비워 둠. 그 자리에 내 표시(새싹)를 끼우는 이야기.
// 진행은 도감 JSON Collection.town5 (DB 바꿈 없음), 판정 틀은 1~4부와 같음 (townStep에 장 목록만)
import { isDish } from './breakfast.ts';
import { CROPS } from './data/crops.ts';
import { itemById } from './items.ts';
import { residentHearts } from './residents.ts';
import {
  TOWN_KEY_ITEM,
  TOWN_RESIDENTS,
  townStep,
  type TownChapter,
  type TownFacts,
  type TownStep,
  type TownStoryProgress,
} from './townStory.ts';
import { town4Done } from './townStory4.ts';

export const TOWN5_STORY_NAME = '여섯째 자리';
export const TOWN5_TITLE = '여섯째 집';
/** 끝 장에서 가방에 넣는 꾸밈 (가방이 차면 장을 넘기지 않음) */
export const TOWN5_GIFT = 'sprout_lamp';
/** 끝: 다섯 주민 친밀도 + */
export const TOWN5_POINTS = 30;
/** 4장: 연을 이만큼(m) 띄워 본 적이 있으면 (kite.ts 기록 — 맑은 날 바닷가·언덕·내 섬 어디서나 닿는 높이) */
export const TOWN5_KITE = 30;
/** 5장: 거둬 본 작물 가짓수 */
export const TOWN5_CROPS = 5;
/** 8장: 다섯 주민 모두 이 하트 이상 */
export const TOWN5_HEARTS = 4;
/** 8장: 이 맵에서만 (잎등 밤·밤마실에는 너울이 광장에 와 있음) */
export const TOWN5_PLACE = 'hill';
/** 8장: 밤 (이때부터, 이때 전까지) */
export const TOWN5_NIGHT = [20, 6] as const;

const allFive = (f: TownFacts) =>
  TOWN_RESIDENTS.every((id) => residentHearts(f.bonds?.[id]?.points ?? 0) >= TOWN5_HEARTS);
const cropsGrown = (f: TownFacts) => CROPS.filter((c) => f.found?.includes(c.id)).length;

export const TOWN5_CHAPTERS: readonly TownChapter[] = [
  {
    title: '남는 홈 하나',
    who: 'neoul',
    line: '등대 유리 아래 테를 처음으로 뜯어 닦아 봤어요. 그을음 밑에서 다섯 집 표시를 새긴 판이 나왔는데요. 판은 다섯, 홈은 여섯이에요. 하나를 잃어버린 걸까요? 모락 씨네 옛 장부에 뭐라도 있을까요?',
    todo: '등대지기 너울에게 말을 걸어요.',
    notice:
      '등대 유리 아래 테에 집 표시 판을 끼우는 홈이 하나 남아요. 식당 주인 모락에게 옛 장부를 물어봐요.',
  },
  {
    title: '그릇도 하나 더',
    who: 'morak',
    line: '있어요, 여기 있어요! "등대에 홈 여섯. 다섯은 우리 것, 하나는 아직 안 온 이웃 것." 그 밑에 작은 글씨로 "그릇도 하나 더 사 둠." 어쩐지! 우리 찬장에 주인 없는 그릇이 하나 있거든요. 찬장 닦을 때마다 누구 건가 했어요.',
    todo: '식당 주인 모락에게 옛 장부를 물어봐요.',
    notice:
      '남은 홈은 나중에 올 이웃의 자리였어요. 여섯째 집은 누구일까요? 솔잎·물결·보리·너울에게 물어봐요.',
  },
  {
    title: '여섯째 집은 누구',
    each: ['solip', 'mulgyeol', 'bori', 'neoul'],
    lines: {
      solip:
        '이끼꽃으로 씨앗 이불 덮어 주던 날 기억해요? 싹이 추울까 봐 저만큼 걱정하는 사람은 처음 봤어요. 여섯째 집이라면… 저는 벌써 온 것 같은데요.',
      mulgyeol:
        '배에서 내린 손님은 많았어요. 다들 며칠 있다 갔고요. 짐 풀고 밭부터 간 사람은 한 명뿐이에요. 누군지 맞혀 봐요!',
      bori: '저는 아침마다 빵을 여섯 개 따로 빼 둬요. 다섯 집 거랑, 하나 더요. 그 하나가 누구 거냐면요… 지금 제 앞에 서 있잖아요!',
      neoul:
        '밤마다 등대에서 켜진 창을 세요. 우리 등대까지 오래도록 다섯이었는데, 언제부턴가 여섯이에요. 하나는 저 앞 작은 섬에 있고요. …당신 섬이요.',
    },
    todo: '솔잎·물결·보리·너울에게 여섯째 집이 누구일지 물어봐요.',
    notice:
      '여섯째 집은 바로 나였어요! 홈에 끼울 우리 집 표시를 정해야 해요. 멀리서 보면 뭐가 눈에 띄는지, 어부 물결에게 물어봐요.',
  },
  {
    title: '바다에서 보이는 것',
    who: 'mulgyeol',
    ok: (f) => (f.kite ?? 0) >= TOWN5_KITE,
    hint: () =>
      `집 표시는 멀리서도 알아봐야 해요! 연을 ${TOWN5_KITE}m까지 띄워 봐요. 배에서 보고 뭐가 어울리는지 알려 줄게요. 연은 목공방에 있어요!`,
    line: '연 봤어요! 배에서도 잘 보이던데요? 근데 연보다 먼저 눈에 띄는 게 있었어요. 그 작은 섬 밭이요! 거기만 새싹이 줄을 맞춰 서 있어요. 꽃도 매듭도 해님도 아니고, 새싹! 그거예요. 솔잎 씨한테 그려 달라고 해요!',
    todo: `연을 ${TOWN5_KITE}m 이상 띄워 보고(연은 목공방, 띄우는 곳은 등대언덕·바닷가·내 섬) 어부 물결에게 가요.`,
    notice: '우리 집 표시는 새싹이에요! 약초꾼 솔잎에게 그려 달라고 해요.',
  },
  {
    title: '잎 두 장',
    who: 'solip',
    ok: (f) => cropsGrown(f) >= TOWN5_CROPS,
    hint: () =>
      `직접 키운 싹 이야기를 듣고 그리고 싶어요. 작물을 ${TOWN5_CROPS}가지 거둬 보고 다시 와 줄래요?`,
    line: '새싹은 다 비슷하게 생겼어요. 그래서 뭐가 될지 기다리게 되고요. …다 그렸어요. 잎은 두 장이에요. 한 장은 심은 사람, 한 장은 곁에서 기다린 마을이고요. 판으로 깎는 건 너울 씨가 잘해요.',
    todo: `작물을 ${TOWN5_CROPS}가지 거둬 보고(도감) 약초꾼 솔잎에게 가요.`,
    notice: '새싹 그림이 생겼어요! 판을 깎을 구리 주괴를 하나 가지고 등대지기 너울에게 가요.',
  },
  {
    title: '같은 구리로',
    who: 'neoul',
    ok: (f) => (f.count?.(TOWN_KEY_ITEM) ?? 0) >= 1,
    hint: () =>
      '다른 다섯 장이 다 구리예요. 유리 안쪽은 비를 안 맞아서 녹도 안 슬었고요. 구리 주괴 하나만 구해 줄래요?',
    line: '상자 열쇠도 구리로 깎았죠. 그때는 닫힌 걸 여는 데 썼는데, 이번에는 빈 데를 채우네요. …다 됐어요. 끼우는 건 집들이 하고 나서요. 모락 씨가 벌써 솥을 올렸대요.',
    todo: '구리 주괴 하나를 가지고 등대지기 너울에게 가요.',
    notice: '새싹 판이 다 됐어요! 끼우기 전에 모락네서 집들이를 해요. 낼 요리를 하나 들고 가요.',
  },
  {
    title: '주인을 만난 그릇',
    who: 'morak',
    ok: (f) => f.dish === true,
    hint: () =>
      '집들이엔 새로 온 집이 한 그릇 내는 거래요. 요리 아무거나 하나 들고 와요. 그릇은 제가 낼게요. 어느 그릇인지는 알죠?',
    line: '찬장에 있던 그 그릇에 담을게요. …꼭 맞네요! 첫 주인 할머니는 여기 뭐가 담길지 궁금하셨을 거예요. 이제 제가 장부에 적어 둘게요. 내일 밤엔 등대로 가 봐요. 다들 마당에 나와서 올려다보기로 했어요!',
    todo: '요리 하나를 가지고 식당 주인 모락에게 가요 (들고 있는 요리, 없으면 가방에서 가장 싼 요리를 내요. 귀속 음식은 안 써요).',
    notice: `집들이를 했어요! 밤(${TOWN5_NIGHT[0]}~0${TOWN5_NIGHT[1]}시)에 등대언덕의 너울에게 가요 (다섯 주민 모두 ♥${TOWN5_HEARTS}, 가방 한 칸 비우기).`,
  },
  {
    title: '여섯째 불빛',
    who: 'neoul',
    ok: (f) =>
      allFive(f) &&
      f.place === TOWN5_PLACE &&
      (f.hour >= TOWN5_NIGHT[0] || f.hour < TOWN5_NIGHT[1]),
    hint: (f) =>
      !allFive(f)
        ? '판은 다섯 집이 다 모였을 때 끼워요. 아직 덜 친한 분이 있나 봐요.'
        : '판은 불을 켠 뒤에 끼워야 잘 보여요. 밤에 등대에서 봐요.',
    line: '끼울게요. …딸깍. 봐요, 그을음을 닦았더니 불빛이 돌 때마다 마을 지붕 위로 표시가 지나가요. 꽃, 매듭, 해님, 김, 별. 그리고 새싹. 저 아래서 다들 손 흔드네요. 오늘 일지는 짧게 쓸게요. "여섯째 집 옴." …어서 와요.',
    todo: `밤(${TOWN5_NIGHT[0]}~0${TOWN5_NIGHT[1]}시)에 등대언덕의 너울에게 가요 (다섯 주민 모두 ♥${TOWN5_HEARTS}, 가방 한 칸 비우기).`,
    notice: '등대 불빛에 새싹 표시가 생겼어요! 이제 마을은 여섯 집이에요.',
  },
];

/** 이 장에서 가방에서 쓰는 것 (없으면 null). 7장은 요리 아무거나 하나 */
export const town5Use = (ch: number): { itemId: string } | 'dish' | null =>
  ch === 5 ? { itemId: TOWN_KEY_ITEM } : ch === 6 ? 'dish' : null;

/** 집들이에 낼 수 있는 요리: 떡국처럼 다시 얻기 어려운 귀속 음식은 아님 */
export const isPartyDish = (itemId: string) => isDish(itemId) && !itemById(itemId)?.bound;

/** 이 물건을 지금 장에서 쓰는지 */
export const town5Wants = (ch: number, itemId: string): boolean => {
  const use = town5Use(ch);
  return use === 'dish' ? isPartyDish(itemId) : use?.itemId === itemId;
};

/** 5부: 4부를 마친 다음 날부터 */
export function town5Step(
  town4: TownStoryProgress | undefined,
  p: TownStoryProgress | undefined,
  residentId: string,
  day: number,
  f: TownFacts,
): TownStep {
  if (!town4Done(town4)) return null;
  if (!p && town4!.day >= day) return null;
  return townStep(p, residentId, day, f, TOWN5_CHAPTERS);
}

export const town5Done = (p: TownStoryProgress | undefined) =>
  (p?.ch ?? 0) >= TOWN5_CHAPTERS.length;
