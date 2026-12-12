// 주민 이야기 둘째 장 「바다 건너 섬」 (docs/STORY.md 2장): 첫 장(residentTales.ts)을 마치고 꾸밈까지 받은 다음 날부터
// 조각 셋(조각마다 날씨·시각·계절·하늘·도감·가방 조건 하나, 하루에 하나) + 부탁 하나. 진행은 ResidentBond.tale2 (DB 바꿈 없음).
// 판정 사실은 마을 이야기와 같은 TownFacts (서버 stories.ts townFacts)
import { type TaleNeed, type TaleProgress, type TaleStep } from './residentTales.ts';
import type { ResidentBond, ResidentBonds } from './residents.ts';
import type { TownFacts } from './townStory.ts';

export interface Tale2Piece {
  line: string;
  /** 조건이 모자랄 때 그 주민의 귀띔 (이틀에 하루) */
  hint: string;
  /** 도감 '이야기' 탭: 이 조각을 들으려면 */
  todo: string;
  ok: (f: TownFacts) => boolean;
}

export interface ResidentTale2 {
  title: string;
  /** 도감 '이야기' 탭 한 줄 (다 마치면 보임) */
  summary: string;
  pieces: readonly [Tale2Piece, Tale2Piece, Tale2Piece];
  ask: string;
  needs: readonly TaleNeed[];
  thanks: string;
  also?: { id: string; points: number };
  /** 마치면 주는 꾸밈 (팔 수 없음, 한 번) */
  gift: string;
  giftLine: string;
}

/** 다섯 둘째 장을 모두 마치면 받는 칭호 */
export const TALE2_TITLE = '바다 건너 이웃';

const morning = (f: TownFacts) => f.hour >= 6 && f.hour < 11;
const wet = (f: TownFacts) => f.weather === 'rain' || f.weather === 'snow';
const has = (f: TownFacts, id: string) => (f.count?.(id) ?? 0) > 0;
const seen = (f: TownFacts, id: string) => !!f.found?.includes(id);

