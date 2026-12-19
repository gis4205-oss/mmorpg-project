// 축제 날 이야기 (docs/STORY.md 5장): 네 계절 축제(seasonFest.ts) 동안 주민마다 첫날·가운데·마지막 날·다 참 대사,
// 축제마다 한 주민의 부탁(하루 한 번, 그해 처음엔 덤), 축제가 끝나면 낸 사람에게 그 주민의 편지, 네 부탁을 다 들어주면 칭호.
// 진행은 도감 JSON Collection.fest (DB 바뀜 없음). 판정은 서버, 화면은 같은 함수로 도감 줄을 그림
import { festEnd, festStart, festYear, isFestDay, type SeasonFest } from './seasonFest.ts';

export type FestId = SeasonFest['id'];
export const FEST_IDS: readonly FestId[] = ['blossom', 'seaside', 'harvest', 'starlight'];

/** mid2: 가운데 날 둘째 말 (가운데 닷새를 날마다 번갈아 — 같은 말이 닷새 내내 나오지 않게) */
type FestLines = { first: string; mid: string; mid2?: string; last: string; full: string };

/** 축제 → 주민 → 네 줄 */
export const FEST_TALK: Record<FestId, Record<string, FestLines>> = {
  blossom: {
    solip: {
      first: '꽃수레가 나왔어요! 숲 들꽃이 광장 구경을 하는 건 일 년에 딱 한 번이에요.',
      mid: '꽃수레에서 시금치 냄새랑 들꽃 냄새가 섞여요. 봄은 코로 먼저 오나 봐요.',
      mid2: '꽃수레에 들꽃이 늘수록 숲 냄새가 광장까지 와요. 다들 어디서 이렇게 따 왔을까요?',
      last: '오늘이 마지막 날이에요. 시든 꽃은 숲으로 데려가서 흙으로 돌려보낼 거예요.',
      full: '꽃수레가 꽉 찼어요! 바퀴가 꽃에 파묻혀서 안 보일 정도예요.',
    },
    mulgyeol: {
      first: '꽃수레라니, 바다엔 없는 거라 신기해요. 배에도 꽃 한 송이 꽂아 볼까요?',
      mid: '그물 말리다가 꽃수레 보러 왔어요. 갈매기도 몇 번이나 내려앉으려 하던걸요.',
      mid2: '꽃잎이 바람에 날려서 바다까지 갔어요. 오늘은 물 위에도 꽃이 폈어요.',
      last: '벌써 마지막 날이에요? 내일부터 광장이 허전하겠어요.',
      full: '와, 다 찼네요! 바다에서 보면 광장이 꽃밭 같을 거예요.',
    },
    bori: {
      first: '꽃 축제 첫날이에요! 꽃잎 모양 빵을 구웠어요. 먹기 아깝죠?',
      mid: '딸기 하나는 꽃수레에, 하나는 제 입에! 축제니까 괜찮아요.',
      mid2: '꽃향기 맡으며 반죽하면 빵도 꽃처럼 부푸는 것 같아요. 기분 탓이겠죠?',
      last: '마지막 날이라 남은 반죽을 다 털어 꽃빵을 구웠어요. 하나 가져가요!',
      full: '꽃수레가 꽉 찼대요! 오늘 저녁 빵엔 들꽃 꿀을 발라야겠어요.',
    },
    morak: {
      first: '봄 축제엔 시금치나물이 빠지면 섭섭하죠. 식당 앞에 한 접시 내놨어요.',
      mid: '꽃 구경도 좋지만 밥은 먹고 다녀요. 꽃수레는 도망 안 가요.',
      mid2: '봄나물 비빔밥 냄새 맡았어요? 꽃수레 옆에 작은 솥을 걸어 뒀어요.',
      last: '마지막 날엔 봄 감자로 전을 부쳐요. 축제 끝맛은 고소해야 하거든요.',
      full: '꽃수레가 다 찼대요! 오늘 손님들 얼굴이 다 꽃 같네요.',
    },
    neoul: {
      first: '꽃수레가 광장에 나오면 봄 바닷바람도 조금 달아져요.',
      mid: '등대 창에서도 꽃수레가 보여요. 점 하나만큼 작지만 제일 알록달록해요.',
      mid2: '꽃수레 바퀴가 삐걱거려서 기름칠을 해 뒀어요. 축제 내내 잘 굴러갈 거예요.',
      last: '꽃은 져도 씨는 남아요. 내년 봄에도 꽃수레는 또 나올 거예요.',
      full: '다 찼군요. 배 타고 들어오는 사람도 광장 꽃 냄새를 맡겠어요.',
    },
  },
  seaside: {
    solip: {
      first: '광장에 모래성이라니, 숲 사람한텐 모래가 낯설어요. 신발에 자꾸 들어와요.',
      mid: '해초도 잘 말리면 좋은 약이 돼요. 끝나면 모래성 해초 조금 얻어도 될까요?',
      mid2: '모래 속에서 작은 조개껍데기를 주웠어요. 숲에선 못 보는 무늬라 수첩에 그려 뒀어요.',
      last: '마지막 날이에요. 모래성이 허물어지기 전에 눈에 꼭꼭 담아 둘래요.',
      full: '모래성이 다 됐어요! 꼭대기 소라 껍데기가 꼭 버섯 지붕 같아요.',
    },
    mulgyeol: {
      first: '바닷가 축제예요! 오늘은 제가 제일 일찍 일어났어요. 조개도 제일 먼저 캤고요.',
      mid: '성벽엔 해초를 두르면 잘 안 무너져요. 할머니한테 배운 거예요.',
      mid2: '광장까지 모래 나르느라 수레가 몇 번 오갔는지 몰라요. 바다 냄새도 같이 따라왔어요.',
      last: '마지막 날이네요. 끝나면 모래랑 조개껍데기는 제가 바닷가로 돌려줄게요.',
      full: '모래성이 다 찼어요! 이 정도면 파도도 봐줄 거예요.',
    },
    bori: {
      first: '여름 축제 첫날! 소라 모양 빵을 구웠는데 속에 참외 잼이 들었어요.',
      mid: '모래성 보다가 저도 모르게 성 모양 빵을 만들어 버렸어요. 하하.',
      mid2: '모래성 쌓는 분들 드시라고 짭짤한 해초빵을 한 바구니 구워 왔어요!',
      last: '마지막 날이에요! 남은 수박으로 화채를 한 통 만들어 왔어요.',
      full: '다 찼어요! 꼭대기에 제 앞치마를 깃발로 걸어도 될까요?',
    },
    morak: {
      first: '바닷가 축제엔 조개탕이죠. 큰 솥을 걸어 뒀으니 지나가다 한 그릇 해요.',
      mid: '소라는 모래성에 붙이고, 남는 건 저한테 가져와요. 구워 줄게요.',
      mid2: '조개 굽는 냄새가 모래성까지 갔대요. 서두르지 말고 와요, 넉넉해요.',
      last: '마지막 날이라 솥 바닥까지 긁었어요. 국물 한 숟가락씩 다 나눠 먹었어요.',
      full: '모래성이 다 찼대요! 오늘 조개탕은 제가 살게요. …원래 공짜였죠, 참.',
    },
    neoul: {
      first: '광장에 모래성이라니, 바다가 마을까지 놀러 온 것 같아요.',
      mid: '아랫단은 물을 조금 뿌려 다지면 단단해요. 등대 돌 쌓을 때랑 같아요.',
      mid2: '밤에는 모래성 둘레에 작은 등을 놓아 볼까 해요. 등대에서 보면 예쁠 거예요.',
      last: '오늘 밤엔 등대 불을 광장 쪽으로 한 번 돌려서 모래성에 인사할게요.',
      full: '다 찼네요. 등대 위에서 보니 모래성이 작은 등대 같아요.',
    },
  },
  harvest: {
    solip: {
      first: '수확제예요. 숲도 오늘은 솔방울을 잔뜩 떨어뜨려 축하해 줘요.',
      mid: '바구니 속 호박 색이 단풍이랑 똑같아요. 가을은 색을 맞춰 입나 봐요.',
      mid2: '숲에도 수확제가 있어요. 다람쥐들이 도토리를 묻느라 오늘 제일 바빠요.',
      last: '마지막 날이에요. 내년 봄을 위해 씨 몇 알은 꼭 남겨 둬요.',
      full: '바구니가 넘칠 것 같아요! 올해 섬 흙이 정말 애썼네요.',
    },
    mulgyeol: {
      first: '수확제 첫날이에요! 고구마 캐는 게 낚시랑 비슷하대요. 쑥 당기는 맛!',
      mid: '보랏빛 옥수수는 처음 봤어요. 꼭 깊은 바다 색 같아요.',
      mid2: '가을 생선 굽는 냄새엔 집 나간 사람도 돌아온대요. 오늘 몇 마리 구울게요.',
      last: '마지막 날이에요. 바구니 옮길 땐 제 그물에 담아 같이 들어요.',
      full: '다 찼대요! 오늘 저녁은 생선 말고 군고구마로 할래요.',
    },
    bori: {
      first: '드디어 수확제예요! 일 년 중 제 화덕이 제일 바쁜 날이에요. 호박빵 반죽만 세 통이에요!',
      mid: '당근을 갈아 넣으면 빵이 노을 색이 돼요. 오늘 한 판 구워 볼게요.',
      mid2: '수확 바구니 옆에 작은 빵 바구니도 놓아 뒀어요. 일하다 출출하면 하나씩 가져가요!',
      last: '마지막 날엔 바구니 앞에서 다 같이 빵을 쪼개 먹어요. 꼭 와요!',
      full: '바구니가 꽉 찼어요! 이 정도면 겨우내 빵 걱정 없겠어요.',
    },
    morak: {
      first: '수확제 첫날엔 호박수프부터 끓여요. 냄새가 광장까지 가면 축제 시작이에요.',
      mid: '고구마는 굽고, 당근은 볶고, 옥수수는 쪄요. 오늘 식당은 가을 맛 그 자체예요.',
      mid2: '수확제 국엔 다섯 가지 채소가 다 들어가야 해요. 다섯 집처럼요.',
      last: '마지막 날이라 남은 채소로 큰 솥 전골을 끓였어요. 그릇만 들고 와요.',
      full: '바구니가 다 찼대요! 이 재료면 마을 잔칫상도 너끈히 차리겠어요.',
    },
    neoul: {
      first: '수확제가 시작되면 해가 조금씩 짧아져요. 등대 불 켜는 시간도 당겨지고요.',
      mid: '가을 밤바다는 맑아서 불빛이 멀리 가요. 바구니 소식도 멀리 가겠죠.',
      mid2: '손잡이 빠진 바구니가 있어서 새로 깎아 끼웠어요. 이제 무거운 호박도 괜찮아요.',
      last: '마지막 날이네요. 올해도 다들 부지런히 거뒀다고 일지에 적어 둘게요.',
      full: '다 찼군요. 이런 날은 등대 일지 귀퉁이에 별표를 하나 그려요.',
    },
  },
  starlight: {
    solip: {
      first: '별빛 축제예요. 솔방울을 고르다가 제일 동그란 건 몰래 아껴 뒀어요.',
      mid: '동백꽃은 눈 속에서도 빨개요. 트리에 걸면 더 잘 보여요.',
      mid2: '트리에 건 솔방울은 제가 가을에 모아 둔 거예요. 숲 냄새가 광장까지 오죠?',
      last: '마지막 날이에요. 트리에 건 솔방울은 봄에 숲에 다시 뿌려 줄 거예요.',
      full: '꼭대기 별이 켜졌어요! 숲에서 본 어떤 반딧불보다 환해요.',
    },
    mulgyeol: {
      first: '별빛 축제 첫날이에요! 오늘 밤엔 바다 위 별이랑 광장 별을 번갈아 볼래요.',
      mid: '솔방울 걸다가 손이 꽁꽁 얼었어요. 그래도 하나만 더요!',
      mid2: '별빛 축제 밤엔 바다에도 별이 떠요. 물에 비친 거지만, 그래도 별이에요.',
      last: '마지막 날이에요. 별 아래서 새 배 돛을 한 땀 더 꿰맸어요.',
      full: '별이 켜졌어요! 오늘은 바다에서도 광장 별 보고 돌아오겠어요.',
    },
    bori: {
      first: '별빛 축제엔 별 쿠키예요! 반죽을 별 틀로 꾹꾹 찍었어요.',
      mid: '트리 밑은 손이 시려서 갓 구운 빵을 품에 안고 다녀요. 따뜻하거든요!',
      mid2: '별 모양 빵에 꿀을 발랐더니 반짝반짝해요. 트리에 걸고 싶을 정도예요!',
      last: '마지막 날이라 쿠키를 잔뜩 구웠어요. 트리 밑에 둘 테니 하나씩 집어 가요!',
      full: '별이 켜졌어요! 오늘 밤엔 반죽 안 하고 별만 볼래요. …조금만 할래요.',
    },
    morak: {
      first: '제 생일이랑 축제 첫날이 같아요. 오늘은 대접받는 날인데 결국 또 국을 끓이고 있네요.',
      mid: '트리 구경하다 손 시리면 식당에 들어와요. 난롯가 자리 비워 둘게요.',
      mid2: '추운 날엔 단팥죽이죠. 트리 보러 온 손님마다 한 그릇씩 드리고 있어요.',
      last: '마지막 날 밤엔 식당 불을 제일 늦게 끌게요. 트리 보고 들러요.',
      full: '트리 별이 켜졌대요! 오늘 국물엔 별 모양으로 썬 무를 띄웠어요.',
    },
    neoul: {
      first: '별빛 축제가 시작됐네요. 일 년 중 등대 불이 외롭지 않은 일주일이에요.',
      mid: '트리 별이 켜지면 등대랑 광장이 서로 깜빡이며 인사할 거예요.',
      mid2: '트리 꼭대기 별은 제가 달았어요. 등대보다 낮아서 하나도 안 무서웠어요.',
      last: '마지막 날이에요. 이 축제를 적으면 올해 일지가 끝나요.',
      full: '별이 켜졌네요. 오늘 밤엔 제 등대가 광장 별한테 한 수 배워야겠어요.',
    },
  },
};

