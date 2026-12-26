// MapRoom 기능: 단짝이 내 섬에 놀러 오기·기념일 편지 (shared residentVisit.ts).
// 낮에 주인이 섬에 있으면 비행장 쪽에서 걸어와 인사 → 놓인 것 셋까지 둘러보며 한마디씩 → 돌아감. 말뿐이고 보상은 없음.
// 마을에도 같은 주민이 그대로 있음 (다른 사람의 하루를 바꾸지 않게 — 섬 주인은 섬을 떠나면 방문이 끝나 둘을 같이 볼 일이 없음)
import {
  LETTER_ROOM,
  MAIL_INBOX_MAX,
  MESSAGE,
  PAL_VISIT_MS,
  PET_BASKET,
  RESIDENTS,
  TILE_GID,
  TILE_SIZE,
  VISIT_LINES,
  airportSpot,
  decorTiles,
  distanceField,
  groundOf,
  inExpansion,
  isDecorKind,
  isPal,
  nearestSpot,
  palLetterDue,
  palYearLetter,
  pickVisitThings,
  residentById,
  stepToward,
  visitLine,
  visitNotice,
  visitThing,
  visitorDue,
  type CollisionGrid,
  type MailboxMessage,
  type ResidentTalkMessage,
  type VisitThing,
  type Weather,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import { isLive, type Sim } from '../roomTypes.ts';
import { Spawn } from '../schema.ts';
import { ownerHere } from './coop.ts';
import { notice } from './guestbook.ts';
import { walkPlaces } from './pet.ts';
import { sendResidents } from './residents.ts';

interface Tile {
  x: number;
  y: number;
}

interface Land {
  grid: CollisionGrid;
  tiles: Set<string>;
  spots: Tile[];
  /** 오고 가는 자리 (비행장 쪽) */
  gate: Tile;
  /** 집 앞 */
  home: Tile;
}

interface Visit extends Land {
  id: string;
  spawn: Spawn;
  residentId: string;
  sim: Sim;
  start: number;
  /** come 인사하러 옴 · look 둘러봄 · bye 돌아감 */
  phase: 'come' | 'look' | 'bye';
  /** 이 단계를 시작한 때 */
  since: number;
  /** 남은 둘러볼 것 (맨 앞이 지금 가는 곳) */
  things: VisitThing[];
  at: Tile | null;
  arrived: number;
  /** 지금 자리의 말을 한 때 (0 = 아직) */
  said: number;
  chat: number;
  goal: { key: string; field: Map<string, number> } | null;
}

/** 섬에 들어온 뒤 이만큼 지나야 옴 (들어서자마자 겹쳐 말하지 않게) */
export const VISIT_WAIT_MS = 15_000;
/** 인사하러 오는 시간 */
const COME_MS = 40_000;
/** 주인이 이만큼(칸) 안에 있어야 그 자리의 말을 함 */
const HEAR = 6;
/** 말한 뒤 머무는 시간 · 주인을 기다리는 시간 */
const LINGER_MS = 9_000;
const HOLD_MS = 25_000;

const visits = new WeakMap<RoomCore, Visit>();
/** 주인을 이 섬에서 처음 본 때 */
const seenAt = new WeakMap<Sim, number>();
/** 떠나는 중인 접속 (onLeave가 저장을 기다리는 동안 새로 오지 않게) */
const gone = new WeakSet<Sim>();
/** 둘러보는 사이 주인이 집 안에 다녀오면 이어서 (캐릭터 → 남은 방문) */
const paused = new Map<
  string,
  { residentId: string; start: number; things: VisitThing[]; greeted: boolean }
>();

const key = (t: Tile) => `${t.x},${t.y}`;
const tileAt = (k: string): Tile => {
  const [x, y] = k.split(',').map(Number);
  return { x: x!, y: y! };
};
const far = (a: Tile, b: Tile) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

function ownerTile(room: RoomCore, sim: Sim): Tile | null {
  const p = room.state.players.get(sim.client.sessionId);
  return p ? { x: Math.floor(p.x / TILE_SIZE), y: Math.floor(p.y / TILE_SIZE) } : null;
}

function tell(sim: Sim, id: string, residentId: string, line: string) {
  sim.client.send(MESSAGE.residentTalk, {
    id,
    text: `${residentById(residentId)?.name ?? ''}: ${line}`,
  } satisfies ResidentTalkMessage);
}

/** 지금 보이는 반려동물의 자리 */
function petTile(room: RoomCore): Tile | null {
  let found: Tile | null = null;
  room.state.spawns.forEach((s) => {
    if (s.kind === 'pet' && s.item !== PET_BASKET) found = { x: s.x, y: s.y };
  });
  return found;
}

/** 밭 구역 (일구지 않은 흙도) */
const soil = (room: RoomCore, t: Tile) =>
  groundOf(room.mapData, t.x, t.y) === TILE_GID.SOIL ||
  inExpansion(t.x, t.y, room.state.farmLevel, room.expansionAreas);

/** 섬에서 둘러볼 것 → 그 앞의 설 자리들 */
function thingsHere(room: RoomCore, residentId: string): Map<VisitThing, Tile[]> {
  const out = new Map<VisitThing, Tile[]>();
  const add = (t: VisitThing, at: Tile) => {
    const list = out.get(t);
    if (list) list.push(at);
    else out.set(t, [at]);
  };
  for (const d of room.decor.values()) {
    const thing = isDecorKind(d.kind) ? visitThing(residentId, d.kind) : null;
    if (!thing) continue;
    const foot = decorTiles(d);
    const xs = foot.map((t) => t[0]);
    const bottom = Math.max(...foot.map((t) => t[1]));
    const right = Math.max(...xs);
    // 큰 것은 앞에, 한 칸짜리는 가리지 않게 옆에
    if (right > d.x) add(thing, { x: Math.floor((d.x + right) / 2), y: bottom + 1 });
    else add(thing, { x: right + 1, y: bottom });
  }
  room.state.tiles.forEach((t, k) => {
    if (!t.crop || t.withered) return;
    const at = tileAt(k);
    add('crop', { x: at.x, y: at.y + 1 });
  });
  const pet = petTile(room);
  if (pet) add('pet', { x: pet.x + 1, y: pet.y });
  return out;
}

/** 그것 앞의 설 자리 (갈 수 없으면 null). 일군 밭 위에는 서지 않고, 섬 구경은 밭 바깥에서 */
function spotFor(room: RoomCore, v: Visit, thing: VisitThing): Tile | null {
  const spots = v.spots.filter((t) => !room.state.tiles.has(key(t)));
  if (thing === 'sea') {
    const away = spots.filter(
      (t) => !soil(room, t) && far(t, v.spawn) >= 4 && far(t, v.spawn) <= 10,
    );
    return away[Math.floor(room.ctx.rand() * away.length)] ?? null;
  }
  const all = thingsHere(room, v.residentId).get(thing) ?? [];
  const want = all[Math.floor(room.ctx.rand() * all.length)];
  const spot = want && nearestSpot(spots, want);
  return spot && far(spot, want) <= 3 ? { x: spot.x, y: spot.y } : null;
}

function landOf(room: RoomCore): Land | null {
  const p = walkPlaces(room);
  if (!p) return null;
  const spots = [...p.tiles].map(tileAt);
  const air = airportSpot(room.mapData);
  const gate = nearestSpot(spots, { x: air.tileX, y: air.tileY });
  return gate ? { grid: room.grid, tiles: p.tiles, spots, gate, home: p.home } : null;
}

/** 지금 자리는 끝: 다음 것으로 */
function nextThing(v: Visit) {
  v.things.shift();
  v.at = null;
  v.arrived = 0;
  v.said = 0;
}

/** 이어서 둘러볼 남은 방문 (너무 오래된 것은 지움) */
function pausedVisit(characterId: string, now: number) {
  const left = paused.get(characterId);
  if (left && now - left.start >= PAL_VISIT_MS) paused.delete(characterId);
  return paused.get(characterId);
}

function end(room: RoomCore, v: Visit) {
  room.state.spawns.delete(v.id);
  visits.delete(room);
}

function begin(room: RoomCore, sim: Sim, now: number) {
  const again = pausedVisit(sim.characterId, now);
  const day = room.worldClock.today();
  const residentId =
    again?.residentId ??
    visitorDue(sim.eco.residents, day, room.worldClock.time().hour, room.state.weather as Weather);
  if (!residentId) return;
  const bond = sim.eco.residents?.[residentId];
  const land = landOf(room);
  if (!land || !isPal(bond)) return;
  paused.delete(sim.characterId);
  // 이어서 둘러볼 때는 집 앞에서 기다리고 있음
  const at = again?.greeted ? land.home : land.gate;
  const spawn = new Spawn();
  spawn.kind = 'resident';
  spawn.item = residentId;
  spawn.x = at.x;
  spawn.y = at.y;
  spawn.hp = 0;
  spawn.maxHp = 0;
  const id = `v${++room.spawnSeq}`;
  room.state.spawns.set(id, spawn);
  visits.set(room, {
    ...land,
    id,
    spawn,
    residentId,
    sim,
    start: again?.start ?? now,
    phase: again?.greeted ? 'look' : 'come',
    since: now,
    things: again?.things ?? pickVisitThings(thingsHere(room, residentId).keys(), room.ctx.rand),
    at: null,
    arrived: 0,
    said: 0,
    chat: 0,
    goal: null,
  });
  if (again) return;
  sim.eco.residents![residentId] = { ...bond!, pal: { ...bond!.pal!, visit: day } };
  // 정기 저장으로 (물건·골드가 안 바뀌고, 우편 받기가 확정되기 전의 가방이 실리지 않게)
  sim.ecoDirty = true;
  notice(room, sim.client, visitNotice(residentById(residentId)?.name ?? ''), 'town');
  sendResidents(room, sim);
}

/** 한 칸 (갈 길이 없거나 다 왔으면 false) */
function walk(v: Visit, to: Tile): boolean {
  if (v.goal?.key !== key(to)) v.goal = { key: key(to), field: distanceField(v.tiles, to) };
  if ((v.goal.field.get(key(v.spawn)) ?? 0) <= 0) return false;
  const next = stepToward({ x: v.spawn.x, y: v.spawn.y }, v.goal.field, () => false);
  if (next.x === v.spawn.x && next.y === v.spawn.y) return false;
  v.spawn.x = next.x;
  v.spawn.y = next.y;
  return true;
}

function setPhase(v: Visit, phase: Visit['phase'], now: number) {
  v.phase = phase;
  v.since = now;
  v.at = null;
}

function hello(v: Visit, now: number) {
  tell(v.sim, v.id, v.residentId, VISIT_LINES[v.residentId]!.hello);
  setPhase(v, 'look', now);
}

/** 지금 자리의 말 */
function sayHere(room: RoomCore, v: Visit, now: number) {
  v.said = now;
  tell(v.sim, v.id, v.residentId, visitLine(v.residentId, v.things[0]!, room.pet?.name));
}

/** 꾸미기를 놓거나 옮겨 갈 수 있는 칸이 바뀌었으면 다시. 갈 곳이 없으면 false */
function refit(room: RoomCore, v: Visit): boolean {
  if (v.grid === room.grid) return true;
  const land = landOf(room);
  if (!land) return false;
  // 이미 말한 자리는 다시 들르지 않음
  if (v.said) nextThing(v);
  Object.assign(v, land, { goal: null, at: null });
  if (!v.tiles.has(key(v.spawn))) {
    const near = nearestSpot(v.spots, v.spawn)!;
    v.spawn.x = near.x;
    v.spawn.y = near.y;
  }
  return true;
}

/** PAL_WALK_STEP_MS마다 (섬에서만) */
export function tickPalVisit(room: RoomCore, now = Date.now()) {
  if (!room.owner || !room.ownerCharacterId || room.mapId !== 'farm') return;
  const v = visits.get(room);
  if (!v) {
    const owner = ownerHere(room);
    if (!owner?.helloed || owner.dead || gone.has(owner)) return;
    const first = seenAt.get(owner);
    if (first === undefined) seenAt.set(owner, now);
    // 둘러보던 중이었으면 기다리지 않고 이어서
    if (pausedVisit(owner.characterId, now) || now - (first ?? now) >= VISIT_WAIT_MS)
      begin(room, owner, now);
    return;
  }
  const { sim } = v;
  const sessionId = sim.client.sessionId;
  if (room.sims.get(sessionId) !== sim || !isLive(room.ctx, sim, sessionId) || !refit(room, v))
    return end(room, v);
  const me = ownerTile(room, sim);
  if (v.phase === 'come') come(v, me, now);
  else if (v.phase === 'look') look(room, v, me, now);
  // 인사를 읽을 틈을 주고 온 길로
  else if (now - v.since >= 4_000 && (!walk(v, v.gate) || now - v.since >= COME_MS)) end(room, v);
}

/** 주인에게 인사하러: 갈 수 없는 곳에 있으면 조금 기다렸다가 그 자리에서 */
function come(v: Visit, me: Tile | null, now: number) {
  if (me && far(me, v.spawn) <= 2) return hello(v, now);
  const moved = !!me && v.tiles.has(key(me)) && walk(v, me);
  if (now - v.since >= (moved ? COME_MS : COME_MS / 4)) hello(v, now);
}

function look(room: RoomCore, v: Visit, me: Tile | null, now: number) {
  if (!v.things.length || now - v.start >= PAL_VISIT_MS) {
    setPhase(v, 'bye', now);
    const { bye } = VISIT_LINES[v.residentId]!;
    if (me && far(me, v.spawn) <= 10) tell(v.sim, v.id, v.residentId, bye);
    else notice(room, v.sim.client, `${residentById(v.residentId)?.name ?? ''}: ${bye}`, 'info');
    return;
  }
  // 앞의 말을 읽을 틈
  if (now - v.since < 5_000) return;
  if (!v.at) {
    v.at = spotFor(room, v, v.things[0]!);
    v.arrived = 0;
    v.said = 0;
    // 그사이 치웠거나 갈 수 없는 자리
    if (!v.at) nextThing(v);
    return;
  }
  if (walk(v, v.at)) return;
  v.arrived ||= now;
  if (!v.said && me && far(me, v.spawn) <= HEAR) return sayHere(room, v, now);
  if (v.said ? now - v.said >= LINGER_MS : now - v.arrived >= HOLD_MS) nextThing(v);
}

/** 놀러 온 단짝에게 말 걸기 (handleSpawnHit): 주인이면 이어서 이야기, 손님이면 인사 */
export function talkVisitor(room: RoomCore, sim: Sim, id: string, now = Date.now()) {
  const v = visits.get(room);
  if (!v || v.id !== id) return;
  const lines = VISIT_LINES[v.residentId]!;
  if (v.sim !== sim) return tell(sim, id, v.residentId, lines.guest);
  if (v.phase === 'come') return hello(v, now);
  if (v.phase === 'bye') return tell(sim, id, v.residentId, lines.bye);
  if (v.at && v.arrived && !v.said) return sayHere(room, v, now);
  tell(sim, id, v.residentId, lines.chat[v.chat++ % lines.chat.length]!);
}

/** 섬을 떠날 때 (MapRoom.onLeave): 둘러보던 중이면 남은 것을 기억 (집에 다녀오면 이어짐) */
export function cancelPalVisit(room: RoomCore, sim: Sim, now = Date.now()) {
  gone.add(sim);
  const v = visits.get(room);
  if (!v || v.sim !== sim) return;
  for (const [k, p] of paused) if (now - p.start >= PAL_VISIT_MS) paused.delete(k);
  if (v.phase !== 'bye')
    paused.set(sim.characterId, {
      residentId: v.residentId,
      start: v.start,
      things: v.said ? v.things.slice(1) : v.things,
      greeted: v.phase === 'look',
    });
  end(room, v);
}

// ── 기념일 편지 ──

const writing = new WeakSet<Sim>();

/**
 * 단짝이 된 날에서 게임 한 해마다 편지 한 통 (물건·골드 없음). ServerState 키 `pal-letter:<캐릭터>:<주민>:<해>`를
 * 처음 넣은 트랜잭션에서만 → 접속이 겹쳐도 한 통. 우편함이 거의 차면 다음에.
 */
export async function sendPalLetters(room: RoomCore, sim: Sim, sessionId: string) {
  if (writing.has(sim)) return;
  const day = room.worldClock.today();
  const due = RESIDENTS.filter((d) => palLetterDue(sim.eco.residents?.[d.id], day) > 0);
  if (!due.length) return;
  writing.add(sim);
  const { store } = room.ctx;
  try {
    let sent = false;
    for (const def of due) {
      if ((await store.countMail(sim.characterId)).total >= MAIL_INBOX_MAX - LETTER_ROOM) break;
      if (!isLive(room.ctx, sim, sessionId)) return;
      const bond = sim.eco.residents?.[def.id];
      const years = palLetterDue(bond, day);
      if (!years) continue;
      const fresh = await store.claimServerState(
        `pal-letter:${sim.characterId}:${def.id}:${years}`,
        true,
        [
          {
            toCharacterId: sim.characterId,
            fromCharacterId: 'system',
            fromName: def.name,
            text: palYearLetter(def.id, bond!.pal!, years),
            quantity: 0,
            gold: 0,
          },
        ],
      );
      if (!isLive(room.ctx, sim, sessionId)) return;
      const cur = sim.eco.residents?.[def.id];
      if (cur?.pal) sim.eco.residents![def.id] = { ...cur, pal: { ...cur.pal, year: years } };
      sim.ecoDirty = true;
      if (!fresh) continue;
      sent = true;
      notice(room, sim.client, `${def.name}에게서 기념일 편지가 왔어요 (우편함).`, 'town');
    }
    if (!sent) return;
    const { unread } = await store.countMail(sim.characterId);
    if (isLive(room.ctx, sim, sessionId))
      sim.client.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
  } catch (err) {
    // 저장이 잠깐 안 되면 다음 접속·맵 이동 때 다시
    console.error('[residents] 기념일 편지 실패', err);
  } finally {
    writing.delete(sim);
  }
}
