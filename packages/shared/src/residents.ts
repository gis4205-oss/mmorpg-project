// 주민과 친해지기 (docs/GAME_DATA.md 19장): 주민 부탁(requests.ts)을 하는 주민 5명이 마을을 돌아다님.
// 하루 한 번(매일 오전 6시 기준) 말을 걸면 친밀도 +10, 그 주민의 부탁을 들어주면 +25. 100마다 하트 1 (최대 5).
// 하트가 오르면 다음에 말을 걸 때 선물을 줌 (가방이 가득하면 다음에)
import { DAYS_PER_SEASON, DAYS_PER_YEAR, SEASONS, SEASON_NAMES, type Season } from './gameClock.ts';
import { baseItemId, isFertilizer, itemById } from './items.ts';
import type { Outfit } from './outfit.ts';
import type { RequestKind } from './requests.ts';
import type { Weather } from './weather.ts';
import type { SkyEvent } from './sky.ts';
import { residentPeriod, type ResidentPeriod } from './residentSchedule.ts';
import { cleanErrands, type Errand } from './keeperStories.ts';
import { cleanTale, type TaleProgress } from './residentTales.ts';
import { cleanTale2 } from './residentTales2.ts';
import { cleanPal, type PalProgress } from './residentPal.ts';
import type { ShopKeeperId } from './shops.ts';

/** 평소 선물 반응 (giftTaste) */
export type GiftTaste = 'love' | 'like' | 'meh';

export interface ResidentGift {
  itemId: string;
  quantity: number;
}

export interface ResidentDef {
  id: string;
  name: string;
  /** 이 주민이 하는 부탁 종류 (requests.ts REQUESTERS와 같은 사람) */
  requestKind: RequestKind;
  outfit: Outfit;
  /** 하트 1~5에 주는 선물 */
  gifts: readonly [ResidentGift, ResidentGift, ResidentGift, ResidentGift, ResidentGift];
  /** 아무 때나 하는 말 */
  lines: readonly string[];
  /** 계절마다 하는 말 */
  seasonLines: Record<Season, string>;
  /** 비 오는 날 (겨울에는 눈) */
  wetLine: string;
  /** 하트 3 이상이면 가끔 */
  closeLines: readonly string[];
  /** 시간대마다 (06–11 아침, 11–17 낮, 17–21 저녁, 21–06 밤 — residentSchedule.ts) */
  timeLines: Record<ResidentPeriod, string>;
  /** 바람 부는 날 / 눈 오는 날 */
  windLine: string;
  snowLine: string;
  /** 비 갠 아침 무지개 / 이른 아침 안개가 낀 날 (sky.ts) */
  rainbowLine: string;
  fogLine: string;
  /** 다른 주민 이야기 (마을 사람들끼리 아는 사이) */
  gossip: readonly string[];
  /** 하트 5 (가장 친한 사이)면 가끔 */
  bestLines: readonly string[];
  /** 시간대·날씨마다 더 하는 말 (timeLines·wetLine·snowLine·windLine에 더해 고름 — 같은 말이 덜 반복되게) */
  moreLines?: Partial<Record<ResidentPeriod | 'rain' | 'snow' | 'wind', readonly string[]>>;
  /** 하트 3 이상이면 며칠에 한 번 주는 작은 선물 (계절마다) */
  treats: Record<Season, ResidentGift>;
  /** 생일 (게임 날짜: 계절 + 1~28일). 그날 좋아하는 것을 들고 말을 걸면 생일 선물 */
  birthday: { season: Season; day: number };
  /** 생일 선물로 좋아하는 것 */
  likes: readonly string[];
  /** 생일에 (아직 선물을 안 받았으면) 하는 말 / 생일 선물을 받았을 때 */
  birthdayLine: string;
  birthdayThanks: string;
  /** 생일 선물을 준 사람에게 다음 날 보내는 감사 편지와 그 안에 넣는 요리 (한 번) */
  thankLetter: string;
  thankGift: string;
  /** 평소 선물로 받으면 별로인 것 (받지 않고 마음만 — 친밀도 없음) */
  dislikes: readonly string[];
  /** 평소 선물 반응: 좋아하는 것(likes) / 보통 / 별로(dislikes) */
  giftLines: Record<GiftTaste, string>;
}

