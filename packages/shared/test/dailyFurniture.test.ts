// 오늘의 가구 (dailyFurniture.ts): 날마다 셋, 이번 계절 잡화점 가구 빼기, 다시 사기 +20%, 사서 팔아 벌 수 없음
import { describe, expect, it } from 'vitest';
import {
  DAILY_FURNITURE_COUNT,
  DAILY_FURNITURE_IDS,
  DAILY_FURNITURE_PRICE,
  FURNITURE,
  DAYS_PER_SEASON,
  REAL_MS_PER_GAME_DAY,
  dailyFurnitureDay,
  dailyFurnitureSeason,
  dailyFurnitureIds,
  dailyFurnitureStock,
  furnitureSeason,
  furnitureStock,
  itemById,
  marketDayStart,
  rebuyPrice,
  rebuyStock,
  setHelperPick,
  setHelperStock,
} from '../src/index.ts';

describe('오늘의 가구', () => {
  it('집 안 가구만, 되파는 값은 산 값의 반 이하 (작업대 가구는 판매가의 2.5배 이상)', () => {
    for (const id of DAILY_FURNITURE_IDS) {
      expect(FURNITURE).toContain(id);
      const item = itemById(id)!;
      const price = DAILY_FURNITURE_PRICE[id]!;
      const sell = item.sellPrice ?? 0;
      expect(sell * 2, id).toBeLessThanOrEqual(price);
      if (!item.buyPrice) expect(sell * 2.5, id).toBeLessThanOrEqual(price);
      else expect(price).toBe(item.buyPrice);
    }
    // 늘 파는 가구·귀한 보상은 오늘의 가구가 아님
    for (const id of ['bed', 'telescope', 'fish_print', 'big_tank', 'cupboard'])
      expect(DAILY_FURNITURE_IDS).not.toContain(id);
  });

  it('날마다 서로 다른 셋, 같은 날이면 같음, 이번 계절 잡화점 가구는 빠짐', () => {
    const seen = new Set<string>();
    for (let day = 20_000; day < 20_060; day++) {
      const ids = dailyFurnitureIds(day, 'winter');
      expect(ids).toHaveLength(DAILY_FURNITURE_COUNT);
      expect(new Set(ids).size).toBe(DAILY_FURNITURE_COUNT);
      expect(dailyFurnitureIds(day, 'winter')).toEqual(ids);
      for (const id of ids) {
        expect(furnitureSeason(id)).not.toBe('winter');
        seen.add(id);
      }
    }
    // 두 달이면 거의 다 한 번씩 나옴
    expect(seen.size).toBeGreaterThan(DAILY_FURNITURE_IDS.length - 4);
    // 한국 시간 06시에 바뀜
    const start = marketDayStart(20_100);
    expect(dailyFurnitureDay(start)).toBe(20_100);
    expect(dailyFurnitureDay(start - 1)).toBe(20_099);
  });

  it('잡화점 값: 오늘의 가구는 그 값, 이번 계절 잡화점 가구와 겹치지 않음', () => {
    const now = marketDayStart(20_100) + 1000;
    // 게임 시계를 그날 06시에 봄 1일로
    const epoch = marketDayStart(20_100);
    const stock = dailyFurnitureStock(now, epoch);
    expect(stock.map((i) => i.id)).toEqual(dailyFurnitureIds(20_100, 'spring'));
    for (const i of stock) expect(i.buyPrice).toBe(DAILY_FURNITURE_PRICE[i.id]);
    const shop = furnitureStock('spring').map((i) => i.id);
    for (const i of stock) expect(shop).not.toContain(i.id);
  });

  it('도감에 있는 것만 +20%로 다시 삼 (오늘의 가구·이번 계절 잡화점 가구는 빠짐)', () => {
    expect(rebuyPrice('fish_tank')).toBe(1200);
    expect(rebuyPrice('stump_stool')).toBe(150);
    const now = marketDayStart(20_100) + 1000;
    const epoch = marketDayStart(20_100);
    const today = dailyFurnitureIds(20_100, 'spring');
    const book = Object.fromEntries(
      [...DAILY_FURNITURE_IDS, 'bed', 'telescope'].map((id) => [id, 1]),
    );
    const stock = rebuyStock(book, now, epoch);
    const ids = stock.map((i) => i.id);
    for (const id of today) expect(ids).not.toContain(id);
    expect(ids).not.toContain('cherry_vase'); // 봄 잡화점에서 원래 값으로 팖
    expect(ids).not.toContain('bed');
    const want = DAILY_FURNITURE_IDS.filter(
      (id) => !today.includes(id) && furnitureSeason(id) !== 'spring',
    );
    expect(ids).toEqual(want);
    for (const i of stock) expect(i.buyPrice).toBe(rebuyPrice(i.id));
    expect(rebuyStock(undefined, now, epoch)).toEqual([]);
    // 겨울 1일에 맞춘 시계: 벽난로는 겨울 잡화점에서 원래 값
    const winter = epoch - REAL_MS_PER_GAME_DAY * DAYS_PER_SEASON * 3;
    expect(rebuyStock({ fireplace: 1 }, now, winter).map((i) => i.id)).toEqual([]);
  });

  it('06시 뒤 게임 계절이 바뀌어도 그날 목록·값은 그대로 (다음 06시에 바뀜)', () => {
    const start = marketDayStart(20_100);
    // 06시엔 봄 28일, 한 시간 뒤 여름
    const epoch = start - REAL_MS_PER_GAME_DAY * DAYS_PER_SEASON + 3_600_000;
    expect(dailyFurnitureSeason(start, epoch)).toBe('spring');
    expect(dailyFurnitureSeason(start + 7_200_000, epoch)).toBe('spring');
    const at6 = dailyFurnitureStock(start + 1000, epoch);
    expect(dailyFurnitureStock(start + 7_200_000, epoch)).toEqual(at6);
    expect(at6.map((i) => i.id)).toEqual(dailyFurnitureIds(20_100, 'spring'));
    const book = Object.fromEntries(DAILY_FURNITURE_IDS.map((id) => [id, 1]));
    expect(rebuyStock(book, start + 7_200_000, epoch)).toEqual(
      rebuyStock(book, start + 1000, epoch),
    );
    // 다음 06시에는 여름으로
    expect(dailyFurnitureSeason(marketDayStart(20_101), epoch)).toBe('summer');
  });

  it('세트 맞추기 도움: 모으기 시작한 세트에 빠진 가구 하나, 가장 많이 모은 세트 먼저, 매일 바뀜', () => {
    // 아무것도 안 모았으면 없음
    expect(setHelperPick(undefined, 20_100, 'winter')).toBeNull();
    expect(setHelperPick({}, 20_100, 'winter')).toBeNull();
    // 도토리 아이방 2개(장난감 상자·파스텔 러그) vs 이끼숲 오두막 1개(협탁): 아이방에 빠진 흔들 목마·별 모빌 중 하나
    const book = { toy_chest: 1, pastel_rug: 1, nightstand: 1 };
    const seen = new Set<string>();
    for (let day = 20_000; day < 20_040; day++) {
      const pick = setHelperPick(book, day, 'winter');
      const today = dailyFurnitureIds(day, 'winter');
      const kids = ['rocking_horse', 'star_mobile'].filter((id) => !today.includes(id));
      // 오늘의 가구 셋과 겹치지 않음 — 아이방 조각이 둘 다 오늘의 가구면 그다음 세트(이끼숲)에서
      if (kids.length) {
        expect(pick?.setName).toBe('도토리 아이방');
        expect(kids).toContain(pick?.id);
        seen.add(pick!.id);
      } else expect(pick?.setName).toBe('이끼숲 오두막');
      if (pick) expect(today).not.toContain(pick.id);
    }
    expect(seen).toEqual(new Set(['rocking_horse', 'star_mobile']));
    // 오늘의 가구로 나올 수 없는 조각(늘 파는 가구·귀한 보상)은 고르지 않음: 별바라기 서재는 별 지도만
    for (let day = 20_000; day < 20_020; day++) {
      const pick = setHelperPick({ bookshelf: 1, telescope: 1 }, day, 'winter');
      if (pick) expect(pick.id).toBe('star_chart');
    }
    // 큰 어항이 있으면 어항 조각은 채운 것
    for (let day = 20_000; day < 20_020; day++)
      expect(setHelperPick({ big_tank: 1, shell_lamp: 1 }, day, 'winter')?.id).not.toBe(
        'fish_tank',
      );
    // 그날 06시의 도감으로 고름: 오늘 처음 가진 가구는 아직 없는 것으로 보고, 도움 가구를 샀으면 그날은 칸이 끝남
    for (let day = 20_000; day < 20_040; day++) {
      const start = marketDayStart(day);
      const pick = setHelperPick(book, day, 'winter');
      if (!pick) continue;
      expect(setHelperPick({ ...book, [pick.id]: start + 60_000 }, day, 'winter')).toBeNull();
      expect(setHelperPick({ ...book, [pick.id]: start - 1 }, day, 'winter')?.id).not.toBe(pick.id);
      // 오늘 처음 모으기 시작한 세트는 내일부터
      expect(setHelperPick({ telescope: start + 1 }, day, 'winter')).toBeNull();
    }
    // 이번 계절 잡화점 가구(겨울 벽난로)는 빠짐
    for (let day = 20_000; day < 20_020; day++)
      expect(setHelperPick({ snowman_doll: 1 }, day, 'winter')?.id).not.toBe('fireplace');
    // 잡화점 값은 오늘의 가구와 같음
    const now = marketDayStart(20_100) + 1000;
    const epoch = now - REAL_MS_PER_GAME_DAY * 3;
    for (const i of setHelperStock(book, now, epoch))
      expect(i.buyPrice).toBe(DAILY_FURNITURE_PRICE[i.id]);
  });
});
