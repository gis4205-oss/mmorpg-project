// 아이템을 어디서 얻는지 (운영자 페이지 "아이템 도감"용, 읽기 전용)
// 데이터 파일·규칙에서 계산하므로 아이템·확률을 바꾸면 도감도 저절로 맞음
import { josa } from './josa.ts';
import { MAP_IDS, MAP_NAMES, type MapId } from './constants.ts';
import { sellerOf, shopKeeperById } from './shops.ts';
import { RECIPES, UPGRADES } from './crafting.ts';
import { CROPS, cropById } from './data/crops.ts';
import { FISH } from './fishing.ts';
import { BUG_MAPS, bugById } from './bugs.ts';
import { BIRD_GIFTS } from './birds.ts';
import { COOKOFF_NAME, COOKOFF_TROPHY } from './cookoff.ts';
import { KITE_GIFT, KITE_GIFT_AT } from './kite.ts';
import { GATHER_KINDS } from './gathering.ts';
import {
  ITEMS,
  START_ITEMS,
  furnitureSeason,
  itemById,
  isPremiumSeed,
  type ItemDef,
  isFertilizer,
} from './items.ts';
import { MERCHANT_DECOR } from './merchant.ts';
import { LEGENDARY_ITEM, LUCK_ODDS, MAP_TREASURE, itemGrade, type Grade } from './rarity.ts';
import { DIG_SPOTS, GIANTS, RARE_SPAWNS, digChance } from './spawns.ts';
import { mapInfo } from './world/collision.ts';
import { TRAP_SPOTS } from './traps.ts';
import { SEASON_NAMES, type Season } from './gameClock.ts';
import { SKILL_NAMES } from './skills.ts';
import { SMELT_DEVICES, deviceOf, smeltRecipeById } from './smelting.ts';
import { FRUIT_TREES } from './decor.ts';
import {
  BARN,
  COOP,
  GREENHOUSE,
  DRY_SET,
  FLOWER_HONEY,
  HONEY,
  HONEY_BEDS,
  HONEY_DAYS,
  HONEY_JARS,
  dryRecipeById,
} from './islandWorks.ts';
import {
  BOUQUET,
  BOUQUET_MAX,
  FAV_FLOWERS,
  FAV_VASES,
  FAV_VASE_GIFTS,
  FLOWER_COLORS,
  bouquetColor,
  isBouquet,
} from './flowerBreed.ts';
import { residentById } from './residents.ts';
import { WEEKLY_DECOR, WEEKLY_DECOR_PRICE } from './weeklyDecor.ts';
import { CONSTELLATIONS, STAR_REWARD } from './stars.ts';
import { RESIDENT_STAR_HEARTS, RESIDENT_STAR_REWARD } from './residentStars.ts';
import { TOWN2_GIFT, TOWN2_STORY_NAME } from './townStory2.ts';
import { TOWN3_GIFT, TOWN3_STORY_NAME } from './townStory3.ts';
import { TOWN4_GIFT, TOWN4_STORY_NAME } from './townStory4.ts';
import { TOWN5_GIFT, TOWN5_STORY_NAME } from './townStory5.ts';
import { LEAF_GARLAND, LEAF_GARLAND_AT } from './leafLantern.ts';
import { PICNIC_BASKET, PICNIC_BASKET_AT } from './picnic.ts';
import { DERBY_TROPHY } from './derby.ts';
import { PET_HOUSE_ITEM, PET_MAX_HEARTS } from './pet.ts';
import {
  BIG_EGG,
  COOP_LEVELS,
  EGG,
  EGG_DAYS,
  HEN_FEED,
  HEN_GIFT_ITEM,
  HEN_MAX_HEARTS,
} from './coop.ts';
import { BARN_LEVELS, FODDER, MILK, STOCK, STOCK_MAX_HEARTS, WOOL } from './barn.ts';
import { GREENHOUSE_LEVELS, greenhousePot } from './greenhouse.ts';
import { TEA_STAMP_REWARD } from './teaStall.ts';
import { SECRETS, SECRET_PRIZE } from './secrets.ts';
import { RESIDENT_TALES } from './residentTales.ts';
import { RESIDENT_TALES2 } from './residentTales2.ts';
import { RESIDENT_PALS } from './residentPal.ts';