export const RESIDENTS: readonly ResidentDef[] = [
  {
    id: 'solip',
    name: '약초꾼 솔잎',
    requestKind: 'forage',
    outfit: {
      skin: 1,
      hair: 'long',
      hairColor: 'green',
      top: 'overalls',
      topColor: 'green',
      bottom: 'pants',
      bottomColor: 'brown',
      hat: 'straw',
      hatColor: 'straw',
    },
    gifts: [
      { itemId: 'wild_berry', quantity: 5 },
      { itemId: 'mushroom', quantity: 3 },
      { itemId: 'moss_bloom', quantity: 2 },
      { itemId: 'golden_mushroom', quantity: 1 },
      { itemId: 'ancient_reishi', quantity: 1 },
    ],
    lines: [
      '숲길을 걷다 보면 발밑에 좋은 게 많아요.',
      '버섯은 비 온 다음 날 더 잘 보여요.',
      '숲 가장자리 큰 참나무는 제가 어릴 때부터 저기 있었어요. 지나갈 때 인사해 줘요.',
      '약초는 필요한 만큼만 따요. 내일도 숲에 와야 하니까요.',
      '개울 건너 동쪽 덤불 가운데 잎이 유난히 성긴 데가 있어요. 살짝 밀어 봐요.',
    ],
    seasonLines: {
      spring: '봄 들꽃 냄새, 좋지 않아요?',
      summer: '여름 산딸기는 해가 잘 드는 덤불에 많아요.',
      autumn: '가을 숲은 솔방울 천지예요.',
      winter: '겨울에도 숲은 조용히 살아 있어요.',
    },
    wetLine: '비 맞은 이끼는 더 반짝여요.',
    closeLines: [
      '당신이랑 같이 숲에 가면 하나도 안 무서워요.',
      '제 비밀 채집 자리, 언젠가 알려 줄게요.',
    ],
    timeLines: {
      morning: '아침 이슬 맺힌 풀잎, 밟기 아까울 만큼 예뻐요.',
      day: '한낮엔 작업대에서 말린 약초를 정리해요.',
      evening: '해 질 녘엔 숲 냄새가 한결 진해져요.',
      night: '밤 숲은 쉬는 시간이에요. 저도 이제 들어가야죠.',
    },
    windLine: '바람 부는 날엔 나무 밑을 잘 봐요. 열매가 떨어져 있거든요.',
    snowLine: '눈 위에 난 작은 발자국, 누구 것일까요?',
    rainbowLine: '무지개 끝에는 귀한 약초가 자란대요. 저는 아직 못 찾았지만요.',
    fogLine: '안개 낀 아침엔 숲 냄새가 더 짙어요. 천천히 걸어요.',
    gossip: [
      '모락 씨는 제가 캔 버섯을 보면 눈이 반짝여요.',
      '물결 씨는 숲에 오면 길을 꼭 한 번 잃어요. 바다 사람이라 그런가 봐요.',
    ],
    bestLines: [
      '숲이 당신을 기억하는 것 같아요. 오늘따라 새들이 조용히 반겨요.',
      '이제 당신은 숲 식구예요. 제가 그렇게 정했어요.',
    ],
    moreLines: {
      morning: ['아침 숲은 새들이 먼저 일어나 있어요. 저는 늘 두 번째예요.'],
      day: ['말린 쑥 냄새가 작업대에 가득해요. 이따 차로 우려 볼 거예요.'],
      evening: ['해 질 녘엔 숲길이 금방 어두워져요. 발밑을 잘 보고 걸어야 해요.'],
      night: ['밤엔 수첩을 펴고 오늘 본 풀을 하나씩 적어요. 그게 제 하루 끝이에요.'],
      rain: ['빗방울이 잎에 떨어지는 소리, 숲에서 들으면 꼭 박수 소리 같아요.'],
      snow: ['눈 덮인 숲에서도 겨울눈은 벌써 봄을 준비해요. 작게, 단단하게요.'],
      wind: ['바람 부는 날은 숲이 한꺼번에 얘기하는 것 같아요. 다 알아듣진 못하지만요.'],
    },
    treats: {
      spring: { itemId: 'wildflower', quantity: 2 },
      summer: { itemId: 'wild_berry', quantity: 2 },
      autumn: { itemId: 'pinecone', quantity: 3 },
      winter: { itemId: 'mushroom', quantity: 1 },
    },
    birthday: { season: 'spring', day: 9 },
    likes: ['moss_bloom', 'wildflower', 'mushroom', 'camellia'],
    birthdayLine: '오늘 제 생일이에요! 숲에서 제일 먼저 핀 꽃을 보러 갔다 왔어요.',
    birthdayThanks: '어머, 제가 좋아하는 걸 어떻게 알았어요? 숲에 가져가서 오래 볼게요. 고마워요!',
    thankLetter:
      '어제 생일 선물 정말 고마웠어요. 숲 가장자리 동백으로 차를 우렸어요. 따뜻할 때 마셔요.',
    thankGift: 'camellia_tea',
    dislikes: ['copper_bar', 'iron_bar', 'fertilizer'],
    giftLines: {
      love: '이거 제가 정말 좋아하는 거예요! 오늘은 하루 종일 기분이 좋겠어요.',
      like: '고마워요. 작업대 옆에 두고 소중히 쓸게요.',
      meh: '음… 마음만 고맙게 받을게요. 이건 숲 냄새랑은 잘 안 어울려서요.',
    },
  },
  {
    id: 'mulgyeol',
    name: '어부 물결',
    requestKind: 'fish',
    outfit: {
      skin: 3,
      hair: 'short',
      hairColor: 'black',
      top: 'jacket',
      topColor: 'navy',
      bottom: 'pants',
      bottomColor: 'slate',
      hat: 'beanie',
      hatColor: 'navy',
    },
    gifts: [
      { itemId: 'bait', quantity: 5 },
      { itemId: 'carp', quantity: 2 },
      { itemId: 'sea_bream', quantity: 2 },
      { itemId: 'golden_carp', quantity: 1 },
      { itemId: 'pearl', quantity: 1 },
    ],
    lines: [
      '찌가 쑥 들어가면 그때 감아요. 서두르면 놓쳐요.',
      '물고기도 좋아하는 시간이 있어요.',
      '새벽 바다는 아무도 안 깨운 것 같아서 좋아요. 그물 소리만 나요.',
      '놓친 물고기는 다음에 더 크게 돌아온대요. 할머니 말씀이에요.',
    ],
    seasonLines: {
      spring: '봄 연못은 붕어가 신났어요.',
      summer: '여름 바다는 고등어 철이죠.',
      autumn: '가을엔 메기가 살이 올라요.',
      winter: '겨울 물은 차가워도 고기는 있어요.',
    },
    wetLine: '비 오는 날이 진짜 낚시하기 좋은 날이에요.',
    closeLines: ['당신 낚시 솜씨, 이제 제법인데요?', '다음엔 같이 선착장 끝까지 가 봐요.'],
    timeLines: {
      morning: '아침 물안개가 걷힐 때가 입질이 제일 좋아요.',
      day: '한낮엔 물고기도 그늘로 숨어요. 저도 좀 쉴래요.',
      evening: '저녁엔 장터에서 오늘 잡은 걸 자랑해요.',
      night: '밤바다 소리 들으면서 그물을 손질해요.',
    },
    windLine: '바람 부는 날엔 찌가 흔들려서 헷갈려요. 눈 크게 떠요!',
    snowLine: '눈 오는 날 연못은 거울 같아요. 물고기도 조용하고요.',
    rainbowLine: '비 갠 날 무지개 아래 연못에서 큰 녀석이 잘 물어요. 제 느낌이지만요!',
    fogLine: '안개 낀 물가는 조용해서 찌 떨리는 소리까지 들려요.',
    gossip: [
      '보리 씨가 구운 빵은 바다에 들고 가도 눅눅해지지 않아요. 배 위 점심은 늘 보리 씨 빵이에요.',
      '솔잎 씨는 숲에선 날쌘데, 배만 타면 얼굴이 하얘져요.',
      '너울 씨는 바다 냄새만 맡고도 내일 날씨를 맞혀요. 등대에서 오래 살아서 그런가 봐요.',
    ],
    bestLines: [
      '당신이랑 있으면 파도 소리가 더 잔잔하게 들려요.',
      '언젠가 제 배로 같이 섬 한 바퀴 돌아요. 뱃머리 자리는 당신 거예요. 약속이에요.',
    ],
    moreLines: {
      morning: ['새벽 물때 보고 막 들어왔어요. 아침 바다는 늘 처음 보는 얼굴이에요.'],
      day: ['한낮엔 그물 손질을 해요. 코 하나 터진 데 없나 꼼꼼히 봐요.'],
      evening: ['노을 질 때 선착장 끝에 앉아 있으면 하루가 금방 녹아요.'],
      night: ['밤엔 등대 불이 한 바퀴 돌 때마다 배를 세어 봐요. 다 들어왔나 하고요.'],
      rain: ['비 오면 바다가 조금 낮게 말해요. 그래도 물고기는 더 수다스러워져요.'],
      snow: ['눈 오는 바다는 소리가 없어요. 노 젓는 소리만 크게 들려요.'],
      wind: ['오늘 같은 바람엔 배를 묶어 두는 게 용기래요. 할머니가 그러셨어요.'],
    },
    treats: {
      spring: { itemId: 'bait', quantity: 3 },
      summer: { itemId: 'seaweed', quantity: 2 },
      autumn: { itemId: 'bait', quantity: 3 },
      winter: { itemId: 'clam', quantity: 1 },
    },
    birthday: { season: 'summer', day: 20 },
    likes: ['sea_bream', 'mackerel', 'grilled_fish', 'bait'],
    birthdayLine: '오늘 제 생일이에요! 생일엔 꼭 바다에 인사하고 와요.',
    birthdayThanks: '와, 생일 선물! 오늘 잡은 물고기보다 이게 더 반짝여요. 고마워요!',
    thankLetter: '어제 생일 잔치에 와 줘서 고마워요! 새벽에 잡은 걸로 구웠어요. 식기 전에 먹어요.',
    thankGift: 'grilled_fish',
    dislikes: ['stone', 'copper_ore', 'iron_ore'],
    giftLines: {
      love: '와, 이거 제가 제일 좋아하는 거예요! 오늘 바다가 유난히 잔잔하더니 이런 일이 있으려고 그랬나 봐요.',
      like: '오, 고마워요! 오늘 바다 일 끝나고 천천히 살펴볼게요.',
      meh: '하하, 이렇게 무거운 건 짓고 있는 배에 실었다간 가라앉겠어요. 그래도 챙겨 준 마음은 고마워요.',
    },
  },
  {
    id: 'bori',
    name: '빵집 보리',
    requestKind: 'crop',
    outfit: {
      skin: 2,
      hair: 'bob',
      hairColor: 'blonde',
      top: 'sweater',
      topColor: 'white',
      bottom: 'skirt',
      bottomColor: 'brown',
      hat: 'none',
      hatColor: 'white',
    },
    gifts: [
      { itemId: 'baked_potato', quantity: 2 },
      { itemId: 'berry_jam', quantity: 1 },
      { itemId: 'pumpkin_soup', quantity: 1 },
      { itemId: 'star_flower', quantity: 1 },
      { itemId: 'fairy_dust', quantity: 1 },
    ],
    lines: [
      '갓 수확한 채소로 만든 빵이 제일 맛있어요.',
      '물은 매일 주는 게 제일 중요해요.',
      '오늘도 오븐이 따끈따끈해요.',
      '밀가루 묻은 손으로 인사해서 미안해요!',
    ],
    seasonLines: {
      spring: '봄엔 딸기 빵이 잘 팔려요.',
      summer: '여름엔 옥수수 빵이죠!',
      autumn: '가을 호박으로 파이를 구울 거예요.',
      winter: '겨울엔 따뜻한 무 수프를 끓여요.',
    },
    wetLine: '비 오는 날엔 밭에 물 안 줘도 돼서 좋죠?',
    closeLines: ['당신 몫으로 빵 하나 남겨 뒀어요.', '같이 밭 구경 가도 돼요?'],
    timeLines: {
      morning: '새벽에 반죽해 둔 빵이 이제 막 나왔어요!',
      day: '점심때 장터는 사람이 많아서 신나요.',
      evening: '저녁엔 남은 빵을 이웃들한테 나눠요.',
      night: '내일 아침 반죽을 덮어 두고 왔어요. 잘 부풀겠죠?',
    },
    windLine: '바람 부는 날엔 밀가루가 날려서 큰일이에요. 하하.',
    snowLine: '눈 오는 날엔 오븐 앞이 세상에서 제일 따뜻한 곳이에요.',
    rainbowLine: '무지개 봤어요? 오늘은 일곱 빛깔 쿠키라도 구워 볼까 봐요.',
    fogLine: '안개 낀 아침엔 갓 구운 빵 냄새가 더 멀리 퍼져요.',
    gossip: [
      '모락 씨랑은 가끔 빵이랑 국을 바꿔 먹어요. 둘 다 이득이죠!',
      '물결 씨가 새벽에 연못 가는 길에 꼭 빵 냄새를 맡고 가요.',
    ],
    bestLines: [
      '당신이 오는 날엔 빵이 더 잘 부푸는 것 같아요. 진짜예요!',
      '새 빵 레시피는 당신한테 제일 먼저 알려 줄게요. 비밀이에요.',
    ],
    moreLines: {
      morning: ['첫 빵이 나오는 시간이에요! 문 열자마자 냄새가 먼저 손님을 맞아요.'],
      day: ['한낮엔 반죽이 쉬는 시간이라 저도 같이 쉬어요. 반죽이랑 저는 한 팀이에요.'],
      evening: ['남은 빵은 저녁에 모락 씨 식당으로 가요. 하나도 안 버려요.'],
      night: ['내일 아침 반죽을 덮어 두고 왔어요. 밤새 천천히 부풀어 줄 거예요.'],
      rain: ['비 오는 날은 반죽이 더디 부풀어요. 그래서 저도 천천히 해요.'],
      snow: ['눈 오는 날엔 화덕 앞이 마을에서 제일 따뜻한 자리예요. 놀러 와요!'],
      wind: ['바람 불면 빵 냄새가 마을 끝까지 날아가요. 오늘은 손님이 많겠어요!'],
    },
    treats: {
      spring: { itemId: 'spinach_seed', quantity: 2 },
      summer: { itemId: 'tomato_seed', quantity: 2 },
      autumn: { itemId: 'carrot_seed', quantity: 2 },
      winter: { itemId: 'winter_radish_seed', quantity: 2 },
    },
    birthday: { season: 'autumn', day: 12 },
    likes: ['strawberry', 'berry_jam', 'pumpkin', 'wild_berry'],
    birthdayLine: '오늘 제 생일이라 케이크를 굽는 중이에요. 냄새 나죠?',
    birthdayThanks: '세상에, 생일 선물이에요? 이걸로 내일 특별한 빵을 구울게요. 고마워요!',
    thankLetter:
      '생일 선물 고마워요! 특별한 빵을 굽다가, 밭 채소가 너무 좋아서 전도 부쳤어요. 따뜻할 때 먹어요.',
    thankGift: 'veggie_pancake',
    dislikes: ['catfish', 'eel', 'loach'],
    giftLines: {
      love: '어머, 이거 제가 좋아하는 거예요! 내일 이걸로 뭘 구울지 벌써 설레요.',
      like: '고마워요. 마음 써 준 게 제일 반가워요. 내일 갓 구운 빵 냄새로 갚을게요.',
      meh: '아, 이건… 진흙 냄새가 빵집에 배면 큰일이라서요. 마음만 받을게요, 미안해요.',
    },
  },
  {
    id: 'morak',
    name: '식당 주인 모락',
    requestKind: 'food',
    outfit: {
      skin: 0,
      hair: 'curly',
      hairColor: 'red',
      top: 'tee',
      topColor: 'white',
      bottom: 'pants',
      bottomColor: 'gray',
      hat: 'cap',
      hatColor: 'white',
    },
    gifts: [
      { itemId: 'seaweed_soup', quantity: 2 },
      { itemId: 'grilled_fish', quantity: 2 },
      { itemId: 'mushroom_saute', quantity: 2 },
      { itemId: 'catfish_stew', quantity: 1 },
      { itemId: 'golden_lotus', quantity: 1 },
    ],
    lines: [
      '요리는 재료가 반이에요.',
      '화덕 앞에 서면 마음이 편해져요.',
      '배고프면 아무것도 못 해요. 꼭 챙겨 먹어요!',
      '맛있다는 한마디면 하루 피곤이 싹 가요.',
    ],
    seasonLines: {
      spring: '봄나물 볶음, 생각만 해도 군침 돌아요.',
      summer: '여름엔 시원한 해초국이 최고죠.',
      autumn: '가을 버섯은 볶기만 해도 맛있어요.',
      winter: '겨울엔 뜨끈한 매운탕!',
    },
    wetLine: '비 오는 날엔 국물 요리가 잘 나가요.',
    closeLines: ['당신은 우리 식당 단골이에요.', '새 요리 맛보기, 당신한테 제일 먼저!'],
    timeLines: {
      morning: '아침엔 장터에서 제일 싱싱한 재료부터 골라요.',
      day: '점심 장사 끝! 이제 저녁 육수를 올려야죠.',
      evening: '저녁 광장은 다들 배고픈 얼굴이라 좋아요.',
      night: '불 끄기 전에 냄비를 다 닦아야 마음이 편해요.',
    },
    windLine: '바람이 부니 국물 냄새가 마을 끝까지 날아가겠네요.',
    snowLine: '눈 오는 날엔 뜨거운 국 한 그릇이 최고의 선물이죠.',
    rainbowLine: '비 그친 뒤에 무지개라니, 오늘은 손님이 많겠어요.',
    fogLine: '안개가 자욱하네요. 이런 날엔 따끈한 국물이 생각나죠.',
    gossip: [
      '솔잎 씨가 가져다주는 약초는 향이 달라요. 숲을 정말 잘 아나 봐요.',
      '보리 씨 빵을 국에 찍어 먹어 봤어요? 꼭 해 봐요.',
    ],
    bestLines: [
      '당신이 오는 날은 국물 맛이 더 좋아요. 기분 탓은 아닐 거예요.',
      '식당 문 닫은 뒤에 둘이서 맛보는 새 요리가 제일 맛있어요.',
    ],
    moreLines: {
      morning: ['아침 국물은 전날 밤부터 우려요. 그래야 첫 손님이 웃어요.'],
      day: ['점심 장사가 끝나면 부엌이 조용해져요. 그때 다음 메뉴를 생각해요.'],
      evening: ['저녁엔 식당 등을 켜요. 창가 자리는 늘 비워 둬요. 누가 올지 모르거든요.'],
      night: ['마지막 손님이 가면 국자를 씻어 걸어요. 그 소리가 제일 좋아요.'],
      rain: ['비 오는 날 국은 두 배로 끓여요. 다들 뜨끈한 게 생각나거든요.'],
      snow: ['눈 오는 날엔 김이 모락모락 나는 게 제일 예뻐요. 제 이름처럼요.'],
      wind: ['바람 부는 날엔 간을 조금 세게 해요. 몸이 먼저 알거든요.'],
    },
    treats: {
      spring: { itemId: 'seaweed_soup', quantity: 1 },
      summer: { itemId: 'seaweed_soup', quantity: 1 },
      autumn: { itemId: 'seaweed_soup', quantity: 1 },
      winter: { itemId: 'seaweed_soup', quantity: 1 },
    },
    birthday: { season: 'winter', day: 22 },
    likes: ['clam', 'mushroom', 'catfish_stew', 'seaweed_soup'],
    birthdayLine: '오늘 제 생일이에요. 생일에도 육수는 끓여야죠, 하하.',
    birthdayThanks: '제 생일을 기억해 줬군요! 이걸로 오늘 저녁은 제가 대접할게요. 고마워요!',
    thankLetter: '약속대로 대접할게요. 조개탕을 한 그릇 담아 보내요. 생일 기억해 줘서 고마워요.',
    thankGift: 'clam_soup',
    dislikes: ['stone', 'fertilizer', 'snowball'],
    giftLines: {
      love: '오, 이건! 제가 아주 좋아하는 거예요. 오늘 저녁은 이걸로 기분 좋게 보내겠어요, 하하.',
      like: '오, 고마워요. 이런 마음은 언제 받아도 든든해요.',
      meh: '하하, 흙이랑 눈은 부엌 문 앞에서 털고 들어와야 해서요. 그래도 고마워요.',
    },
  },
  {
    id: 'neoul',
    name: '등대지기 너울',
    requestKind: 'repair',
    outfit: {
      skin: 3,
      hair: 'spiky',
      hairColor: 'silver',
      top: 'sweater',
      topColor: 'navy',
      bottom: 'pants',
      bottomColor: 'slate',
      hat: 'beanie',
      hatColor: 'red',
    },
    gifts: [
      { itemId: 'conch', quantity: 2 },
      { itemId: 'copper_bar', quantity: 1 },
      { itemId: 'iron_bar', quantity: 1 },
      { itemId: 'shell_lamp', quantity: 1 },
      { itemId: 'geode', quantity: 1 },
    ],
    lines: [
      '등대 불은 하룻밤도 쉬면 안 돼요. 그래서 낮에 잠깐씩 자 두죠.',
      '바다는 매일 다른 얼굴이에요. 오늘은 어떤 얼굴일까요.',
      '배가 무사히 들어오는 걸 본 날은 잠이 잘 와요.',
      '등대 계단이 몇 칸인지 알아요? 저는 눈 감고도 올라가요.',
    ],
    seasonLines: {
      spring: '봄바다는 물빛이 연해서 등대 불도 부드럽게 보여요.',
      summer: '여름 밤바다엔 별이 잔뜩 비쳐서 불빛이 두 개 같아요.',
      autumn: '가을바람이 세지면 등대 창문부터 단단히 닫아요.',
      winter: '겨울엔 등대 유리에 성에가 껴요. 아침마다 닦는 게 일이죠.',
    },
    wetLine: '비 오는 밤엔 등대 불이 더 소중해요. 오늘은 일찍 올라가야겠어요.',
    closeLines: [
      '당신 섬 쪽에서 불빛이 보이면 괜히 반가워요.',
      '등대 위에서 보면 당신 섬이 제일 먼저 눈에 들어와요.',
    ],
    timeLines: {
      morning: '아침엔 밤새 켠 등을 끄고 바다부터 살펴요.',
      day: '낮에는 등대 부품을 손보거나 마을에 재료를 구하러 와요.',
      evening: '해 질 녘이 제일 바빠요. 곧 불을 켜러 가야 하거든요.',
      night: '밤엔 등불이 일하고 저는 가끔 내다봐요. 오늘 바다는 조용하네요.',
    },
    windLine: '바람 부는 날엔 파도가 높아요. 바닷가에선 조심해요.',
    snowLine: '눈 오는 밤 등대 불빛은 눈송이에 번져서 꼭 꽃 같아요.',
    rainbowLine: '무지개가 바다 위에 걸리면 등대가 다리 기둥처럼 보여요.',
    fogLine: '안개 낀 날엔 등대가 제일 바빠요. 뱃고동 소리 들었어요?',
    gossip: [
      '물결 씨는 새벽마다 등대 아래서 낚시를 해요. 늘 손을 흔들어 주죠.',
      '모락 씨 식당 불빛은 등대에서도 보여요. 마을의 두 번째 등대예요.',
    ],
    bestLines: [
      '등대 맨 꼭대기, 아무도 데려간 적 없는 곳인데… 다음에 같이 올라가요.',
      '당신이 있어서 이제 바다를 지키는 게 덜 외로워요.',
    ],
    moreLines: {
      morning: ['아침엔 등 유리에 앉은 소금기를 닦아요. 밤에 더 멀리 비추게요.'],
      day: ['낮엔 등대 계단을 하나씩 손봐요. 오래된 나무는 말을 잘 들어 줘요.'],
      evening: ['해가 지기 전에 불 켤 준비를 해요. 늦으면 바다가 먼저 어두워지거든요.'],
      night: ['불이 돌아가는 소리를 들으면 마음이 놓여요. 오늘 밤도 다들 무사하길요.'],
      rain: ['비 오는 날엔 등 유리에 빗방울이 맺혀서 불빛이 꽃처럼 번져요. 그래서 비가 좋아요.'],
      snow: ['눈 오는 날은 등대가 하얀 모자를 써요. 털어 주러 올라가 봐야겠어요.'],
      wind: ['바람이 센 날엔 등대가 조금 울어요. 그래도 끄떡없어요. 제가 손봤거든요.'],
    },
    treats: {
      spring: { itemId: 'conch', quantity: 1 },
      summer: { itemId: 'seaweed', quantity: 2 },
      autumn: { itemId: 'copper_ore', quantity: 2 },
      winter: { itemId: 'clam', quantity: 2 },
    },
    birthday: { season: 'summer', day: 3 },
    likes: ['conch', 'copper_bar', 'old_wood', 'clam'],
    birthdayLine: '오늘이 제 생일이에요. 등대 불을 켤 때마다 나이 한 살씩 먹는 기분이에요, 하하.',
    birthdayThanks: '이걸 저한테요? 등대 창가에 두고 밤마다 볼게요. 정말 고마워요.',
    thankLetter: '선물은 등대 창가에 잘 두었어요. 밤바람이 찰 때 먹으라고 잣죽을 쑤었어요.',
    thankGift: 'pine_nut_porridge',
    dislikes: ['berry_jam', 'apple_jam', 'strawberry_syrup', 'peach_syrup', 'apple_syrup'],
    giftLines: {
      love: '이걸 저한테요? 마침 꼭 갖고 싶던 거예요. 오늘 밤 등불이 한결 따뜻해 보이겠어요.',
      like: '고마워요. 이렇게 저를 떠올려 주는 사람이 있다는 게 참 반가워요.',
      meh: '단 것은 등불을 지키며 밤을 새다 보면 자꾸 손이 가서, 일부러 멀리하고 있어요. 마음만 고맙게 받을게요.',
    },
  },
];

