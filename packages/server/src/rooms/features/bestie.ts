// MapRoom 기능: 단짝 이웃 (shared residentPal.ts) — 약속 꺼내기·준비 둘·약속의 하루, 단짝의 말, 함께 걷기.
// 말 걸기 차례는 생일·심부름·하트 고르기 대화 다음, 마을·주민 이야기보다 앞 (talkResident). 하루에 한 걸음이라 이야기는 바로 다음 말 걸기에.
// 진행은 경제 저장(주민 사이 JSON의 pal)에 실림
import {
  MESSAGE,
  PAL_WALK_LOST,
  PAL_WALK_MS,
  REAL_MS_PER_GAME_MINUTE,
  RESIDENT_PALS,
  TILE_SIZE,
  addItem,
  baseItemId,
  countAny,
  distanceField,
  gatheringSeat,
  isPal,
  isSlotIndex,
  itemById,
  josa,
  morningWalkStop,
  palSceneAfter,
  palSceneLines,
  palStep,
  palTodo,
  palWalkLeft,
  rainWalkStop,
  removeAny,
  removeAt,
  residentById,
  residentMap,
  snowSweepSpot,
  stepToward,
  walkableTiles,
  type PalFacts,
  type PalProgress,
  type PalSceneEndMessage,
  type PalSceneMessage,
  type PalStep,
  type ResidentTalkMessage,
  type Weather,
} from '@mmo/shared';
import { isLive, type PalOpen, type Sim } from '../roomTypes.ts';
import { queueEconomySave, refreshTitle } from './collection.ts';
import { notice } from './guestbook.ts';
import { treeNightOf } from './leafLantern.ts';
import { sendResidents } from './residents.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

function palFacts(room: RoomCore, sim: Sim, slot: number): PalFacts {
  const t = room.worldClock.time();
  return {
    day: t.absoluteDay,
    hour: t.hour,
    weather: room.state.weather as Weather,
    rainedYesterday: t.absoluteDay > 0 && room.worldClock.weather(t.absoluteDay - 1) === 'rain',
    found: Object.keys(sim.eco.collection?.found ?? {}),
    held: isSlotIndex(slot) ? sim.eco.inventory[slot]?.itemId : undefined,
    count: (id) => countAny(sim.eco.inventory, id),
  };
}

/** 이 룸에 있는 그 주민 (다른 맵으로 갔으면 undefined) */
function spawnOf(room: RoomCore, residentId: string) {
  let at: { id: string; s: { x: number; y: number } } | undefined;
  room.state.spawns.forEach((s, id) => {
    if (s.kind === 'resident' && s.item === residentId) at = { id, s };
  });
  return at;
}

/** 주민의 말: 이 맵에 있으면 말풍선, 그사이 다른 맵으로 갔으면 알림으로 */
function say(room: RoomCore, sim: Sim, residentId: string, line: string) {
  const text = `${residentById(residentId)?.name ?? ''}: ${line}`;
  const at = spawnOf(room, residentId);
  if (at) sim.client.send(MESSAGE.residentTalk, { id: at.id, text } satisfies ResidentTalkMessage);
  else notice(room, sim.client, text, 'info');
}

function save(room: RoomCore, sim: Sim, residentId: string, pal: PalProgress) {
  const bonds = sim.eco.residents!;
  bonds[residentId] = { ...bonds[residentId]!, pal };
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
}

/** 한 걸음 나아감: 다음에 할 일을 알림으로 */
function advance(room: RoomCore, sim: Sim, residentId: string, pal: PalProgress) {
  save(room, sim, residentId, pal);
  const who = residentById(residentId)?.name ?? '';
  notice(
    room,
    sim.client,
    `${who}${josa(who, '와')}의 약속 (${pal.n}/4) — 내일부터: ${palTodo(residentId, pal)}`,
    'town',
  );
}

const stepNow = (room: RoomCore, sim: Sim, residentId: string, slot: number): PalStep =>
  palStep(residentId, sim.eco.residents?.[residentId], palFacts(room, sim, slot));

/** 단짝의 물건을 가방에 (자리가 없으면 null) */
function putGift(sim: Sim, residentId: string): number[] | null {
  const r = addItem(sim.eco.inventory, RESIDENT_PALS[residentId]!.gift, 1);
  if (!r.ok) return null;
  sim.eco.inventory = r.inventory;
  return r.changed;
}