export type FestPhase = keyof FestLines;

/** 오늘이 축제의 어느 때인지 (다 참 → 첫날 → 마지막 날 → 가운데), 축제가 아니면 null */
export function festPhase(f: SeasonFest, day: number, total: number): FestPhase | null {
  if (!isFestDay(f, day)) return null;
  if (total >= f.goal) return 'full';
  const y = festYear(day);
  if (day === festStart(f, y)) return 'first';
  if (day === festEnd(f, y)) return 'last';
  return 'mid';
}

/** 축제 날 이 주민의 말 (없으면 undefined) */
export function festTalkLine(
  residentId: string,
  f: SeasonFest | null | undefined,
  day: number,
  total: number,
): string | undefined {
  if (!f) return undefined;
  const phase = festPhase(f, day, total);
  if (!phase) return undefined;
  const lines = FEST_TALK[f.id]?.[residentId];
  if (phase === 'mid' && lines?.mid2 && day % 2 === 1) return lines.mid2;
  return lines?.[phase];
}

export interface FestErrand {
  fest: FestId;
  who: string;
  wants: readonly { itemId: string; quantity: number }[];
  ask: string;
  hint: string;
  thanks: string;
  /** 같은 축제 둘째 번부터 */
  again: string;
  /** 그해 처음 들어주면 */
  gift: { itemId: string; quantity: number };
}