export const residentById = (id: string | undefined) => RESIDENTS.find((r) => r.id === id);

/** 운영자 명령용: id 또는 이름 일부(예: 솔잎)로 주민 찾기. 여러 명이 맞으면 undefined */
export function findResident(query: string): ResidentDef | undefined {
  const q = query.trim();
  if (!q) return undefined;
  const exact = RESIDENTS.find((r) => r.id === q || r.name === q);
  if (exact) return exact;
  const hits = RESIDENTS.filter((r) => r.name.includes(q));
  return hits.length === 1 ? hits[0] : undefined;
}
export const residentOfKind = (kind: RequestKind) => RESIDENTS.find((r) => r.requestKind === kind);

/** 친밀도 */
export const TALK_POINTS = 10;
export const REQUEST_POINTS = 25;
export const POINTS_PER_HEART = 100;
/** 고르기 대화가 열리는 하트 (residentTalk.ts) */
export const CHAT_HEARTS: readonly number[] = [1, 2, 3, 4, 5];
export const RESIDENT_MAX_HEARTS = 5;
/** 친밀도 점수 최대 (하트 5개) */
export const RESIDENT_MAX_POINTS = RESIDENT_MAX_HEARTS * POINTS_PER_HEART;
const MAX_POINTS = POINTS_PER_HEART * RESIDENT_MAX_HEARTS;

