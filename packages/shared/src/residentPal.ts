// 단짝 이웃 (docs/GAME_DATA.md 19장, 게임 저장소 docs/BESTIE_DESIGN.md): 하트 다섯을 채운 주민이 전에 한 약속을 정말로 지키는 하루.
// 약속 꺼내기 → 준비 하나 → 준비 둘 → 약속의 하루, 게임 하루에 한 걸음. 진행은 ResidentBond.pal (DB 칸 바꿈 없음).
// 날짜는 모두 게임 날짜(absoluteDay). 자리가 아니라 시각·날씨만 봄. 골드·친밀도·능력치 보상 없음 (꾸미기 하나와 첫 단짝의 칭호만).
import { residentHearts, RESIDENT_MAX_HEARTS } from './residents.ts';
import type { ResidentBond, ResidentBonds } from './residents.ts';
import type { TaleNeed } from './residentTales.ts';
import { baseItemId, itemById } from './items.ts';
import { josa } from './josa.ts';
import type { Weather } from './weather.ts';

/** 단짝이 한 명이라도 생기면 받는 칭호 (다섯을 모으는 칭호는 두지 않음 — 우정이 모으기 목록이 되지 않게) */
export const PAL_TITLE = '약속을 지킨 사람';
/** 단짝의 말: 게임 사흘에 한 번 */
export const PAL_SAY_DAYS = 3;
/** 날씨가 필요한 날: 게임 닷새를 기다려도 오지 않으면 아무 날씨에나 */
export const PAL_WAIT_DAYS = 5;

/** 진행 (Prisma JSON에 넣으려면 interface가 아닌 type) */
export type PalProgress = {
  /** 1 약속을 꺼냄 · 2 준비 하나 · 3 준비 둘 · 4 단짝 이웃 */
  n: 1 | 2 | 3 | 4;
  /** 마지막으로 나아간 게임 날짜 */
  day: number;
  /** 준비에서 고른 것: 솔잎 풀 id · 물결 글씨 색 번호 · 보리 작물 id · 모락 요리 id */
  pick?: string;
  /** 너울: 바닷가에서 등대 불빛을 보고 옴 */
  seen?: 1;
  /** 약속의 하루에 고른 말 (0~2) */
  c?: number;
  /** 단짝의 물건을 받음 */
  g?: 1;
  /** 마지막으로 단짝의 말을 한 게임 날짜와 다음에 할 말 번호 */
  said?: number;
  i?: number;
  /** 마지막으로 함께 걸은 게임 날짜 */
  walk?: number;
  /** 마지막으로 내 섬에 놀러 온 게임 날짜 (residentVisit.ts) */
  visit?: number;
  /** 기념일 편지를 보낸 마지막 해 (단짝이 된 지 몇 해째) */
  year?: number;
};

/** 지금 형편 (서버가 채움) */
export interface PalFacts {
  day: number;
  hour: number;
  weather: Weather;
  /** 어제 비가 왔는지 (솔잎) */
  rainedYesterday: boolean;
  /** 도감에 오른 물건 */
  found: readonly string[];
  /** 말을 걸 때 든 물건 */
  held?: string;
  count: (itemId: string) => number;
}

interface PalOption {
  text: string;
  reply: string;
}

/** 준비 하나 (주민마다 다른 일) */
export type PalPrep =
  /** 재료 가져다주기: 모자라면 hint, 다 있으면 건네고 done */
  | { kind: 'items'; needs: readonly TaleNeed[]; hint: string; done: string; todo: string }
  /** 셋 중 하나 고르기: 풀이면 도감에서(grass), 아니면 정해진 셋 */
  | { kind: 'pick'; question: string; from: 'grass' | readonly PalOption[]; todo: string }
  /** 들고 온 물건 보여 주기 (작물·요리) */
  | {
      kind: 'bring';
      match: 'crop' | 'food';
      hint: string;
      question: (name: string) => string;
      yes: string;
      no: PalOption;
      done: (name: string) => string;
      todo: string;
    }
  /** 말 걸기만 (시각이 정해진 것은 from~to 시) */
  | { kind: 'talk'; from?: number; to?: number; hint?: string; done: string; todo: string }
  /** 바닷가에서 등대 불빛 보고 오기 */
  | { kind: 'light'; hint: string; done: string; todo: string };

export interface PalDef {
  /** 꾸미기 id */
  gift: string;
  /** 가방이 차서 나중에 줄 때 한마디 */
  giftLine: string;
  /** 약속 꺼내기 */
  promise: string;
  prep: readonly [PalPrep, PalPrep];
  day: {
    /** 약속의 하루 시각 (from 이상 to 미만, 자정을 넘을 수 있음) */
    from: number;
    to: number;
    /** 날씨: fair 맑거나 바람 · afterRain 비 오는 날이나 그다음 날 · 없으면 아무 날 */
    sky?: 'fair' | 'afterRain';
    /** 아직 때가 아닐 때 */
    hint: string;
    /** 도감·알림: 언제 누구에게 */
    todo: string;
  };
  scene: {
    place: string;
    open: string;
    /** 기다리던 날씨가 끝내 안 온 날의 첫마디 */
    anyway?: string;
    lines: readonly ((pick: string) => string)[];
    question: string;
    options: readonly [PalOption, PalOption, PalOption];
    after: readonly ((pick: string) => string)[];
  };
  /** 단짝이 된 뒤의 말 여섯 (차례로). 셋짜리는 약속의 하루에 고른 말에 따라 */
  talks: readonly (string | ((pick: string) => string) | readonly [string, string, string])[];
  /** 지난 약속의 말 → 다녀온 뒤의 말 */
  after: Readonly<Record<string, string>>;
  walk: {
    ask: string;
    yes: string;
    no: string;
    mids: readonly [string, string];
    end: string;
  };
}

