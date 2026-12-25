// 주민이 내 새 놀이를 알아봄 (docs/GAME_DATA.md 19장): 반려동물·닭장·소·양·온실·통발·전시실·왕 작물·벌통·깊은 동굴·새 옷이 생기면
// 그 이야기가 있는 주민이 다음 대화에 한 번 알아보고 한마디 (once — 주민마다 실제 하루에 하나),
// 그 뒤로는 가끔 이야깃거리로 (often — residentTalk.ts residentLineFor).
// 들은 이야기는 ResidentBond.news 에 남음. 지금 있는 것만 말하므로 소를 보내면 소 이야기도 그침.
// 달걀·우유·양털 부탁(requests.ts)을 들어준 날의 고마운 말도 여기에.
import { advanceBarn, MILK, WOOL, type Barn } from './barn.ts';
import { advanceCoop, EGG, HEN_MAX_HEARTS, type Coop } from './coop.ts';
import type { Greenhouse } from './greenhouse.ts';
import { itemVariants } from './items.ts';
import { BEEHIVE } from './islandWorks.ts';
import { josa } from './josa.ts';
import type { KingRecord } from './kingCrop.ts';
import { museumCount, type MuseumRecord } from './museum.ts';
import { outfitItemById, starterWardrobe } from './outfit.ts';
import type { Pet } from './pet.ts';
import { lineRoll, type ResidentBond } from './residents.ts';
import type { TrapRecord } from './traps.ts';

export const NEWS_IDS = [
  'pet',
  'coop',
  'cow',
  'sheep',
  'greenhouse',
  'traps',
  'museum',
  'king',
  'hive',
  'deep',
  'clothes',
] as const;
export type NewsId = (typeof NEWS_IDS)[number];
export const isNewsId = (v: unknown): v is NewsId => (NEWS_IDS as readonly unknown[]).includes(v);

/** 판단에 쓰는 내 것 (서버 Economy 의 일부) */
export interface NewsOwner {
  pet?: Pet | null;
  coop?: Coop | null;
  barn?: Barn | null;
  greenhouse?: Greenhouse | null;
  collection?: {
    traps?: TrapRecord;
    museum?: MuseumRecord;
    kings?: KingRecord;
    caveDepth?: number;
  };
  decor?: readonly { kind: string }[];
  /** 옷장 (처음 옷 포함). look = 처음 옷을 정하는 외형 — 모르면 새 옷 이야기는 안 함 */
  wardrobe?: readonly string[];
  look?: number;
}

type Line = string | ((pet: Pick<Pet, 'kind' | 'name'>) => string);
interface News {
  once: Line;
  often: Line;
}