export interface ResidentBond {
  points: number;
  /** 마지막으로 말을 건 날 (requestDay, 매일 오전 6시) */
  talkDay: number;
  /** 선물을 받은 하트 수 */
  gifted: number;
  /** 끝낸 고르기 대화 (하트 1~5, residentTalk.ts). 없으면 아직 */
  chats?: number[];
  /** 마지막으로 생일 선물을 준 게임 날짜 (absoluteDay) */
  bday?: number;
  /** 감사 편지를 받은 생일 (bday 값). bday와 같으면 이번 생일 편지는 받음 */
  thanked?: number;
  /** 마지막으로 우산 산책을 함께 걸은 게임 날짜 (rainWalk.ts — 하루 한 번) */
  walkDay?: number;
  /** 마지막으로 아침 인사 산책에서 인사한 게임 날짜 (morningWalk.ts — 하루 한 번) */
  hiDay?: number;
  /** 주민끼리 심부름(residentRelay.ts): 이 주민의 부탁을 맡은 날 */
  relay?: number;
  /** 이 주민의 부탁을 전한 날 */
  relayDone?: number;
  /** 마지막으로 꽃다발을 받은 게임 날짜 (flowerBreed.ts — 하루 한 번) */
  bouquetDay?: number;
  /** 마지막으로 평소 선물을 받은 게임 날짜 (giftTaste — 하루 한 번) */
  giftDay?: number;
  /** 좋아하는 꽃 색 꽃다발을 준 적이 있음 (도감 주민 탭에 좋아하는 꽃이 보임) */
  favKnown?: boolean;
  /** 좋아하는 꽃 꽃다발을 준 횟수 (FAV_VASE_GIFTS번이면 답례 꽃병) */
  favGifts?: number;
  /** 답례 꽃병 편지를 받음 (flowerBreed.ts FAV_VASES — 한 번) */
  vaseSent?: boolean;
  /** 답장한 가장 최근 주민 편지 번호 (residentLetters.ts canReply) */
  replied?: number;
  /** 다음 편지에서 답할 내 답장 (REPLY_CHOICES 번호) — 편지를 보내면 지움 */
  replyPick?: number;
  /** 가게 주인 심부름 이야기 진행 (keeperStories.ts, 가게 주인 id마다) */
  errands?: Partial<Record<ShopKeeperId, Errand>>;
  /** 주민 이야기 진행 (residentTales.ts) */
  tale?: TaleProgress;
  /** 주민 이야기 둘째 장 진행 (residentTales2.ts — 조각 셋) */
  tale2?: TaleProgress;
  /** 단짝 이웃 진행 (residentPal.ts — 약속·준비 둘·약속의 하루) */
  pal?: PalProgress;
  /** 이 주민이 자기 별자리를 알려 준 날 (residentStars.ts) */
  starTold?: number;
  /** 별자리를 본 뒤 반가운 말을 했음 */
  starSaid?: boolean;
  /** 등대 복구 뒤 한 번 하는 말을 했음 (lighthouseTalk.ts) */
  lightSaid?: boolean;
  /** 이 주민이 알아본 내 새 놀이 (residentNews.ts NEWS_IDS) */
  news?: string[];
  /** 마지막으로 새 놀이를 알아본 날 (requestDay — 하루에 하나) */
  newsDay?: number;
}