/** 들어줄 때마다 친밀도, 그해 처음이면 이만큼 (+ 작은 것) */
export const FEST_ERRAND_POINTS = 10;
export const FEST_ERRAND_FIRST_POINTS = 20;
export const FEST_HELPER_TITLE = '사계절 축제 일손';

export const FEST_ERRANDS: Record<FestId, FestErrand> = {
  blossom: {
    fest: 'blossom',
    who: 'solip',
    wants: [
      { itemId: 'wildflower', quantity: 2 },
      { itemId: 'moss_bloom', quantity: 1 },
    ],
    ask: '꽃수레 손잡이에 화관을 걸고 싶은데, 들꽃 둘이랑 이끼꽃 하나가 모자라요. 구해다 줄래요?',
    hint: '이끼꽃은 그늘진 숲 바위 옆에 숨어 있어요. 고개를 숙이고 찾아봐요.',
    thanks: '고마워요! 이끼꽃을 가운데 두니 화관이 숲 한 조각 같아요. 이건 답례예요.',
    again: '어제 화관이 벌써 시들해져서요. 오늘 것도 같이 엮어요. 손이 빨라졌네요!',
    gift: { itemId: 'berry_juice', quantity: 1 },
  },
  seaside: {
    fest: 'seaside',
    who: 'mulgyeol',
    wants: [
      { itemId: 'seaweed', quantity: 2 },
      { itemId: 'conch', quantity: 1 },
    ],
    ask: '모래성 둘레에 해초로 물결 띠를 두르려고요. 해초 둘이랑 꼭대기에 얹을 소라 하나만 있으면 돼요!',
    hint: '소라는 바닷가 바위 쪽에 잘 숨어 있어요. 파도 빠질 때 봐요.',
    thanks: '됐다! 이제 모래성이 바다 옷을 입었어요. 이거 받아요, 제가 아껴 쓰는 미끼예요.',
    again: '밤사이 띠가 조금 흘러내렸어요. 오늘도 같이 감아요. 매듭은 제가 묶을게요!',
    gift: { itemId: 'bait', quantity: 3 },
  },
  harvest: {
    fest: 'harvest',
    who: 'bori',
    wants: [
      { itemId: 'pumpkin', quantity: 1 },
      { itemId: 'sweet_potato', quantity: 1 },
      { itemId: 'carrot', quantity: 1 },
    ],
    ask: '마지막 날 다 같이 쪼개 먹을 큰 수확 빵을 굽고 있어요. 호박, 고구마, 당근 하나씩만 보태 줄래요?',
    hint: '섬 밭에서 거둔 것도 좋고, 장터에서 사 온 것도 좋아요. 빵은 안 가려요!',
    thanks: '반죽에 다 들어갔어요! 빵이 노을빛으로 부풀겠어요. 남은 호박으로 끓인 수프, 가져가요.',
    again: '빵이 하나로는 모자랄 것 같아요. 한 판 더 구울게요. 역시 든든한 짝꿍이에요!',
    gift: { itemId: 'pumpkin_soup', quantity: 1 },
  },
  starlight: {
    fest: 'starlight',
    who: 'neoul',
    wants: [
      { itemId: 'pinecone', quantity: 2 },
      { itemId: 'copper_bar', quantity: 1 },
    ],
    ask: '트리 꼭대기 별이 바람에 자꾸 기울어서요. 구리 주괴 하나로 받침을 만들고, 솔방울 둘로 괴면 될 것 같아요.',
    hint: '구리 주괴는 화로에서 구리 광석을 녹이면 나와요. 솔방울은 숲에 많고요.',
    thanks:
      '별이 똑바로 섰어요. 등대에서도 반듯하게 보이겠네요. 모락 씨가 끓여 준 잣죽인데, 같이 나눠요.',
    again: '오늘 바람이 세서 한 번 더 단단히 괴어 둘게요. 덕분에 밤새 마음이 놓여요.',
    gift: { itemId: 'pine_nut_porridge', quantity: 1 },
  },
};