/** 솔잎 수첩에 그릴 풀: 도감에 오른 것 가운데 앞의 셋 (드문 것부터, 모자라면 흔한 것으로 채움) */
export const PAL_GRASS: readonly string[] = [
  'camellia',
  'water_parsley',
  'moss_bloom',
  'reed',
  'wildflower',
  'wild_berry',
];
const GRASS_COUNT = 3;
export function palGrass(found: readonly string[]): string[] {
  const have = PAL_GRASS.filter((id) => found.includes(id));
  const rest = [...PAL_GRASS].reverse().filter((id) => !have.includes(id));
  return [...have, ...rest].slice(0, GRASS_COUNT);
}

/** 파도소리호 글씨 색 (고른 번호가 이름판 rot의 뜻과 같음 — 이름판은 돌리면 색이 바뀜) */
export const PAL_COLORS = ['노을색', '바다색', '등불색'] as const;

const nameOf = (id: string) => itemById(id)?.name ?? id;
const eul = (s: string) => `${s}${josa(s, '을')}`;
/** 고른 것의 이름 (물결은 글씨 색) */
export const palPickName = (residentId: string, pick: string | undefined): string =>
  pick === undefined
    ? ''
    : residentId === 'mulgyeol'
      ? (PAL_COLORS[Number(pick)] ?? PAL_COLORS[0])
      : nameOf(pick);

