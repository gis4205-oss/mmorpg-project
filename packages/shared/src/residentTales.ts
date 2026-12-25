// 주민 이야기 (docs/STORY.md 2장, GAME_DATA.md 19장): 하트 2~5에서 이야기 조각 하나씩, 다 들으면 작은 부탁.
// 조각은 같은 하트의 고르기 대화가 끝난 뒤(talkResident가 pendingChat 다음에 부름), 하루에 하나.
import { residentHearts, type ResidentBond, type ResidentBonds } from './residents.ts';

export interface TaleNeed {
  itemId: string;
  quantity: number;
}

export interface ResidentTale {
  title: string;
  /** 도감 '이야기' 탭 한 줄 (다 마치면 보임) */
  summary: string;
  /** 하트 2·3·4·5에서 하나씩 */
  pieces: readonly [string, string, string, string];
  /** 조각을 다 들은 다음 날 부탁 */
  ask: string;
  needs: readonly TaleNeed[];
  /** 부탁한 것을 건넸을 때 */
  thanks: string;
  /** 함께 친밀도를 받는 다른 주민 */
  also?: { id: string; points: number };
  /** 마치면 주는 꾸밈 (팔 수 없음, 한 번) */
  gift: string;
  /** 이미 마친 사람에게 꾸밈을 늦게 줄 때 한마디 */
  giftLine: string;
}

/** 부탁을 마치면 친밀도 + */
export const TALE_POINTS = 30;
/** 첫 조각이 나오는 하트 (조각 i는 하트 TALE_FIRST_HEART + i) */
export const TALE_FIRST_HEART = 2;
/** 다섯 이야기를 모두 마치면 받는 칭호 */
export const TALE_TITLE = '마을 이야기 지기';

