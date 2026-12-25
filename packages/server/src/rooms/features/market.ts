// MapRoom 기능: 오늘의 귀한 것 (shared market.ts, 서버 전체 값은 marketBoard.ts)
// - 접속(hello)·06시(한국 시간)·팔 때 오늘 시세와 남은 웃돈을 보냄
// - 팔기·출하 값: 기준가 + 웃돈(오늘 남은 만큼까지). 출하함은 넣은 때 값으로 고정 (ShippingRecord.value)
// - 06시가 지나 값이 내려갔으면(화면이 본 expect보다 낮으면) 팔지 않고 다시 물음 — 올랐으면 그냥 팖
import { type Client } from 'colyseus';
import {
  MARKET_BONUS_CAP,
  MARKET_TELLERS,
  MESSAGE,
  addMarketBonus,
  emptyCollection,
  itemById,
  josa,
  marketBonusLeft,
  marketFavProblem,
  marketFavToday,
  marketHintLine,
  marketLine,
  marketMult,
  marketNotice,
  marketPctText,
  marketPicksFor,
  marketSale,
  nextMarketChange,
  type MarketFavMessage,
  type MarketKind,
  type MarketMessage,
  type MarketSale,
} from '@mmo/shared';
import { type Sim, isLive } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 이 사람의 오늘 귀한 것 (찜한 것은 배수가 더 높음) */
const picksOf = (room: RoomCore, sim: Sim, day: number) =>
  marketPicksFor(room.ctx.market.picks(day), sim.eco.collection?.marketFav, day);

/** 이 사람에게 보낼 오늘 시세 */
export function marketMessage(room: RoomCore, sim: Sim): MarketMessage {
  const market = room.ctx.market;
  const day = market.day();
  return {
    day,
    changesAt: nextMarketChange(room.worldClock.now()),
    picks: picksOf(room, sim, day).map((p) => ({
      ...p,
      teller: MARKET_TELLERS[p.kind],
      line: marketLine(p, day),
    })),
    bonusLeft: marketBonusLeft(sim.eco.market, day),
    bonusCap: MARKET_BONUS_CAP,
    fav: marketFavToday(sim.eco.collection?.marketFav, day, market.picks(day)),
  };
}

export function sendMarket(room: RoomCore, sim: Sim) {
  sim.client.send(MESSAGE.market, marketMessage(room, sim));
}

/** C→S 오늘 시세 요청 (게시판 시세 탭·팔기 창을 열 때) */
export function handleMarket(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (sim) sendMarket(room, sim);
}

/** C→S 오늘의 귀한 것 하나 찜하기 (하루 한 번, 바꿀 수 없음). 어디서나 — 게시판 시세 탭에서 고름 */
export function handleMarketFav(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const itemId = (msg as Partial<MarketFavMessage> | null | undefined)?.itemId;
  const day = room.ctx.market.day();
  const picks = room.ctx.market.picks(day);
  const c = (sim.eco.collection ??= emptyCollection());
  const problem = marketFavProblem(c.marketFav, picks, itemId, day);
  if (problem) {
    sendMarket(room, sim);
    return notice(room, client, problem, 'error');
  }
  c.marketFav = { day, itemId: itemId as string };
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendMarket(room, sim);
  const name = itemById(itemId as string)?.name ?? '';
  const mult = marketMult(picksOf(room, sim, day), itemId as string);
  notice(
    room,
    client,
    `오늘은 ${name}${josa(name, '을')} 찜했어요! 내일 아침 6시까지 ${marketPctText(mult)}로 팔아요.`,
    'harvest',
  );
}

/**
 * 팔기·출하 값 (아직 바꾸지 않음 — 확정은 takeMarketBonus).
 * @param baseUnit 기준가 (sellPriceFor — 숙련도 덤 포함)
 */
export function marketSaleFor(
  room: RoomCore,
  sim: Sim,
  itemId: string,
  baseUnit: number,
  quantity: number,
): MarketSale & { day: number } {
  const day = room.ctx.market.day();
  const mult = marketMult(picksOf(room, sim, day), itemId);
  return { ...marketSale(baseUnit, quantity, mult, marketBonusLeft(sim.eco.market, day)), day };
}

/** 받은 웃돈을 오늘 기록에 더함 (같은 경제 저장에 실림) */
export function takeMarketBonus(sim: Sim, sale: MarketSale & { day: number }) {
  if (sale.bonus > 0) sim.eco.market = addMarketBonus(sim.eco.market, sale.day, sale.bonus);
}

/**
 * 매 틱: 시세 날이 바뀌었으면(한국 시간 06시) 이 룸의 사람들에게 아침 알림·새 시세.
 * 씨앗이 늦게 읽혔으면(서버가 막 켜짐·DB가 느림) 알림 없이 시세만 다시 (hello 때는 빈 목록이었을 수 있음)
 */
export function checkMarketDay(room: RoomCore) {
  const market = room.ctx.market;
  market.retry();
  const day = market.day();
  const ready = market.ready;
  if (day === room.marketDay && ready === room.marketReady) return;
  const first = room.marketDay < 0;
  const newDay = !first && day !== room.marketDay;
  const lateSeed = ready !== room.marketReady;
  room.marketDay = day;
  room.marketReady = ready;
  // 룸이 막 열렸을 때는 알리지 않음 (들어온 사람은 hello에서 받음)
  if (first && !lateSeed) return;
  const text = newDay ? marketNotice(market.picks(day)) : null;
  for (const [id, sim] of room.sims) {
    if (!isLive(room.ctx, sim, id)) continue;
    if (text) notice(room, sim.client, text, 'town');
    sendMarket(room, sim);
  }
}

/** 저녁(한국 시간 18시~) 주민 대화: 내일 귀해질 자기 분야 물건 (보리 작물·물결 물고기·솔잎 채집물) */
export function marketHintFor(room: RoomCore, kind: string): string | undefined {
  if (kind !== 'crop' && kind !== 'fish' && kind !== 'forage') return undefined;
  const market = room.ctx.market;
  const tomorrow = market.picks(market.day() + 1).find((p) => p.kind === (kind as MarketKind));
  return tomorrow ? marketHintLine(tomorrow) : undefined;
}