function noticeGift(room: RoomCore, sim: Sim, residentId: string) {
  const name = itemById(RESIDENT_PALS[residentId]!.gift)?.name ?? '';
  const who = residentById(residentId)?.name ?? '';
  notice(room, sim.client, `${who}에게서 ${name}${josa(name, '을')} 받았어요!`, 'harvest');
}

/** 단짝 질문의 번호 (서버에서 하나씩 — 늦게 온 앞 질문의 대답을 가려냄) */
let lastQ = 0;
/** 맵을 떠나는 중인 접속 (onLeave가 저장을 기다리는 동안 — 새로 묻거나 대답을 받지 않음) */
const leaving = new WeakSet<Sim>();

function openPal(
  sim: Sim,
  id: string,
  residentId: string,
  text: string,
  options: readonly string[],
  pal: PalOpen,
) {
  const q = ++lastQ;
  sim.openChat = { residentId, heart: 0, pal, q };
  sim.client.send(MESSAGE.residentTalk, {
    id,
    text: `${residentById(residentId)?.name ?? ''}: ${text}`,
    chat: { residentId, heart: 0, options: [...options], q },
  } satisfies ResidentTalkMessage);
}

/**
 * 말을 걸 때 (talkResident): 나아갈 걸음이 있으면 그 말을 돌려주거나 고르기·약속의 하루를 엶('open'). 없으면 null.
 * forStory = 든 물건이 지금 이야기·축제 부탁에 낼 것 → 들고 온 것 보여 주기는 그 뒤에
 */
export function tellPal(
  room: RoomCore,
  sim: Sim,
  id: string,
  residentId: string,
  slot: number,
  forStory: boolean,
): string | 'open' | null {
  const step = stepNow(room, sim, residentId, slot);
  if (!step || step.kind === 'hint') return null;
  const day = room.worldClock.today();
  const pal = sim.eco.residents?.[residentId]?.pal;
  switch (step.kind) {
    case 'promise':
      advance(room, sim, residentId, { n: 1, day });
      break;
    case 'done': {
      if (step.needs) {
        let inv = sim.eco.inventory;
        const changed: number[] = [];
        for (const n of step.needs) {
          const r = removeAny(inv, n.itemId, n.quantity);
          if (!r.ok) return null;
          inv = r.inventory;
          changed.push(...r.changed);
        }
        sim.eco.inventory = inv;
        sendUpdate(room, sim, { slots: [...new Set(changed)] });
      }
      nextPrep(room, sim, residentId, pal!, day);
      break;
    }
    case 'pick':
      openPal(sim, id, residentId, step.question, step.options, {
        kind: 'pick',
        n: pal!.n,
        picks: step.picks,
        replies: step.replies,
      });
      return 'open';
    case 'bring':
      if (forStory) return null;
      openPal(sim, id, residentId, step.question, step.options, {
        kind: 'bring',
        n: pal!.n,
        slot,
        itemId: step.itemId,
        replies: step.replies,
      });
      return 'open';
    case 'scene': {
      const def = RESIDENT_PALS[residentId]!;
      const q = ++lastQ;
      sim.openChat = { residentId, heart: 0, pal: { kind: 'scene', n: 3 }, q };
      sim.client.send(MESSAGE.palScene, {
        id,
        residentId,
        q,
        place: def.scene.place,
        lines: palSceneLines(def, pal!, step.anyway),
        question: def.scene.question,
        options: def.scene.options.map((o) => o.text),
        pick: pal!.pick ?? '',
        weather: room.state.weather as Weather,
      } satisfies PalSceneMessage);
      return 'open';
    }
    case 'gift': {
      const changed = putGift(sim, residentId);
      if (!changed) {
        const who = residentById(residentId)?.name ?? '';
        notice(
          room,
          sim.client,
          `${who}${josa(who, '이')} 줄 것이 있대요. 가방에 한 칸을 비우고 다시 말을 걸어요.`,
          'error',
        );
        return null;
      }
      save(room, sim, residentId, { ...pal!, g: 1 });
      noticeGift(room, sim, residentId);
      sendUpdate(room, sim, { slots: changed });
      break;
    }
    case 'say':
      save(room, sim, residentId, {
        ...pal!,
        said: day,
        i: ((pal!.i ?? 0) + 1) % RESIDENT_PALS[residentId]!.talks.length,
      });
      break;
  }
  return step.line;
}