/** 도감 JSON에 남는 축제 부탁 진행 */
export type FestProgress = {
  /** 한 번이라도 들어준 축제 */
  done?: FestId[];
  /** 축제 → 마지막으로 처음 보상을 받은 해 */
  years?: Partial<Record<FestId, number>>;
  /** 마지막으로 들어준 게임 날짜 (하루 한 번) */
  day?: number;
};

export type FestErrandStep =
  | { kind: 'ask'; line: string }
  | { kind: 'deliver'; errand: FestErrand; first: boolean; line: string };

/**
 * 축제 날 그 주민의 부탁: 가방에 다 있으면 건넴(deliver), 모자라면 부탁·귀띔(시마다 번갈아 — 다른 날 이야기도 들리게),
 * 오늘 들어줬거나 축제가 아니거나 그 주민이 아니면 null
 */
export function festErrandStep(
  f: SeasonFest | null | undefined,
  residentId: string,
  day: number,
  hour: number,
  p: FestProgress | undefined,
  count: (itemId: string) => number,
): FestErrandStep | null {
  if (!f || !isFestDay(f, day)) return null;
  const e = FEST_ERRANDS[f.id];
  if (!e || e.who !== residentId || p?.day === day) return null;
  if (e.wants.every((w) => count(w.itemId) >= w.quantity)) {
    const first = p?.years?.[f.id] !== festYear(day);
    return { kind: 'deliver', errand: e, first, line: first ? e.thanks : e.again };
  }
  if (hour % 2 === 1) return null;
  return { kind: 'ask', line: day % 2 ? `${e.ask} ${e.hint}` : e.ask };
}

