// MapRoom 기능: 집 넓히기 (shared houseLevel.ts, docs/HOUSE_ECONOMY.md 3장)
// 잡화점 "집 늘리기" 탭: 집 저금통에 넣기·꺼내기·공사 시작 → 다음 게임 날 06:00 완성.
// 골드·저금통·재료·공사 상태는 한 경제 저장(queueEconomySave)으로 — 하나만 저장되는 일이 없게.
// 완성은 "+1"이 아니라 공사한 단계로 맞춤(settleHouse) → 06:00과 접속이 겹쳐도 두 번 오르지 않음
import { type Client } from 'colyseus';
import {
  MESSAGE,
  depositHouse,
  emptyHouseStyle,
  houseBuilding,
  houseInfo,
  houseLevelOf,
  houseRaisedDay,
  HOUSE_RAISE_LEVEL,
  ATTIC_LEVEL,
  exteriorLook,
  CELLAR_LEVEL,
  houseMapFor,
  HOUSE_LEVELS,
  settleHouse,
  startHouseBuild,
  withdrawHouse,
  josa,
  type HouseFundMessage,
  type HouseStyle,
} from '@mmo/shared';
import { type Sim, isReq } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { syncDecor } from './decor.ts';
import { notice } from './guestbook.ts';
import { houseStyleOf } from './houseStyle.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';
import { atKeeper } from './shopKeepers.ts';

/** 섬·집 룸: 주인 집 단계·공사 중을 상태에. 집 안이면 그 단계 너비의 지도로 (충돌·꾸미기 판정 모두) */
export function applyOwnerHouse(room: RoomCore, style: HouseStyle | undefined, today: number) {
  const h = style ?? emptyHouseStyle();
  room.ownerHouse = h;
  const level = houseLevelOf(h, today);
  room.state.houseBuilding = houseBuilding(h, today);
  if (
    room.mapId === 'house' &&
    (room.state.houseLevel !== level || room.mapData !== houseMapFor(level))
  ) {
    room.mapData = houseMapFor(level);
    room.info = houseInfo(level);
    syncDecor(room);
  }
  room.state.houseLevel = level;
  room.state.houseRaised = houseRaisedDay(h, today) + 1;
  room.state.houseLook = exteriorLook(h);
  room.state.plateText = h.plateText ?? '';
}

/** 집 저금통 넣기·꺼내기·공사 시작 (마을 상점 목수 앞에서만) */
export function handleHouseFund(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<HouseFundMessage>;
  if (!sim || !isReq(m.req) || (m.op !== 'put' && m.op !== 'take' && m.op !== 'build')) return;
  if (room.seen(sim, m.req)) return;
  if (!atKeeper(room, client, 'carpenter')) return;
  const today = room.worldClock.today();
  // 끝난 공사가 아직 저장 전이면 먼저 맞춤 (넣기·꺼내기가 옛 단계 기준으로 계산되지 않게)
  settleHouseBuild(room, sim, today);
  const h = sim.eco.house ?? emptyHouseStyle();

  if (m.op === 'build') {
    const res = startHouseBuild(h, sim.eco.inventory, today, sim.eco.decor);
    if (!res.ok) return notice(room, client, res.error, 'error');
    sim.eco.house = res.style;
    sim.eco.inventory = res.inventory;
    // 골드는 넣을 때 이미 빠짐 → 골드 기록 없음 (재료·저금통·공사가 같은 저장에)
    void queueEconomySave(room, sim, []);
    sendUpdate(room, sim, { slots: res.changed });
    client.send(MESSAGE.houseStyle, houseStyleOf(room, sim));
    room.ctx.farms.setStyle(sim.accountId, res.style);
    return notice(
      room,
      client,
      `${res.def.name} 공사를 시작했어요! 내일 아침 06:00이면 다 지어져요. 🔨`,
      'town',
    );
  }

  const amount = m.amount;
  if (typeof amount !== 'number') return;
  const res =
    m.op === 'put' ? depositHouse(h, sim.eco.gold, amount, today) : withdrawHouse(h, amount);
  if (!res.ok) return notice(room, client, res.error, 'error');
  sim.eco.house = res.style;
  const delta = m.op === 'put' ? -res.moved : res.moved;
  sim.eco.gold += delta;
  void queueEconomySave(room, sim, [
    { reason: 'houseFund', delta, balance: sim.eco.gold, detail: `fund ${res.style.fund ?? 0}` },
  ]);
  sendUpdate(room, sim, { gold: true });
  client.send(MESSAGE.houseStyle, houseStyleOf(room, sim));
  room.ctx.farms.setStyle(sim.accountId, res.style);
  const n = res.moved.toLocaleString('ko-KR');
  notice(
    room,
    client,
    m.op === 'put' ? `집 저금통에 ${n}G를 넣었어요.` : `집 저금통에서 ${n}G를 꺼냈어요.`,
    'info',
  );
}

/**
 * 끝난 공사를 저장 (06:00·접속·저금통을 쓸 때). 완성됐으면 알리고 열려 있는 섬·집 룸도 바로.
 * notify false(입장 중 — 화면이 아직 알림을 못 받음)면 알림 글만 돌려줌 → hello에서 보냄
 */
export function settleHouseBuild(
  room: RoomCore,
  sim: Sim,
  today: number,
  notify = true,
): string | undefined {
  if (!sim.eco.house) return;
  const { style, done } = settleHouse(sim.eco.house, today);
  if (style === sim.eco.house) return;
  sim.eco.house = style;
  void queueEconomySave(room, sim, []);
  room.ctx.farms.setStyle(sim.accountId, style);
  if (done === null) return;
  const name = HOUSE_LEVELS[done]?.name ?? '새 집';
  const text =
    done >= CELLAR_LEVEL
      ? `집 공사가 끝났어요! ${name}${josa(name, '이')} 생겼어요. 거실 오른쪽 아래 구석 바닥 문으로 내려가 보세요. 🏠`
      : done >= ATTIC_LEVEL
        ? `집 공사가 끝났어요! ${name}${josa(name, '이')} 생겼어요. 작은 방 구석 계단으로 올라가 보세요. 🏠`
        : done >= HOUSE_RAISE_LEVEL
          ? `집 공사가 끝났어요! ${name}${josa(name, '이')} 생겼어요. 목수 너울이 대들보에 이름을 새겨 줬어요 (상량). 🏠`
          : `집 공사가 끝났어요! ${name}${josa(name, '이')} 생겼어요. 집에 들어가 보세요! 🏠`;
  // hello 전이면 화면이 아직 알림을 못 받음 → hello에서 보냄 (MapRoom houseNotice)
  if (!notify || !sim.helloed) {
    if (notify) sim.houseNotice = text;
    return text;
  }
  notice(room, sim.client, text, 'town');
  sim.client.send(MESSAGE.houseStyle, houseStyleOf(room, sim));
}