/** 준비 하나·둘을 마침 (pick = 그 준비에서 고른 것) */
function nextPrep(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  pal: PalProgress,
  day: number,
  pick = pal.pick,
) {
  advance(room, sim, residentId, {
    n: (pal.n + 1) as 2 | 3,
    day,
    ...(pick !== undefined ? { pick } : {}),
  });
}

/** 아직 때가 아니거나 물건이 모자랄 때의 귀띔 (다른 할 말이 없을 때, 시마다 번갈아 그날의 말도) */
export function palHint(room: RoomCore, sim: Sim, residentId: string): string | null {
  const step = stepNow(room, sim, residentId, -1);
  return step?.kind === 'hint' && room.worldClock.time().hour % 2 === 0 ? step.line : null;
}

/** 고르기의 대답 (residentChoice, heart 0) — 서버가 연 대화에만, 한 번 */
export function handlePalChoice(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  choice: number,
  q: unknown,
) {
  const open = sim.openChat;
  const def = RESIDENT_PALS[residentId];
  if (!open?.pal || open.residentId !== residentId || open.q !== q || !def) return;
  if (leaving.has(sim)) return;
  const o = open.pal;
  const count = o.kind === 'pick' ? o.picks.length : o.kind === 'scene' ? 3 : 2;
  if (choice < 0 || choice >= count) return;
  sim.openChat = null;
  if (o.kind === 'walk') return answerWalk(room, sim, residentId, choice === 0);
  const pal = sim.eco.residents?.[residentId]?.pal;
  const day = room.worldClock.today();
  // 그사이 나아갔으면(두 번 보냄 등) 무시
  if (!pal || pal.n !== o.n) return;
  if (o.kind === 'scene') return keepPromise(room, sim, residentId, pal, choice, day);
  if (o.kind === 'pick') {
    nextPrep(room, sim, residentId, pal, day, o.picks[choice]);
  } else if (choice === 0) {
    if (sim.eco.inventory[o.slot]?.itemId !== o.itemId)
      return notice(
        room,
        sim.client,
        '보여 주던 것이 손에 없어요. 다시 들고 말을 걸어요.',
        'error',
      );
    sim.eco.inventory = removeAt(sim.eco.inventory, o.slot, 1).inventory;
    // 반짝 작물도 원래 이름으로 (빵 이름)
    nextPrep(room, sim, residentId, pal, day, baseItemId(o.itemId));
    sendUpdate(room, sim, { slots: [o.slot] });
  }
  say(room, sim, residentId, o.replies[choice]!);
  sendResidents(room, sim);
}

/** 약속의 하루를 마침: 무엇을 골라도 단짝 이웃. 꾸미기 하나와 (처음이면) 칭호 */
function keepPromise(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  pal: PalProgress,
  choice: number,
  day: number,
) {
  const def = RESIDENT_PALS[residentId]!;
  const who = residentById(residentId)?.name ?? '';
  const changed = putGift(sim, residentId);
  const done: PalProgress = {
    n: 4,
    day,
    ...(pal.pick !== undefined ? { pick: pal.pick } : {}),
    c: choice,
    ...(changed ? { g: 1 as const } : {}),
  };
  save(room, sim, residentId, done);
  sim.client.send(MESSAGE.palSceneEnd, {
    residentId,
    lines: palSceneAfter(def, done, choice),
  } satisfies PalSceneEndMessage);
  notice(room, sim.client, `${who}${josa(who, '와')} 단짝 이웃이 됐어요!`, 'harvest');
  if (changed) {
    noticeGift(room, sim, residentId);
    sendUpdate(room, sim, { slots: changed });
  } else
    notice(
      room,
      sim.client,
      `가방이 가득해서 ${who}${josa(who, '이')} 선물을 맡아 뒀어요. 한 칸을 비우고 다시 말을 걸어요.`,
      'info',
    );
  refreshTitle(room, sim);
  sendResidents(room, sim);
}