export const RESIDENT_NEWS: Record<string, Partial<Record<NewsId, News>>> = {
  solip: {
    pet: {
      once: (p) =>
        `${p.name}${josa(p.name, '이')} 당신 뒤를 졸졸 따라다닌다면서요? 작은 발소리가 하나 더 있으면 걷는 길이 안 심심하죠.`,
      often: (p) =>
        p.kind === 'cat'
          ? `${p.name}${josa(p.name, '은')} 잘 있어요? 숲에 다녀온 날엔 옷에 붙은 풀씨를 앞발로 톡톡 치겠네요.`
          : `${p.name}${josa(p.name, '은')} 잘 있어요? 숲에 다녀온 날엔 옷자락을 한참 킁킁거리죠? 숲 이야기를 맡는 거예요.`,
    },
    coop: {
      once: '당신 섬 쪽에서 꼬꼬 소리가 들렸어요. 숲 새들이 누군가 하고 한참 귀를 기울이더라고요.',
      often: '닭은 땅을 파헤치는 걸 좋아한대요. 저랑 비슷해요. 저도 하루 종일 땅만 보거든요.',
    },
    sheep: {
      once: '바람에 하얀 털이 한 올 날려 왔어요. 당신 섬 양 거죠? 약초 수첩에 끼워 뒀어요.',
      often: '양은 풀 뜯는 소리가 참 조용해요. 옆에 앉아 있으면 저도 말이 없어질 것 같아요.',
    },
    greenhouse: {
      once: '유리 온실을 지었다면서요? 한겨울에도 초록이 있다니, 숲만 보고 사는 저도 조금 부러워요.',
      often: '온실 유리에 김이 서리면 숲 아침 안개랑 닮았겠죠? 언젠가 구경시켜 줘요.',
    },
    traps: {
      once: '물가에 못 보던 통발이 있던데 당신 거였군요. 물새 한 마리가 옆에서 구경하고 있었어요.',
      often: '통발은 두고 오는 거라 좋아요. 물가를 덜 밟고, 물고기도 덜 놀라고요.',
    },
    museum: {
      once: '전시실 구경하고 왔어요. 당신이 맡긴 것 앞에서 제일 오래 서 있었어요.',
      often: '작은 것도 유리 안에 놓이면 다시 보게 돼요. 숲에서 고개 숙이는 거랑 같아요.',
    },
    hive: {
      once: '벌통을 놓았다면서요? 꽃 피는 철에 숲에서 만나던 벌들이 이제 돌아갈 집이 생겼네요.',
      often: '벌은 꽃을 고를 때 서두르지 않아요. 저도 약초 캘 때 그렇게 하려고요.',
    },
    deep: {
      once: '동굴 아래로 밧줄을 걸었다면서요? 거기 이끼는 빛이 거의 없어도 자란대요. 참 조용한 힘이죠.',
      often:
        '나무뿌리는 우리가 못 보는 데까지 내려가요. 이제 당신한테는 거기로 가는 길이 있는 거고요.',
    },
  },
  mulgyeol: {
    pet: {
      once: (p) =>
        p.kind === 'cat'
          ? `${p.name}${josa(p.name, '이')} 식구가 됐다면서요? 고양이라니, 생선 고르는 눈은 저보다 낫겠네요.`
          : `${p.name}${josa(p.name, '이')} 식구가 됐다면서요? 집에 돌아오면 꼬리 흔들어 주는 강아지, 뱃사람들 꿈이에요.`,
      often: (p) => `${p.name} 이야기 좀 해 줘요. 배 위에선 그런 이야기가 제일 그리워요.`,
    },
    sheep: {
      once: '배에서 보니 당신 섬에 구름이 하나 내려앉아 있었어요. 가까이 가 보니 양이더라고요!',
      often: '바닷바람엔 털실 모자가 제일이에요. 이 모자를 쓸 때마다 양한테 고맙죠.',
    },
    traps: {
      once: '물가에 통발 놓은 사람, 당신이죠? 바닷일은 기다리는 게 반이에요. 당신한테 잘 어울려요.',
      often: '밤새 통발에 뭐가 들었을까 하는 마음으로 일어나면 아침이 하나도 안 힘들어요.',
    },
    museum: {
      once: '전시실에 맡긴 것, 저도 보고 왔어요. 옆 사람한테 괜히 제가 자랑했지 뭐예요.',
      often:
        '전시실에 가면 할머니가 들려주던 옛날 바다 이야기가 생각나요. 할머니께 보낼 편지에 쓸 말이 늘 하나씩 생겨요.',
    },
    king: {
      once: '밭에서 집채만 한 작물이 나왔다면서요? 뱃사람 허풍인 줄 알았는데 온 마을이 같은 얘기더라고요!',
      often: '큰 물고기를 놓친 얘기는 많이 들었어도, 큰 작물을 거둔 얘기는 당신한테 처음 들었어요.',
    },
    clothes: {
      once: '옷 새로 샀죠? 멀리서 걸어오는데 딴 사람인 줄 알았어요. 바닷가에서도 눈에 확 띄겠네요.',
      often: '저는 이 모자 하나로 사철을 나요. 당신 옷장은 구경할 맛이 나겠어요.',
    },
  },
  bori: {
    pet: {
      once: (p) =>
        `집 앞 바구니에 ${p.name}${josa(p.name, '이')} 있었다면서요? 바구니는 빵만 담는 건 줄 알았는데!`,
      often: (p) =>
        p.kind === 'cat'
          ? `${p.name}${josa(p.name, '은')} 따뜻한 자리 좋아하죠? 그래도 오븐 앞자리만큼은 저도 양보 못 해요.`
          : `${p.name}${josa(p.name, '은')} 빵 냄새 좋아해요? 빵 봉투 들고 집에 가면 제일 먼저 달려올걸요.`,
    },
    coop: {
      once: '섬에 닭장이 생겼다면서요? 갓 낳은 달걀로 구운 빵은 색부터 달라요. 노릇노릇!',
      often: '닭들은 잘 지내요? 제가 오븐 켜는 시간이랑 닭 우는 시간이 거의 비슷할 거예요.',
    },
    cow: {
      once: '섬에 소가 산다는 소문 들었어요! 그 뒤로 우유빵 생각만 나요. 말랑하고, 하얗고, 따끈한 거요.',
      often: '빗질받는 소는 눈을 스르르 감는대요. 저도 반죽 만질 때 꼭 그런 얼굴이래요.',
    },
    greenhouse: {
      once: '온실에선 철 지난 작물도 자란대요! 한겨울 딸기빵이라니, 벌써 침 고여요.',
      often: '바깥이 추워도 온실 안은 봄이라니, 꼭 오븐 앞자리 같아요. 거기가 명당이거든요.',
    },
    king: {
      once: '밭에서 집채만 한 게 나왔다면서요! 그 크기면 빵 속을 며칠은 채우겠어요. 상상만 해도 배불러요.',
      often:
        '반죽도 욕심내서 크게 빚으면 속이 안 익거든요. 그런데 밭에서는 그렇게 큰 게 속까지 꽉 차다니, 흙이 저보다 솜씨가 좋아요!',
    },
    hive: {
      once: '섬에 벌통이 있다면서요? 갓 구운 빵에 꿀 한 숟갈! 저 그 생각만으로 일주일은 힘낼 수 있어요.',
      often: '반죽에 꿀을 조금 넣으면 다음 날까지 촉촉해요. 벌들은 자기가 빵집을 돕는 줄 알까요?',
    },
    clothes: {
      once: '새 옷이네요! 잘 어울려요. 저는 뭘 입어도 저녁이면 온통 밀가루라 부러워요.',
      often: '하얀 옷은 밀가루가 묻어도 티가 안 나요. 제가 옷 고르는 비결이에요. 쉿!',
    },
  },
  morak: {
    pet: {
      once: (p) =>
        `새 식구 ${p.name} 이야기 들었어요. 밥그릇은 골랐어요? 첫 끼를 맛있게 먹어야 거기가 집이 되는 거예요.`,
      often: (p) =>
        `${p.name}${josa(p.name, '은')} 밥 잘 먹어요? 사람이든 아니든 잘 먹는 손님이 제일 반가워요.`,
    },
    coop: {
      once: '닭을 기른다고 들었어요. 달걀은 찌고, 말고, 풀고… 재료 하나에 벌써 메뉴가 셋이에요.',
      often: '국에 달걀 하나 풀면 다들 표정이 풀려요. 닭들한테 제가 고마워한다고 전해 줘요.',
    },
    cow: {
      once: '소를 들였다면서요! 우유를 넣고 뭉근하게 끓인 수프, 그건 손님보다 제가 더 좋아해요.',
      often:
        '우유는 센 불에 올리면 금방 넘쳐요. 곁에서 천천히 저어 줘야 해요. 저는 그 시간이 참 좋더라고요.',
    },
    traps: {
      once: '통발을 놓았군요! 밤새 걸린 걸로 아침 국을 끓이면, 그게 섬에서 제일 싱싱한 국이에요.',
      often: '통발 건진 날엔 식당에 들러요. 새우든 조개든, 국물 내는 법은 제가 다 알아요.',
    },
    king: {
      once: '그 커다란 작물 얘기 들었어요. 우리 식당에서 제일 큰 솥도 그 앞에선 종지겠던데요.',
      often: '커다란 걸 거둔 날엔 이웃 생각이 나죠. 큰 건 원래 나눠 먹으라고 크는 거래요.',
    },
    hive: {
      once: '꿀을 뜬다면서요? 목이 칼칼한 손님한테는 따뜻한 꿀물 한 잔, 그만한 약이 없어요.',
      often: '꿀은 뚜껑만 잘 닫아 두면 오래가요. 서두르지 않아도 되는 재료라 마음이 편해요.',
    },
    deep: {
      once: '동굴 깊은 데로 내려가는 밧줄을 걸었다면서요? 내려가기 전엔 꼭 든든히 먹어요. 저랑 약속한 거예요.',
      often: '땅속에서 먹는 도시락은 맛이 다르다면서요? 어두우면 냄새가 먼저 오니까 그런가 봐요.',
    },
  },
  neoul: {
    pet: {
      once: (p) =>
        `이제 집에 ${p.name}${josa(p.name, '이')} 있다면서요? 기다리는 식구가 있으면 그 집 창은 등대나 마찬가지예요.`,
      often: (p) =>
        `등대 위는 조용해서, 가끔 ${p.name} 같은 친구가 있으면 어떨까 생각해요. 계단은 좀 많지만요.`,
    },
    cow: {
      once: '소를 들였다면서요? 느릿한 울음소리가 들리길래, 배가 부르는 줄 알고 바다부터 내다봤어요.',
      often: '안개 낀 아침에도 소 우는 소리는 여기까지 와요. 소리로 된 등대 같아요.',
    },
    sheep: {
      once: '양을 데려왔다면서요? 등대 계단은 돌이라 여름밤에도 서늘해요. 양털 얘기만 들어도 따뜻하네요.',
      often:
        '밤바다가 조용한 날엔 당신 섬 양을 세어 봐요. 그러다 졸 뻔해서 혼났어요. 등대지긴데 말이에요.',
    },
    greenhouse: {
      once: '온실을 지었더군요. 달밤엔 유리가 반짝여서, 등대에서도 당신 섬이 어디쯤인지 금방 알아봐요.',
      often: '유리 닦는 일은 끝이 없죠? 등대도 그래요. 그래도 닦은 날 밤은 불빛이 멀리 가요.',
    },
    museum: {
      once: '전시실에 맡긴 것 봤어요. 오래된 물건은 들여다보는 사람이 있어야 다시 깨어나요.',
      often: '전시실에 있으면 시간이 천천히 가요. 등대 일지도 언젠가 거기 놓이려나요.',
    },
    deep: {
      once: '동굴에 밧줄을 걸었다면서요? 깊은 데서 올라온 사람은 햇빛을 더 반가워하더라고요.',
      often: '깊은 굴이랑 밤바다는 닮았어요. 조용하고, 어둡고, 그런데 꼭 어디선가 반짝이죠.',
    },
    clothes: {
      once: '새 옷 입고 언덕 올라오는 거, 위에서 다 봤어요. 등대지기 눈은 못 속여요.',
      often: '멀리서도 누군지 알아보게 입는 건 좋은 거예요. 등대도 그러려고 눈에 띄게 서 있거든요.',
    },
  },
};