export type ResidentBonds = Record<string, ResidentBond>;

export const residentHearts = (points: number) =>
  Math.min(RESIDENT_MAX_HEARTS, Math.floor(points / POINTS_PER_HEART));

export const emptyBond = (): ResidentBond => ({ points: 0, talkDay: -1, gifted: 0 });

/** 친밀도 더하기 (최대 하트까지) */
export function addPoints(b: ResidentBond | undefined, n: number): ResidentBond {
  const base = b ?? emptyBond();
  return { ...base, points: Math.min(MAX_POINTS, base.points + n) };
}

/** 아직 받지 않은 선물 (다음 하트 것) */
export function giftDue(def: ResidentDef, b: ResidentBond): ResidentGift | null {
  return b.gifted < residentHearts(b.points) ? (def.gifts[b.gifted] ?? null) : null;
}

/** 문자열 → 0 이상 1 미만 (FNV-1a). 같은 글자면 언제나 같은 값 */
export function lineRoll(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 0x1_0000_0000;
}

/** 대사 갈래마다 그 시간대에 고를 확률 (residentLine) */
export const LINE_CHANCE = { sky: 0.7, weather: 0.45, best: 0.2, close: 0.15, time: 0.35 } as const;

/**
 * 오늘 할 말 (날짜·시간대·친밀도·날씨로 정해짐: 같은 날 같은 시간대에 다시 걸면 같은 말).
 * 갈래를 차례로 굴려 고름 — 하늘 일(무지개·안개) → 날씨(비·눈·바람) → 아주 친함(♥5) → 친함(♥3) → 시간대 → 평소 말.
 * 시간대가 바뀌면 다시 굴려서 아침·낮·저녁·밤마다 말이 달라질 수 있고, 주민마다 이름으로 굴려 같은 날 다 같이 같은 갈래를 말하지 않음.
 * hour가 없으면 하루 한 번만 굴림 (시간대 말은 안 섞임).
 */