export const RESIDENT_PALS: Readonly<Record<string, PalDef>> = {
  solip: {
    gift: 'pal_page',
    giftLine: '그날 그린 장을 액자에 넣었어요. 수첩에는 제가 똑같이 베껴 뒀고요.',
    promise:
      '비밀 자리 얘기, 기억하죠? 비 온 아침에 같이 가기로 한 거요. 이제 진짜 날을 잡아요. 그날은 비워 둘게요.',
    prep: [
      {
        kind: 'pick',
        question: '수첩에 자리가 하나 비어 있어요. 둘이 채울 풀은 당신이 골라 줘요. 뭐가 좋을까요?',
        from: 'grass',
        todo: '수첩에 그릴 풀 고르기 — 솔잎에게 말을 걸어요',
      },
      {
        kind: 'items',
        needs: [{ itemId: 'reed', quantity: 2 }],
        hint: '바구니 손잡이가 떨어졌어요. 갈대 두 줄기면 새로 감을 수 있는데, 가는 길에 보이면 부탁해요.',
        done: '손잡이 감는 동안 옆에 있어 줘서 심심하지 않았어요. 바구니도 됐고, 이제 하늘만 기다리면 돼요.',
        todo: '바구니 손잡이에 감을 갈대 2개를 솔잎에게',
      },
    ],
    day: {
      from: 6,
      to: 10,
      sky: 'afterRain',
      hint: '이끼가 제 색을 내려면 비가 다녀가야 해요. 비 오는 날이나 그다음 날, 아침 열 시 전에 와 줘요.',
      todo: '비 오는 날이나 그다음 날 아침(06~10시)에 솔잎에게',
    },
    scene: {
      place: '비밀 채집 자리',
      open: '쉿, 여기서부터는 발끝으로요. 이 덤불만 밀면… 봐요. 비가 다녀간 자리예요.',
      anyway: '비는 끝내 안 왔네요. 괜찮아요. 하늘이 어떻든 약속은 약속이죠. 이 덤불만 밀면 돼요.',
      lines: [
        () => '여기 앉아요. 이 시간엔 아무도 안 지나가요. 저도 여기선 말수가 줄어요.',
        (p) => `찾았다. ${nameOf(p)}, 저기 돌 밑에요. 저는 잎을 그릴 테니까, 당신은 줄기를 그려요.`,
      ],
      question: '빈칸이 하나 남았어요. 여기엔 뭘 남길까요?',
      options: [
        { text: '오늘 날짜요', reply: '좋아요. 나중에 펼치면 오늘 냄새가 날 거예요.' },
        { text: '우리 둘이 앉은 모습이요', reply: '그럼 수첩 속에서도 계속 앉아 있겠네요.' },
        {
          text: '비밀 자리니까 비워 둬요',
          reply: '하하, 맞아요. 적으면 비밀이 아니죠. 점 하나만 찍어 둘게요.',
        },
      ],
      after: [
        () =>
          '줄기가 조금 휘었네요. 저는 이쪽이 더 마음에 들어요. 진짜 풀도 똑바로는 안 자라거든요.',
        () =>
          '이 장은 가져가요. 저는 베껴 둘게요. 돌아가는 길은 당신이 앞장서요. 이제 아는 길이잖아요.',
      ],
    },
    talks: [
      '비밀 자리에 또 다녀왔어요. 우리가 밀었던 덤불, 아직 조금 벌어져 있더라고요.',
      '당신이 그린 줄기를 따라 그려 봤는데, 저는 그렇게 안 휘어져요. 어떻게 한 거예요?',
      [
        '수첩에 적은 그 날짜, 펼칠 때마다 손끝으로 한 번 짚어 봐요.',
        '수첩에 그린 우리요, 다시 보니 제가 저만 너무 크게 그렸어요. 다음엔 당신을 크게 그릴게요.',
        '수첩에 찍은 점을 보고 모락 씨가 이게 뭐냐고 물었어요. 후추라고 했어요.',
      ],
      '오늘은 바구니에 아무것도 안 담았어요. 그냥 걷기만 했어요. 그런 날도 있어야죠.',
      '선생님께 같이 풀 그리는 사람이 생겼다고 썼어요. 답장은 한 줄이었어요. "줄기는 그 사람한테 맡겨라."',
      '숲에서 모르는 풀을 보면 이제 이름 찾기보다 먼저, 이걸 보여 줘야지 하는 생각이 들어요.',
    ],
    after: {
      '제 비밀 채집 자리, 언젠가 알려 줄게요.':
        '비밀 자리 이끼가 그새 손가락 한 마디 자랐어요. 우리가 앉았던 데만 납작하고요.',
    },
    walk: {
      ask: '저쪽 그늘까지 같이 걸을래요? 급한 일 없으면요.',
      yes: '좋아요. 걸음은 당신한테 맞출게요. 저는 발밑을 볼 테니까요.',
      no: '그래요. 저는 이 근처에 있을게요.',
      mids: [
        '잠깐만요… 아, 그냥 나뭇잎이네요. 벌레인 줄 알았어요.',
        '이 길 돌 틈에도 풀이 살아요. 밟히는 자리인데 해마다 나와요. 대단하죠?',
      ],
      end: '여기까지 할까요? 천천히 걸으니까 마을이 꽤 넓네요. 고마워요.',
    },
  },
  mulgyeol: {
    gift: 'pal_plate',
    giftLine: '이름판 가져가요! 하나는 배에, 하나는 당신 집에요.',
    promise:
      '그 배요, 이제 먼 데까지 나가도 끄떡없어요. 뱃머리 자리, 아직 비워 뒀어요. 섬 한 바퀴, 진짜로 가요!',
    prep: [
      {
        kind: 'items',
        needs: [{ itemId: 'wood', quantity: 3 }],
        hint: '배에 이름판을 달고 싶어요. 나무 세 토막만 구해 줄래요? 깎는 건 제가 할게요!',
        done: '이거면 넉넉해요! 할머니가 그러셨어요. 이름판 없는 배는 바다가 못 부른다고요. 깎아 둘 테니까 내일 봐요!',
        todo: '이름판을 깎을 나무 3개를 물결에게',
      },
      {
        kind: 'pick',
        question: '이름판 다 깎았어요! 손가락은 두 번 찔렸고요. 글씨는 무슨 색으로 칠할까요?',
        from: [
          {
            text: PAL_COLORS[0],
            reply: '노을색! 저녁에 들어올 때 하늘이랑 이어져 보이겠어요. 칠이 마르면 바로 띄워요!',
          },
          {
            text: PAL_COLORS[1],
            reply:
              '바다색! 물에 젖으면 글씨가 숨겠는데요? 하하, 그것도 좋아요. 칠이 마르면 바로 띄워요!',
          },
          {
            text: PAL_COLORS[2],
            reply: '등불색! 너울 씨가 멀리서도 알아보겠어요. 칠이 마르면 바로 띄워요!',
          },
        ],
        todo: '이름판 글씨 색 고르기 — 물결에게 말을 걸어요',
      },
    ],
    day: {
      from: 17,
      to: 20,
      sky: 'fair',
      hint: '둘이 타려면 파도가 순해야 해요. 맑거나 바람 부는 날, 저녁 다섯 시부터 여덟 시 사이에 와요!',
      todo: '맑거나 바람 부는 날 저녁(17~20시)에 물결에게',
    },
    scene: {
      place: '파도소리호 뱃머리',
      open: '자, 발 조심하고요! 뱃머리는 흔들려도 제일 잘 보이는 자리예요.',
      anyway:
        '하늘은 좀 궂어도 물은 순해요. 할머니가 바다는 기다려 준댔는데, 우리는 그만 기다려요. 타요!',
      lines: [
        (p) =>
          `이름판 보여요? ${palPickName('mulgyeol', p)} 글씨요. 부두 사람들이 벌써 세 번이나 소리 내서 읽고 갔어요.`,
        () => '여기서 보면 마을이 한 손에 들어오죠. 혼자 볼 땐 몰랐는데, 둘이 보니까 크네요.',
      ],
      question: '돛줄은 제가 잡을게요. 한 바퀴 도는 동안 뱃머리에선 뭘 할래요?',
      options: [
        {
          text: '물보라를 맞을래요',
          reply: '하하하! 흠뻑 젖었잖아요! 그 자리 앉으면 다 그래요. 저도 첫날 모자를 빨았어요.',
        },
        {
          text: '집집마다 손을 흔들래요',
          reply: '어, 저기 보리 씨 아니에요? 빵을 들고 흔드는 것 같은데요? 저거 우리 거 아닐까요?',
        },
        {
          text: '가만히 파도 소리를 들을래요',
          reply: '…그래서 이 배 이름이 파도소리호예요. 할머니도 늘 그렇게 앉아 계셨대요.',
        },
      ],
      after: [
        () => '돌아오는 건 금방이네요. 그래도 한 바퀴는 한 바퀴예요. 약속 지켰어요!',
        () =>
          '이름판은 하나 더 깎아 뒀어요. 배는 한 척이지만 이름은 나눠 가져도 되잖아요. 가져가요!',
      ],
    },
    talks: [
      '뱃머리에 소금꽃이 폈어요. 닦으려다가 말았어요. 우리가 나갔다 온 자국이잖아요.',
      '할머니한테 우리 얘기를 했더니 대뜸 "멀미는 안 하더냐?" 하시던데요?',
      [
        '물보라 맞은 옷은 다 말랐어요? 저는 모자에서 아직도 소금이 떨어져요!',
        '그날 손 흔든 거, 마을 사람들이 다 봤대요. 요즘은 배만 뜨면 다들 먼저 흔들어요!',
        '가끔 돛을 내리고 가만히 들어 봐요, 그날처럼요. 근데 저는 금방 입이 근질거려요!',
      ],
      '오늘은 혼자 반 바퀴만 돌고 왔어요. 나머지 반은 남겨 뒀어요. 심심할 때 같이 돌려고요!',
      '어제 그물에 장화가 걸렸어요. 한 짝이요. 다른 한 짝도 걸리면 신어 볼래요?',
      '큰 파도 만난 날이요, 이제 꿈에 잘 안 나와요. 대신 뱃머리에서 본 마을 불빛이 나와요.',
    ],
    after: {
      '언젠가 제 배로 같이 섬 한 바퀴 돌아요. 뱃머리 자리는 당신 거예요. 약속이에요.':
        '뱃머리 방석, 그대로 뒀어요. 한 번 앉은 자리는 앉은 사람 자리예요!',
      '다음엔 같이 선착장 끝까지 가 봐요.':
        '선착장 끝에 서면 우리가 돈 길이 다 보여요. 생각보다 멀리 갔더라고요!',
    },
    walk: {
      ask: '땅에서도 한 바퀴 어때요? 배는 쉬게 두고요!',
      yes: '좋아요! 땅은 안 흔들리니까 오히려 어색하네요.',
      no: '알았어요! 물때 보면서 기다릴게요.',
      mids: [
        '바람이 슬슬 도네요. 내일은 입질이 좀 있겠어요!',
        '저 지붕 위 갈매기, 저 보고 있는 거 맞죠? 점심에 생선 먹은 거 들켰나 봐요.',
      ],
      end: '다 왔다! 배로는 금방인데 걸으니까 얘기가 길어져서 좋네요.',
    },
  },
  bori: {
    gift: 'pal_mold',
    giftLine: '빵틀을 하나 맞췄어요! 손잡이가 양쪽에 있어서 둘이 잡아야 해요.',
    promise:
      '빵 축제 말이에요, 열려면 연습부터 해야죠! 새 빵 첫 판, 우리 둘이 구워요. 화덕은 제가 비워 둘게요!',
    prep: [
      {
        kind: 'bring',
        match: 'crop',
        hint: '빵에 뭘 넣을지는 당신이 골라요! 작물 하나를 들고 와서 보여 줘요. 그게 빵 이름이 될 거예요.',
        question: (n) => `${n}요? 이름부터 맛있는데요! 우리 빵, 이걸로 할까요?`,
        yes: '네, 이걸로 해요',
        no: { text: '다른 걸 가져올게요', reply: '좋아요, 천천히 골라요. 화덕은 어디 안 가요!' },
        done: (n) =>
          `그럼 오늘부터 이름은 "${n}빵"이에요! 반죽은 밤에 재워야 하니까, 내일 밤 아홉 시 넘어서 잠깐 들러 줄래요?`,
        todo: '빵에 넣을 작물 하나를 손에 들고 보리에게',
      },
      {
        kind: 'talk',
        from: 21,
        to: 6,
        hint: '반죽은 밤에 자야 커요. 아홉 시 넘어서 들러 줘요. 천을 같이 덮어 줄 손이 필요하거든요!',
        done: '쉿, 반죽이 자요. 여기 천 끝을 같이 잡아요. 하나, 둘… 됐다! 이제 아침까지 아무도 깨우면 안 돼요.',
        todo: '밤(21~06시)에 보리에게 들러 반죽 덮기',
      },
    ],
    day: {
      from: 6,
      to: 9,
      hint: '첫 판은 아침에 구워야죠! 여섯 시부터 아홉 시 사이에 와요. 반죽은 매일 밤 새로 재워 둘게요.',
      todo: '아침(06~09시)에 보리에게',
    },
    scene: {
      place: '빵집 화덕 앞',
      open: '왔다! 소매 걷어요. 반죽이 밤새 두 배가 됐어요. 천을 잘 덮어 준 덕이에요.',
      lines: [
        (p) =>
          `${eul(nameOf(p))} 이렇게 콕콕 넣고요. 욕심내면 빵이 무거워서 못 일어나요. 딱 이만큼만!`,
        () => '자, 넣습니다! …지금부터가 제일 길어요. 화덕 앞에선 시계가 천천히 가거든요.',
      ],
      question: '앗, 한쪽이 벌써 까매져요! 어떡하죠?',
      options: [
        {
          text: '지금 꺼내요!',
          reply: '휴! 까만 데는 제가 먹을게요. 저는 거기가 제일 좋더라고요. 진짜예요!',
        },
        {
          text: '조금만 더 기다려요',
          reply: '…하하, 까만 데가 두 군데가 됐어요. 그래도 속은 완벽해요!',
        },
        { text: '돌려서 구워요', reply: '오! 그거예요, 그거! 저는 급하면 꼭 그걸 까먹거든요.' },
      ],
      after: [
        (p) => `"${nameOf(p)}빵" 첫 판 나왔습니다! 반 나눠요. 큰 쪽이 당신 거예요.`,
        () =>
          '이 빵틀은 가져가요. 손잡이가 양쪽에 있어서 둘이 잡아야 해요. 축제 날에도 옆에 서 줄 거죠?',
      ],
    },
    talks: [
      '첫 판은 원래 조금 타요. 우리 첫 판도 그랬죠? 그래서 더 맛있었어요.',
      (p) =>
        `오늘 손님이 "${nameOf(p)}빵" 있냐고 물었어요. 소문이 났나 봐요! 저는 아무한테도 말 안 했는데… 아, 세 명한테만 했어요.`,
      [
        '오늘은 한쪽이 까매지기 전에 딱 꺼냈어요! 그날 배운 거예요.',
        '"조금만 더"를 세 번 했더니 오늘 판은 숯이 됐어요. 하하, 우리 둘 다 너무 잘 기다려요.',
        '돌려 굽기, 이제 급해도 안 까먹어요! 까만 데가 그리울 정도예요.',
      ],
      '축제 현수막 글씨를 연습하는데 자꾸 "빵"만 커져요. 그냥 그대로 둘까요?',
      '반죽 덮는 천에 밀가루 손자국 네 개가 그대로 있어요. 빨기 아까워서 새 천을 꺼냈어요.',
      '오늘 빵을 망쳤는데 하나도 안 속상했어요. 이거 얘기해 주면 웃겠다, 그 생각이 먼저 났거든요.',
    ],
    after: {
      '새 빵 레시피는 당신한테 제일 먼저 알려 줄게요. 비밀이에요.':
        '우리 빵 레시피는 반죽통 뚜껑 안쪽에 적어 뒀어요. 거기 있는 거 아는 사람, 둘이에요!',
      '같이 밭 구경 가도 돼요?':
        '당신 밭에서 온 걸로 구운 날은 손님들이 먼저 알아봐요. 냄새가 다르대요!',
    },
    walk: {
      ask: '빵 식히는 동안 한 바퀴 어때요? 딱 식을 만큼만요!',
      yes: '가요! 앞치마는 그냥 하고 갈래요. 벗으면 밀가루가 날려서요.',
      no: '그래요! 식으면 하나 남겨 둘게요.',
      mids: [
        '킁킁… 모락 씨네 국 냄새다. 오늘은 조개네요. 맞죠?',
        '하늘 봐요, 저 구름 식빵 같지 않아요? 저는 배고프면 다 식빵으로 보여요.',
      ],
      end: '아차, 빵! 다 식었겠다. 덕분에 잘 걸었어요!',
    },
  },
  morak: {
    gift: 'pal_bowl',
    giftLine: '짝꿍 그릇이에요. 하나는 제 부엌에 걸려 있어요.',
    promise:
      '육수 비법 알려 준다고 했죠? 말로는 안 돼요. 불 앞에 같이 서 봐야 알아요. 문 닫은 뒤에 하루, 비워 둘게요.',
    prep: [
      {
        kind: 'bring',
        match: 'food',
        hint: '비법을 넘기기 전에 입맛부터 봐야죠. 자신 있는 요리 하나, 손에 들고 와서 맛보게 해 줘요.',
        question: (n) => `${n}네요. 제가 맛 좀 봐도 될까요?`,
        yes: '네, 드셔 보세요',
        no: { text: '이건 말고요', reply: '하하, 알았어요. 제일 자신 있는 걸로 들고 와요.' },
        done: (n) =>
          `…음. ${n}, 간이 솔직하네요. 서두른 맛이 아니에요. 합격! 내일은 재료 얘기를 해요.`,
        todo: '자신 있는 요리 하나를 손에 들고 모락에게',
      },
      {
        kind: 'items',
        needs: [
          { itemId: 'clam', quantity: 1 },
          { itemId: 'seaweed', quantity: 1 },
        ],
        hint: '육수엔 조개 하나랑 해초 하나면 돼요. 비싼 거 말고, 바닷가에서 주운 걸로요.',
        done: '조개는 소금물에 담가 두고, 해초는 창가에 걸어 둘게요. 이제 문 닫는 시간만 기다려요.',
        todo: '육수에 넣을 조개 1개와 해초 1개를 모락에게',
      },
    ],
    day: {
      from: 21,
      to: 24,
      hint: '육수는 손님 다 가고 나서 끓여요. 밤 아홉 시부터 열두 시 사이에 와요.',
      todo: '밤(21~24시)에 모락에게',
    },
    scene: {
      place: '문 닫은 식당 부엌',
      open: '문 잠갔어요. 이제 이 부엌엔 우리랑 냄비뿐이에요. 저기 까만 냄비요? 처음 태운 거예요. 인사해요.',
      lines: [
        () =>
          '조개랑 해초를 넣고, 끓기 전에 해초만 먼저 건져요. 이제 불을 줄이고요. 보글보글 말고 보글… 보글… 이 소리요. 들려요?',
        (p) =>
          `그날 ${nameOf(p)} 먹어 보고 알았어요. 음식 앞에서 딴생각 안 하는 사람이구나. 그래서 알려 주는 거예요.`,
      ],
      question: '자, 이제 하나만 더 넣으면 끝이에요. 뭘 것 같아요?',
      options: [
        {
          text: '소금이요',
          reply: '아깝다! 소금은 조개가 벌써 넣었어요. 정답은 "뚜껑 닫고 기다리기"예요.',
        },
        { text: '기다리는 시간이요', reply: '…어떻게 알았어요? 그거예요. 다들 소금이라고 하는데.' },
        {
          text: '잘 모르겠어요',
          reply: '하하, 저는 그 대답이 제일 좋아요. 모르면 안 서두르거든요. 정답은 기다리기예요.',
        },
      ],
      after: [
        () => '자, 한 그릇. 창가 등 밑에서 먹어요. 우리 식당에서 제일 늦게 꺼지는 자리예요.',
        () =>
          '이 그릇은 짝이 있어요. 하나는 여기 걸어 두고, 하나는 당신이 가져가요. 배고프면 들고 와요.',
      ],
    },
    talks: [
      '어제 간을 보려고 그릇을 꺼냈는데, 두 개를 꺼냈더라고요. 버릇 참 빨리 들어요.',
      '솔잎 씨가 국물 맛이 달라졌대요. 저는 그대로 끓였는데. 같이 저은 냄비라 그런가 봐요.',
      [
        '오늘도 소금 통에 손이 갔다가 멈췄어요. "소금이요!" 하던 얼굴이 생각나서 혼자 웃었네요.',
        '손님이 비법이 뭐냐길래 "우리 단골은 한 번에 맞혔다"고 자랑했어요.',
        '모르면 모른다고 하는 사람이 요리도 잘해요. 저는 그걸 냄비 세 개 태우고 알았죠.',
      ],
      '메뉴판에 "오늘의 국: 기다린 국"이라고 썼더니 다들 그게 뭐냐고 물어요. 우리는 알죠?',
      (p) =>
        `${nameOf(p)}, 저도 따라 해 봤어요. 그 맛이 안 나요. 뭘 빠뜨렸는지 다음에 와서 좀 봐 줘요.`,
      '밥은 먹었어요? …아니, 말로 말고요. 배에서 나는 소리가 더 정확해요.',
    ],
    after: {
      '식당 문 닫은 뒤에 둘이서 맛보는 새 요리가 제일 맛있어요.':
        '문 닫은 부엌에 국자를 하나 더 걸어 뒀어요. 누구 건지 알죠?',
    },
    walk: {
      ask: '국 올려 놓고 나왔어요. 끓을 때까지 좀 걸을래요?',
      yes: '좋아요. 불은 제일 약하게 해 놨으니까 걱정 말고요.',
      no: '그래요. 배고파지면 들러요.',
      mids: [
        '걷다 보면 배가 알아서 메뉴를 정해 줘요. 지금은… 전이래요.',
        '저 집 굴뚝 연기 보니까 오늘은 생선이네요. 직업병이에요, 이거.',
      ],
      end: '슬슬 국 넘치겠다. 덕분에 입맛이 돌아왔어요.',
    },
  },
  neoul: {
    gift: 'pal_switch',
    giftLine: '옛날 스위치, 가져가요. 누르면 아직 켜져요.',
    promise: '등대 꼭대기, 같이 올라가자고 했죠. 난간을 고쳤어요. 이제 둘이 올라가도 돼요.',
    prep: [
      {
        kind: 'light',
        hint: '올라가기 전에 하나만요. 해 진 뒤에 바닷가에서 등대 불을 한번 보고 와요. 아래에서 봐야, 위에서 뭘 켜는지 알거든요.',
        done: '보고 왔군요. …어땠는지는 안 물을게요. 얼굴에 써 있어요. 내일은 유리를 닦을 거예요. 손 좀 빌려줘요.',
        todo: '해 진 뒤(20~06시) 바닷가에서 등대 불빛을 보고 너울에게',
      },
      {
        kind: 'talk',
        done: '저는 바깥쪽, 당신은 안쪽. …유리 너머로 얼굴이 마주치니까 좀 웃기네요. 소금기가 다 벗겨졌어요. 이제 켜는 일만 남았어요.',
        todo: '등대 유리 닦기 돕기 — 너울에게 말을 걸어요',
      },
    ],
    day: {
      from: 20,
      to: 2,
      sky: 'fair',
      hint: '첫 불은 멀리 가는 밤에 켜요. 맑거나 바람 부는 날, 밤 여덟 시부터 두 시 사이에 와요.',
      todo: '맑거나 바람 부는 밤(20~02시)에 너울에게',
    },
    scene: {
      place: '등대 꼭대기',
      open: '다 왔어요. 마지막 칸이 높아요. 손 잡아요.',
      anyway:
        '날은 궂어도 불은 켜야죠. 이런 밤에 더 필요한 불이에요. 마지막 칸이 높아요. 손 잡아요.',
      lines: [
        () => '여기까지 온 발소리가 둘인 건 처음이에요. 계단도 놀랐을 거예요.',
        () =>
          '저기 작은 불빛들 보이죠. 하나하나 다 누가 깨어 있는 집이에요. 저는 밤마다 저걸 세요.',
      ],
      question: '이 손잡이를 내리면 켜져요. 내리기 전에, 뭐라고 한마디 할까요?',
      options: [
        {
          text: '다들 잘 자요',
          reply: '…좋네요. 일지에 그대로 적을게요. "다들 잘 자요. 둘이 켬."',
        },
        {
          text: '하나, 둘, 셋!',
          reply: '셋에 내리는 거예요, 셋 다음에 내리는 거예요? …하하, 벌써 켜졌네요.',
        },
        { text: '(말없이 같이 내린다)', reply: '……. 네. 이게 제일 등대답네요.' },
      ],
      after: [
        () => '봐요. 방금 저 먼 배가 방향을 조금 틀었어요. 우리 불을 본 거예요.',
        () =>
          '이건 갈고 나온 옛날 스위치예요. 못 버리고 있었어요. 당신 집에 둬요. 누르면 아직 켜져요.',
      ],
    },
    talks: [
      '어젯밤 일지예요. "바다 잔잔함. 배 둘. 계단 셋째 칸 삐걱." …그 소리, 안 고치기로 했어요.',
      '유리 안쪽은 이제 제가 안 닦아요. 당신 자리니까요. 조금 흐려졌어요. 급한 건 아니고요.',
      [
        '불 켤 때마다 "다들 잘 자요" 하고 말해요. 이제 안 하면 허전해요.',
        '"하나, 둘, 셋." 요즘도 세고 켜요. 셋에 내리는 걸로 정했어요.',
        '불 켤 때 아무 말 안 해요. 대신 잠깐 멈춰요. 그날만큼요.',
      ],
      '물결 씨가 지나가면서 종을 두 번 쳐요. 한 번은 저, 한 번은 당신이래요. 전해 달라더라고요.',
      '밤마다 불빛을 세는데, 요즘은 꼭 한 번 틀려요. 당신 섬에서 잠깐 멈추거든요.',
      '폭풍이 온대도 예전만큼 걱정되진 않아요. 손잡이 잡을 줄 아는 손이 더 있으니까요.',
    ],
    after: {
      '등대 맨 꼭대기, 아무도 데려간 적 없는 곳인데… 다음에 같이 올라가요.':
        '꼭대기 가는 계단 셋째 칸, 아직도 삐걱거려요. 같이 오른 뒤로는 그 소리가 반갑네요.',
    },
    walk: {
      ask: '불 켤 때까지는 시간이 있어요. 좀 걸을까요.',
      yes: '그래요. 평평한 길은 오랜만이네요. 늘 계단이라서.',
      no: '네. 또 봐요.',
      mids: [
        '……. 조용한 것도 둘이 들으면 다르네요.',
        '위에서 내려다보던 길이에요. 걸어 보니까 꽤 기네요.',
      ],
      end: '이제 올라가 볼게요. 오늘 일지에 적을 게 생겼어요.',
    },
  },
};