/** 부탁을 들어준 뒤의 진행 */
export function festErrandDone(
  p: FestProgress | undefined,
  f: SeasonFest,
  day: number,
): FestProgress {
  const done = p?.done ?? [];
  return {
    done: done.includes(f.id) ? done : [...done, f.id],
    years: { ...p?.years, [f.id]: festYear(day) },
    day,
  };
}

/** 네 축제 부탁을 다 들어봤는지 (칭호) */
export const allFestErrandsDone = (p: FestProgress | undefined) =>
  FEST_IDS.every((id) => p?.done?.includes(id));

export function cleanFestProgress(raw: unknown): FestProgress | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as { done?: unknown; years?: unknown; day?: unknown };
  const out: FestProgress = {};
  if (Array.isArray(r.done)) {
    const done = FEST_IDS.filter((id) => (r.done as unknown[]).includes(id));
    if (done.length) out.done = done;
  }
  if (r.years && typeof r.years === 'object') {
    const years: Partial<Record<FestId, number>> = {};
    for (const id of FEST_IDS) {
      const y = (r.years as Record<string, unknown>)[id];
      if (typeof y === 'number' && Number.isInteger(y) && y >= 0) years[id] = y;
    }
    if (Object.keys(years).length) out.years = years;
  }
  if (typeof r.day === 'number' && Number.isInteger(r.day) && r.day >= 0) out.day = r.day;
  return Object.keys(out).length ? out : undefined;
}