/** 처음 옷 말고 새로 산 옷이 있는지 (직접 만든 귀마개는 빼고) */
function boughtClothes(o: NewsOwner): boolean {
  if (o.look === undefined || !o.wardrobe) return false;
  const first = new Set(starterWardrobe(o.look));
  return o.wardrobe.some((id) => {
    const item = outfitItemById(id);
    return !!item && !item.made && !first.has(id);
  });
}

/** 지금 내게 있는 것 가운데 이야깃거리 */
export function newsOf(o: NewsOwner): NewsId[] {
  const has: Record<NewsId, boolean> = {
    pet: !!o.pet,
    coop: !!o.coop?.hens.length,
    cow: !!o.barn?.animals.some((a) => a.kind === 'cow'),
    sheep: !!o.barn?.animals.some((a) => a.kind === 'sheep'),
    greenhouse: !!o.greenhouse,
    traps: Object.values(o.collection?.traps ?? {}).some((t) => !!t && t.n > 0),
    museum: museumCount(o.collection?.museum) > 0,
    king: Object.values(o.collection?.kings ?? {}).some((n) => n > 0),
    hive: !!o.decor?.some((d) => d.kind === BEEHIVE),
    deep: (o.collection?.caveDepth ?? 0) > 0,
    clothes: boughtClothes(o),
  };
  return NEWS_IDS.filter((id) => has[id]);
}