export const RESIDENT_TALES2: Readonly<Record<string, ResidentTale2>> = {
  solip: {
    title: '새 수첩의 첫 장',
    summary: '선생님 수첩을 덮고, 이제 솔잎의 수첩을 시작해요. 첫 장은 이끼, 둘째 장은 당신.',
    pieces: [
      {
        line: '선생님 답장이 왔어요. "언덕등불꽃, 이름 좋다. 이제 그 수첩은 덮고 네 수첩을 시작해라." 바람에 편지가 날아갈 뻔해서 언덕까지 뛰어갔다니까요. 그런데 언덕등불꽃 씨앗도 바람을 타고 하얗게 날고 있었어요.',
        hint: '언덕등불꽃 씨앗은 바람을 타야 날아간대요. 바람 부는 날 같이 보면 좋겠어요.',
        todo: '바람 부는 날 솔잎에게',
        ok: (f) => f.weather === 'wind',
      },
      {
        line: '아침 이슬에 씨앗 솜털이 반짝이니까 어디로 갔는지 다 보여요. 물결 씨 배 돛에도 몇 개 붙어 있었대요. 그대로 바다 건너까지 갔으면 좋겠어요. 선생님 섬에도 언덕등불꽃이 피게요.',
        hint: '씨앗은 이슬 맺힌 아침에 제일 잘 보여요. 아침에 다시 와 줄래요?',
        todo: '아침(06~11시)에 솔잎에게',
        ok: morning,
      },
      {
        line: '당신도 이끼꽃 본 적 있죠? 선생님 수첩 첫 장이 이끼였어요. "작고 느린 것부터 적어라." 그래서 제 수첩 첫 장도 이끼로 하려고요. 둘째 장은… 비밀이에요.',
        hint: '선생님 수첩 첫 장은 이끼였어요. 당신도 이끼꽃을 만나 본 적 있어요?',
        todo: '도감에 이끼꽃을 올리고 솔잎에게',
        ok: (f) => seen(f, 'moss_bloom'),
      },
    ],
    ask: '새 수첩을 직접 묶고 싶어요. 표지는 단단한 고목 한 조각, 속지는 갈대로 뜬 종이 두 장이면 돼요. 물결 씨가 돛줄 꼬고 남은 갈대가 좋았다고 하더라고요.',
    needs: [
      { itemId: 'old_wood', quantity: 1 },
      { itemId: 'reed', quantity: 2 },
    ],
    thanks:
      '다 묶었어요! 첫 장엔 이끼, 둘째 장엔 "숲을 같이 걸어 준 사람"이라고 적었어요. 누군지는 말 안 해도 알죠? 이 수첩은 제가 마지막 장까지 채울 거예요.',
    gift: 'tale2_notebook',
    giftLine: '수첩을 하나 더 묶었어요. 첫 장은 비워 뒀으니, 당신이 제일 먼저 만난 걸 적어요.',
  },
  mulgyeol: {
    title: '할머니 섬 첫 항해',
    summary: '파도소리호의 첫 항해. 할머니 섬에는 반가운 이웃들이 살고 있었어요.',
    pieces: [
      {
        line: '빗소리 들으니까 항해 날 생각나요! 가는 길 한가운데서 비가 쏟아졌는데, 할머니 매듭이 하나도 안 풀렸어요. 할머니가 부두에서 돛을 보자마자 "그 매듭, 내 거다!" 하셨대요.',
        hint: '이 얘긴 빗소리 들으면서 해야 제맛이에요. 비나 눈 오는 날 또 와요.',
        todo: '비나 눈 오는 날 물결에게',
        ok: wet,
      },
      {
        line: '돌아오는 밤엔 안개가 꼈어요. 그런데 멀리서 우리 등대 불이 딱 보이는 거예요. 너울 씨가 일지에 "파도소리호, 무사히 돌아옴"이라고 써 줬대요. 그 줄 보고 괜히 코끝이 찡했어요.',
        hint: '그 얘긴 밤바다를 보면서 해야 해요. 깜깜해지면 다시 물어봐요.',
        todo: '밤(21~06시)에 물결에게',
        ok: (f) => f.hour >= 21 || f.hour < 6,
      },
      {
        line: '도미 잡아 봤죠? 할머니 섬 앞바다엔 도미가 많아요. 할머니 옆집 할아버지가 도미 낚는 법을 알려 줬는데, 그분 예전에 등대지기였대요! 그 앞집엔 약초 수첩을 쓰는 분이 사시고요. …어디서 들어 본 얘기 같지 않아요?',
        hint: '도미 잡아 본 적 있어요? 할머니 섬 얘기엔 도미가 꼭 나오거든요.',
        todo: '도감에 도미를 올리고 물결에게',
        ok: (f) => seen(f, 'sea_bream'),
      },
    ],
    ask: '다음 항해 땐 할머니께 마을 것을 가져가고 싶어요. 할머니가 우리 마을 고구마 맛을 못 잊으신대요. 고구마 둘이랑, 창가에 꽂을 들꽃 하나만 구해 줄래요?',
    needs: [
      { itemId: 'sweet_potato', quantity: 2 },
      { itemId: 'wildflower', quantity: 1 },
    ],
    thanks:
      '할머니가 고구마를 쪄서 이웃 두 분이랑 나눠 드셨대요. 들꽃은 창가에 꽂고요. 답례로 할머니가 매듭을 하나 새로 묶어 보내셨어요. 이번 매듭은 당신 거래요!',
    gift: 'tale2_knot',
    giftLine: '할머니가 당신 몫 매듭을 하나 더 보내셨어요. 풀려도 다시 묶이는 그 매듭이에요!',
  },
  bori: {
    title: '바다 건너 빵 보따리',
    summary: '배 위에서 빵을 나눠 주던 사람을 찾았어요. 이번엔 보리가 구워서 바다 건너로 보내요.',
    pieces: [
      {
        line: '섬 아침빵이 아침마다 다 팔려요! 그런데 오늘 첫 손님이 그러더라고요. 옛날 배에서 어떤 할머니가 나눠 주던 빵이랑 똑같은 맛이라고요. 그 할머니, 누구였을까요?',
        hint: '아침에 와요! 갓 나온 빵 냄새 맡으면서 하고 싶은 얘기가 있어요.',
        todo: '아침(06~11시)에 보리에게',
        ok: morning,
      },
      {
        line: '봄여름엔 바닷길이 순해서 배가 자주 다녔대요. 물결 씨한테 물어봤더니, 할머니가 젊을 때 그 배에서 빵 보따리를 나눠 줬대요! 매듭으로 꽁꽁 묶은 보따리요. 그럼 제가 먹은 빵이…!',
        hint: '바닷길이 순한 봄이나 여름이 오면 마저 얘기할게요. 그 철 바다 냄새가 나야 생각나거든요.',
        todo: '봄이나 여름에 보리에게',
        ok: (f) => f.season === 'spring' || f.season === 'summer',
      },
      {
        line: '그 잼 냄새! 맞아요, 그 빵 속에도 잼이 살짝 들어 있었어요. 이제야 다 알았어요. 이번엔 제가 구워서 할머니께 보낼 차례예요.',
        hint: '산딸기잼 냄새를 맡으면 뭔가 생각날 것 같은데… 혹시 가지고 있어요?',
        todo: '산딸기잼을 가지고 보리에게',
        ok: (f) => has(f, 'berry_jam'),
      },
    ],
    ask: '바다를 건너도 눅눅해지지 않는 빵을 구울 거예요. 속엔 산딸기잼 하나, 겉은 옥수수 가루로 바삭하게. 옥수수 둘이면 돼요!',
    needs: [
      { itemId: 'berry_jam', quantity: 1 },
      { itemId: 'corn', quantity: 2 },
    ],
    thanks:
      '물결 씨가 파도소리호로 가져다준대요. 보따리엔 쪽지도 넣었어요. "그날 배 위의 꼬마가 이제 빵을 구워요." 할머니가 알아보실까요? 꼭 알아보실 거예요!',
    also: { id: 'mulgyeol', points: 15 },
    gift: 'tale2_bundle',
    giftLine: '할머니께 보낸 것과 똑같이 하나 더 묶었어요. 매듭은 물결 씨가 묶어 줬어요!',
  },
  morak: {
    title: '아궁이 불씨',
    summary:
      '식당 아궁이 불은 한 번도 꺼진 적이 없어요. 그 불씨가 어디서 왔는지, 이제 어디로 가는지.',
    pieces: [
      {
        line: '바람 센 날엔 아궁이 불이 제일 잘 타요. 우리 아궁이 불은 식당 연 날부터 한 번도 안 꺼졌어요. 밤엔 재 속에 묻어 두고, 아침에 후 불어서 다시 살려요.',
        hint: '바람 부는 날 아궁이 앞에서 얘기해 줄게요. 불이 신나게 타는 날이거든요.',
        todo: '바람 부는 날 모락에게',
        ok: (f) => f.weather === 'wind',
      },
      {
        line: '처음 마을에 왔을 때가 찬 바람 부는 철이었어요. 성냥이 다 젖어서 쩔쩔매는데, 너울 씨가 등불에서 불씨를 떠 줬어요. 그 불씨가 지금 이 아궁이예요. 그래서 너울 씨가 우리 식당을 두 번째 등대라고 부르나 봐요.',
        hint: '이 얘기는 찬 바람이 불어야 실감 나요. 가을이나 겨울에 다시 물어봐요.',
        todo: '가을이나 겨울에 모락에게',
        ok: (f) => f.season === 'autumn' || f.season === 'winter',
      },
      {
        line: '솔방울 있네요! 그건 불쏘시개로 최고예요. 솔잎 씨가 가르쳐 줬어요. 이번엔 제가 불씨를 나눌 차례예요. 이 마을에 새로 집을 지은 사람마다 첫 불을 붙여 주고 싶어요.',
        hint: '솔방울 있으면 보여 줄래요? 불 얘기엔 그게 꼭 있어야 하거든요.',
        todo: '솔방울을 가지고 모락에게',
        ok: (f) => has(f, 'pinecone'),
      },
    ],
    ask: '불씨를 옮길 작은 화로가 있어야 해요. 구리 주괴 하나로 화로를 만들고, 고목 한 조각이랑 솔방울 셋으로 불을 오래 품게 할 거예요.',
    needs: [
      { itemId: 'copper_bar', quantity: 1 },
      { itemId: 'old_wood', quantity: 1 },
      { itemId: 'pinecone', quantity: 3 },
    ],
    thanks:
      '첫 불씨는 당신 집 거예요. 우리 아궁이에서 떠 온 거니까 너울 씨 등불 손주쯤 되겠네요. 그리고 한 덩이는 등대에 돌려줬어요. 빌린 불은 돌려줘야죠, 하하.',
    also: { id: 'neoul', points: 15 },
    gift: 'tale2_brazier',
    giftLine:
      '화로를 하나 더 만들었어요. 불씨는 제가 넣어 뒀어요. 꺼지면 언제든 다시 떠 갈 수 있어요.',
  },
  neoul: {
    title: '불빛 답장',
    summary: '옛 등대지기에게 엽서 대신 불빛으로 답장해요. 바다 건너 섬도 다 이어져 있었어요.',
    pieces: [
      {
        line: '옛 등대지기께 엽서 답장을 쓰다가 말았어요. 더 빠른 게 있거든요. 불을 길게 한 번, 짧게 두 번. 그분한테 배운 불빛 말이에요. 오늘 밤에 처음 보내 봤어요.',
        hint: '이건 불이 켜진 밤에 얘기해야 해요. 밤에 등대로 와요.',
        todo: '밤(20~06시)에 등대언덕의 너울에게',
        ok: (f) => f.hour >= 20 || f.hour < 6,
      },
      {
        line: '맑은 날엔 바다 건너 섬이 점 하나로 보여요. 저기요. 어젯밤 불빛으로 "잘 지내요"를 보냈더니, 새벽에 거기서도 작게 반짝였어요. 그분도 아직 불빛 말을 기억하시나 봐요.',
        hint: '오늘은 바다가 흐려서 섬이 안 보여요. 맑은 날 같이 내다봐요.',
        todo: '맑은 날 너울에게',
        ok: (f) => f.weather === 'sunny',
      },
      {
        line: '오늘 무지개가 등대랑 그 섬 사이에 걸렸죠? 다리 같았어요. 물결 씨가 그러는데, 그 섬에 할머니랑 솔잎 씨 선생님이랑 그분이 나란히 이웃이래요. 보리 씨 빵 보따리도, 모락 씨 불씨 얘기도 다 그 바다를 건너갔고요. 바다 건너도 다 이어져 있었어요.',
        hint: '비 갠 날 무지개가 뜨면 보여 줄 게 있어요.',
        todo: '무지개 뜬 날 너울에게',
        ok: (f) => f.sky === 'rainbow',
      },
    ],
    ask: '불빛 말을 더 또렷하게 보내고 싶어요. 등 앞에 여닫는 덧문을 달면 길고 짧은 게 분명해지거든요. 철 주괴 하나랑 나무 다섯이면 돼요.',
    needs: [
      { itemId: 'iron_bar', quantity: 1 },
      { itemId: 'wood', quantity: 5 },
    ],
    thanks:
      '덧문 달았어요. 첫 답장은 같이 보내요. 길게, 짧게, 길게… "다섯 집과 한 사람, 모두 잘 있음." …봐요, 섬에서 세 번 반짝였어요. 다 받았다는 뜻이에요.',
    gift: 'tale2_signal',
    giftLine: '당신 창가에도 불빛 편지 등을 하나 두세요. 깜빡이면 등대에서 다 보여요.',
  },
};