/** 축제가 끝나면 낸 사람에게 부탁 주민이 보내는 편지 (정산과 한 트랜잭션, 물건 없음) */
export const FEST_LETTERS: Record<FestId, string> = {
  blossom:
    '꽃 축제 동안 꽃수레에 꽃을 꽂아 줘서 고마워요. 시든 꽃잎은 숲 가장자리 흙에 묻어 두었어요. 내년 봄 그 자리에서 무엇이 올라올지 같이 보러 가요. 그때까지 숲길은 제가 잘 지키고 있을게요.',
  seaside:
    '오늘 아침 모래성 모래랑 조개껍데기를 바닷가에 돌려주고 왔어요. 파도가 금방 데려가는데, 이상하게 하나도 아쉽지 않았어요. 같이 쌓은 건 바다도 기억해 줄 거예요. 다음 여름에도 제일 먼저 조개 캐러 나와요!',
  harvest:
    '바구니에 보태 준 것, 마지막 날 큰 빵에 다 들어갔어요! 빵을 쪼갤 때 모두 "와" 하던 소리가 아직 귀에 남아요. 오늘 아침에도 남은 반죽으로 작은 빵을 구웠어요. 지나가다 빵 냄새가 나면 그건 당신 몫이에요.',
  starlight:
    '별빛 트리에 장식을 걸어 줘서 고마워요. 어젯밤 일지 마지막 줄에 "광장 별이 등대보다 환했음"이라고 적었어요. 한 해 일지를 이렇게 끝내는 건 처음이에요. 새해에도 바다 쪽 하늘이 맑기를 빌게요.',
};