const say = (line: Line, pet: Pet | null | undefined): string =>
  typeof line === 'string' ? line : pet ? line(pet) : '';

/** 이 주민이 아직 알아보지 않은 새 놀이 하나 (만난 적 있는 주민만, 실제 하루에 하나). day = requestDay */
export function newsOnce(
  residentId: string,
  bond: ResidentBond | undefined,
  o: NewsOwner,
  day: number,
): { id: NewsId; line: string } | null {
  const mine = RESIDENT_NEWS[residentId];
  if (!mine || !bond || bond.newsDay === day) return null;
  for (const id of newsOf(o)) {
    const n = mine[id];
    if (n && !bond.news?.includes(id)) return { id, line: say(n.once, o.pet) };
  }
  return null;
}

/** 알아본 뒤로 가끔 꺼내는 이야기: 날마다 하나 (없으면 undefined) */
export function newsTalk(
  residentId: string,
  bond: ResidentBond | undefined,
  o: NewsOwner,
  day: number,
): string | undefined {
  const mine = RESIDENT_NEWS[residentId];
  const known = newsOf(o).filter((id) => mine?.[id] && bond?.news?.includes(id));
  // 날짜 차례로 돌리면 residentLineFor 의 차례와 맞물려 몇 가지만 나와서, 날마다 굴려 고름
  const id = known[Math.floor(lineRoll(`${residentId}|${day}|news`) * known.length)];
  return id ? say(mine![id]!.often, o.pet) : undefined;
}

