// 아이템을 어디에 쓰는지 (가방에서 누르면 보이는 설명 카드, client/ui/itemInfo.ts). 규칙·데이터에서 계산
import {
  BOUQUET_FAV_BONUS,
  BOUQUET_POINTS,
  VASE_FRESH_DAYS,
  isBouquet,
  isFavVase,
} from './flowerBreed.ts';
import { BOOST_EFFECT, MEAL_BOOST_MS, mealBoostOf, mealMinutes } from './boosts.ts';
import { RECIPES, UPGRADES, type Ingredient } from './crafting.ts';
import { buyerOf, shopKeeperById } from './shops.ts';
import { cropById } from './data/crops.ts';
import { FERT, fertOf, SPRINKLER_WET_MAX, sprinklerKind } from './farm.ts';
import { DECOR_POINTS, DECOR_POINT_DEFAULT } from './islandRating.ts';
import {
  FRUIT_TREES,
  FRUIT_TREE_MAX,
  TREE_GROW_DAYS,
  decorAllowed,
  isDecorKind,
  isWallDecor,
} from './decor.ts';
import { SEASON_NAMES } from './gameClock.ts';
import { baseItemId, cookItemId, itemById, type ItemDef } from './items.ts';
import { isExhibit } from './museum.ts';
import { PAL_COLORS } from './residentPal.ts';
import { kingName } from './kingCrop.ts';
import { BARN_LEVELS, FODDER, FODDER_PORTIONS, STOCK, STOCK_KEEP } from './barn.ts';
import { COOP_LEVELS, EGG_DAYS, FEED_PORTIONS, HEN_FEED } from './coop.ts';
import { GREENHOUSE_LEVELS, GREENHOUSE_WATER_DAYS, greenhouseCrop } from './greenhouse.ts';
import { KNIT_WEAR, isKnitWear } from './knit.ts';
import { josa } from './josa.ts';
import { CAVE_ROPE, DEEP_ORES } from './caveFloors.ts';
import { SMELT_DEVICES, SMELT_RECIPES, deviceOf } from './smelting.ts';
import {
  BEEHIVE,
  BARN,
  COOP,
  DRYING_RACK,
  DRY_MAX,
  DRY_RECIPES,
  DRY_SET,
  GREENHOUSE,
  HONEY_BEDS,
  HONEY_DAYS,
  HONEY_JARS,
  HONEY_RANGE,
  WORK_MAX,
  dryRecipeOf,
} from './islandWorks.ts';

const KIND_LABEL: Record<ItemDef['kind'], string> = {
  tool: '도구',
  seed: '씨앗',
  crop: '작물',
  forage: '채집물',
  fish: '물고기',
  bug: '곤충',
  food: '음식',
  craft: '재료·제작품',
  decor: '꾸미기·가구',
  ticket: '쓰는 물건',
};

export const itemKindLabel = (item: ItemDef) => KIND_LABEL[item.kind];

const TOOL_USE: Record<string, string> = {
  hoe: '괭이: 내 농장 흙을 갈아 씨앗을 심을 수 있게 해요',
  water: '물뿌리개: 심은 작물에 물을 줘요 (연못·바다에서 채워요)',
  sickle: '낫: 다 자란 작물·시든 덩굴을 거두고, 놓은 꾸미기를 다시 가방으로',
};

const matches = (ing: Ingredient, item: ItemDef) =>
  ing.itemId
    ? ing.itemId === cookItemId(item.id)
    : (() => {
        const [kind, grade] = (ing.tag ?? '').split(':');
        return item.kind === kind && (!grade || item.grade === grade);
      })();

const nameOf = (id: string) => itemById(id)?.name ?? id;