export function residentLine(
  def: ResidentDef,
  b: ResidentBond | undefined,
  day: number,
  season: Season,
  weather: Weather,
  hour?: number,
  sky?: SkyEvent | string,
): string {
  const period = hour === undefined ? undefined : residentPeriod(hour);
  const roll = (k: string) => lineRoll(`${def.id}|${day}|${period ?? '-'}|${k}`);
  const pick = (list: readonly string[], k: string) =>
    list[Math.floor(roll(`${k}#`) * list.length)]!;
  const more = def.moreLines ?? {};
  const skyLine = sky === 'rainbow' ? def.rainbowLine : sky === 'fog' ? def.fogLine : null;
  if (skyLine && roll('sky') < LINE_CHANCE.sky) return skyLine;
  const wet = { rain: def.wetLine, snow: def.snowLine, wind: def.windLine, sunny: null }[weather];
  if (wet && weather !== 'sunny' && roll('weather') < LINE_CHANCE.weather)
    return pick([wet, ...(more[weather] ?? [])], 'weather');
  const hearts = residentHearts(b?.points ?? 0);
  if (hearts >= RESIDENT_MAX_HEARTS && roll('best') < LINE_CHANCE.best)
    return pick(def.bestLines, 'best');
  if (hearts >= 3 && roll('close') < LINE_CHANCE.close) return pick(def.closeLines, 'close');
  if (period && roll('time') < LINE_CHANCE.time)
    return pick([def.timeLines[period], ...(more[period] ?? [])], 'time');
  return pick([...def.lines, def.seasonLines[season], ...def.gossip], 'daily');
}

