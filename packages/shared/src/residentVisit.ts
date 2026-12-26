// 단짝 이웃 둘째 단계 (docs/GAME_DATA.md 19장, 게임 저장소 docs/BESTIE_DESIGN.md): 단짝이 내 섬에 놀러 오기와 기념일 편지.
// 놀러 오기: 게임 엿새에 한 번, 낮에 주인이 섬에 있을 때만. 놓쳐도 알리지 않음. 골드·친밀도 보상 없음 (말뿐).
// 단짝의 말은 섬 주인에게만, 손님에게는 인사만. 진행은 ResidentBond.pal (visit·year) — DB 칸 바꿈 없음.
import { DAYS_PER_YEAR } from './gameClock.ts';
import { isFruitTree, type DecorKind } from './decor.ts';
import { josa } from './josa.ts';
import { RESIDENT_PALS, isPal, palPickName, type PalProgress } from './residentPal.ts';
import type { ResidentBond, ResidentBonds } from './residents.ts';
import type { Weather } from './weather.ts';

/** 단짝이 놀러 오는 사이 (게임 날 — 단짝이 몇 명이든 한 번에 한 사람) */
export const PAL_VISIT_DAYS = 6;
/** 놀러 오는 시각 (게임 시, from 이상 to 미만) */
export const PAL_VISIT_HOURS = { from: 9, to: 16 } as const;
/** 섬에 머무는 시간 (넘으면 둘러보던 것을 마치고 인사) */
export const PAL_VISIT_MS = 4 * 60_000;
/** 한 번에 둘러보는 곳 */
export const PAL_VISIT_STOPS = 3;

/** 둘러보고 한마디 하는 것 */
export type VisitThing =
  /** 그 주민이 준 꾸미기 */
  | 'mine'
  | 'coop'
  | 'barn'
  | 'greenhouse'
  | 'pet'
  | 'crop'
  | 'tree'
  | 'flower'
  /** 건조대 */
  | 'works'
  | 'hive'
  | 'light'
  | 'rest'
  /** 둘러볼 것이 적을 때: 섬 그 자체 */
  | 'sea';

/** 그 주민이 준 꾸미기 (이야기 첫 장·둘째 장, 단짝의 물건) */
export const PAL_KEEPSAKES: Readonly<Record<string, readonly DecorKind[]>> = {
  solip: ['tale_pressed', 'tale2_notebook', 'pal_page'],
  mulgyeol: ['tale_boat', 'tale2_knot', 'pal_plate'],
  bori: ['tale_bread', 'tale2_bundle', 'pal_mold'],
  morak: ['tale_lamp', 'tale2_brazier', 'pal_bowl'],
  neoul: ['tale_lighthouse', 'tale2_signal', 'pal_switch'],
};

const THINGS: Partial<Record<DecorKind, VisitThing>> = {
  coop: 'coop',
  barn: 'barn',
  greenhouse: 'greenhouse',
  flower_pot: 'flower',
  flower_bed: 'flower',
  flower_arch: 'flower',
  sunflower_pot: 'flower',
  drying_rack: 'works',
  beehive: 'hive',
  lantern: 'light',
  stone_lantern: 'light',
  season_lantern: 'light',
  sprout_lamp: 'light',
  moon_lamp: 'light',
  bench: 'rest',
  tea_table: 'rest',
  picnic_basket: 'rest',
};

/** 이 꾸미기를 그 주민이 무엇으로 볼지 (둘러볼 것이 아니면 null) */
export function visitThing(residentId: string, kind: DecorKind): VisitThing | null {
  if (PAL_KEEPSAKES[residentId]?.includes(kind)) return 'mine';
  if (isFruitTree(kind)) return 'tree';
  return THINGS[kind] ?? null;
}

export interface VisitLines {
  /** 섬에 와서 첫마디 */
  hello: string;
  about: Readonly<Record<VisitThing, string>>;
  /** 둘러보는 사이 주인이 말을 걸면 (번갈아) */
  chat: readonly [string, string];
  /** 돌아가며 */
  bye: string;
  /** 손님에게 */
  guest: string;
}