/** 바닷가에서 등대 불빛 보기 (너울의 준비 하나): 해 진 뒤 바닷가에 있으면 (1초마다) */
export function tickPalLight(room: RoomCore) {
  if (room.mapId !== 'beach' || !room.worldClock.time().isNight) return;
  for (const sim of room.sims.values()) {
    const pal = sim.eco.residents?.neoul?.pal;
    if (pal?.n !== 1 || pal.seen || !sim.helloed || sim.dead) continue;
    save(room, sim, 'neoul', { ...pal, seen: 1 });
    notice(
      room,
      sim.client,
      '바다 위로 등대 불빛이 길게 지나가요. 너울에게 보고 왔다고 이야기해 줘요.',
      'town',
    );
    sendResidents(room, sim);
  }
}

// ── 함께 걷기: 마을에서 단짝에게 부탁하면 게임 한 시간(실제 5분) 동안 곁에서 걸음 (단짝마다 게임 하루 한 번) ──

interface PalWalk {
  sim: Sim;
  start: number;
  /** 건넨 말 수 (중간에 둘) */
  said: number;
  /** 내 칸까지의 걸음 수 (내 칸이 바뀔 때만 다시) */
  to?: { key: string; field: Map<string, number> };
}
/** 룸마다 걷는 중인 주민 (한 주민은 한 번에 한 사람과) */
const walksOf = new WeakMap<RoomCore, Map<string, PalWalk>>();
/** 이 주민이 누군가와 걷는 중인지 (spawns.ts — 일과 자리로 가지 않게) */
export const palWalking = (room: RoomCore, residentId: string): boolean =>
  walksOf.get(room)?.has(residentId) ?? false;

/** 함께 걷자고 물은 사람·주민 → 이때까지는 다시 묻지 않음 (게임 한 시간) */
const askedUntil = new Map<string, number>();

/** 이 시각에 마을에서 자유로운지 (모임·우산 산책·아침 산책·눈 쓸기 중이면 아님) */
function freeAt(room: RoomCore, residentId: string, hour: number): boolean {
  const weather = room.state.weather as Weather;
  const night = treeNightOf(room);
  return (
    residentMap(residentId, hour, weather, night) === 'town' &&
    !gatheringSeat(residentId, hour, weather, night) &&
    !rainWalkStop(residentId, hour, weather) &&
    !morningWalkStop(residentId, hour, weather, room.worldClock.today()) &&
    !snowSweepSpot(residentId, hour, weather)
  );
}

/** 그날의 말 뒤에 함께 걸을지 물음 (물었으면 true — line 도 같이 보냄) */
export function offerPalWalk(
  room: RoomCore,
  sim: Sim,
  id: string,
  residentId: string,
  line: string,
): boolean {
  const now = room.worldClock.now();
  const def = RESIDENT_PALS[residentId];
  const day = room.worldClock.today();
  if (
    !def ||
    leaving.has(sim) ||
    room.mapId !== 'town' ||
    !palWalkLeft(sim.eco.residents?.[residentId], day)
  )
    return false;
  const hour = room.worldClock.time().hour;
  if (palWalking(room, residentId) || walkOfSim(room, sim)) return false;
  // 이 시각과 다음 시각 모두 자유로울 때만 (걷다가 바로 모임에 가 버리지 않게)
  if (!freeAt(room, residentId, hour) || !freeAt(room, residentId, (hour + 1) % 24)) return false;
  const key = `${sim.characterId}:${residentId}`;
  if ((askedUntil.get(key) ?? 0) > now) return false;
  for (const [k, until] of askedUntil) if (until <= now) askedUntil.delete(k);
  askedUntil.set(key, now + 60 * REAL_MS_PER_GAME_MINUTE);
  openPal(sim, id, residentId, `${line} ${def.walk.ask}`, ['같이 걸어요', '다음에요'], {
    kind: 'walk',
    n: 4,
  });
  return true;
}

const walkOfSim = (room: RoomCore, sim: Sim): boolean =>
  [...(walksOf.get(room)?.values() ?? [])].some((w) => w.sim === sim);

const tileOf = (p: { x: number; y: number }) => ({
  x: Math.floor(p.x / TILE_SIZE),
  y: Math.floor(p.y / TILE_SIZE),
});
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