export const RESIDENT_TALES: Readonly<Record<string, ResidentTale>> = {
  solip: {
    title: '선생님의 빈 장',
    summary: '바다 건너 섬으로 간 선생님의 수첩, 그 마지막 장에 "언덕등불꽃"이 눌려 있어요.',
    pieces: [
      '이 수첩, 사실 제 것이 아니에요. 저한테 숲을 가르쳐 준 선생님 거예요.',
      '선생님은 바다 건너 섬으로 이사 가셨어요. 지금도 철마다 편지를 주고받는데, 글씨가 여전히 꼬불꼬불해요.',
      '수첩 마지막 장이 비어 있어요. "제일 먼저 피는 꽃은 네가 이름 붙여라." 해마다 찾으러 가는데 늘 한발 늦어요.',
      '너울 씨가 그러는데, 등대언덕에 처음 보는 꽃이 폈대요. 숲이 아니라 언덕이었나 봐요…',
    ],
    ask: '들꽃 하나만 가져다줄래요? 언덕에서 핀 거라면 더 좋고요. 마지막 장에 꼭 눌러 두고 싶어요.',
    needs: [{ itemId: 'wildflower', quantity: 1 }],
    thanks:
      '바닷바람 맞고 숲보다 먼저 피었네요. 이름은 "언덕등불꽃"으로 할래요. 선생님한테 제일 먼저 알려야겠어요.',
    gift: 'tale_pressed',
    giftLine: '언덕등불꽃을 하나 더 눌러 액자에 넣었어요. 이건 당신 몫이에요.',
  },
  mulgyeol: {
    title: '새 배의 돛줄',
    summary: '밤마다 몰래 지은 새 배 "파도소리호"가 물에 떴어요. 첫 항해는 할머니께로.',
    pieces: [
      '할머니가 매듭을 하나 가르쳐 줬어요. 풀려도 다시 묶이는 매듭이래요. 아직 반밖에 못 배웠어요!',
      '밤마다 대패질 소리 들려요? 그거 저예요. 새 배 뼈대를 깎는 중이에요. 쉿!',
      '배를 잃었다니까 할머니가 "바다는 기다려 준다" 하셨어요. 다 만들면 제가 노 저어서 가려고요.',
      '배는 거의 다 됐어요. 그런데 돛줄이 없어요. 이걸 어쩐다…',
    ],
    ask: '갈대 세 줄기만 구해 줄래요? 갈대로 꼰 줄은 물에 강하거든요. 할머니 매듭으로 묶을 거예요!',
    needs: [{ itemId: 'reed', quantity: 3 }],
    thanks:
      '물에 떴어요! 배 이름은 "파도소리호"예요. 다시 묶이는 매듭도 이제 다 배웠어요. 첫 항해는 할머니께로!',
    gift: 'tale_boat',
    giftLine: '파도소리호를 작게 깎아 봤어요! 당신 집에도 한 척 띄워 둬요.',
  },
  bori: {
    title: '배 위의 빵',
    summary: '어릴 때 배 위에서 먹은 빵을 다시 만들었어요. 딸기와 해초가 들어간 "섬 아침빵".',
    pieces: [
      '제가 처음 먹어 본 맛있는 빵은 배 위에서였어요. 바닷바람이 부는데도 바삭했어요!',
      '그 빵을 따라 해 본 게 벌써 백 번이 넘어요. 망친 건 다 제 배 속에… 하하.',
      '너울 씨가 그 빵을 기억하더라고요! 위에 뭔가 반짝이는 게 뿌려져 있었대요. 소금일까요, 설탕일까요?',
      '모락 씨가 바다 짠맛은 해초에서 온대요. 딸기랑 해초… 이상한 짝꿍인데 왠지 맞을 것 같아요!',
    ],
    ask: '딸기 하나랑 해초 하나만 가져다줄래요? 이번엔 꼭 그 맛을 낼 거예요.',
    needs: [
      { itemId: 'strawberry', quantity: 1 },
      { itemId: 'seaweed', quantity: 1 },
    ],
    thanks:
      '이 맛이에요! 짭짤하고 달콤하고, 바다 냄새가 살짝. 오늘부터 이게 "섬 아침빵"이에요. 첫 개는 당신 거예요!',
    gift: 'tale_bread',
    giftLine: '섬 아침빵을 바구니째 담았어요. 집에 두면 아침마다 바다 냄새가 날 거예요!',
  },
  morak: {
    title: '창가 등',
    summary: '폭풍 치던 밤의 짠 국을 다시 끓였어요. 식당 창가 등은 앞으로도 제일 늦게 꺼져요.',
    pieces: [
      '식당 창가 등은 제일 마지막에 꺼요. 버릇이에요. 이유는… 나중에요.',
      '처음엔 냄비를 세 개나 태웠어요. 하나는 아직 부엌에 걸어 둬요. 그날 국을 끓인 냄비예요.',
      '바람 센 밤에 흠뻑 젖은 손님이 창가 불빛을 보고 들어왔어요. 너무 짠 국이었는데 다 비웠죠. 그게 물결 씨예요.',
      '그날 국을 이번엔 제대로 끓여서 물결 씨한테 주고 싶어요.',
    ],
    ask: '조개 둘이랑 미나리 하나만 구해 줄래요? 조개로 국물 내고 미나리로 향을 올릴 거예요.',
    needs: [
      { itemId: 'clam', quantity: 2 },
      { itemId: 'water_parsley', quantity: 1 },
    ],
    thanks:
      '물결 씨가 오늘 국이 백 배 맛있는데, 그날 국이 더 고마웠대요. 하하. 창가 등은 앞으로도 제일 늦게 끌 거예요.',
    also: { id: 'mulgyeol', points: 15 },
    gift: 'tale_lamp',
    giftLine: '식당 창가 등이랑 똑같은 걸 하나 더 만들었어요. 당신 창가에도 늦게까지 켜 둬요.',
  },
  neoul: {
    title: '등대 일지 첫 장',
    summary: '안개 낀 밤 불빛으로 섬에 데려다준 분의 일지를, 이제 둘이 이어 써요.',
    pieces: [
      '이 책, 물때표가 아니라 등대 일지예요. 첫 장 글씨는 제 것이 아니고요.',
      '제가 왜 등대를 지키는지 말해 줄게요. 어릴 때 안개 속에서 이 불빛을 따라 섬에 왔어요. 그날 불을 켠 분이 일지 첫 장 주인이에요.',
      '그분이 올해도 엽서를 보냈어요. "불은 혼자 켜도, 밤은 같이 지키는 거다." 요즘 그 말 뜻을 알 것 같아요.',
      '일지 맨 뒷장에 "이어 쓸 사람이 생기면 같이 첫 줄을 쓸 것"이라고 적혀 있어요.',
    ],
    ask: '렌즈를 닦을 수정 하나만 가져다줄래요? 반짝이는 렌즈 아래서 같이 첫 줄을 쓰고 싶어요.',
    needs: [{ itemId: 'crystal', quantity: 1 }],
    thanks: '불 켜졌어요. 오늘 일지 첫 줄은 당신이 써요. "오늘 바다, 조용함. 둘이 지킴." …좋네요.',
    gift: 'tale_lighthouse',
    giftLine: '등대를 손바닥만 하게 만들어 봤어요. 일지를 같이 쓰는 사람한테 주는 거예요.',
  },
};