/** 생일 선물을 주면 친밀도 + (생일마다 한 번) */
export const BIRTHDAY_POINTS = 60;

/** 이 게임 날짜(absoluteDay)가 그 주민의 생일인지 */
export function isBirthday(def: ResidentDef, absoluteDay: number): boolean {
  const dayOfYear = ((absoluteDay % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR;
  return (
    SEASONS[Math.floor(dayOfYear / DAYS_PER_SEASON)] === def.birthday.season &&
    (dayOfYear % DAYS_PER_SEASON) + 1 === def.birthday.day
  );
}

/** "여름 3일" */
export const birthdayLabel = (def: ResidentDef) =>
  `${SEASON_NAMES[def.birthday.season]} ${def.birthday.day}일`;

/** 좋아하는 것 이름 ("소라·구리 주괴·…") */
export const likesLabel = (def: ResidentDef) =>
  def.likes.map((id) => itemById(id)?.name ?? id).join('·');

/** 생일 선물이 되는지: 생일이고, 좋아하는 것이고, 이번 생일에 아직 안 받음 */
export const birthdayGiftOk = (
  def: ResidentDef,
  b: ResidentBond | undefined,
  absoluteDay: number,
  itemId: string | undefined,
) =>
  isBirthday(def, absoluteDay) &&
  !!itemId &&
  def.likes.includes(baseItemId(itemId)) &&
  b?.bday !== absoluteDay;

/** 06:00·접속할 때 알림: 오늘 생일인 주민 (없으면 null). 오늘 이미 생일 선물을 준 주민은 빼고 */
export function birthdayNotice(absoluteDay: number, bonds?: ResidentBonds): string | null {
  const today = birthdaysOn(absoluteDay).filter((r) => bonds?.[r.id]?.bday !== absoluteDay);
  if (!today.length) return null;
  return today
    .map(
      (r) =>
        `오늘은 ${r.name}의 생일이에요! 좋아하는 것(${likesLabel(r)}) 하나를 들고 말을 걸면 기뻐해요.`,
    )
    .join(' ');
}

/** 감사 편지를 보낼 때: 생일 선물을 준 다음 날부터, 그 생일에 한 번 */
export const thankDue = (b: ResidentBond | undefined, absoluteDay: number): boolean =>
  b?.bday !== undefined && b.bday < absoluteDay && b.thanked !== b.bday;

/** 오늘 생일인 주민들 (생일 잔치 장식·주민 말) */
export const birthdaysOn = (absoluteDay: number): ResidentDef[] =>
  RESIDENTS.filter((r) => isBirthday(r, absoluteDay));

/** 작은 선물: 하트 3 이상, 그날 처음 말을 걸 때, 주민마다 5일에 한 번 (주민끼리 날이 엇갈림) */
export const TREAT_HEARTS = 3;
export const TREAT_EVERY_DAYS = 5;
export function treatDue(
  def: ResidentDef,
  b: ResidentBond | undefined,
  day: number,
  season: Season,
): ResidentGift | null {
  if (residentHearts(b?.points ?? 0) < TREAT_HEARTS) return null;
  const offset = RESIDENTS.findIndex((r) => r.id === def.id);
  return (day + offset) % TREAT_EVERY_DAYS === 0 ? def.treats[season] : null;
}

/**
 * 평소 선물 (게임 하루 한 번, 주민마다 — 메시지 residentGift): 주민에게 말을 건 뒤 화면이 "선물할까요?"를 묻고 고르면 줌.
 * 농작물·채집물·물고기·요리·만든 것(꽃다발·귀속 물건 빼고). 좋아하는 것(likes)이면 친밀도 +GIFT_LOVE_POINTS,
 * 보통이면 +GIFT_LIKE_POINTS, 별로인 것(dislikes)은 받지 않고 마음만 (물건·친밀도 그대로, 그날 다른 것을 줄 수 있음).
 * 생일에는 생일 선물(말 걸기)로, 이야기에 낼 물건은 이야기로.
 */ export const GIFT_LOVE_POINTS = 20;
export const GIFT_LIKE_POINTS = 5;
const GIFT_KINDS: readonly string[] = ['crop', 'forage', 'fish', 'food', 'craft'];

/** 이 물건을 이 주민이 평소 선물로 받으면 어떤지 (선물할 수 없는 물건이면 null) */
export function giftTaste(def: ResidentDef, itemId: string | undefined): GiftTaste | null {
  const item = itemById(itemId);
  // 귀속 물건(떡국 등)은 남에게 줄 수 없음 (items.ts bound)
  if (!item || item.bound || !GIFT_KINDS.includes(item.kind) || item.id.startsWith('bouquet'))
    return null;
  // 반짝 작물은 원래 작물로, 비료는 갈래가 달라도 똑같이
  const id = isFertilizer(item.id) ? 'fertilizer' : baseItemId(item.id);
  if (def.likes.includes(id)) return 'love';
  if (def.dislikes.includes(id)) return 'meh';
  return 'like';
}

/** 좋아하는 작물이 반짝이면 더 */
export const GIFT_STAR_POINTS = 10;

export const giftPoints = (taste: GiftTaste, itemId?: string) =>
  taste === 'love'
    ? GIFT_LOVE_POINTS + (itemById(itemId)?.star ? GIFT_STAR_POINTS : 0)
    : taste === 'like'
      ? GIFT_LIKE_POINTS
      : 0;

/** DB 값 → 사이 (모르는 주민·이상한 값은 버림) */
export function cleanResidentBonds(raw: unknown): ResidentBonds {
  const out: ResidentBonds = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!residentById(id) || !v || typeof v !== 'object') continue;
    const o = v as Partial<ResidentBond>;
    const int = (x: unknown, d: number) => (typeof x === 'number' && Number.isInteger(x) ? x : d);
    const points = Math.max(0, Math.min(MAX_POINTS, int(o.points, 0)));
    const chats = Array.isArray(o.chats)
      ? [...new Set(o.chats.filter((h): h is number => CHAT_HEARTS.includes(h as number)))]
      : [];
    const errands = cleanErrands(o.errands);
    // 모르는 이름도 남김 (새 버전이 적은 것을 지워 같은 말을 또 하지 않게)
    const news = Array.isArray(o.news)
      ? [...new Set(o.news.filter((x): x is string => typeof x === 'string'))].slice(0, 40)
      : [];
    out[id] = {
      points,
      talkDay: int(o.talkDay, -1),
      // 받은 하트 선물 수는 지금 하트와 따로 둠 (운영자가 친밀도를 낮춰도 같은 선물을 다시 받지 않게)
      gifted: Math.max(0, Math.min(residentHearts(MAX_POINTS), int(o.gifted, 0))),
      ...(chats.length ? { chats } : {}),
      ...(typeof o.bday === 'number' && Number.isInteger(o.bday) ? { bday: o.bday } : {}),
      ...(typeof o.thanked === 'number' && Number.isInteger(o.thanked)
        ? { thanked: o.thanked }
        : {}),
      ...(typeof o.walkDay === 'number' && Number.isInteger(o.walkDay)
        ? { walkDay: o.walkDay }
        : {}),
      ...(typeof o.hiDay === 'number' && Number.isInteger(o.hiDay) ? { hiDay: o.hiDay } : {}),
      ...(Number.isInteger(o.relay) ? { relay: o.relay as number } : {}),
      ...(Number.isInteger(o.relayDone) ? { relayDone: o.relayDone as number } : {}),
      ...(Number.isInteger(o.bouquetDay) ? { bouquetDay: o.bouquetDay as number } : {}),
      ...(Number.isInteger(o.giftDay) ? { giftDay: o.giftDay as number } : {}),
      ...(o.favKnown === true ? { favKnown: true } : {}),
      ...(Number.isInteger(o.favGifts) && (o.favGifts as number) > 0
        ? { favGifts: Math.min(99, o.favGifts as number) }
        : {}),
      ...(o.vaseSent === true ? { vaseSent: true } : {}),
      ...(Number.isInteger(o.replied) && (o.replied as number) > 0
        ? { replied: o.replied as number }
        : {}),
      // 답장 번호 0~3 (residentLetters.ts REPLY_PICKS — 서로 불러 쓰지 않게 수만 적음)
      ...(Number.isInteger(o.replyPick) &&
      (o.replyPick as number) >= 0 &&
      (o.replyPick as number) < 4
        ? { replyPick: o.replyPick as number }
        : {}),
      ...(errands ? { errands } : {}),
      ...(cleanTale(o.tale) ? { tale: cleanTale(o.tale)! } : {}),
      ...(cleanTale2(o.tale2) ? { tale2: cleanTale2(o.tale2)! } : {}),
      ...(cleanPal(o.pal) ? { pal: cleanPal(o.pal)! } : {}),
      ...(Number.isInteger(o.starTold) ? { starTold: o.starTold as number } : {}),
      ...(o.starSaid === true ? { starSaid: true } : {}),
      ...(o.lightSaid === true ? { lightSaid: true } : {}),
      ...(news.length ? { news } : {}),
      ...(Number.isInteger(o.newsDay) ? { newsDay: o.newsDay as number } : {}),
    };
  }
  return out;
}