/** 게임 시각이 from 이상 to 미만인지 (to가 더 작으면 자정을 넘김) */
export const hourWithin = (hour: number, from: number, to: number): boolean =>
  from < to ? hour >= from && hour < to : hour >= from || hour < to;

/** 단짝 이웃이 됐는지 */
export const isPal = (bond: ResidentBond | undefined): boolean => bond?.pal?.n === 4;
export const anyPal = (bonds: ResidentBonds | undefined): boolean =>
  Object.values(bonds ?? {}).some(isPal);

/** 약속을 꺼낼 수 있는지: 하트 5 + 하트 5의 고르기 대화 + 주민 이야기 첫 장과 그 꾸밈까지 받음 (둘째 장은 보지 않음) */
export const palReady = (bond: ResidentBond | undefined): boolean =>
  !!bond &&
  residentHearts(bond.points) >= RESIDENT_MAX_HEARTS &&
  (bond.chats ?? []).includes(RESIDENT_MAX_HEARTS) &&
  bond.tale?.f === 2 &&
  bond.tale.g === 1;

/** 이 날씨에 약속의 하루가 열리는지: ok 기다리던 날씨 · anyway 닷새를 기다려도 안 와서 그냥 · null 아직 */
export function palSky(def: PalDef, prepDay: number, f: PalFacts): 'ok' | 'anyway' | null {
  const sky = def.day.sky;
  if (!sky) return 'ok';
  const good =
    sky === 'fair'
      ? f.weather === 'sunny' || f.weather === 'wind'
      : f.weather === 'rain' || f.rainedYesterday;
  return good ? 'ok' : f.day - prepDay > PAL_WAIT_DAYS ? 'anyway' : null;
}