/** 부탁받은 달걀·우유·양털을 가져다준 날의 고마운 말 (없으면 그 주민의 평소 고마운 말) */
export const HELPED_WITH: Readonly<Record<string, string>> = {
  [EGG]: '아까 준 달걀로 카스텔라를 구웠어요. 어찌나 폭신한지, 자르기가 아까울 정도예요!',
  [MILK]: '아까 준 우유는 바로 수프 냄비로 들어갔어요. 냄새 맡고 온 손님이 벌써 둘이에요.',
  [WOOL]: '가져다준 양털로 등대 창틈을 막았어요. 바람 소리가 한결 순해졌어요. 귀 기울여 봐요.',
};

/** 이만큼(게임 날) 안에 나오면 오늘 부탁해도 들어줄 수 있음 (실제 12시간) */
const SOON_DAYS = 6;

/**
 * 오늘 부탁받아도 들어줄 수 있는 달걀·우유·양털: 가방에 있거나, 모아 두었거나, 곧 나오는 것만
 * (들어줄 수 없는 것을 부탁해서 하루 셋 보너스가 막히지 않게).
 * until = 부탁이 바뀌기 전 마지막 게임 날, seed = 캐릭터 id (닭장이 알을 정할 때 쓰는 것)
 */
export function animalGoods(
  o: NewsOwner,
  bag: readonly ({ itemId: string } | null)[],
  today: number,
  until: number,
  seed: string,
): string[] {
  const out: string[] = [];
  const held = (id: string) => bag.some((s) => !!s && itemVariants(id).includes(s.itemId));
  const { coop } = o;
  const end = Math.max(today, Math.min(until, today + SOON_DAYS));
  // 큰 달걀은 달걀 부탁에 못 냄. 그사이 쓰다듬어 하트가 오르면 큰 달걀이 늘 수 있어서, 하트가 가득이어도 나올 보통 달걀만 셈
  const fond = (c: Coop): Coop => ({
    ...c,
    hens: c.hens.map((h) => ({ ...h, hearts: HEN_MAX_HEARTS })),
  });
  // 오늘까지는 지금 하트로 셈해 두고 (섬에 들르기 전이면 지난 날이 아직 안 셈해져 있음)
  const nest = coop ? advanceCoop(coop, today, seed) : null;
  if (nest && (held(EGG) || nest.eggs > 0 || advanceCoop(fond(nest), end, seed).eggs > 0))
    out.push(EGG);
  const barn = o.barn ? advanceBarn(o.barn, end) : null;
  for (const [kind, id] of [
    ['cow', MILK],
    ['sheep', WOOL],
  ] as const) {
    const mine = barn?.animals.filter((a) => a.kind === kind) ?? [];
    if (!mine.length) continue;
    if (held(id) || mine.some((a) => a.ready > 0)) out.push(id);
  }
  return out;
}
