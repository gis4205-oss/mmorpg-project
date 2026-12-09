// MapRoom 기능: 집 고치기 (houseStyle.ts, docs/GAME_DATA.md 10장) ── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  MESSAGE,
  type OutfitWearMessage,
  type WardrobeMessage,
  cleanWardrobe,
  applyHouseStyle,
  emptyHouseStyle,
  houseBuilding,
  houseLevelOf,
  houseStyleById,
  styleIn,
  type HouseStyle,
  type HouseStyleBuyMessage,
  type HouseStyleMessage,
  decodeOutfit,
  encodeOutfit,
  wearProblem,
  josa,
  DEFAULT_EXTERIOR,
  cleanPlateText,
  type PlateTextMessage,
} from '@mmo/shared';
import { type Sim, isReq } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { wardrobeOf } from './outfit.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';
import { atKeeper } from './shopKeepers.ts';

// ── 집 고치기 (houseStyle.ts, docs/GAME_DATA.md 10장) ──
export function setHouseStyle(room: RoomCore, style: HouseStyle) {
  room.state.wall = style.wall;
  room.state.floor = style.floor;
}

export function houseStyleOf(room: RoomCore, sim: Sim): HouseStyleMessage {
  const h = sim.eco.house ?? emptyHouseStyle();
  return {
    owned: [...h.owned],
    wall: h.wall,
    floor: h.floor,
    // 집 넓히기 (houseLevel.ts): 단계는 오늘 기준 (끝난 공사 포함)
    level: houseLevelOf(h, room.worldClock.today()),
    fund: h.fund ?? 0,
    ...(houseBuilding(h, room.worldClock.today()) && h.build ? { build: { ...h.build } } : {}),
    roof: styleIn(h, 'roof'),
    siding: styleIn(h, 'siding'),
    mailbox: styleIn(h, 'mailbox'),
    nameplate: styleIn(h, 'nameplate'),
    plateText: h.plateText ?? '',
  };
}

/** 문패 글을 바꾼 때 (계정마다 — 잦은 바꾸기로 섬 화면을 흔들지 않게) */
const plateAt = new Map<string, number>();
export const PLATE_TEXT_GAP_MS = 5_000;

/** 문패에 글 새기기 (목공방 목수 곁, 문패를 단 집만). 빈 글이면 지워서 "○○네 집" */
export function handlePlateText(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const m = (msg ?? {}) as Partial<PlateTextMessage>;
  if (!isReq(m.req) || typeof m.text !== 'string') return;
  if (room.seen(sim, m.req)) return;
  if (!atKeeper(room, client, 'carpenter', '문패에 글을 새길 수 있어요')) return;
  const h = sim.eco.house ?? emptyHouseStyle();
  if (styleIn(h, 'nameplate') === DEFAULT_EXTERIOR.nameplate)
    return notice(room, client, '문패를 먼저 달아 주세요.', 'error');
  const now = Date.now();
  if (now - (plateAt.get(sim.accountId) ?? 0) < PLATE_TEXT_GAP_MS)
    return notice(room, client, '조금 뒤에 다시 새겨 주세요.', 'error');
  const text = cleanPlateText(m.text);
  if (text === (h.plateText ?? '')) return;
  plateAt.set(sim.accountId, now);
  const style: HouseStyle = { ...h };
  if (text) style.plateText = text;
  else delete style.plateText;
  sim.eco.house = style;
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  client.send(MESSAGE.houseStyle, houseStyleOf(room, sim) satisfies HouseStyleMessage);
  room.ctx.farms.setStyle(sim.accountId, style);
  notice(
    room,
    client,
    text ? `문패에 "${text}"${josa(text, '을')} 새겼어요.` : '문패 글을 지웠어요.',
    'info',
  );
}

/** 내용 없이 오면 상태만, id가 오면 잡화점에서 사기·바꾸기 */
export function handleHouseStyle(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const m = (msg ?? {}) as Partial<HouseStyleBuyMessage>;
  if (m.id === undefined) {
    client.send(MESSAGE.houseStyle, houseStyleOf(room, sim) satisfies HouseStyleMessage);
    return;
  }
  if (!isReq(m.req) || typeof m.id !== 'string') return;
  if (room.seen(sim, m.req)) return;
  if (!atKeeper(room, client, 'carpenter')) return;
  const res = applyHouseStyle(sim.eco.house ?? emptyHouseStyle(), m.id, sim.eco.gold);
  if (!res.ok) return notice(room, client, res.error, 'error');
  sim.eco.house = res.style;
  sim.eco.gold -= res.cost;
  void queueEconomySave(
    room,
    sim,
    res.cost > 0
      ? [{ reason: 'house', delta: -res.cost, balance: sim.eco.gold, detail: m.id }]
      : [],
  );
  if (res.cost > 0) sendUpdate(room, sim, { gold: true });
  client.send(MESSAGE.houseStyle, houseStyleOf(room, sim) satisfies HouseStyleMessage);
  room.ctx.farms.setStyle(sim.accountId, res.style);
  const def = houseStyleById(m.id)!;
  const name = def.name;
  // 바깥 꾸밈은 섬의 집 겉모습 (집 안이 아니라)
  const outside = def.part !== 'wall' && def.part !== 'floor';
  notice(
    room,
    client,
    res.cost > 0
      ? `${name}${josa(name, '을')} 샀어요. ${outside ? '섬의 집을 보러 가 보세요!' : '집에 가 보세요!'} (-${res.cost.toLocaleString('ko-KR')}G)`
      : `${outside ? '섬의 집' : '집'}을 ${name}${josa(name, '으로')} 바꿨어요.`,
    'info',
  );
}

export function handleOutfitWear(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const outfit = decodeOutfit((msg as Partial<OutfitWearMessage> | null)?.outfit);
  if (!sim || !player) return;
  if (!outfit) return notice(room, client, '입을 수 없는 옷 조합이에요.', 'error');
  const problem = wearProblem(outfit, cleanWardrobe(sim.eco.wardrobe, sim.look), sim.look);
  if (problem) return notice(room, client, problem, 'error');
  const code = encodeOutfit(outfit);
  if (code === player.outfit) return;
  player.outfit = code;
  sim.eco.outfit = code;
  void queueEconomySave(room, sim, []);
  client.send(MESSAGE.wardrobe, wardrobeOf(room, sim) satisfies WardrobeMessage);
}

/** 팔기(잡화점, 바로 골드) 또는 출하(출하함, 다음 날 06:00 정산) */