/** 확률을 "1/1,000 (0.1%)"처럼 */
export function oddsText(p: number): string {
  if (p <= 0) return '0%';
  const pct = p * 100;
  const pctText = pct >= 1 ? `${+pct.toFixed(1)}%` : `${+pct.toPrecision(2)}%`;
  return `1/${Math.round(1 / p).toLocaleString('ko-KR')} (${pctText})`;
}

const seasonText = (seasons: readonly Season[] | undefined) =>
  seasons?.length ? ` (${seasons.map((s) => SEASON_NAMES[s]).join('·')})` : '';

const FISH_PLACE: Record<string, string> = {
  pond: '연못',
  sea: '조개해변 바다',
  dock: '조개해변 선착장 끝',
  marsh: '물안개 습지',
  cave: '바람골 동굴 호수',
};

const STATION_TEXT = { cook: '요리 (농장 화덕·광장 작업대)', craft: '제작 (광장 작업대)' } as const;

/** 채집 지점 종류 → 그 지점이 있는 맵 이름들 */
function mapsWithGather(kind: string): string[] {
  return MAP_IDS.filter((id) => mapInfo(id).gather.some((g) => g.kind === kind)).map(
    (id) => MAP_NAMES[id],
  );
}

/** 이 아이템을 얻는 곳 (한 줄씩, 한국어) */
export function itemSources(itemId: string): string[] {
  const item = itemById(itemId);
  if (!item) return [];
  const out: string[] = [];

  const start = START_ITEMS.find((s) => s.itemId === itemId);
  if (start) out.push(`처음 접속 선물 ×${start.quantity}`);

  // 상점
  if (item.kind === 'seed') {
    const crop = cropById(item.crop);
    if (crop?.rare) out.push(`떠돌이 상인 (주말, ${SEASON_NAMES[crop.season]})`);
    else if (crop)
      out.push(
        `씨앗 가게 ${item.buyPrice ?? 0}G (${SEASON_NAMES[crop.season]})${isPremiumSeed(item) ? ' · 농사 Lv2부터' : ''}`,
      );
  } else if (
    item.buyPrice &&
    (item.kind === 'tool' || isFertilizer(item.id) || item.id === HEN_FEED || item.id === FODDER)
  )
    out.push(`${shopKeeperById(sellerOf(item))?.shop ?? '마을 상점'} ${item.buyPrice}G`);
  else if (item.buyPrice && item.kind === 'decor') {
    const season = furnitureSeason(item.id);
    out.push(`목공방 가구 ${item.buyPrice}G${season ? ` (${SEASON_NAMES[season]})` : ''}`);
  }

  // 섬의 열매나무 (decor.ts FRUIT_TREES)
  for (const [kind, tree] of Object.entries(FRUIT_TREES)) {
    const seasons = (Object.keys(tree!.fruit) as Season[]).filter(
      (s) => tree!.fruit[s]?.itemId === itemId,
    );
    if (seasons.length)
      out.push(
        `내 섬의 ${itemById(kind)?.name ?? kind} (다 자라면 하루 한 번 흔들기, ${seasons.map((s) => SEASON_NAMES[s]).join('·')})`,
      );
  }
  // 섬 꽃 화단 (flowerBreed.ts)
  if (itemId === BOUQUET) out.push('색 꽃다발이 생기기 전에 꺾은 꽃다발');
  else if (isBouquet(itemId))
    out.push(
      `내 섬의 ${FLOWER_COLORS[bouquetColor(itemId)]?.name ?? '꽃'} 화단에서 맨손으로 꺾기 (화단마다 하루 한 번, 하루 ${BOUQUET_MAX}개)`,
    );
  const merchant = MERCHANT_DECOR.find((d) => d.itemId === itemId);
  if (merchant) out.push(`떠돌이 상인 한정 꾸미기 ${merchant.price}G (주마다 2종)`);
  const upgrade = UPGRADES.find((u) => u.to === itemId);
  if (upgrade)
    out.push(
      `대장간 업그레이드: ${itemById(upgrade.from)?.name ?? upgrade.from}에서, ${upgrade.gold.toLocaleString('ko-KR')}G${upgrade.items.length ? ' + 재료' : ''}`,
    );

  // 화로 제련·절임 항아리
  const smelt = smeltRecipeById(itemId);
  if (smelt)
    out.push(
      `광장 작업대 ${SMELT_DEVICES[deviceOf(smelt)].name}: ${smelt.input.map((i) => `${itemById(i.itemId)?.name ?? i.itemId} ${i.quantity}`).join(' + ')} → 다음 날 아침`,
    );

  // 섬 설비 (islandWorks.ts)
  const dry = dryRecipeById(itemId);
  if (dry)
    out.push(
      `내 섬 건조대: ${itemById(dry.input)?.name ?? dry.input} ${DRY_SET}개 → ${dry.days}일 뒤 아침`,
    );
  if (itemId === HONEY) out.push(`내 섬 벌통: ${HONEY_DAYS}일마다 ${HONEY_JARS}병 (겨울에는 쉼)`);
  if (itemId === FLOWER_HONEY)
    out.push(
      `내 섬 벌통: 가까이에 꽃 화단이 ${HONEY_BEDS}개 이상일 때 ${HONEY_DAYS}일마다 ${HONEY_JARS}병`,
    );

  // 농사
  if (item.kind === 'crop') {
    const crop = CROPS.find((c) => c.id === item.crop);
    if (item.star)
      out.push(
        `밭에서 ${crop?.name ?? '작물'}${josa(crop?.name ?? '작물', '을')} 거둘 때 가끔 (물을 거르지 않거나 고운 비료를 주면 더 자주)`,
      );
    else if (crop)
      out.push(
        `밭에서 키움: ${crop.name} 씨앗, ${crop.growDays}일${crop.regrowDays ? ` (다시 ${crop.regrowDays}일마다)` : ''}`,
      );
  }

  // 채집 지점
  for (const k of GATHER_KINDS)
    for (const d of k.drops) {
      if (d.itemId !== itemId) continue;
      const where = mapsWithGather(k.id);
      if (where.length === 0) continue;
      const chance = d.chance !== undefined ? `, ${Math.round(d.chance * 100)}%` : '';
      const tool = k.tool === 'axe' ? ' · 도끼' : k.tool === 'pickaxe' ? ' · 곡괭이' : '';
      out.push(
        `채집: ${where.join('·')} ${k.name} ×${d.quantity}${seasonText(d.seasons)}${tool}${chance}`,
      );
    }

  // 낚시
  const fish = FISH.find((f) => f.id === itemId);
  if (fish) {
    const cond = [
      fish.rain ? '비 오는 날' : '',
      fish.night ? '밤' : '',
      fish.seasons ? fish.seasons.map((s) => SEASON_NAMES[s]).join('·') : '',
      fish.unlock === 'lighthouse' ? '등대 복구 후' : fish.unlock ? `해금: ${fish.unlock}` : '',
    ].filter(Boolean);
    out.push(
      `낚시: ${fish.spots.map((s) => FISH_PLACE[s] ?? s).join('·')}${cond.length ? ` (${cond.join(', ')})` : ''}`,
    );
  }

  // 곤충 채집 (bugs.ts)
  const bug = bugById(itemId);
  if (bug) {
    const cond = [
      bug.rain ? '비 오는 날' : '',
      bug.when === 'night' ? '밤' : bug.when === 'day' ? '낮' : '',
      bug.seasons.map((s) => SEASON_NAMES[s]).join('·'),
    ].filter(Boolean);
    // 바깥 어디서나 나오면 맵 이름을 늘어놓지 않음
    const where =
      bug.maps.length === BUG_MAPS.size
        ? '바깥 어디서나'
        : bug.maps.map((m) => MAP_NAMES[m]).join('·');
    out.push(`곤충 채집: ${where} (${cond.join(', ')})`);
  }

  // 통발 (traps.ts)
  for (const spot of TRAP_SPOTS)
    for (const c of spot.catches)
      if (c.itemId === itemId)
        out.push(
          `통발: ${spot.name} (미끼를 넣고 다음 날 아침에 건지기${c.seasons ? `, 제철 ${c.seasons.map((s) => SEASON_NAMES[s]).join('·')}` : ''}${c.rare ? ', 드묾' : ''})`,
        );

  // 요리·제작
  for (const r of RECIPES)
    if (r.output.itemId === itemId)
      out.push(`${STATION_TEXT[r.station]} · ${SKILL_NAMES[r.skill]} Lv${r.level}`);

  // 함께 채집
  for (const id of MAP_IDS) {
    const sp = RARE_SPAWNS[id];
    if (sp?.base.itemId === itemId)
      out.push(`반짝이는 자리 기본 보상: ${MAP_NAMES[id]} ×${sp.base.quantity}`);
    const g = GIANTS[id];
    for (const d of g?.drops ?? [])
      if (d.itemId === itemId)
        out.push(`${MAP_NAMES[id]} ${g!.name} (함께 쓰러뜨리면) ×${d.quantity}`);
  }

  // 땅 파기 자리 (괭이)
  const digMaps: string[] = [];
  for (const id of MAP_IDS) {
    const d = DIG_SPOTS[id];
    const drop = d?.drops.find((x) => x.itemId === itemId);
    if (d && drop) digMaps.push(`${MAP_NAMES[id]} ${oddsText(digChance(d, itemId))}`);
  }
  if (digMaps.length) out.push(`땅 파기 자리 (괭이): ${digMaps.join(', ')}`);

  // 행운 굴림
  if (itemId === LEGENDARY_ITEM) {
    out.push(
      `행운 굴림 (어디서나): 보통 채집·낚시 ${oddsText(LUCK_ODDS.normal.legendary)}, 땅 파기 ${oddsText(LUCK_ODDS.dig.legendary)}, 반짝이는 자리 ${oddsText(LUCK_ODDS.sparkle.legendary)}, 큰 나무 ${oddsText(LUCK_ODDS.giant.legendary)}`,
    );
  }
  for (const id of MAP_IDS) {
    const t = MAP_TREASURE[id as MapId];
    if (!t) continue;
    const tier = t.rare === itemId ? 'rare' : t.epic === itemId ? 'epic' : null;
    if (!tier) continue;
    out.push(
      `행운 굴림 (${MAP_NAMES[id]}): 보통 채집·낚시 ${oddsText(LUCK_ODDS.normal[tier])}` +
        (DIG_SPOTS[id] ? `, 땅 파기 ${oddsText(LUCK_ODDS.dig[tier])}` : '') +
        `, 반짝이는 자리 ${oddsText(LUCK_ODDS.sparkle[tier])}` +
        (GIANTS[id] ? `, ${GIANTS[id]!.name} ${oddsText(LUCK_ODDS.giant[tier])}` : ''),
    );
  }

  if (item.kind === 'ticket') out.push('숙련도 합계 8·12·16 보상');
  if (itemId === 'harvest_scarecrow')
    out.push('가을 수확제 기념품 (가을 22~28일, 마을 바구니가 가득 차고 가을 작물 5개 이상 내면)');
  if (itemId === 'star_tree')
    out.push(
      '겨울 별빛 축제 기념품 (겨울 22~28일, 마을 별빛 트리가 다 차고 겨울 장식 5개 이상 걸면)',
    );
  if (itemId === 'flower_arch')
    out.push('봄 꽃 축제 기념품 (봄 22~28일, 마을 꽃수레가 다 차고 들꽃·봄 작물 5개 이상 꽂으면)');
  if (itemId === 'shell_chime')
    out.push(
      '여름 바닷가 축제 기념품 (여름 22~28일, 마을 모래성이 다 차고 조개·소라·해초 5개 이상 붙이면)',
    );
  if (itemId === TEA_STAMP_REWARD)
    out.push(
      '처마 찻집 단골 수첩 (봄·여름·가을·겨울 계절 차를 한 번씩 마셔 도장 넷을 모으면 — 빵집 보리)',
    );
  for (const [rid, v] of Object.entries(FAV_VASES))
    if (itemId === v.item)
      out.push(
        `${residentById(rid)?.name ?? '주민'}에게 좋아하는 꽃(${FLOWER_COLORS[FAV_FLOWERS[rid]?.color ?? 0]?.name}) 꽃다발을 ${FAV_VASE_GIFTS}번 주면 다음 날 답례 편지로`,
      );
  for (const [rid, tale] of Object.entries(RESIDENT_TALES))
    if (itemId === tale.gift)
      out.push(
        `${residentById(rid)?.name ?? '주민'}의 이야기 「${tale.title}」를 마치면 (하트 2~5 이야기 조각을 다 듣고 부탁을 들어주면)`,
      );
  for (const [rid, tale] of Object.entries(RESIDENT_TALES2))
    if (itemId === tale.gift)
      out.push(
        `${residentById(rid)?.name ?? '주민'}의 둘째 이야기 「${tale.title}」를 마치면 (첫 이야기 다음 날부터 조각 셋과 부탁)`,
      );
  for (const [rid, pal] of Object.entries(RESIDENT_PALS))
    if (itemId === pal.gift) {
      const who = residentById(rid)?.name ?? '주민';
      out.push(
        `${who}${josa(who, '와')} 단짝 이웃이 되면 (하트 5의 대화와 첫 이야기를 마친 뒤, 약속을 지키는 하루)`,
      );
    }
  if (itemId === TOWN5_GIFT) out.push(`마을 이야기 5부 「${TOWN5_STORY_NAME}」를 마치면`);
  if (itemId === TOWN4_GIFT) out.push(`마을 이야기 4부 「${TOWN4_STORY_NAME}」를 마치면`);
  if (itemId === TOWN3_GIFT) out.push(`마을 이야기 3부 「${TOWN3_STORY_NAME}」를 마치면`);
  if (itemId === LEAF_GARLAND) out.push(`잎등을 ${LEAF_GARLAND_AT}번 띄우면 너울의 편지로`);
  const seen = BIRD_GIFTS.find((g) => g.item === itemId);
  if (seen) out.push(`새 도감 ${seen.count}종 기념 선물`);
  if (itemId === COOKOFF_TROPHY) out.push(`${COOKOFF_NAME} 1등 (봄·겨울 17일)`);
  if (itemId === KITE_GIFT) out.push(`연을 ${KITE_GIFT_AT}m 넘게 처음 띄웠을 때`);
  if (itemId === DERBY_TROPHY)
    out.push('여름·가을 16일 마을 낚시 대회에서 1등을 하면 물결의 편지로');
  // 닭장 (coop.ts)·유리 온실 (greenhouse.ts)·외양간 (barn.ts)
  const l =
    itemId === COOP
      ? COOP_LEVELS[0]
      : itemId === GREENHOUSE
        ? GREENHOUSE_LEVELS[0]
        : itemId === BARN
          ? BARN_LEVELS[0]
          : undefined;
  if (l) {
    out.push(
      `목공방에서 짓기: ${l.gold.toLocaleString('ko-KR')}G + ${l.items.map((i) => `${itemById(i.itemId)?.name ?? i.itemId} ${i.quantity}`).join(' + ')}`,
    );
  }
  const pot = greenhousePot(itemId);
  if (pot)
    out.push(
      `내 섬 넓은 온실·별빛 온실의 ${pot.pot} (${pot.price.toLocaleString('ko-KR')}G, ${pot.growDays}일 뒤 첫 열매, 그 뒤 ${pot.regrowDays}일마다)`,
    );
  if (itemId === HEN_GIFT_ITEM) out.push(`내 섬의 닭과 처음 하트 ${HEN_MAX_HEARTS}이 되면`);
  for (const s of Object.values(STOCK))
    if (itemId === s.gift)
      out.push(
        `내 섬 외양간의 ${s.name}${josa(s.name, '와')} 처음 하트 ${STOCK_MAX_HEARTS}이 되면`,
      );
  if (itemId === MILK) out.push(`내 섬 외양간: 여물을 먹은 소가 ${STOCK.cow.days}일마다 하나`);
  if (itemId === WOOL) out.push(`내 섬 외양간: 여물을 먹은 양이 ${STOCK.sheep.days}일마다 하나`);
  if (itemId === EGG) out.push(`내 섬 닭장: 모이를 먹은 닭이 ${EGG_DAYS}일마다 하나`);
  if (itemId === BIG_EGG)
    out.push('내 섬 닭장: 하트 3부터 가끔 (하트가 높을수록, 작물을 먹이면 더 자주)');
  if (itemId === SECRET_PRIZE) out.push(`숨은 길 ${SECRETS.length}곳을 모두 찾으면`);
  if (itemId === PET_HOUSE_ITEM) out.push(`섬의 반려동물과 하트 ${PET_MAX_HEARTS}이 되면`);
  if (itemId === PICNIC_BASKET)
    out.push(`서로 다른 계절 소풍 ${PICNIC_BASKET_AT}번에 도시락을 나누면 보리의 편지로`);
  if (itemId === TOWN2_GIFT) out.push(`마을 이야기 2부 「${TOWN2_STORY_NAME}」를 마치면`);
  if (itemId === RESIDENT_STAR_REWARD)
    out.push(
      `하트 ${RESIDENT_STAR_HEARTS} 주민 다섯이 알려 주는 별자리를 맑은 밤 등대언덕에서 다 보면`,
    );
  if (itemId === STAR_REWARD)
    out.push(`겨울 맑은 밤 등대언덕에서 별자리 ${CONSTELLATIONS.length}개를 다 보면`);
  if (WEEKLY_DECOR.includes(itemId))
    out.push(
      `목공방 이번 주 꾸미기 (${WEEKLY_DECOR_PRICE}G, 주마다 바뀌어 ${WEEKLY_DECOR.length}주마다 다시 옴)`,
    );
  if (itemId === 'tteokguk')
    out.push('새해 인사 편지 (봄 1~3일, 2년차부터 해마다 한 그릇 — 식당 주인 모락)');
  if (itemId === 'snowball') out.push('눈 오는 날 섬에서 맨손으로 빈 땅에 서서 쓰기 (기력 1)');
  return out;
}

export interface CatalogEntry {
  id: string;
  name: string;
  kind: ItemDef['kind'];
  grade: Grade;
  sellPrice: number | null;
  buyPrice: number | null;
  icon: ItemDef['icon'];
  sources: string[];
}

/** 모든 아이템 + 등급 + 얻는 곳 */
export function itemCatalog(): CatalogEntry[] {
  return ITEMS.map((i) => ({
    id: i.id,
    name: i.name,
    kind: i.kind,
    grade: itemGrade(i),
    sellPrice: i.sellPrice ?? null,
    buyPrice: i.buyPrice ?? null,
    icon: i.icon,
    sources: itemSources(i.id),
  }));
}