/** 주민 이야기 진행 (ResidentBond.tale): 들은 조각 수(0~4), 부탁을 들었는지·마쳤는지, 마지막으로 나아간 날 */
// (Prisma JSON에 넣으려면 interface가 아닌 type)
export type TaleProgress = {
  /** 들은 조각 수 0~4 */
  n: number;
  /** 1 = 부탁을 들음, 2 = 마침 */
  f?: 1 | 2;
  /** 마치고 꾸밈(gift)을 받음 */
  g?: 1;
  /** 마지막으로 나아간 날 (requestDay) */
  day: number;
};

export type TaleStep =
  | { kind: 'piece'; index: number; line: string }
  | { kind: 'ask'; line: string }
  | { kind: 'deliver'; line: string }
  /** 마쳤는데 꾸밈을 아직 못 받음 (꾸밈이 생기기 전에 마친 사람 — 가방이 차면 다음에) */
  | { kind: 'gift'; line: string }
  | null;

/**
 * 말을 걸 때 이야기가 나아가는지. 조각·부탁은 하루에 하나(전날 이후), 조각 i는 하트 2+i와 그 하트의 고르기 대화를 마친 뒤.
 * 건네기는 부탁을 들은 뒤 언제든 (have: 가방에 그 물건이 모두 있는지 — 서버가 셈)
 */
export function taleStep(
  residentId: string,
  bond: ResidentBond | undefined,
  day: number,
  have: (needs: readonly TaleNeed[]) => boolean,
): TaleStep {
  const tale = RESIDENT_TALES[residentId];
  if (!tale || !bond) return null;
  const p = bond.tale;
  if (p?.f === 2) return p.g ? null : { kind: 'gift', line: tale.giftLine };
  if (p?.f === 1)
    return p.n >= tale.pieces.length && have(tale.needs)
      ? { kind: 'deliver', line: tale.thanks }
      : null;
  if (p && p.day >= day) return null;
  const n = p?.n ?? 0;
  const hearts = residentHearts(bond.points);
  if (n < tale.pieces.length) {
    const heart = TALE_FIRST_HEART + n;
    if (hearts < heart || !(bond.chats ?? []).includes(heart)) return null;
    return { kind: 'piece', index: n, line: tale.pieces[n]! };
  }
  return { kind: 'ask', line: tale.ask };
}

/** 부탁한 것 글 ("갈대 ×3") — 이름은 부르는 쪽이 줌 */
export const taleNeedsText = (needs: readonly TaleNeed[], name: (id: string) => string) =>
  needs.map((n) => `${name(n.itemId)} ×${n.quantity}`).join(', ');

export const allTalesDone = (bonds: ResidentBonds | undefined): boolean =>
  Object.keys(RESIDENT_TALES).every((id) => bonds?.[id]?.tale?.f === 2);

/** DB 값 → 진행 (모양이 틀리면 버림) */
export function cleanTale(raw: unknown): TaleProgress | undefined {
  const r = raw as Partial<TaleProgress> | null;
  if (!r || typeof r !== 'object' || !Number.isInteger(r.n) || !Number.isInteger(r.day))
    return undefined;
  const n = Math.max(0, Math.min(4, r.n as number));
  // 부탁·마침은 조각 넷을 다 들은 뒤에만 (어긋난 값으로 부탁한 것을 빼 가지 않게)
  const f = n === 4 && (r.f === 1 || r.f === 2) ? r.f : undefined;
  const g = f === 2 && r.g === 1 ? 1 : undefined;
  return { n, ...(f ? { f } : {}), ...(g ? { g } : {}), day: r.day as number };
}