/** {pet} 은 반려동물 이름 */
export const VISIT_LINES: Readonly<Record<string, VisitLines>> = {
  solip: {
    hello:
      '저 왔어요. 약초 보러 나왔다가 배가 이쪽으로 간다길래요. …사실은 처음부터 여기 오려고 했어요.',
    about: {
      mine: '이걸 여기 뒀네요. 볕이 비스듬히 드는 자리라 색이 덜 바래요. 알고 둔 거죠?',
      coop: '닭은 풀을 잘 알아요. 안 먹는 풀이 있으면 저도 한 번 더 봐요.',
      barn: '여기 애들이 뜯은 자리는 풀이 고르게 자라요. 저 혼자 낫으로 하면 꼭 비뚤어지는데.',
      greenhouse:
        '유리 하나 사이인데 바람 소리가 뚝 끊기네요. 잎 냄새만 가득해요. 조금만 더 맡고 갈게요.',
      pet: '{pet}, 저 기억해요? 손 냄새부터 맡게 해 주는 게 예의랬어요. 선생님이요.',
      crop: '줄 맞춰 심었는데 저 아이 혼자 옆을 보고 있네요. 저런 애가 꼭 튼튼해요.',
      tree: '나무껍질에 손을 대 보면 물 오르는 게 느껴질 때가 있어요. 오늘은… 네, 잘 자라고 있대요.',
      flower: '벌이 세 번 들렀어요. 제가 보는 동안에만요. 이 꽃자리는 소문이 났나 봐요.',
      works: '말리는 건 서두르면 안 돼요. 바람 한 번, 볕 한 번. 저도 약초 말릴 땐 그것만 해요.',
      hive: '이 집 벌은 토끼풀 쪽으로 다니네요. 따라가 보면 좋은 풀밭이 나와요. 벌이 저보다 길을 잘 알아요.',
      light: '밤에 여기 불이 켜지면 나방이 오겠네요. 수첩 들고 한 번 더 와도 돼요?',
      rest: '앉아도 돼요? …다리 아픈 건 아니고, 앉으면 보이는 풀이 따로 있거든요.',
      sea: '이 섬은 아직 이름 모를 풀이 많아요. 뽑지 말고 조금 둬 봐요. 꽃이 필지도 몰라요.',
    },
    chat: [
      '저는 신경 쓰지 말고 하던 일 해요. 옆에서 구경하는 게 좋아서 온 거예요.',
      '발밑 조심해요. 거기 새싹 있어요. …아, 이미 피했네요. 역시.',
    ],
    bye: '이만 가 볼게요. 오늘 본 것 중에 하나는 수첩에 적을 거예요. 뭔지는 다음에 맞혀 봐요.',
    guest:
      '안녕하세요. 저도 놀러 온 사람이에요. 이 섬 풀은 밟아도 금방 일어나요. 그래도 살살 걸어요.',
  },
  mulgyeol: {
    hello: '저 왔어요! 물때가 딱 좋길래 노 저을 것도 없이 밀려 왔어요. 구경해도 되죠?',
    about: {
      mine: '어, 이거! 진짜 밖에 내놨네요! 지나가는 배에서도 보이겠어요. 다음엔 손 흔들면서 지나갈게요!',
      coop: '닭들이 저만 보면 우르르 와요. 저한테서 새우 냄새가 나나 봐요!',
      barn: '이 애들 눈은 꼭 잔잔한 바다 같아요. 한참 보고 있으면 저도 같이 느려져요.',
      greenhouse:
        '우와, 안이 이렇게 따뜻해요? 배에도 이런 유리방 하나 있으면 좋겠어요. 겨울 바다에서 귤 까먹게요!',
      pet: '{pet}! 이리 와 봐요! …어, 제 밧줄은 장난감 아니에요! 하하, 그래도 매듭은 못 풀걸요?',
      crop: '바다는 매일 같은 데 던져도 다른 게 나오는데, 밭은 심은 게 나오잖아요. 그거 신기하지 않아요?',
      tree: '이 나무 가지, 노 깎기 딱 좋게 뻗었는데요? 농담이에요, 농담! 그 눈으로 보지 마요!',
      flower: '한 송이만 모자에 꽂아도 돼요? …아니다, 여기 있는 게 더 예쁘네요. 보고만 갈게요!',
      works: '이거 바닷바람 맞으면 더 잘 말라요. 오늘 바람은 제가 데려온 거예요. 진짜예요!',
      hive: '벌도 바다 건너온 바람은 싫어한대요. 그래서 저 지금 바람 막고 서 있는 거예요. 고맙죠?',
      light: '밤에 배에서 보면 이 불이 딱 새끼손톱만 해요. 저 그거 보고 방향 잡은 적 있어요.',
      rest: '배에서는 앉아도 쉬는 게 아니거든요. 여기는 진짜 쉬는 자리네요. 조금만 더 앉아 있을래요!',
      sea: '이 섬, 배에서 보면 엎드린 거북이 같아요. 우리 지금 거북이 등에 서 있는 거예요!',
    },
    chat: [
      '뭐 도와줄 거 없어요? 그물 깁는 거랑 매듭 묶는 거는 자신 있어요!',
      '배는 저기 묶어 놨어요. 두 번 묶었어요. 할머니가 꼭 두 번 묶으랬거든요.',
    ],
    bye: '물이 돌기 전에 가야겠어요! 다음엔 우리 마을 앞바다 얘기 잔뜩 모아서 올게요!',
    guest: '안녕하세요! 저도 손님이에요. 여기 섬 주인 배 잘 타요. 제가 태워 봐서 알아요!',
  },
  bori: {
    hello:
      '짠! 저 왔어요! 빵은… 오다가 먹었어요. 진짜 가져오려고 했는데, 바닷바람이 배고프게 하더라고요.',
    about: {
      mine: '어머, 이거 아직 갖고 있네요! 먼지도 하나 없고요. 잠깐만요, 저 지금 조금 감동했어요.',
      coop: '이 애들 알로 카스텔라 구우면 진짜… 아니에요, 구경만 하러 왔어요. 구경만!',
      barn: '여기 애들 옆에 서면 따끈한 게 꼭 화덕 앞 같아요. 겨울 새벽엔 여기서 반죽할까 봐요!',
      greenhouse: '겨울에도 딸기 같은 게 열린다고요? 저 여기 옆에다 화덕 하나 놓고 살면 안 돼요?',
      pet: '{pet}, 제 앞치마에 묻은 거 빵가루예요. …어머, 다 알고 온 거구나. 똑똑하네!',
      crop: '여기서 자란 게 제 빵 속으로 들어가는 거죠? 얘들아, 우리 곧 또 보자!',
      tree: '열매가 떨어질 때 밑에 반죽을 대고 있으면 바로 파이가 되지 않을까요? 안 돼요? 아깝다.',
      flower:
        '설탕에 절인 꽃잎을 빵 위에 하나씩 올리면… 아, 표정 보니까 안 되겠네요. 하하, 안 딸게요!',
      works:
        '말린 과일은 반죽에 넣으면 다시 통통해져요. 여기 서 있으니까 새 빵이 다섯 개는 떠올라요!',
      hive: '꿀은 빵보다 오래간대요. 빵집 하는 사람한테는 좀 부러운 얘기예요. 벌들아, 비결이 뭐야?',
      light: '이 등, 켜지면 갓 구운 빵 색일 것 같아요. 저녁에 옆에 빵을 한번 대 봐요. 똑같을걸요?',
      rest: '여기서 새참 먹으면 딱이겠다! 다음엔 두 개 먹고 세 개 가져올게요. 약속!',
      sea: '와, 넓다! 여기가 다 밀밭이면 빵이 몇 개예요? 세다가 밤새우겠어요. 하하!',
    },
    chat: [
      '가게는 잠깐 닫고 왔어요. 문에 "빵보다 중요한 일"이라고 써 붙였거든요!',
      '저 지금 앞치마에 밀가루 묻었어요? …묻었구나. 이거 원래 무늬라고 해 줘요.',
    ],
    bye: '앗, 반죽! 지금쯤 다 부풀어서 그릇 밖으로 나왔겠어요! 저 뛰어갈게요. 오늘 진짜 재밌었어요!',
    guest: '안녕하세요! 저는 빵집 하는 보리예요. 이 섬 사람이랑 빵을 같이 구운 사이예요!',
  },
  morak: {
    hello: '장 보러 나온 김에 들렀어요. 장바구니요? 비었어요. 핑계니까요.',
    about: {
      mine: '이거, 자리 잘 잡아 줬네요. 부엌에 있을 때보다 좋아 보여요. 바깥바람이 맞나 봐요.',
      coop: '닭한테 말 걸어 주면서 키웠죠? 알이 다르다니까요. 껍데기 두드려 보면 소리부터 달라요.',
      barn: '이 애들은 서두르는 법이 없네요. 저도 바쁜 날엔 여기 와서 좀 배워야겠어요.',
      greenhouse:
        '철 아닌 걸 키울 수 있으면 메뉴판이 바빠지는데… 저는 그래도 기다리는 쪽이에요. 구경은 재밌지만요.',
      pet: '{pet}, 코가 좋네요. 제 주머니에 멸치 있는 걸 알아냈어요. 하나만 줘도 되죠?',
      crop: '이건 제일 잘 익은 날 말고, 그 하루 전에 따요. …미안해요, 밭만 보면 상이 먼저 차려져요.',
      tree: '열매는 꼭지가 먼저 놓을 때 따요. 불에서 냄비 내리는 때랑 똑같아요.',
      flower:
        '식탁에 꽃 한 송이 올리면 같은 국도 더 맛있대요. 저는 안 믿었는데, 어제 해 보니까 진짜예요.',
      works: '말린 건 물에 불릴 때 다시 살아나요. 그때 나는 냄새를 저는 제일 좋아해요.',
      hive: '꿀은 불에서 내린 다음에 넣어요. 끓이면 향이 먼저 도망가거든요. 벌이 알면 서운해해요.',
      light: '우리 식당 창가 등이랑 닮았네요. 늦게까지 켜 두는 등은 다 비슷하게 생겼나 봐요.',
      rest: '우리 앉아요. 서서 먹는 밥이랑 서서 쉬는 건 안 친 걸로 해요.',
      sea: '바람에 소금기가 적당하네요. 여기서 끓이면 간을 덜 해도 되겠어요.',
    },
    chat: [
      '일하는 거 보니까 배고플 때 됐네요. 끝나면 뭐라도 꼭 먹어요.',
      '냄비는 솔잎 씨한테 맡겼어요. 젓지 말고 보기만 하라고 했는데, 젓고 있겠죠.',
    ],
    bye: '국 올려 둘 시간이네요. 오늘 본 걸로 내일 메뉴 하나 정했어요. 와서 확인해요.',
    guest: '안녕하세요. 식당 하는 모락이에요. 여기 구경 다 하면 배고플 테니 마을로 들러요.',
  },
  neoul: {
    hello: '왔어요. 밤마다 위에서 보던 섬이라, 길은 다 알아요. 낮에 보니까 색이 있네요.',
    about: {
      mine: '…여기 뒀네요. 등대에 있을 때보다 덜 외로워 보여요.',
      coop: '닭은 해 지면 자고, 저는 해 지면 일해요. 서로 인사할 일이 없었네요. 반가워요.',
      barn: '큰 동물은 발소리가 등대 계단 소리랑 비슷해요. 천천히, 하나씩.',
      greenhouse: '유리를 잘 닦았네요. 저는 유리만 보면 그것부터 봐요. 소금기 하나 없어요.',
      pet: '{pet}. 가만히 옆에 앉아 주네요. 저랑 잘 맞을 것 같아요. 둘 다 말이 없어서.',
      crop: '위에서 보면 이 밭만 반듯해요. 배들이 섬 찾을 때 이 밭 보고 찾으면 되겠어요.',
      tree: '나무는 늘 같은 자리에 있어서 좋아요. 배들한테는 그런 게 하나는 있어야 하거든요.',
      flower: '밤엔 다 같은 색으로 보였는데. …이런 색이었군요. 오늘 밤엔 색을 알고 볼게요.',
      works: '기다리는 일이네요. 저도 그게 일이에요. 우리, 잘하는 게 비슷하네요.',
      hive: '벌집에서 나는 소리, 등대 유리 돌아가는 소리랑 비슷해요. 듣고 있으면 졸려요. 좋은 뜻이에요.',
      light: '밤에 불빛을 세다 보면 이 등도 나와요. 아, 아직 안 자는구나. 그러고 다음 걸 세요.',
      rest: '낮은 데 앉으니까 하늘이 머네요. 저는 늘 하늘 쪽에 앉아 있어서.',
      sea: '밤에 제 불빛이 이 섬까지 와요. 한 바퀴에 한 번씩. 보일 때 손 흔들어도 돼요. 저도 볼게요.',
    },
    chat: [
      '낮잠 잘 시간이긴 한데, 괜찮아요. 오늘은 이쪽이 더 좋아서요.',
      '……. 아, 아무 말 안 해도 돼요. 저는 이런 게 편해요.',
    ],
    bye: '유리 닦아 두러 갈게요. 오늘 밤엔 이쪽을 조금 더 오래 비출게요.',
    guest: '안녕하세요. 등대지기 너울이에요. 밤에 오시면 바닷길은 밝혀 둘게요.',
  },
};