function answerWalk(room: RoomCore, sim: Sim, residentId: string, yes: boolean) {
  const def = RESIDENT_PALS[residentId]!;
  if (!yes) return say(room, sim, residentId, def.walk.no);
  const day = room.worldClock.today();
  const bond = sim.eco.residents?.[residentId];
  const player = room.state.players.get(sim.client.sessionId);
  const at = spawnOf(room, residentId);
  const who = residentById(residentId)?.name ?? '';
  // 묻고 대답하는 사이 자리를 떴거나, 다른 사람과 먼저 걷기 시작했으면
  if (!isPal(bond) || !palWalkLeft(bond, day) || walkOfSim(room, sim)) return;
  if (
    !player ||
    !at ||
    palWalking(room, residentId) ||
    !freeAt(room, residentId, room.worldClock.time().hour) ||
    gap(tileOf(player), at.s) > PAL_WALK_LOST
  )
    return notice(
      room,
      sim.client,
      `${who}${josa(who, '이')} 지금은 함께 걸을 수 없대요. 조금 뒤에 다시 말을 걸어요.`,
      'info',
    );
  save(room, sim, residentId, { ...bond!.pal!, walk: day });
  let walks = walksOf.get(room);
  if (!walks) walksOf.set(room, (walks = new Map()));
  walks.set(residentId, { sim, start: Date.now(), said: 0 });
  say(room, sim, residentId, def.walk.yes);
  notice(
    room,
    sim.client,
    `${who}${josa(who, '와')} 5분 동안 함께 걸어요. 걷는 대로 곁을 따라와요.`,
    'town',
  );
  sendResidents(room, sim);
}

/** 걷기 (마을, PAL_WALK_STEP_MS마다): 내 곁 한 칸까지 따라옴, 멀면 두 칸씩 */
export function tickPalWalks(room: RoomCore, now = Date.now()) {
  const walks = walksOf.get(room);
  if (!walks?.size) return;
  const hour = room.worldClock.time().hour;
  for (const [residentId, w] of walks) {
    const { sim } = w;
    const def = RESIDENT_PALS[residentId]!;
    const who = residentById(residentId)?.name ?? '';
    const sessionId = sim.client.sessionId;
    const player = room.state.players.get(sessionId);
    if (room.sims.get(sessionId) !== sim || !isLive(room.ctx, sim, sessionId) || !player) {
      walks.delete(residentId);
      continue;
    }
    const at = spawnOf(room, residentId);
    // 시간이 다 됐거나, 모임·등대로 갈 시간이 됐으면 인사하고 헤어짐
    if (!at || now - w.start >= PAL_WALK_MS || !freeAt(room, residentId, hour)) {
      walks.delete(residentId);
      say(room, sim, residentId, def.walk.end);
      continue;
    }
    const me = tileOf(player);
    if (gap(me, at.s) > PAL_WALK_LOST) {
      walks.delete(residentId);
      notice(
        room,
        sim.client,
        `${who}${josa(who, '와')} 멀어져서 함께 걷기를 마쳤어요. 내일 또 걸어요.`,
        'info',
      );
      continue;
    }
    follow(room, w, me, at.s);
    const third = PAL_WALK_MS / 3;
    if (w.said < 2 && now - w.start >= third * (w.said + 1) && gap(me, at.s) <= 4)
      say(room, sim, residentId, def.walk.mids[w.said++]!);
  }
}

function follow(
  room: RoomCore,
  w: PalWalk,
  me: { x: number; y: number },
  s: { x: number; y: number },
) {
  const key = `${me.x},${me.y}`;
  const tiles = walkableTiles(room.mapId);
  // 내가 잠깐 지나갈 수 없는 칸(의자 등)에 있으면 앞서 있던 칸으로
  if (w.to?.key !== key && tiles.has(key)) w.to = { key, field: distanceField(tiles, me) };
  if (!w.to) return;
  const left = () => w.to!.field.get(`${s.x},${s.y}`) ?? 0;
  const steps = left() >= 4 ? 2 : 1;
  for (let i = 0; i < steps && left() > 1; i++) {
    const next = stepToward({ x: s.x, y: s.y }, w.to.field, () => false);
    s.x = next.x;
    s.y = next.y;
  }
}

/** 맵을 떠날 때 (MapRoom.onLeave — 저장을 기다리기 전에): 걷던 주민은 일과로, 열린 질문은 버림 */
export function cancelPalWalk(room: RoomCore, sim: Sim) {
  leaving.add(sim);
  if (sim.openChat?.pal) sim.openChat = null;
  const walks = walksOf.get(room);
  for (const [id, w] of walks ?? []) if (w.sim === sim) walks!.delete(id);
}