export type PalStep =
  /** 약속을 꺼냄 (n 1) */
  | { kind: 'promise'; line: string }
  /** 준비를 마침 (needs가 있으면 가방에서 뺌) */
  | { kind: 'done'; line: string; needs?: readonly TaleNeed[] }
  /** 고르기 (풀·글씨 색): 번호 → picks[번호]를 적고 replies[번호] */
  | {
      kind: 'pick';
      question: string;
      options: readonly string[];
      picks: readonly string[];
      replies: readonly string[];
    }
  /** 들고 온 것 보여 주기: 0 = 이걸로, 1 = 다음에 */
  | {
      kind: 'bring';
      question: string;
      options: readonly [string, string];
      itemId: string;
      replies: readonly [string, string];
    }
  | { kind: 'scene'; anyway: boolean }
  /** 단짝의 물건을 아직 못 받음 */
  | { kind: 'gift'; line: string }
  /** 단짝의 말 (사흘에 한 번) */
  | { kind: 'say'; line: string }
  /** 아직 — 무엇을 기다리는지 (다른 할 말이 없을 때만) */
  | { kind: 'hint'; line: string }
  | null;

const has = (f: PalFacts, needs: readonly TaleNeed[]) =>
  needs.every((n) => f.count(n.itemId) >= n.quantity);

