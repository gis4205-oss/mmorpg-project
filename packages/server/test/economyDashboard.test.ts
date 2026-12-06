// 운영자 경제 모니터링: 생성·회수·회수율, 플레이어끼리 오간 골드, 시장 상위 아이템, 쏠림·경고
import { describe, expect, it } from 'vitest';
import { buildEconomyReport, gini, parseItemDetail } from '../src/economyReport.ts';

describe('경제 모니터링', () => {
  it('아이템 내용 읽기: "potato x3, carrot x2 (상인)"', () => {
    expect(parseItemDetail('potato x3, carrot x2 (상인)')).toEqual([
      ['potato', 3],
      ['carrot', 2],
    ]);
    expect(parseItemDetail('도감 10종')).toEqual([]);
  });

  it('지니: 모두 같으면 0, 한 사람만 가지면 1에 가까움', () => {
    expect(gini([100, 100, 100, 100])).toBe(0);
    expect(gini([0, 0, 0, 1000])).toBe(0);
    expect(gini([1, 1, 1, 1000])).toBeGreaterThan(0.7);
  });

  it('집 저금통은 그날 순합만: 넣었다 꺼내면 0, 넣은 채 남은 골드는 회수', () => {
    const r = buildEconomyReport({
      days: [
        { day: '2026-12-08', reason: 'houseFund', pos: 1000, neg: -1000, count: 2 },
        { day: '2026-12-09', reason: 'houseFund', pos: 500, neg: -3000, count: 3 },
      ],
      items: [],
      golds: [100],
      active7d: 1,
    });
    expect(r.days).toEqual([
      { day: '2026-12-08', created: 0, removed: 0, net: 0, transferred: 0 },
      { day: '2026-12-09', created: 0, removed: 2500, net: -2500, transferred: 0 },
    ]);
    expect(r.flow).toMatchObject({ created: 0, removed: 2500 });
  });

  it('시세로 더 번 골드: 판매 "@값 +웃돈", 출하 "=합 +웃돈"만 셈', () => {
    const r = buildEconomyReport({
      days: [],
      items: [
        { reason: 'sell', detail: 'potato x2 @120 +80', delta: 240 },
        { reason: 'sell', detail: 'carrot x3', delta: 90 },
        {
          reason: 'ship',
          detail: 'potato x4 =480 +160, stone x10 =20, crucian x2 =90 +30',
          delta: 590,
        },
        { reason: 'buy', detail: 'potato_seed x10', delta: -300 },
      ],
      golds: [100],
      active7d: 1,
    });
    expect(r.marketBonus).toEqual({ sell: { gold: 80, count: 1 }, ship: { gold: 190, count: 1 } });
  });

  it('기간 합계의 저금통은 기간 순합: 밤을 넘겨 넣었다 빼도 회수율이 부풀지 않음', () => {
    const r = buildEconomyReport({
      days: [
        { day: '2026-12-08', reason: 'sell', pos: 1000, neg: 0, count: 1 },
        { day: '2026-12-08', reason: 'buy', pos: 0, neg: -100, count: 1 },
        { day: '2026-12-08', reason: 'houseFund', pos: 0, neg: -3000, count: 1 },
        { day: '2026-12-09', reason: 'houseFund', pos: 3000, neg: 0, count: 1 },
      ],
      items: [],
      golds: [900],
      active7d: 1,
    });
    expect(r.flow).toMatchObject({ created: 1000, removed: 100, recovery: 0.1 });
  });

  it('생성·회수·회수율, 첫 선물은 따로, 거래·선물은 오간 양만 (편지 우표는 사라진 골드)', () => {
    const r = buildEconomyReport({
      days: [
        { day: '2026-12-08', reason: 'start', pos: 1000, neg: 0, count: 2 },
        { day: '2026-12-08', reason: 'sell', pos: 800, neg: 0, count: 4 },
        { day: '2026-12-08', reason: 'buy', pos: 0, neg: -300, count: 3 },
        { day: '2026-12-09', reason: 'ship', pos: 1200, neg: 0, count: 2 },
        { day: '2026-12-09', reason: 'upgrade', pos: 0, neg: -1000, count: 1 },
        // 거래 200G가 오감 (보낸 쪽 −200, 받은 쪽 +200)
        { day: '2026-12-09', reason: 'trade', pos: 200, neg: -200, count: 2 },
        // 편지: 50G 동봉 + 우표 10G → 받은 쪽 +50, 보낸 쪽 −60
        { day: '2026-12-09', reason: 'mail', pos: 50, neg: -60, count: 2 },
      ],
      items: [
        { reason: 'sell', detail: 'potato x4', delta: 320 },
        { reason: 'ship', detail: 'pumpkin x2, potato x1', delta: 900 },
        { reason: 'buy', detail: 'potato_seed x10', delta: -300 },
      ],
      golds: [1700, 100, 100, 100, 100, 100, 100, 100, 100, 100],
      active7d: 3,
    });
    expect(r.days).toEqual([
      { day: '2026-12-08', created: 800, removed: 300, net: 500, transferred: 0 },
      { day: '2026-12-09', created: 1200, removed: 1010, net: 190, transferred: 250 },
    ]);
    expect(r.flow).toMatchObject({ created: 2000, removed: 1310, net: 690, startGold: 1000 });
    expect(r.flow.recovery).toBeCloseTo(0.66, 2);
    expect(r.market).toMatchObject({ trades: 1, tradeGold: 200, mailGold: 50 });
    // 출하 900G는 수량대로 나눔 (호박 2/3, 감자 1/3), 골드 많은 순
    expect(r.market.topSold).toEqual([
      { itemId: 'potato', quantity: 5, gold: 620 },
      { itemId: 'pumpkin', quantity: 2, gold: 600 },
    ]);
    expect(r.market.topBought).toEqual([{ itemId: 'potato_seed', quantity: 10, gold: 300 }]);
    expect(r.supply).toMatchObject({ total: 2600, characters: 10, active7d: 3, median: 100 });
    expect(r.supply.top10Share).toBeCloseTo(0.65, 2);
    // 상위 10%가 65% → 쏠림 경고, 회수율 66%라 쌓임 경고는 없음
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('쏠림');
  });

  it('섬 보상 흐름: 별점·도장·예쁜 섬 편지·섬 이사를 나눠서', () => {
    const r = buildEconomyReport({
      days: [],
      items: [
        { reason: 'island', detail: 'stars:2', delta: 300 },
        { reason: 'island', detail: 'stars:3', delta: 800 },
        { reason: 'island', detail: 'stamps:10', delta: 500 },
        { reason: 'island', detail: 'abc12345', delta: -5000 },
        { reason: 'mail', detail: '마을 게시판의 편지: 1,000G', delta: 1000 },
        { reason: 'mail', detail: '친구의 편지: 10G', delta: 10 },
        { reason: 'sell', detail: 'potato x3', delta: 90 },
      ],
      golds: [],
      active7d: 0,
    });
    expect(r.island).toEqual({
      stars: { gold: 1100, count: 2 },
      stamps: { gold: 500, count: 1 },
      pretty: { gold: 1000, count: 1 },
      move: { gold: -5000, count: 1 },
    });
  });

  it('열매나무 흐름: 묘목 산 골드·열매와 열매 요리 판 골드·심긴 나무 (숲 열매는 빼고)', () => {
    const r = buildEconomyReport({
      days: [],
      items: [
        { reason: 'buy', detail: 'peach_tree x1', delta: -900 },
        { reason: 'buy', detail: 'potato_seed x2', delta: -80 },
        { reason: 'sell', detail: 'peach x2, wild_berry x2', delta: 130 },
        { reason: 'ship', detail: 'apple_pie x1', delta: 220 },
      ],
      golds: [],
      active7d: 0,
      fruitTrees: [{ kind: 'peach_tree', count: 2, islands: 1 }],
    });
    expect(r.fruit.saplings).toEqual({ quantity: 1, gold: 900 });
    // 판매 130G를 4개로 나눠서 복숭아 2개 몫만
    expect(r.fruit.fruitSold).toEqual({ quantity: 2, gold: 65 });
    expect(r.fruit.dishSold).toEqual({ quantity: 1, gold: 220 });
    expect(r.fruit.trees).toEqual([
      { kind: 'peach_tree', count: 2, islands: 1, name: '복숭아나무 묘목' },
    ]);
  });

  it('회수율이 30%보다 낮으면 "쌓이는 중" 경고', () => {
    const r = buildEconomyReport({
      days: [
        { day: '2026-12-08', reason: 'sell', pos: 1000, neg: 0, count: 1 },
        { day: '2026-12-08', reason: 'buy', pos: 0, neg: -100, count: 1 },
      ],
      items: [],
      golds: [900],
      active7d: 1,
    });
    expect(r.flow.recovery).toBe(0.1);
    expect(r.warnings[0]).toContain('쌓이고');
  });
});