/** 이 아이템을 어디에 쓰는지 (한 줄씩, 한국어) */
export function itemUses(itemId: string): string[] {
  const item = itemById(itemId);
  if (!item) return [];
  const out: string[] = [];

  if (item.tool) out.push(TOOL_USE[item.tool] ?? '농사 도구');
  if (item.gatherTool === 'axe') out.push('도끼: 나무·큰 나무를 쳐서 나무를 얻어요');
  if (item.gatherTool === 'pickaxe') out.push('곡괭이: 바위·광맥을 깨서 돌·광석을 얻어요');
  if (item.rod) out.push('낚싯대: 물가를 바라보고 던져 물고기를 낚아요');
  if (item.kite)
    out.push('연: 등대언덕·바닷가·내 섬에서 띄우고, 바람이 닿을 때 줄을 당겨 높이 올려요');
  if (item.binoculars)
    out.push('쌍안경: 새에게서 서너 칸 떨어져 가만히 들여다보면 새 도감에 남아요');
  if (item.net) out.push('잠자리채: 바깥에서 곤충 곁(2칸)에 다가가 휘둘러 잡아요');
  if (item.instrument)
    out.push('악기: 들고 쓰면 건반이 열려요. 1~8로 치면 가까운 사람에게도 들려요');
  if (item.brush) out.push('칠 붓: 내 집 가구를 바라보고 쓰면 색이 바뀌어요');
  if (isBouquet(item.id))
    out.push(
      `꽃다발: 들고 주민에게 말을 걸면 선물 (주민마다 하루 한 번, 친밀도 +${BOUQUET_POINTS}, 좋아하는 꽃 색이면 +${BOUQUET_FAV_BONUS} 더)`,
    );
  if (item.area && item.area > 1) out.push(`한 번에 ${item.area}칸`);
  if (item.capacity) out.push(`물 ${item.capacity}번 담음`);
  if (item.id === 'snowball')
    out.push('들고 Space: 바라보는 쪽으로 던져 눈싸움 (밖에서, 하나씩 써요)');

  if (item.kind === 'seed' && item.crop) {
    const crop = cropById(item.crop);
    if (crop)
      out.push(
        `내 농장 갈아 둔 흙에 심기 · ${SEASON_NAMES[crop.season]}에만 · ${crop.growDays}일${crop.regrowDays ? `, 그 뒤 ${crop.regrowDays}일마다 다시 열림` : ''}`,
      );
    out.push(
      greenhouseCrop(item)
        ? '내 섬 유리 온실에서는 어느 계절에나 자라요'
        : '유리 온실에서는 싹이 트지 않아요 (제철 밭에서만)',
    );
    const king = kingName(item.crop);
    if (king)
      out.push(`다 자란 셋이 가로로 나란하면 아침에 드물게 ${king}${josa(king, '이')} 돼요`);
  }
  if (item.kind === 'food' && item.energy)
    out.push(`먹으면 기력 +${item.energy} (툴바에 들고 사용)`);
  const boost = mealBoostOf(item.id);
  if (boost)
    out.push(`먹고 ${mealMinutes(MEAL_BOOST_MS)} 동안 ${BOOST_EFFECT[boost]} (한 번에 하나)`);
  if (item.id === 'fertilizer')
    out.push('갈아 둔 흙에 뿌리면 그 칸 수확 때 2개 나올 확률이 올라요 (비싼 작물일수록 이득)');
  if (item.id === 'fertilizer_fine')
    out.push('갈아 둔 흙에 뿌리면 그 칸에서 반짝 작물이 나올 확률이 올라요 (선물·품평회에 좋아요)');
  if (item.id === 'fertilizer_quick')
    out.push(
      '씨앗을 심고 싹이 트기 전에 뿌리면 하루나 이틀 빨리 자라요 (호박·별참외·딸기에 좋아요)',
    );
  if (fertOf(item.id) && fertOf(item.id) !== FERT.quick)
    out.push('딸기처럼 다시 열리는 작물에는 시들 때까지 가고, 효과는 절반이에요');
  if (item.star) out.push('보통보다 비싸게 팔리고, 이 작물을 좋아하는 주민은 더 기뻐해요');
  if (item.id === 'sprinkler') out.push('갈아 둔 빈 칸에 놓으면 옆 4칸에 매일 물을 줘요');
  if (item.id === 'sprinkler_wide')
    out.push('갈아 둔 빈 칸에 놓으면 둘레 8칸에 매일 물을 줘요 (거둘 때는 낫으로)');
  if (sprinklerKind(item.id) >= 0)
    out.push(`한 섬에서 ${SPRINKLER_WET_MAX}칸까지 적실 수 있어요 (넓은 것 15개 몫)`);
  if (item.id === HEN_FEED)
    out.push(
      `내 섬 닭장에 들고 사용: 한 봉지로 알 ${FEED_PORTIONS}개를 낳아요 (작물을 대신 줘도 돼요)`,
    );
  if (item.id === FODDER)
    out.push(
      `내 섬 외양간에 들고 사용: 한 단으로 우유나 양털 ${FODDER_PORTIONS}개 몫이에요 (작물을 대신 줘도 돼요)`,
    );
  if (isKnitWear(item.id))
    out.push(
      'outfit' in KNIT_WEAR[item.id]!
        ? '들고 사용하면 옷장(장식 칸)에 들어가요 · 그대로 두면 친구에게 선물할 수 있어요'
        : '들고 사용하면 반려동물 옷장에 들어가요 · 그대로 두면 친구에게 선물할 수 있어요',
    );
  if (item.id === 'bait') {
    out.push('낚시할 때 가방에 있으면 게이지가 조금 넓어져요 (1회용)');
    out.push('조개해변·물안개 습지의 통발 자리에 넣어 두면 다음 날 아침 뭔가 걸려요');
  }
  if (item.id === CAVE_ROPE)
    out.push('바람골 동굴 구덩이에 걸면 아래층으로 내려갈 수 있어요 (한 번만 걸면 계속)');
  if (item.kind === 'ticket') out.push('툴바에 들고 사용: 가방이 2칸 늘어나요 (거래·판매 불가)');

  if (isDecorKind(item.id)) {
    const farm = decorAllowed(item.id, 'farm');
    const house = decorAllowed(item.id, 'house');
    const where = isWallDecor(item.id)
      ? '내 집 안 벽에 걸기'
      : farm && house
        ? '내 농장·집 안에 놓기'
        : farm
          ? '내 농장(섬) 밖에 놓기'
          : '내 집 안에 놓기';
    out.push(`${where} (툴바에 들고 놓을 칸을 바라보고 사용, 낫으로 거둠)`);
    if (farm) {
      const p = DECOR_POINTS[item.id] ?? DECOR_POINT_DEFAULT;
      if (p > 0) out.push(`섬 별점 +${p}점 (처음 놓는 종류면 +4점 더)`);
    }
    if (item.id === 'chest') out.push('물건 36칸 보관');
    if (item.id === 'pal_plate')
      out.push(`바라보고 돌리면 글씨 색이 바뀌어요 (${PAL_COLORS.join('·')})`);
    if (item.id === 'pal_switch') out.push('바라보고 누르면 켜지고 꺼져요 (켜면 밤에 환해요)');
    if (isFavVase(item.id))
      out.push(
        `색 꽃다발을 들고 바라보고 사용하면 꽂아요 — 다른 색은 섞어 두 색까지 (${VASE_FRESH_DAYS}일 싱싱, 집 안이면 온기 초록)`,
      );
    if (item.id === DRYING_RACK) {
      out.push(
        `말릴 것(${DRY_RECIPES.map((r) => nameOf(r.input)).join('·')})을 들고 사용하면 ${DRY_SET}개씩 ${DRY_MAX}벌까지 널어요`,
      );
      out.push(`1~3일 뒤 아침에 다시 사용해 거두기 · 섬에 ${WORK_MAX[DRYING_RACK]}개까지`);
    }
    if (item.id === BEEHIVE) {
      out.push(`${HONEY_DAYS}일마다 사용하면 꿀 ${HONEY_JARS}병 (겨울에는 벌이 쉬어요)`);
      out.push(
        `${HONEY_RANGE}칸 안에 꽃 화단이 ${HONEY_BEDS}개 이상이면 꽃꿀 · 섬에 ${WORK_MAX[BEEHIVE]}개까지`,
      );
    }
    if (item.id === COOP) {
      out.push(
        `닭을 ${COOP_LEVELS[0]!.hens}마리까지 키워요 · 모이를 먹은 닭이 ${EGG_DAYS}일마다 알 하나 (겨울에는 천천히)`,
      );
      out.push(
        `목공방에서 넓히면 ${COOP_LEVELS.at(-1)!.hens}마리까지, 가장 좋은 닭장은 겨울에도 그대로`,
      );
      out.push('사용하면 모이 넣기·알 거두기, 자세히 보면 닭장 창 · 거둬도 닭과 모이는 그대로예요');
    }
    if (item.id === GREENHOUSE) {
      out.push(
        `작물 ${GREENHOUSE_LEVELS[0]!.beds}개를 어느 계절에나 키워요 · 계절이 바뀌어도 시들지 않아요`,
      );
      out.push(
        `목공방에서 넓히면 ${GREENHOUSE_LEVELS.at(-1)!.beds}개까지, 넓은 온실부터는 온실에서만 열리는 과일나무도`,
      );
      out.push(`물통을 채우면 ${GREENHOUSE_WATER_DAYS}일 동안 저절로 물을 줘요 (비어도 멈출 뿐)`);
      out.push('사용하면 거두기·심기·물 채우기, 자세히 보면 온실 창 · 거둬도 심은 것은 그대로예요');
    }
    if (item.id === BARN) {
      out.push(
        `소와 양을 모두 ${BARN_LEVELS[0]!.animals}마리까지 키워요 · 여물을 먹으면 소는 ${STOCK.cow.days}일마다 우유, 양은 ${STOCK.sheep.days}일마다 양털 하나, ${STOCK_KEEP}개까지 모아 둬요`,
      );
      out.push(
        `목공방에서 넓히면 ${BARN_LEVELS.at(-1)!.animals}마리까지 · 처음 하트 10이 된 소와 양이 선물을 하나씩 줘요`,
      );
      out.push('빗질하면 잠깐 뒤를 따라 걸어요 · 며칠 비워도 아프거나 떠나지 않아요');
      out.push(
        '사용하면 여물 넣기·거두기, 자세히 보면 외양간 창 · 건물을 옮겨도 동물과 여물은 그대로예요',
      );
    }
    const tree = FRUIT_TREES[item.id];
    if (tree) {
      const seasons = (Object.keys(tree.fruit) as (keyof typeof tree.fruit)[])
        .map((s) => `${SEASON_NAMES[s]} ${nameOf(tree.fruit[s]!.itemId)}`)
        .join('·');
      out.push(`놓고 ${TREE_GROW_DAYS}일이 지나면 다 자라요: 하루 한 번 흔들면(사용) ${seasons}`);
      out.push(`바람 부는 날·비 온 다음 날은 1개 더 · 열매나무는 섬에 ${FRUIT_TREE_MAX}그루까지`);
    }
  }

  // 요리·제작 재료
  const recipes = RECIPES.filter((r) =>
    r.options.some((opt) => opt.some((ing) => matches(ing, item))),
  );
  if (recipes.length)
    out.push(
      `재료: ${recipes
        .slice(0, 6)
        .map((r) => nameOf(r.output.itemId))
        .join(
          '·',
        )}${recipes.length > 6 ? ` 외 ${recipes.length - 6}가지` : ''} (${recipes.some((r) => r.station === 'cook') ? '요리' : '제작'})`,
    );
  const ups = UPGRADES.filter((u) => u.items.some((i) => i.itemId === baseItemId(item.id)));
  if (ups.length) out.push(`도구 업그레이드 재료: ${ups.map((u) => nameOf(u.to)).join('·')}`);
  const smelts = SMELT_RECIPES.filter((s) => s.input.some((i) => i.itemId === baseItemId(item.id)));
  for (const d of ['furnace', 'jar'] as const) {
    const of = smelts.filter((s) => deviceOf(s) === d);
    if (of.length)
      out.push(`${SMELT_DEVICES[d].name}에 넣어 ${of.map((s) => nameOf(s.id)).join('·')}`);
  }

  const dry = dryRecipeOf(item.id);
  if (dry) out.push(`건조대에 널어 ${nameOf(dry.id)} (${DRY_SET}개에 하나, ${dry.days}일)`);

  if (item.sellPrice && !item.bound)
    out.push(
      `${shopKeeperById(buyerOf(item))?.shop ?? '마을 상점'}·출하함에 팔기 ${item.sellPrice.toLocaleString('ko-KR')}G`,
    );
  if (item.bound) out.push('귀속: 거래·선물·판매할 수 없어요');
  if (
    (item.kind === 'crop' || item.kind === 'fish' || item.kind === 'forage') &&
    !DEEP_ORES.includes(item.id)
  )
    out.push('마을 게시판 의뢰·주민 부탁에 낼 수도 있어요');
  if (isExhibit(item.id)) out.push('마을회관 앞 전시실에 하나 맡길 수 있어요');
  return out;
}