function prepStep(p: PalPrep, pal: PalProgress, f: PalFacts): PalStep {
  switch (p.kind) {
    case 'items':
      return has(f, p.needs)
        ? { kind: 'done', line: p.done, needs: p.needs }
        : { kind: 'hint', line: p.hint };
    case 'pick': {
      if (p.from === 'grass') {
        const picks = palGrass(f.found);
        return {
          kind: 'pick',
          question: p.question,
          options: picks.map(nameOf),
          picks,
          replies: picks.map(
            (id) =>
              `${nameOf(id)}… 그러고 보니 제 수첩에 한 줄도 없어요. 늘 보면서 그릴 생각을 못 했네요. 그 자리는 비워 둘게요.`,
          ),
        };
      }
      return {
        kind: 'pick',
        question: p.question,
        options: p.from.map((o) => o.text),
        picks: p.from.map((_, i) => String(i)),
        replies: p.from.map((o) => o.reply),
      };
    }
    case 'bring': {
      const item = itemById(f.held);
      if (!item || item.kind !== p.match || item.bound) return { kind: 'hint', line: p.hint };
      // 반짝 작물로 구워도 빵 이름은 원래 작물 이름
      const name = nameOf(baseItemId(item.id));
      return {
        kind: 'bring',
        question: p.question(name),
        options: [p.yes, p.no.text],
        itemId: item.id,
        replies: [p.done(name), p.no.reply],
      };
    }
    case 'talk':
      return p.from === undefined || hourWithin(f.hour, p.from, p.to!)
        ? { kind: 'done', line: p.done }
        : { kind: 'hint', line: p.hint ?? p.done };
    case 'light':
      return pal.seen ? { kind: 'done', line: p.done } : { kind: 'hint', line: p.hint };
  }
}