/** 오늘 놀러 올 단짝 (가장 오래 안 온 사람, 같으면 먼저 단짝이 된 사람). 없으면 null */
export function visitorDue(
  bonds: ResidentBonds | undefined,
  day: number,
  hour: number,
  weather: Weather,
): string | null {
  if (hour < PAL_VISIT_HOURS.from || hour >= PAL_VISIT_HOURS.to) return null;
  if (weather === 'rain' || weather === 'snow') return null;
  const pals = Object.keys(VISIT_LINES)
    .filter((id) => isPal(bonds?.[id]))
    .map((id) => ({ id, pal: bonds![id]!.pal! }))
    // 단짝이 된 바로 그날은 아님
    .filter((p) => p.pal.day < day);
  // 누가 왔든 마지막 방문에서 엿새
  const last = Math.max(-Infinity, ...pals.map((p) => p.pal.visit ?? -Infinity));
  if (!pals.length || day - last < PAL_VISIT_DAYS) return null;
  const at = (p: PalProgress) => p.visit ?? p.day - DAYS_PER_YEAR;
  return pals.sort((a, b) => at(a.pal) - at(b.pal))[0]!.id;
}

/** 이 섬에서 둘러볼 곳을 고름: 자기가 준 것이 있으면 먼저, 나머지는 섞어서, 모자라면 섬 그 자체 */
export function pickVisitThings(have: Iterable<VisitThing>, rand: () => number): VisitThing[] {
  const all = [...new Set(have)].filter((t) => t !== 'sea');
  const rest = all
    .filter((t) => t !== 'mine')
    .map((t) => ({ t, r: rand() }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.t);
  const out: VisitThing[] = all.includes('mine') ? ['mine', ...rest] : rest;
  if (out.length < 2) out.push('sea');
  return out.slice(0, PAL_VISIT_STOPS);
}

/** 그것을 보고 하는 말 */
export const visitLine = (residentId: string, thing: VisitThing, petName = ''): string =>
  (VISIT_LINES[residentId]?.about[thing] ?? '').replace('{pet}', petName);

// ── 기념일 편지: 단짝이 된 날에서 게임 한 해(112일)마다 한 통 ──

const pickWord = (residentId: string, pal: PalProgress) => palPickName(residentId, pal.pick);
const said = (residentId: string, pal: PalProgress) =>
  RESIDENT_PALS[residentId]!.scene.options[pal.c ?? 0]!.text;

/** 첫 해 편지와 그 뒤의 편지 */
const YEAR_LETTERS: Readonly<
  Record<string, { first: (pal: PalProgress) => string; later: (years: number) => string }>
> = {
  solip: {
    first: (p) =>
      `비밀 자리에 같이 간 지 한 해가 됐어요. 오늘 아침에 혼자 가 봤는데, 우리가 앉았던 이끼가 다시 폭신해졌더라고요. 수첩은 그 장이 저절로 펼쳐져요. ${pickWord('solip', p)} 그림 있는 데요. 제가 베껴 그린 줄기는 아직도 당신 것만 못해요. 올해도 모르는 풀 보면 제일 먼저 보여 줄게요.`,
    later: (y) =>
      `벌써 ${y}년째네요. 수첩을 새로 샀는데, 첫 장은 비워 뒀어요. 줄기 그릴 사람이 정해져 있어서요. 급하지 않아요. 풀도 저도 천천히 자라요.`,
  },
  mulgyeol: {
    first: (p) =>
      `오늘이 무슨 날인지 알아요? 우리가 섬 한 바퀴 돈 날이에요! 이름판 ${pickWord('mulgyeol', p)} 글씨가 조금 벗겨져서 어제 덧칠했어요. 칠은 손가락 안 찔려서 좋아요! 뱃머리 방석도 털어 놨어요. 바람 좋은 날 부두에서 큰 소리로 불러요. 금방 나갈게요!`,
    later: (y) =>
      `${y}년이에요, ${y}년! 할머니가 그러시는데, 배는 해마다 틈을 메워 줘야 오래 탄대요. 그래서 올해도 메웠어요. 우리 배는 아직 한 방울도 안 새요. 다음 해에도 제가 메울게요!`,
  },
  bori: {
    first: (p) =>
      `큰일 났어요! 달력에 동그라미가 있길래 뭔가 했더니 우리 첫 판 구운 날이잖아요! 그래서 오늘은 "${pickWord('bori', p)}빵"을 구웠어요. 까만 데는 하나도 없었는데, 조금 섭섭해서 일부러 한쪽을 더 구웠어요. 하하. 빵틀 손잡이 한쪽은 언제나 당신 거예요!`,
    later: (y) =>
      `우리 빵이 ${y}살이에요! 초는 식빵에 꽂았어요. 불은 제가 껐는데 소원은 당신 걸로 빌었어요. 뭔지는 비밀이에요. 아, 못 참겠다. 올해도 많이 웃으라고요!`,
  },
  morak: {
    first: (p) =>
      `문 닫은 부엌에서 같이 국 끓인 지 한 해예요. 그날 물었던 거, "${said('morak', p)}" 하던 목소리가 아직 부엌에 있어요. 오늘은 손님 다 보내고 그릇 두 개를 꺼냈어요. 하나는 제가 먹고, 하나는 식어도 그냥 뒀어요. 그런 날도 있는 거죠. 밥 잘 챙겨 먹어요.`,
    later: (y) =>
      `${y}년 된 간장은 맛이 깊다고들 하죠. 사람 사이도 그런가 봐요. 서두르지 않았더니 이렇게 됐네요. 배고프면 언제든 와요. 불은 약하게 켜 둘게요.`,
  },
  neoul: {
    first: (p) =>
      `지난해 오늘 일지를 펴 봤어요. 배, 바람, 계단 얘기 끝에 늘 "켬"이라고 쓰는데, 그날만 "둘이 켬"이에요. 그때 당신은 ${p.c === 2 ? '아무 말 없이 손잡이를 같이 내렸죠' : `"${said('neoul', p)}" 하고 말했죠`}. 오늘 밤에도 같은 시각에 켤게요. 창밖을 보고 있으면, 한 번 더 깜빡일 거예요. 그건 인사예요.`,
    later: (y) =>
      `"둘이 켬"이라고 쓴 날에서 ${y}년이 됐어요. 일지는 매일 비슷한데, 가끔 당신 이름이 나와요. 그 장은 모서리를 접어 뒀어요. 올해도 잘 부탁해요.`,
  },
};

/** 단짝이 된 뒤 지난 해 수 (0이면 아직) */
export const palYears = (bond: ResidentBond | undefined, day: number): number =>
  isPal(bond) ? Math.max(0, Math.floor((day - bond!.pal!.day) / DAYS_PER_YEAR)) : 0;

/** 기념일 편지를 보낼 때인지 (몇 해째, 아니면 0). 오래 안 들어왔으면 마지막 해 것만 */
export function palLetterDue(bond: ResidentBond | undefined, day: number): number {
  const years = palYears(bond, day);
  return years > (bond?.pal?.year ?? 0) ? years : 0;
}

export function palYearLetter(residentId: string, pal: PalProgress, years: number): string {
  const l = YEAR_LETTERS[residentId]!;
  return years === 1 ? l.first(pal) : l.later(years);
}

/** 놀러 왔다는 알림 */
export const visitNotice = (name: string): string => `${name}${josa(name, '이')} 섬에 놀러 왔어요!`;