/** 둘째 장 판정 (첫 장 taleStep과 같은 모양 + 귀띔) */
export type Tale2Step = TaleStep | { kind: 'hint'; line: string };

/**
 * 이 주민에게 말을 걸 때 둘째 장이 나아가면 그 걸음, 아니면 null.
 * 첫 장을 마치고 꾸밈까지 받은 다음 날부터, 조각은 하루에 하나 (조건이 모자라면 이틀에 하루 귀띔)
 */
export function tale2Step(
  residentId: string,
  bond: ResidentBond | undefined,
  day: number,
  f: TownFacts,
  have: (needs: readonly TaleNeed[]) => boolean,
): Tale2Step {
  const tale = RESIDENT_TALES2[residentId];
  const first = bond?.tale;
  if (!tale || !bond || first?.f !== 2 || !first.g) return null;
  const p = bond.tale2;
  if (!p && first.day >= day) return null;
  if (p?.f === 2) return p.g ? null : { kind: 'gift', line: tale.giftLine };
  if (p?.f === 1)
    return p.n >= tale.pieces.length && have(tale.needs)
      ? { kind: 'deliver', line: tale.thanks }
      : null;
  if (p && p.day >= day) return null;
  const n = p?.n ?? 0;
  if (n < tale.pieces.length) {
    const piece = tale.pieces[n]!;
    if (piece.ok(f)) return { kind: 'piece', index: n, line: piece.line };
    return (day + n) % 2 === 0 ? { kind: 'hint', line: piece.hint } : null;
  }
  return { kind: 'ask', line: tale.ask };
}

export const allTales2Done = (bonds: ResidentBonds | undefined): boolean =>
  Object.keys(RESIDENT_TALES2).every((id) => bonds?.[id]?.tale2?.f === 2);

/** DB 값 → 진행 (조각 셋) */
export function cleanTale2(raw: unknown): TaleProgress | undefined {
  const r = raw as Partial<TaleProgress> | null;
  if (!r || typeof r !== 'object' || !Number.isInteger(r.n) || !Number.isInteger(r.day))
    return undefined;
  const n = Math.max(0, Math.min(3, r.n as number));
  const f = n === 3 && (r.f === 1 || r.f === 2) ? r.f : undefined;
  const g = f === 2 && r.g === 1 ? 1 : undefined;
  return { n, ...(f ? { f } : {}), ...(g ? { g } : {}), day: r.day as number };
}