/** 이 주민에게 말을 걸 때 단짝 이웃으로 나아가는 걸음 (하루에 하나) */
export function palStep(residentId: string, bond: ResidentBond | undefined, f: PalFacts): PalStep {
  const def = RESIDENT_PALS[residentId];
  if (!def || !bond) return null;
  const pal = bond.pal;
  if (!pal) return palReady(bond) ? { kind: 'promise', line: def.promise } : null;
  if (pal.n === 4) {
    if (!pal.g) return { kind: 'gift', line: def.giftLine };
    if (f.day - (pal.said ?? pal.day) < PAL_SAY_DAYS) return null;
    return { kind: 'say', line: palTalk(def, pal) };
  }
  // 하루에 한 걸음 (시계가 뒤로 가는 일은 없음)
  if (f.day <= pal.day) return null;
  if (pal.n < 3) return prepStep(def.prep[pal.n - 1]!, pal, f);
  const sky = palSky(def, pal.day, f);
  if (!sky || !hourWithin(f.hour, def.day.from, def.day.to))
    return { kind: 'hint', line: def.day.hint };
  return { kind: 'scene', anyway: sky === 'anyway' };
}

/** 이번에 할 단짝의 말 */
export function palTalk(def: PalDef, pal: PalProgress): string {
  const t = def.talks[(pal.i ?? 0) % def.talks.length]!;
  if (typeof t === 'string') return t;
  return typeof t === 'function' ? t(pal.pick ?? '') : t[pal.c ?? 0]!;
}

/** 약속의 하루 앞부분 (고르기 전까지) */
export const palSceneLines = (def: PalDef, pal: PalProgress, anyway: boolean): string[] => [
  anyway && def.scene.anyway ? def.scene.anyway : def.scene.open,
  ...def.scene.lines.map((l) => l(pal.pick ?? '')),
];
/** 고른 뒤 */
export const palSceneAfter = (def: PalDef, pal: PalProgress, choice: number): string[] => [
  def.scene.options[choice]!.reply,
  ...def.scene.after.map((l) => l(pal.pick ?? '')),
];

/** 이 걸음을 마친 뒤 할 일 (알림·도감). 다 했으면 '' */
export function palTodo(residentId: string, pal: PalProgress | undefined): string {
  const def = RESIDENT_PALS[residentId];
  if (!def || !pal || pal.n === 4) return '';
  return pal.n === 3 ? def.day.todo : def.prep[pal.n - 1]!.todo;
}

/** 지금 준비에 드는 물건인지 (평소 선물로 새지 않게) */
export function palKeeps(
  residentId: string,
  bond: ResidentBond | undefined,
  itemId: string,
): boolean {
  const pal = bond?.pal;
  if (!pal || pal.n > 2) return false;
  const p = RESIDENT_PALS[residentId]?.prep[pal.n - 1];
  return p?.kind === 'items' && p.needs.some((n) => n.itemId === baseItemId(itemId));
}

/** 단짝이 된 주민은 지난 약속의 말 대신 다녀온 뒤의 말 */
export const palAfterLine = (
  residentId: string,
  bond: ResidentBond | undefined,
  line: string,
): string => (isPal(bond) ? (RESIDENT_PALS[residentId]?.after[line] ?? line) : line);

// ── 함께 걷기 ──

/** 함께 걷는 시간: 게임 한 시간 (실제 5분) */
export const PAL_WALK_MS = 5 * 60_000;
/** 주민이 한 걸음 옮기는 사이 (화면의 걷기 0.42초보다 조금 길게) */
export const PAL_WALK_STEP_MS = 440;
/** 이만큼(칸) 넘게 떨어지면 헤어짐 */
export const PAL_WALK_LOST = 14;

/** 오늘 이 단짝과 아직 걷지 않았는지 */
export const palWalkLeft = (bond: ResidentBond | undefined, day: number): boolean =>
  isPal(bond) && bond!.pal!.walk !== day;

/** DB 값 → 진행 (모르는 값은 버림) */
export function cleanPal(raw: unknown): PalProgress | undefined {
  const r = raw as Partial<PalProgress> | null;
  if (!r || typeof r !== 'object' || !Number.isInteger(r.n) || !Number.isInteger(r.day))
    return undefined;
  if (r.n! < 1 || r.n! > 4) return undefined;
  const int = (x: unknown): x is number => Number.isInteger(x);
  const done = r.n === 4;
  return {
    n: r.n!,
    day: r.day!,
    ...(typeof r.pick === 'string' && r.pick.length <= 40 ? { pick: r.pick } : {}),
    ...(r.seen === 1 ? { seen: 1 as const } : {}),
    ...(done && int(r.c) && r.c >= 0 && r.c <= 2 ? { c: r.c } : {}),
    ...(done && r.g === 1 ? { g: 1 as const } : {}),
    ...(done && int(r.said) ? { said: r.said } : {}),
    ...(done && int(r.i) && r.i >= 0 ? { i: r.i } : {}),
    ...(done && int(r.walk) ? { walk: r.walk } : {}),
    ...(done && int(r.visit) ? { visit: r.visit } : {}),
    ...(done && int(r.year) && r.year > 0 ? { year: r.year } : {}),
  };
}
