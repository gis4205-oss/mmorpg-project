// MapRoom 기능: 주민과 친해지기 (shared/src/residents.ts) ────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import type { MailNew } from '../../store.ts';
import {
  PERK_LEVELS,
  choosePerkProblem,
  perkById,
  luckPerkMult,
  perkGroup,
  sparePerkChance,
  type SkillPerkMessage,
  RELAY_POINTS,
  relayOfDay,
  relayState,
  carpenterLine,
  favVaseLine,
  SKILL_NAMES,
  MAP_NAMES,
  titleOf,
  ITEMS,
  MESSAGE,
  addItem,
  addXp,
  itemById,
  removeAt,
  isSlotIndex,
  inBag,
  BIRTHDAY_POINTS,
  birthdayGiftOk,
  giftPoints,
  giftTaste,
  INTERACT_RANGE,
  TILE_SIZE,
  type ResidentGiftMessage,
  type InventoryUpdateMessage,
  birthdaysOn,
  isBirthday,
  thankDue,
  RESIDENTS,
  NEW_YEAR_LETTERS,
  newYearKey,
  newYearNotice,
  newYearOf,
  type MailboxMessage,
  type LuckSource,
  GRADE_LABEL,
  luckLevel,
  rollLuck,
  type SpawnPickedMessage,
  GIANTS,
  GIANT_ENERGY,
  DIG_SPOTS,
  type CrittersMessage,
  type ResidentsMessage,
  type Weather,
  campfireEvening,
  EAVES_SEATS,
  eavesEvening,
  rainWalkStop,
  snowSweepSpot,
  skyEvent,
  type ResidentTalkMessage,
  TALK_POINTS,
  addPoints,
  giftDue,
  residentById,
  residentHearts,
  requestDay,
  FEED_XP,
  critterById,
  fedTodayText,
  feed,
  pendingChat,
  residentLineFor,
  treatDue,
  SKILL_OF,
  SKILL_TITLES,
  DIG_ENERGY,
  DIG_XP,
  rollDig,
  giantDamage,
  rollGiantLoot,
  isPal,
  type ResidentChoiceMessage,
  type TalkContext,
  type RequestKind,
  type GatheredMessage,
  type Skill,
  type SkillsMessage,
  type NoticeMessage,
  josa,
  marketEvening,
  letterDue,
  isBouquet,
  bouquetColor,
  FAV_FLOWERS,
  FAV_VASES,
  flowerThanksDue,
  BOUQUET_FAV_BONUS,
  FAV_VASE_GIFTS,
  BOUQUET_POINTS,
  BOUQUET_THANKS,
  BOUQUET_THANKS_DEFAULT,
  letterSender,
  letterResident,
  letterText,
  letterNote,
  addLetterNote,
  type LetterNote,
  emptyCollection,
  canReply,
  isReplyPick,
  replyGiftFor,
  REPLY_POINTS,
  type ResidentReplyMessage,
  LETTER_ROOM,
  MAIL_INBOX_MAX,
  townLetterDue,
  lanternTreeLine,
  residentStarTalk,
  LIGHTHOUSE_UNLOCK,
  lighthouseOnceLine,
  lighthouseTalk,
  newsOnce,
  newsTalk,
  festTalkLine,
  TREE_SEATS,
  treeGatherLine,
  treeGathers,
  PICNIC_SEATS,
  picnicGathers,
  picnicLine,
  logNear,
} from '@mmo/shared';
import { Player, Spawn } from '../schema.ts';
import { isLive, type Sim } from '../roomTypes.ts';
import { grantTickets } from './bag.ts';
import {
  dayLog,
  queueDayLog,
  queueEconomySave,
  refreshTitle,
  sendCollection,
  noteDid,
} from './collection.ts';
import { treeNightOf } from './leafLantern.ts';
import { offerWalkTogether } from './walkTogether.ts';
import { handlePalChoice, offerPalWalk, palHint, tellPal } from './bestie.ts';
import { deliverErrand } from './keeperStories.ts';
import {
  askFestErrand,
  deliverFestErrand,
  openSeasonFest,
  sendTown3Mark,
  tellSecretTale,
  sendTownLetter,
  storyKeeps,
  storyWants,
  tellTale,
  tellTownStory,
} from './stories.ts';
import { giveResidentStarReward, tellResidentStar } from './stargaze.ts';
import { notice } from './guestbook.ts';
import { marketHintFor } from './market.ts';
import { sendUpdate } from './safety.ts';
import { atMailbox, mailWork, sendMail } from './mail.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 주민과 친해지기 (shared/src/residents.ts) ──────────
export function sendResidents(room: RoomCore, sim: Sim) {
  sim.client.send(MESSAGE.residents, {
    bonds: { ...(sim.eco.residents ?? {}) },
    day: requestDay(Date.now()),
  } satisfies ResidentsMessage);
}

/** 친밀도를 더하고, 하트가 오르면 알림 (선물은 다음에 말을 걸 때) */
export function addResidentPoints(room: RoomCore, sim: Sim, residentId: string, n: number) {
  const def = residentById(residentId);
  if (!def) return;
  const bonds = (sim.eco.residents ??= {});
  const had = bonds[residentId]?.points ?? 0;
  const before = residentHearts(had);
  bonds[residentId] = addPoints(bonds[residentId], n);
  logNear(dayLog(room, sim), residentId, bonds[residentId].points - had);
  queueDayLog(room, sim);
  const after = residentHearts(bonds[residentId].points);
  sim.ecoDirty = true;
  if (after > before)
    notice(
      room,
      sim.client,
      `${def.name}${josa(def.name, '와')} 더 친해졌어요! ${'♥'.repeat(after)} — 말을 걸면 선물이 있대요`,
      'town',
    );
  sendResidents(room, sim);
}

/** 이 주민이 지금 우산 산책 중이고 산책 자리 가까이(4칸)에 있는지 */
function rainWalkNear(residentId: string, room: RoomCore, at?: { x: number; y: number }): boolean {
  if (room.mapId !== 'town' || !at) return false;
  const stop = rainWalkStop(residentId, room.worldClock.time().hour, room.state.weather as Weather);
  return !!stop && Math.max(Math.abs(at.x - stop.stand.x), Math.abs(at.y - stop.stand.y)) <= 4;
}

/** 이 주민이 지금 광장에서 눈을 쓰는 중이고 쓰는 자리 가까이(5칸)에 있는지 */
function sweepNear(residentId: string, room: RoomCore, at?: { x: number; y: number }): boolean {
  if (room.mapId !== 'town' || !at) return false;
  const spot = snowSweepSpot(
    residentId,
    room.worldClock.time().hour,
    room.state.weather as Weather,
  );
  return !!spot && Math.max(Math.abs(at.x - spot.x), Math.abs(at.y - spot.y)) <= 5;
}

/** 주민이 오늘 이야기할 거리 (residentTalk.ts) */
export function talkContext(
  room: RoomCore,
  sim: Sim,
  kind: RequestKind,
  day: number,
  residentId = '',
  /** 말을 거는 지금 주민이 서 있는 칸 (처마 이야기는 처마 자리에 앉았을 때만) */
  at?: { x: number; y: number },
): TalkContext {
  const seat = EAVES_SEATS[residentId];
  const p = sim.eco.requests;
  const helped = p?.day === day ? p.done.find((i) => p.list[i]?.kind === kind) : undefined;
  return {
    helpedToday: helped !== undefined,
    helpedItem: helped === undefined ? undefined : p?.list[helped]?.itemId,
    festivalActive: !!room.ctx.festival.active(),
    // 광장 등불나무 밤마실 (나무 자리에 와 앉은 주민만 — 걸어가는 중이면 평소 말)
    treeGather: (() => {
      const tseat = TREE_SEATS[residentId];
      const hour = room.worldClock.time().hour;
      const night = treeNightOf(room);
      if (room.mapId !== 'town' || !tseat || !at) return undefined;
      if (!treeGathers(residentId, hour, room.state.weather as Weather, night)) return undefined;
      if (Math.max(Math.abs(at.x - tseat.x), Math.abs(at.y - tseat.y)) > 1) return undefined;
      return treeGatherLine(residentId, hour, night.leaf && night.lit >= 1);
    })(),
    // 계절 소풍 (돗자리 자리에 와 앉은 주민만)
    picnic: (() => {
      const pseat = PICNIC_SEATS[residentId];
      const hour = room.worldClock.time().hour;
      if (room.mapId !== 'town' || !pseat || !at) return undefined;
      if (!picnicGathers(residentId, hour, room.state.weather as Weather, treeNightOf(room)))
        return undefined;
      if (Math.max(Math.abs(at.x - pseat.x), Math.abs(at.y - pseat.y)) > 1) return undefined;
      return picnicLine(residentId, hour);
    })(),
    // 계절 축제 날의 말 (첫날·가운데·마지막 날·다 참)
    festLine: (() => {
      const open = openSeasonFest(room);
      return festTalkLine(residentId, open?.fest, room.worldClock.today(), open?.total ?? 0);
    })(),
    projectName: room.ctx.board.active()?.name,
    sameField: titleOf(sim.eco.skills) === SKILL_TITLES[SKILL_OF[kind]],
    hour: room.worldClock.time().hour,
    sky: skyEvent(day, room.worldClock.weather(day), room.worldClock.weather(day - 1)),
    marketHint: marketEvening(room.worldClock.now()) ? marketHintFor(room, kind) : undefined,
    // 목수 너울 (등대지기): 내 집 공사·저금통 이야기 (공사 날짜는 게임 날짜 — 위의 day는 부탁 날짜)
    houseTalk:
      kind === 'repair' ? carpenterLine(sim.eco.house, room.worldClock.today()) : undefined,
    // 내 집·섬 꽃병에 이 주민이 좋아하는 색 꽃이 싱싱하면 그 이야기
    vaseTalk: favVaseLine(residentId, sim.eco.decor, room.worldClock.today()),
    // 광장 첫 등불 나무 (마을 이야기를 마친 사람 수)
    treeTalk: lanternTreeLine(residentId, room.ctx.lanterns.count, room.worldClock.time().hour),
    // 이 주민 별자리를 본 뒤의 별 이야기
    starTalk: residentStarTalk(
      residentId,
      sim.eco.residents?.[residentId],
      sim.eco.collection?.stars,
    ),
    // 등대에 불이 다시 들어온 뒤의 등대 이야기
    lightTalk: lighthouseTalk(
      residentId,
      sim.eco.residents?.[residentId],
      room.ctx.board.isUnlocked(LIGHTHOUSE_UNLOCK),
    ),
    // 알아본 내 닭장·외양간·온실… 이야기
    newsTalk: newsTalk(residentId, sim.eco.residents?.[residentId], newsOwner(sim), day),
    // 바닷가 모닥불 저녁 모임 (그 시간에 바닷가에 있는 주민은 모닥불에 앉아 있음)
    campfire:
      room.mapId === 'beach' &&
      campfireEvening(room.worldClock.time().hour, room.state.weather as Weather),
    // 비 오는 저녁 잡화점 처마 모임 (처마 자리에 와서 앉은 주민만 — 연못의 어부·아직 걸어가는 주민은 평소 말)
    eaves:
      room.mapId === 'town' &&
      !!seat &&
      !!at &&
      Math.max(Math.abs(at.x - seat.x), Math.abs(at.y - seat.y)) <= 1 &&
      eavesEvening(room.worldClock.time().hour, room.state.weather as Weather),
    // 비 오는 낮 우산 산책 (산책 자리 4칸 안에 와 있을 때 — 아직 처마에서 걸어가는 중이면 평소 말)
    rainWalk: rainWalkNear(residentId, room, at),
    // 눈 오는 아침 광장 눈 쓸기 (광장 5칸 안에 와 있을 때)
    sweep: sweepNear(residentId, room, at),
  };
}

/** 주민이 알아볼 내 것 (새 옷인지는 처음 외형을 알아야 함) */
const newsOwner = (sim: Sim) => ({ ...sim.eco, look: sim.look });

/** 감사 편지를 보내는 중인 접속 (접속·06시가 겹쳐도 한 번만) */
const thanking = new WeakSet<Sim>();

/**
 * 생일 선물을 준 다음 날부터: 주민이 감사 편지와 요리를 우편함으로 (그 생일에 한 번).
 * 편지는 ServerState 키를 처음 넣은 트랜잭션에서만 → 접속이 겹치거나 경제 저장이 실패해도 한 통.
 * 시스템 편지라 우편함 한도(30통)와 상관없이 보냄 (축제 상금처럼)
 */
export async function sendBirthdayThanks(room: RoomCore, sim: Sim, sessionId: string) {
  if (thanking.has(sim)) return;
  thanking.add(sim);
  const { store } = room.ctx;
  try {
    // 생일 선물(가방에서 빠진 것)이 먼저 저장된 뒤에 감사 편지 — 선물 저장이 실패했는데 편지만 가면
    // 선물은 가방에 돌아오고 감사 요리까지 받음. 저장되지 않은 게 남았으면 저장해 보고, 안 되면 다음에
    if (
      !sim.eco.residents ||
      !RESIDENTS.some((d) => thankDue(sim.eco.residents?.[d.id], room.worldClock.today()))
    )
      return;
    if (sim.ecoDirty) void queueEconomySave(room, sim, []);
    await sim.saveChain;
    if (sim.ecoDirty || !isLive(room.ctx, sim, sessionId)) return;
    const today = room.worldClock.today();
    // 이번에 처리한 생일 (다른 접속이 먼저 보냈어도 우편함 깃발은 이 접속에 다시)
    let handled = 0;
    for (const def of RESIDENTS) {
      const bday = sim.eco.residents?.[def.id]?.bday;
      if (bday === undefined || !thankDue(sim.eco.residents?.[def.id], today)) continue;
      if (!isLive(room.ctx, sim, sessionId)) return;
      const fresh = await store.claimServerState(
        `bday-thanks:${sim.characterId}:${def.id}:${bday}`,
        true,
        [
          {
            toCharacterId: sim.characterId,
            fromCharacterId: 'system',
            fromName: def.name,
            text: def.thankLetter,
            itemId: def.thankGift,
            quantity: 1,
            gold: 0,
          },
        ],
      );
      handled++;
      if (!isLive(room.ctx, sim, sessionId)) return;
      const cur = sim.eco.residents?.[def.id];
      if (cur) sim.eco.residents![def.id] = { ...cur, thanked: bday };
      sim.ecoDirty = true;
      if (fresh)
        notice(room, sim.client, `${def.name}에게서 생일 감사 편지가 왔어요 (우편함).`, 'town');
    }
    if (handled) {
      const { unread } = await store.countMail(sim.characterId);
      if (isLive(room.ctx, sim, sessionId))
        sim.client.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
    }
  } catch (err) {
    console.error('[residents] 생일 감사 편지 실패', err);
  } finally {
    thanking.delete(sim);
  }
}

const vasing = new WeakSet<Sim>();

/**
 * 좋아하는 꽃 답례 편지 (flowerBreed.ts FAV_VASES): 좋아하는 꽃을 FAV_VASE_GIFTS번 준 다음 날부터, 주민마다 한 번.
 * 편지는 ServerState 키 `fav-vase:<캐릭터>:<주민>`을 처음 넣은 트랜잭션에서만 → 접속이 겹쳐도 한 통.
 * 꽃다발 횟수가 먼저 저장된 뒤에 보냄 (생일 감사 편지와 같음)
 */
export async function sendFlowerThanks(room: RoomCore, sim: Sim, sessionId: string) {
  if (vasing.has(sim)) return;
  const today = room.worldClock.today();
  if (!RESIDENTS.some((d) => flowerThanksDue(sim.eco.residents?.[d.id], today))) return;
  vasing.add(sim);
  const { store } = room.ctx;
  try {
    // 우편 받기·보내기가 확정된 뒤에 (그 사이의 가방을 저장하지 않게)
    while (sim.hold) await sim.hold;
    if (sim.ecoDirty) void queueEconomySave(room, sim, []);
    await sim.saveChain;
    if (sim.ecoDirty || !isLive(room.ctx, sim, sessionId)) return;
    let handled = 0;
    for (const def of RESIDENTS) {
      const vase = FAV_VASES[def.id];
      if (!vase || !flowerThanksDue(sim.eco.residents?.[def.id], today)) continue;
      if (!isLive(room.ctx, sim, sessionId)) return;
      const fresh = await store.claimServerState(`fav-vase:${sim.characterId}:${def.id}`, true, [
        {
          toCharacterId: sim.characterId,
          fromCharacterId: 'system',
          fromName: def.name,
          text: vase.letter,
          itemId: vase.item,
          quantity: 1,
          gold: 0,
        },
      ]);
      handled++;
      if (!isLive(room.ctx, sim, sessionId)) return;
      const cur = sim.eco.residents?.[def.id];
      if (cur) sim.eco.residents![def.id] = { ...cur, vaseSent: true };
      sim.ecoDirty = true;
      // 답례 꽃병 다섯이면 칭호 (다섯 꽃병 주인)
      refreshTitle(room, sim);
      if (fresh)
        notice(room, sim.client, `${def.name}에게서 꽃 선물 답례 편지가 왔어요 (우편함).`, 'town');
    }
    if (handled) {
      const { unread } = await store.countMail(sim.characterId);
      if (isLive(room.ctx, sim, sessionId))
        sim.client.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
      if (isLive(room.ctx, sim, sessionId)) sendResidents(room, sim);
    }
  } catch (err) {
    console.error('[residents] 꽃 답례 편지 실패', err);
  } finally {
    vasing.delete(sim);
  }
}

/** 고르기 대화 대답: 친밀도 +15(마음에 드는 대답) 또는 +5, 주민이 대답에 맞는 말 */
export function handleResidentChoice(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<ResidentChoiceMessage>;
  if (!sim || typeof m.residentId !== 'string' || typeof m.heart !== 'number') return;
  if (typeof m.choice !== 'number' || !Number.isInteger(m.choice)) return;
  const def = residentById(m.residentId);
  if (!def) return;
  // 단짝 이웃의 준비·약속의 하루·함께 걷기 (bestie.ts)
  if (m.heart === 0) return handlePalChoice(room, sim, def.id, m.choice, m.q);
  // 이 룸에서 가까이 가서 말을 걸어 연 대화에만 (어디서나 대답만 보내 친밀도를 올리지 못하게)
  const open = sim.openChat;
  if (!open || open.residentId !== def.id || open.heart !== m.heart) return;
  const bonds = (sim.eco.residents ??= {});
  const pending = pendingChat(def.id, bonds[def.id]);
  // 지금 열린 대화(가장 낮은 하트)만, 한 번만
  if (!pending || pending.heart !== m.heart) return;
  const option = pending.chat.options[m.choice];
  if (!option) return;
  sim.openChat = null;
  const bond = bonds[def.id]!;
  bonds[def.id] = { ...bond, chats: [...(bond.chats ?? []), pending.heart] };
  addResidentPoints(room, sim, def.id, option.points);
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  let spawnId = '';
  room.state.spawns.forEach((s, sid) => {
    if (s.kind === 'resident' && s.item === def.id) spawnId = sid;
  });
  if (spawnId)
    client.send(MESSAGE.residentTalk, {
      id: spawnId,
      text: `${def.name}: ${option.reply}`,
    } satisfies ResidentTalkMessage);
  // 대답하는 사이 주민이 다른 맵으로 갔으면(모닥불 모임·등대) 알림으로 — 한 번뿐인 대답을 놓치지 않게
  else notice(room, client, `${def.name}: ${option.reply}`, 'info');
  sendResidents(room, sim);
}

/** 주민끼리 심부름(residentRelay.ts): 오늘 부탁할 주민에게 말을 걸면 부탁을 맡음 (부탁하는 말을 돌려줌) */
function offerRelay(room: RoomCore, sim: Sim, residentId: string, day: number): string | null {
  const r = relayOfDay(day);
  if (r.from !== residentId || relayState(sim.eco.residents, day) !== 'offer') return null;
  const bonds = (sim.eco.residents ??= {});
  bonds[r.from] = { ...(bonds[r.from] ?? { points: 0, talkDay: -1, gifted: 0 }), relay: day };
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  notice(room, sim.client, `부탁: ${r.carry}`, 'town');
  return r.ask;
}

/** 받을 주민에게 말을 걸면 대답 + 두 주민 친밀도 (그날 한 번) */
function deliverRelay(room: RoomCore, sim: Sim, residentId: string, day: number): string | null {
  const r = relayOfDay(day);
  if (r.to !== residentId || relayState(sim.eco.residents, day) !== 'carry') return null;
  const bonds = sim.eco.residents!;
  bonds[r.from] = { ...bonds[r.from]!, relayDone: day };
  const from = residentById(r.from)?.name ?? '';
  const to = residentById(r.to)?.name ?? '';
  notice(
    room,
    sim.client,
    `${from}의 부탁을 ${to}에게 전했어요! 두 사람 친밀도 +${RELAY_POINTS}`,
    'harvest',
  );
  addResidentPoints(room, sim, r.from, RELAY_POINTS);
  addResidentPoints(room, sim, r.to, RELAY_POINTS);
  void queueEconomySave(room, sim, []);
  return r.reply;
}

/** 하트 고르기 대화를 엶: 질문과 대답 셋 */
function askHeartChat(
  sim: Sim,
  id: string,
  def: NonNullable<ReturnType<typeof residentById>>,
  pending: NonNullable<ReturnType<typeof pendingChat>>,
) {
  sim.openChat = { residentId: def.id, heart: pending.heart };
  sim.client.send(MESSAGE.residentTalk, {
    id,
    text: `${def.name}: ${pending.chat.question}`,
    chat: {
      residentId: def.id,
      heart: pending.heart,
      options: pending.chat.options.map((o) => o.text),
    },
  } satisfies ResidentTalkMessage);
}

/** 할 말이 남은 주민을 몇 칸 밖에서 부름 (화면에서 걸어옴): 고르기 대화만 — 심부름·하루 친밀도·선물은 곁에서 말을 걸 때 */
export function callResident(sim: Sim, id: string, spawn: Spawn): boolean {
  const def = residentById(spawn.item);
  const pending = def && pendingChat(def.id, sim.eco.residents?.[def.id]);
  if (!pending) return false;
  askHeartChat(sim, id, def, pending);
  return true;
}

/** 주민에게 말 걸기: 그날의 말 + 하루 한 번 친밀도, 하트가 올랐으면 선물 */
export function talkResident(room: RoomCore, sim: Sim, id: string, spawn: Spawn, slot = -1) {
  // 말 걸기 전에 든 물건 (대화로 받은 답례가 그 칸에 들어와도 선물로 묻지 않게)
  const before = isSlotIndex(slot) ? sim.eco.inventory[slot]?.itemId : undefined;
  // 앞서 열어 두고 대답하지 않은 대화는 닫음
  sim.openChat = null;
  const palN = () => sim.eco.residents?.[spawn.item]?.pal?.n;
  const n = palN();
  talkResidentNow(room, sim, id, spawn, slot);
  // 단짝 이웃의 고르기가 열렸거나 약속이 방금 한 걸음 나아갔으면 선물은 다음에 (창이 겹치거나, 재료를 받자마자 남은 것을 또 달라지 않게)
  if (before && !sim.openChat && palN() === n) offerGift(room, sim, id, spawn, slot, before);
  // 가방이 차서 못 받은 이웃별 병은 어느 주민에게 말을 걸든 — 대화(이야기 묘목·선물)가 가방을 쓴 뒤에
  giveResidentStarReward(room, sim);
}

function talkResidentNow(room: RoomCore, sim: Sim, id: string, spawn: Spawn, slot: number) {
  const def = residentById(spawn.item);
  if (!def) return;
  const day = requestDay(Date.now());
  const bonds = (sim.eco.residents ??= {});
  // 생일: 좋아하는 것을 들고 말을 걸면 생일 선물 (생일마다 한 번, 친밀도 +60)
  // 상태의 날짜는 1초마다 따라가서 06시 직후 잠깐 어제일 수 있음 → 시계로 바로 판정
  const gameDay = room.worldClock.today();
  const held = isSlotIndex(slot) ? sim.eco.inventory[slot] : null;
  // 지금 이야기 장에 낼 물건(이끼꽃·꽃다발·부탁 물건)을 들고 왔으면 선물이 아니라 이야기로
  const forStory = !!held && storyWants(room, sim, def.id, held.itemId, day);
  if (!forStory && birthdayGiftOk(def, bonds[def.id], gameDay, held?.itemId)) {
    const name = itemById(held!.itemId)?.name ?? held!.itemId;
    sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
    addResidentPoints(room, sim, def.id, BIRTHDAY_POINTS);
    bonds[def.id] = { ...bonds[def.id]!, bday: gameDay };
    sim.client.send(MESSAGE.residentTalk, {
      id,
      text: `${def.name}: ${def.birthdayThanks}`,
    } satisfies ResidentTalkMessage);
    notice(
      room,
      sim.client,
      `${def.name}에게 생일 선물로 ${name}${josa(name, '을')} 줬어요! 친밀도 +${BIRTHDAY_POINTS}`,
      'harvest',
    );
    void queueEconomySave(room, sim, []);
    sendUpdate(room, sim, { slots: [slot] });
    sendResidents(room, sim);
    return;
  }
  // 꽃다발: 주민마다 하루 한 번 친밀도 +BOUQUET_POINTS (flowerBreed.ts)
  if (!forStory && isBouquet(held?.itemId)) {
    if (bonds[def.id]?.bouquetDay === gameDay) {
      notice(room, sim.client, `오늘은 ${def.name}에게 꽃다발을 줬어요. 내일 또 줘요.`, 'info');
    } else {
      // 좋아하는 꽃 색이면 더 (FAV_FLOWERS), 아직 모르면 다른 색일 때 귀띔
      const fav = FAV_FLOWERS[def.id];
      const loved = !!fav && bouquetColor(held!.itemId) === fav.color;
      const points = BOUQUET_POINTS + (loved ? BOUQUET_FAV_BONUS : 0);
      const known = bonds[def.id]?.favKnown;
      sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
      addResidentPoints(room, sim, def.id, points);
      bonds[def.id] = {
        ...bonds[def.id]!,
        bouquetDay: gameDay,
        ...(loved ? { favKnown: true, favGifts: (bonds[def.id]?.favGifts ?? 0) + 1 } : {}),
      };
      const thanks = BOUQUET_THANKS[def.id] ?? BOUQUET_THANKS_DEFAULT;
      // 좋아하는 꽃 세 번째면 내일 답례 (sendFlowerThanks)
      const promise =
        loved && !bonds[def.id]!.vaseSent && bonds[def.id]!.favGifts === FAV_VASE_GIFTS
          ? ' 이렇게 자주 받으니 저도 뭔가 드리고 싶어요. 내일 편지 확인해 봐요.'
          : '';
      sim.client.send(MESSAGE.residentTalk, {
        id,
        text: `${def.name}: ${loved ? fav!.thanks + promise : fav && !known ? `${thanks} ${fav.hint}` : thanks}`,
      } satisfies ResidentTalkMessage);
      notice(
        room,
        sim.client,
        loved
          ? `${def.name}${josa(def.name, '이')} 좋아하는 꽃이에요! 친밀도 +${points}`
          : `${def.name}에게 꽃다발을 줬어요! 친밀도 +${points}`,
        'harvest',
      );
      // 다섯 주민의 좋아하는 꽃을 다 알면 칭호 (꽃 마음 아는 이)
      if (loved) refreshTitle(room, sim);
      void queueEconomySave(room, sim, []);
      sendUpdate(room, sim, { slots: [slot] });
      sendResidents(room, sim);
      return;
    }
  }
  // 가게 주인 심부름(keeperStories.ts)을 전하러 왔으면 그 대답부터, 고르기 대화가 남았으면 그것, 아니면 그날의 말
  const errandReply = deliverErrand(room, sim, def.id) ?? deliverRelay(room, sim, def.id, day);
  const pending = errandReply ? null : pendingChat(def.id, bonds[def.id]);
  // 단짝이면 이야기가 정말 나아갔는지 봄 (날씨를 기다리는 귀띔만 되풀이되는 날에도 함께 걷기를 물으려고)
  const progress = () =>
    isPal(bonds[def.id]) ? JSON.stringify([bonds, sim.eco.collection ?? null]) : '';
  const was = progress();
  // 단짝 이웃 (bestie.ts): 약속·준비·약속의 하루·단짝의 말 — 'open'이면 고르기나 그림을 이미 보냄
  const pal = errandReply || pending ? null : tellPal(room, sim, id, def.id, slot, forStory);
  // 이야기 (stories.ts): 마을 이야기 장이 먼저, 아니면 이 주민의 이야기 조각·부탁 (고르기 대화가 끝난 뒤)
  const story =
    errandReply || pending || pal === 'open'
      ? null
      : (pal ??
        deliverFestErrand(room, sim, def.id) ??
        tellTownStory(room, sim, def.id, day, slot) ??
        tellTale(room, sim, def.id, day) ??
        tellSecretTale(room, sim, def.id, day) ??
        tellResidentStar(room, sim, def.id, day) ??
        tellLighthouse(room, sim, def.id) ??
        tellNews(room, sim, def.id, day));
  if (errandReply) {
    sim.client.send(MESSAGE.residentTalk, {
      id,
      text: `${def.name}: ${errandReply}`,
    } satisfies ResidentTalkMessage);
  } else if (story) {
    const hintOnly = !!was && progress() === was;
    if (!hintOnly || !offerPalWalk(room, sim, id, def.id, story))
      sim.client.send(MESSAGE.residentTalk, {
        id,
        text: `${def.name}: ${story}`,
      } satisfies ResidentTalkMessage);
    // 마을 이야기를 방금 마쳤으면 옛 편지 (stories.ts — 아래 친밀도·선물까지 저장된 뒤에 청구)
    if (townLetterDue(sim.eco.collection?.town))
      void sendTownLetter(room, sim, sim.client.sessionId);
    // 3부를 방금 마쳤으면 광장 나무 계절 등불 (같은 차례)
    void sendTown3Mark(room, sim, sim.client.sessionId);
  } else if (pending) {
    askHeartChat(sim, id, def, pending);
  } else if (pal !== 'open') {
    const ctx = {
      ...talkContext(room, sim, def.requestKind, day, def.id, spawn),
      birthday: isBirthday(def, gameDay) && bonds[def.id]?.bday !== gameDay,
      partyFor: birthdaysOn(gameDay).find((r) => r.id !== def.id)?.name,
    };
    // 우산 산책 중(생일·잔치 이야기가 없을 때): 다음 웅덩이까지 함께 걷자고 (walkTogether.ts)
    const walk =
      ctx.rainWalk && !ctx.birthday && !ctx.partyFor && !ctx.helpedToday
        ? offerWalkTogether(room, sim, def.id)
        : null;
    // 주민끼리 심부름: 오늘 부탁할 주민이면 그날의 말 대신 부탁 (생일·잔치·함께 걷기 말이 먼저)
    // 계절 축제 부탁: 물건이 모자라면 부탁·귀띔 (festStories.ts — 시마다 번갈아 그날의 말도)
    const ask =
      walk ??
      (!ctx.birthday && !ctx.partyFor
        ? (askFestErrand(room, sim, def.id) ??
          offerRelay(room, sim, def.id, day) ??
          palHint(room, sim, def.id))
        : null);
    const line =
      ask ??
      residentLineFor(
        def,
        bonds[def.id],
        day,
        room.worldClock.time().season,
        room.state.weather as Weather,
        ctx,
      );
    // 단짝이면 그날의 말 뒤에 함께 걷자고 (하루 한 번, 마을에서)
    if (ask || !offerPalWalk(room, sim, id, def.id, line))
      sim.client.send(MESSAGE.residentTalk, {
        id,
        text: `${def.name}: ${line}`,
      } satisfies ResidentTalkMessage);
  }
  const firstToday = (bonds[def.id]?.talkDay ?? -1) !== day;
  if (firstToday) {
    addResidentPoints(room, sim, def.id, TALK_POINTS);
    bonds[def.id] = { ...bonds[def.id]!, talkDay: day };
    sim.ecoDirty = true;
  }
  const gift = giftDue(def, bonds[def.id]!);
  // 하트 선물이 없는 날, 그날 처음 말을 걸면 가끔 작은 선물 (가방이 가득하면 그냥 넘어감)
  const treat =
    !gift && firstToday ? treatDue(def, bonds[def.id], day, room.worldClock.time().season) : null;
  if (treat) {
    const added = addItem(sim.eco.inventory, treat.itemId, treat.quantity);
    const name = itemById(treat.itemId)?.name ?? treat.itemId;
    if (added.ok) {
      sim.eco.inventory = added.inventory;
      notice(
        room,
        sim.client,
        `${def.name}${josa(def.name, '이')} 작은 선물을 챙겨 줬어요: ${name} ×${treat.quantity}`,
        'town',
      );
      void queueEconomySave(room, sim, []);
      sendUpdate(room, sim, { slots: added.changed });
    } else
      notice(
        room,
        sim.client,
        `${def.name}${josa(def.name, '이')} ${name}${josa(name, '을')} 주려다 가방이 가득해서 웃으며 넣어 뒀어요.`,
        'info',
      );
  }
  if (gift) {
    const added = addItem(sim.eco.inventory, gift.itemId, gift.quantity);
    const name = itemById(gift.itemId)?.name ?? gift.itemId;
    if (!added.ok)
      return notice(
        room,
        sim.client,
        `${def.name}${josa(def.name, '이')} ${name}${josa(name, '을')} 주려고 해요. 가방을 비우고 다시 말을 걸어 주세요.`,
        'error',
      );
    sim.eco.inventory = added.inventory;
    bonds[def.id] = { ...bonds[def.id]!, gifted: bonds[def.id]!.gifted + 1 };
    notice(
      room,
      sim.client,
      `${def.name}${josa(def.name, '이')} 선물을 줬어요: ${name} ×${gift.quantity}`,
      'town',
    );
    void queueEconomySave(room, sim, []);
    sendUpdate(room, sim, { slots: added.changed });
  }
  sendResidents(room, sim);
}

/**
 * 말을 건 뒤 든 물건을 평소 선물로 줄 수 있으면 "선물할까요?"를 물어보게 함 (residentGiftAsk — 화면은 이것을 받을 때만 물음).
 * 말 걸기 답(이야기·고르기 대화·하트 선물)이 끝난 뒤의 상태로 판정 — 그날 처음 친밀도로 하트 대화가 열렸으면 묻지 않음
 */
function offerGift(
  room: RoomCore,
  sim: Sim,
  id: string,
  spawn: Spawn,
  slot: number,
  heldBefore: string,
) {
  const def = residentById(spawn.item);
  if (!def || !inBag(sim.eco.inventory, slot)) return;
  const held = sim.eco.inventory[slot];
  if (!held || held.itemId !== heldBefore || !giftTaste(def, held.itemId)) return;
  const bond = sim.eco.residents?.[def.id];
  const gameDay = room.worldClock.today();
  if (isBirthday(def, gameDay) || bond?.giftDay === gameDay || pendingChat(def.id, bond)) return;
  if (storyKeeps(room, sim, def.id, held.itemId)) return;
  sim.client.send(MESSAGE.residentGiftAsk, {
    id,
    slot,
    itemId: held.itemId,
  } satisfies ResidentGiftMessage);
}
/**
 * 평소 선물 (residentGift — 화면이 "선물할까요?"를 묻고 고른 뒤에만): 든 물건 하나를 그 주민에게.
 * 주민마다 게임 하루 한 번(giftDay), 좋아함·보통은 받고 친밀도, 별로는 받지 않음 (residents.ts giftTaste).
 * 생일에는 생일 선물(말 걸기)로, 이야기에 낼 물건은 이야기로 — 말 걸기와 따로라 다른 대화·보상과 섞이지 않음
 */
export function handleResidentGift(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<ResidentGiftMessage>;
  // 지금 가방 크기 안의 칸만 (늘리지 않은 가방에 없는 칸을 칸 갱신으로 보내지 않게)
  if (!sim || !player || typeof m.id !== 'string' || !inBag(sim.eco.inventory, m.slot)) return;
  if (typeof m.itemId !== 'string') return;
  // 답은 언제나 칸 갱신 하나 + 끝 알림 하나 (화면은 선물 하나를 잠그지 않는 요청으로 세어 그 답을 다른 요청과 가름)
  const slot = m.slot;
  // 받지 않음: 칸은 그대로라 sendUpdate(거래 확인 풀기·도감 기록)를 거치지 않고 그 칸만 다시 보냄
  // 칸 갱신이 끝 알림보다 먼저 (화면은 끝 알림에서 잠금을 풂 — 다른 가방 요청과 섞이지 않게)
  const answer = (text: string, kind: 'info' | 'error') => {
    client.send(MESSAGE.inventoryUpdate, {
      slots: [[slot, sim.eco.inventory[slot] ?? null]],
    } satisfies InventoryUpdateMessage);
    notice(room, client, text, kind);
  };
  const refuse = (text: string) => answer(text, 'info');
  const spawn = room.state.spawns.get(m.id);
  const def = spawn?.kind === 'resident' ? residentById(spawn.item) : undefined;
  if (!spawn || !def) return answer('선물할 주민이 벌써 다른 데로 갔어요.', 'error');
  // 섬에 놀러 온 단짝 (palVisit.ts): 빈손으로 놀러 온 것이라 선물은 마을에서
  if (room.mapId === 'farm') return refuse('놀러 온 이웃에게는 마을에서 선물해 주세요.');
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  // 주민은 움직이므로 말 걸기와 같은 한 칸 더
  if (Math.max(Math.abs(px - spawn.x), Math.abs(py - spawn.y)) > INTERACT_RANGE + 1)
    return answer('선물하기엔 너무 멀어요. 가까이 가세요.', 'error');
  const held = sim.eco.inventory[slot];
  if (!held || held.itemId !== m.itemId)
    return answer('선물하려던 칸이 바뀌었어요. 다시 말을 걸어 주세요.', 'error');
  const name = itemById(held.itemId)?.name ?? held.itemId;
  const taste = giftTaste(def, held.itemId);
  if (!taste) return answer(`${name}${josa(name, '은')} 주민 선물로 줄 수 없어요.`, 'error');
  const gameDay = room.worldClock.today();
  const bonds = (sim.eco.residents ??= {});
  if (isBirthday(def, gameDay))
    return refuse(
      `오늘은 ${def.name}의 생일이에요! 좋아하는 것을 들고 말을 걸면 생일 선물이 돼요.`,
    );
  if (bonds[def.id]?.giftDay === gameDay)
    return refuse(`오늘은 ${def.name}에게 선물을 줬어요. 내일 또 줘요.`);
  // 고르기 대화가 남았으면 그것부터
  if (pendingChat(def.id, bonds[def.id]))
    return refuse(
      `${def.name}${josa(def.name, '이')} 하고 싶은 이야기가 있대요. 먼저 말을 걸어요.`,
    );
  if (storyKeeps(room, sim, def.id, held.itemId))
    return refuse(
      `${name}${josa(name, '은')} ${def.name}의 부탁에 쓸 물건이에요. 들고 말을 걸어 건네요.`,
    );
  const say = (text: string) =>
    client.send(MESSAGE.residentTalk, {
      id: m.id!,
      text: `${def.name}: ${text}`,
    } satisfies ResidentTalkMessage);
  if (taste === 'meh') {
    // 별로인 것: 받지 않고 마음만 (물건·친밀도 그대로, 오늘 다른 것을 줄 수 있음)
    say(def.giftLines.meh);
    return refuse(
      `${def.name}${josa(def.name, '은')} ${name}${josa(name, '을')} 별로 반기지 않아요. 다른 걸 줘 볼까요?`,
    );
  }
  const before = bonds[def.id]?.points ?? 0;
  sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
  addResidentPoints(room, sim, def.id, giftPoints(taste, held.itemId));
  bonds[def.id] = { ...bonds[def.id]!, giftDay: gameDay };
  // 하트가 다 찼으면 친밀도는 그대로 — 실제로 오른 만큼만 알림
  const gained = bonds[def.id]!.points - before;
  const plus = gained > 0 ? ` 친밀도 +${gained}` : '';
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [slot] });
  sendResidents(room, sim);
  say(def.giftLines[taste]);
  notice(
    room,
    client,
    taste === 'love'
      ? `${def.name}${josa(def.name, '이')} 정말 좋아하는 선물이에요!${plus}`
      : `${def.name}에게 ${name}${josa(name, '을')} 선물했어요.${plus}`,
    'harvest',
  );
}
export function sendCritters(room: RoomCore, sim: Sim, fed?: string) {
  sim.client.send(MESSAGE.critters, {
    bonds: { ...(sim.eco.critters ?? {}) },
    ...(fed ? { fed } : {}),
  } satisfies CrittersMessage);
}

/** 친해지기: 들고 있는 먹이를 동물에게 (좋아하는 것만, 동물마다 하루 한 번) */
export function feedCritter(room: RoomCore, sim: Sim, slot: number, id: string, spawn: Spawn) {
  const def = critterById(spawn.item);
  if (!def) return;
  const bonds = (sim.eco.critters ??= {});
  const met = !!bonds[def.id];
  // 만나기만 해도 동물 친구에 오름 (도감에서 좋아하는 먹이를 볼 수 있게)
  if (!met) {
    bonds[def.id] = { hearts: 0, fedDay: -1 };
    sim.ecoDirty = true;
    sendCritters(room, sim);
  }
  const held = sim.eco.inventory[slot];
  const r = feed(def, bonds[def.id], held?.itemId ?? '', room.worldClock.today(), room.ctx.rand);
  if (!r.ok) {
    if (r.reason === 'fed_today') return notice(room, sim.client, fedTodayText(def), 'info');
    const what = held ? itemById(held.itemId)?.name : null;
    return notice(
      room,
      sim.client,
      what
        ? `${def.name}${josa(def.name, '이')} ${what}에 고개를 돌렸어요. 도감(B)의 동물 친구에서 좋아하는 먹이를 볼 수 있어요.`
        : `${def.name}${josa(def.name, '이')} 궁금한 듯 쳐다봐요. 좋아하는 먹이를 들고 다가가 보세요. (도감 B → 동물 친구)`,
      'info',
    );
  }
  const name = itemById(held!.itemId)?.name ?? held!.itemId;
  // 먼저 가방에서 맞춰 봄: 선물이 들어갈 자리가 없으면 먹이를 주지 않음 (한 번뿐인 선물을 잃지 않게)
  let inv = removeAt(sim.eco.inventory, slot, 1).inventory;
  const changed = [slot];
  if (r.gift) {
    const added = addItem(inv, r.gift.itemId, r.gift.quantity);
    if (!added.ok)
      return notice(
        room,
        sim.client,
        `${def.name}${josa(def.name, '이')} 선물을 주고 싶어해요! 가방을 한 칸 비우고 다시 먹이를 주세요.`,
        'error',
      );
    inv = added.inventory;
    changed.push(...added.changed);
  }
  sim.eco.inventory = inv;
  bonds[def.id] = r.bond;
  if (r.gift) noteDid(room, sim, [[r.gift.itemId, r.gift.quantity]]);
  gainXp(room, sim, 'foraging', FEED_XP, false);
  notice(
    room,
    sim.client,
    r.gained
      ? `${def.name}${josa(def.name, '이')} ${name}${josa(name, '을')} 냠냠! ♥ ${r.bond.hearts}/10`
      : `단짝 ${def.name}${josa(def.name, '이')} ${name}${josa(name, '을')} 냠냠!`,
    'harvest',
  );
  if (r.gift) {
    const gift = itemById(r.gift.itemId)?.name ?? r.gift.itemId;
    notice(
      room,
      sim.client,
      `${def.name}${josa(def.name, '이')} 선물을 줬어요: ${gift} ×${r.gift.quantity}`,
      'town',
    );
  }
  if (r.gained && r.bond.hearts >= 10)
    notice(
      room,
      sim.client,
      `${def.name}${josa(def.name, '와')} 단짝이 됐어요! 이제 가끔 선물을 줘요.`,
      'town',
    );
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: changed });
  sendCritters(room, sim, id);
}

/** 땅 파기 자리: 괭이로 한 사람이 한 번씩 (흙 속 물건 하나 + 땅 파기 행운 굴림), 처음 파면 2분 뒤 사라짐 */
export function dig(room: RoomCore, sim: Sim, player: Player, slot: number, id: string) {
  const rec = room.rares.get(id);
  const def = DIG_SPOTS[room.mapId];
  if (!rec || !def) return;
  if (rec.pickedBy.has(sim.characterId))
    return notice(room, sim.client, '여기는 이미 팠어요. 다른 자리를 찾아보세요.', 'error');
  if (itemById(sim.eco.inventory[slot]?.itemId)?.tool !== 'hoe')
    return notice(room, sim.client, '괭이가 필요해요. 툴바에서 괭이를 고르세요.', 'error');
  if (player.energy < DIG_ENERGY)
    return notice(room, sim.client, '기력이 없어요. 내일 아침이면 회복돼요.', 'error');
  const got = rollDig(def, room.ctx.rand);
  const added = addItem(sim.eco.inventory, got.itemId, got.quantity);
  if (!added.ok)
    return notice(room, sim.client, '가방이 가득 찼어요. 자리를 비우고 다시 파세요.', 'error');
  spend(room, sim, player, 'foraging', DIG_ENERGY);
  sim.eco.inventory = added.inventory;
  noteDid(room, sim, [[got.itemId, got.quantity]]);
  rec.pickedBy.add(sim.characterId);
  if (rec.firstPickAt === null) {
    rec.firstPickAt = Date.now();
    for (const [sid, other] of room.sims)
      if (sid !== sim.client.sessionId)
        notice(
          room,
          other.client,
          `${sim.name}님이 땅 파기 자리를 찾았어요! 2분 동안 근처에서 함께 팔 수 있어요.`,
          'social',
        );
  }
  gainXp(room, sim, 'foraging', DIG_XP, false);
  const name = itemById(got.itemId)?.name ?? got.itemId;
  notice(room, sim.client, `땅을 팠어요: +${got.quantity} ${name}`, 'harvest');
  const lucky = grantLuck(room, sim, 'dig', 'foraging');
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [...added.changed, ...lucky] });
  sim.client.send(MESSAGE.spawnPicked, { id } satisfies SpawnPickedMessage);
}

/**
 * 행운 굴림 (rarity.ts): 낮은 확률로 희귀·진귀, 극악의 확률로 전설. 얻으면 가방에 넣고 바뀐 칸을 돌려줌.
 * 진귀는 이 맵에, 전설은 서버 전체에 알림 (자랑)
 */
export function grantLuck(
  room: RoomCore,
  sim: Sim,
  source: LuckSource,
  skill: 'foraging' | 'fishing',
): number[] {
  const r = rollLuck(
    room.mapId,
    source,
    room.ctx.rand,
    luckLevel(sim.eco.skills, skill),
    room.ctx.events.boost().luck * (skill === 'foraging' ? luckPerkMult(sim.eco.perks) : 1),
  );
  if (!r) return [];
  const name = itemById(r.itemId)?.name ?? r.itemId;
  const label = GRADE_LABEL[r.grade];
  const added = addItem(sim.eco.inventory, r.itemId, 1);
  if (!added.ok) {
    notice(
      room,
      sim.client,
      `${label}템 ${name}${josa(name, '을')} 찾았지만 가방이 가득 차서 놓쳤어요…`,
      'error',
    );
    return [];
  }
  sim.eco.inventory = added.inventory;
  noteDid(room, sim, [[r.itemId, 1]]);
  if (r.grade === 'legendary') {
    const text = `✦ 전설 ✦ ${sim.name}님이 ${name}${josa(name, '을')} 얻었어요! (${MAP_NAMES[room.mapId]})`;
    room.ctx.social.broadcast(MESSAGE.notice, { text, kind: 'town' } satisfies NoticeMessage);
  } else {
    notice(
      room,
      sim.client,
      `★ ${label}! ${name}${josa(name, '을')} 얻었어요!`,
      r.grade === 'epic' ? 'town' : 'harvest',
    );
    if (r.grade === 'epic')
      for (const [sid, other] of room.sims)
        if (sid !== sim.client.sessionId)
          notice(
            room,
            other.client,
            `${sim.name}님이 진귀한 ${name}${josa(name, '을')} 얻었어요!`,
            'social',
          );
  }
  return added.changed;
}

/** 도끼·곡괭이가 필요할 때: 가방에 있으면 고르라고, 없으면 어디서 사는지 */
export function needTool(room: RoomCore, sim: Sim, tool: 'axe' | 'pickaxe') {
  const need = tool === 'axe' ? '도끼' : '곡괭이';
  const has = sim.eco.inventory.some((s) => itemById(s?.itemId)?.gatherTool === tool);
  const shop = ITEMS.find((i) => i.gatherTool === tool && i.buyPrice);
  notice(
    room,
    sim.client,
    has
      ? `${need}${josa(need, '이')} 필요해요. 툴바에서 ${need}${josa(need, '을')} 고르세요.`
      : `${need}${josa(need, '이')} 필요해요. 마을 상점 대장간에서 살 수 있어요${shop?.buyPrice ? ` (${shop.buyPrice}G)` : ''}.`,
    'error',
  );
}

/** 큰 나무 등: 친 사람 모두가 쓰러질 때 같은 전리품 */
export function hitGiant(room: RoomCore, sim: Sim, player: Player, slot: number, id: string) {
  const def = GIANTS[room.mapId];
  const g = room.giant;
  if (!def || !g || g.id !== id || g.down) return;
  const item = itemById(sim.eco.inventory[slot]?.itemId);
  if (item?.gatherTool !== def.tool) return needTool(room, sim, def.tool);
  if (player.energy < GIANT_ENERGY)
    return notice(room, sim.client, '기력이 없어요. 내일 아침이면 회복돼요.', 'error');
  spend(room, sim, player, 'foraging', GIANT_ENERGY);
  if (g.hitBy.size === 0)
    for (const [sid, other] of room.sims)
      if (sid !== sim.client.sessionId)
        notice(
          room,
          other.client,
          `${sim.name}님이 ${def.name}${josa(def.name, '을')} 치기 시작했어요. 함께 치면 금방 쓰러져요!`,
          'social',
        );
  g.hitBy.add(sim.characterId);
  g.hp -= giantDamage(item.power ?? 0);
  const s = room.state.spawns.get(id);
  if (g.hp > 0) {
    if (s) s.hp = Math.ceil(g.hp);
    return;
  }
  // 쓰러짐: 이 맵에 있는, 한 번이라도 친 사람 모두에게 따로따로
  g.down = true;
  room.state.spawns.delete(id);
  const helpers = [...room.sims.entries()]
    .filter(([id, x]) => g.hitBy.has(x.characterId) && isLive(room.ctx, x, id))
    .map(([, x]) => x);
  for (const h of helpers) {
    const loot = rollGiantLoot(def, room.ctx.rand);
    const changed = new Set<number>();
    const got: string[] = [];
    const missed: string[] = [];
    for (const l of loot) {
      const name = itemById(l.itemId)?.name ?? l.itemId;
      const r = addItem(h.eco.inventory, l.itemId, l.quantity);
      if (!r.ok) {
        missed.push(name);
        continue;
      }
      h.eco.inventory = r.inventory;
      noteDid(room, h, [[l.itemId, l.quantity]]);
      for (const i of r.changed) changed.add(i);
      got.push(`${name} ${l.quantity}`);
    }
    gainXp(room, h, 'foraging', def.xp, false);
    for (const i of grantLuck(room, h, 'giant', 'foraging')) changed.add(i);
    void queueEconomySave(room, h, []);
    sendUpdate(room, h, { slots: [...changed] });
    notice(
      room,
      h.client,
      `${def.name}${josa(def.name, '이')} 쓰러졌어요! 함께 친 ${helpers.length}명 모두 받았어요: ${got.join(', ')}` +
        (missed.length ? ` (가방이 가득 차서 못 받음: ${missed.join(', ')})` : ''),
      'harvest',
    );
  }
  for (const other of room.sims.values())
    if (!g.hitBy.has(other.characterId))
      notice(
        room,
        other.client,
        `${def.name}${josa(def.name, '이')} 쓰러졌어요. 내일 아침에 다른 자리에 다시 나타나요.`,
        'info',
      );
}

/** 이 맵에서 오늘 이미 채집한 지점 (전체) */
export function sendGathered(room: RoomCore, sim: Sim) {
  const today = room.worldClock.today();
  const prefix = `${room.mapId}:`;
  const pointIds = Object.entries(sim.eco.gathered)
    .filter(([k, day]) => k.startsWith(prefix) && day >= today)
    .map(([k]) => k.slice(prefix.length));
  sim.client.send(MESSAGE.gathered, { reset: true, pointIds } satisfies GatheredMessage);
}

export function sendSkills(room: RoomCore, sim: Sim) {
  sim.client.send(MESSAGE.skills, {
    xp: sim.eco.skills,
    perks: sim.eco.perks ?? {},
  } satisfies SkillsMessage);
}

/** 숙련도 특기 고르기 (perks.ts): Lv5·Lv10에서 숙련도마다 하나씩, 바꾸지 않음 */
export function handleSkillPerk(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const id = (msg as Partial<SkillPerkMessage> | null)?.perk;
  const perks = sim.eco.perks ?? {};
  const problem = choosePerkProblem(perks, sim.eco.skills, id);
  if (problem) return notice(room, client, problem, 'error');
  const p = perkById(id)!;
  sim.eco.perks = { ...perks, [perkGroup(p.skill, p.level)]: p.id };
  sim.ecoDirty = true;
  sendSkills(room, sim);
  notice(
    room,
    client,
    `${SKILL_NAMES[p.skill]} 특기 「${p.name}」${josa(p.name, '을')} 골랐어요. ${p.desc}`,
    'town',
  );
}

/** 기력을 씀 — 특기(가벼운 밭일·가벼운 손·알뜰한 낚시꾼)가 있으면 절반은 그대로 */
export function spend(
  room: RoomCore,
  sim: Sim,
  player: Player,
  skill: 'farming' | 'foraging' | 'fishing',
  cost: number,
) {
  if (cost <= 0) return;
  const spare = sparePerkChance(sim.eco.perks, skill);
  if (spare > 0 && room.ctx.rand() < spare) return;
  player.energy = Math.max(0, player.energy - cost);
}

/** 숙련도 XP. 레벨이 오르면 알림 (보상은 바로 적용: 상점 목록·확률 등은 XP로 계산) */
export function gainXp(room: RoomCore, sim: Sim, skill: Skill, amount: number, markDirty = true) {
  if (!(amount > 0)) return;
  // 운영자 이벤트: 숙련도 XP 배수
  amount = Math.round(amount * room.ctx.events.boost().xp);
  const r = addXp(sim.eco.skills, skill, amount);
  sim.eco.skills = r.xp;
  if (markDirty) sim.ecoDirty = true;
  sendSkills(room, sim);
  if (r.levelUp) {
    notice(room, sim.client, `${SKILL_NAMES[skill]} 숙련도 Lv${r.levelUp}!`, 'town');
    if ((PERK_LEVELS as readonly number[]).includes(r.levelUp))
      notice(
        room,
        sim.client,
        `${SKILL_NAMES[skill]} ${r.levelUp === PERK_LEVELS[0] ? '' : '두 번째 '}특기를 고를 수 있어요. 숙련도 창을 열어 보세요.`,
        'town',
      );
    grantTickets(room, sim);
    refreshTitle(room, sim);
  }
}

/** 새해 편지를 보내는 중인 접속 */
const greeting = new WeakSet<Sim>();
/** 새해 편지 저장이 실패하면 다시 시도하는 횟수·간격 (테스트에서 간격을 줄임) */
export const NEW_YEAR_RETRY = { tries: 5, ms: 30_000 };
/** 새해 편지 저장이 실패한 캐릭터 → 그 해 (맵을 옮기거나 기간이 지나도 이어서 보냄, 서버 메모리) */
const owedNewYear = new Map<string, number>();

/**
 * 새해 첫날 인사 (shared newYear.ts): 봄 1~3일(2년차부터) 처음 들어오거나 06시가 되면 다섯 주민의 새해 편지를 한 번에.
 * 감사 편지처럼 ServerState 키(newyear:<캐릭터>:<해>)를 처음 넣은 트랜잭션에서만 → 접속이 겹쳐도 한 묶음
 */
export async function sendNewYear(
  room: RoomCore,
  sim: Sim,
  sessionId: string,
  /** 다시 시도할 때: 처음 확인한 해 (기간이 지나도 그 해 편지는 보냄) */
  retry?: { year: number; left: number },
) {
  // 기간(봄 1~3일)에 저장이 실패한 채 기간이 지나도, 그 해 편지를 다음 접속(맵 이동 포함)에서 이어서
  const year =
    retry?.year ?? newYearOf(room.worldClock.today()) ?? owedNewYear.get(sim.characterId) ?? null;
  if (year === null || greeting.has(sim)) return;
  greeting.add(sim);
  owedNewYear.set(sim.characterId, year);
  const { store } = room.ctx;
  try {
    if (!isLive(room.ctx, sim, sessionId)) return;
    const fresh = await store.claimServerState(
      newYearKey(sim.characterId, year),
      true,
      NEW_YEAR_LETTERS.map((l) => ({
        toCharacterId: sim.characterId,
        fromCharacterId: 'system',
        fromName: residentById(l.resident)?.name ?? l.resident,
        text: l.text,
        ...(l.itemId ? { itemId: l.itemId } : {}),
        quantity: l.itemId ? 1 : 0,
        gold: 0,
      })),
    );
    // 받았든(fresh) 이미 받은 해든 더 줄 것이 없음
    if (owedNewYear.get(sim.characterId) === year) owedNewYear.delete(sim.characterId);
    if (!fresh || !isLive(room.ctx, sim, sessionId)) return;
    notice(room, sim.client, newYearNotice(year + 1), 'town');
    const { unread } = await store.countMail(sim.characterId);
    if (isLive(room.ctx, sim, sessionId))
      sim.client.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
  } catch (err) {
    console.error('[residents] 새해 편지 실패', err);
    // 저장이 잠깐 안 될 때: 같은 해로 조금 뒤 다시 (봄 3일에 실패해도 그 해 편지를 놓치지 않게)
    const left = retry ? retry.left - 1 : NEW_YEAR_RETRY.tries;
    if (left > 0)
      room.clock.setTimeout(
        () => void sendNewYear(room, sim, sessionId, { year, left }),
        NEW_YEAR_RETRY.ms,
      );
  } finally {
    greeting.delete(sim);
  }
}

/** 캐릭터마다 편지를 처리한 마지막 날 (맵을 옮길 때마다 DB를 부르지 않게) */
const letterDay = new Map<string, number>();
const lettering = new WeakSet<Sim>();
/**
 * 편지를 보내는 사이 접속이 넘어가(인계·맵 이동) 모음첩에 못 넣은 편지 — 그 캐릭터의 다음 인사(hello) 때 넣음
 * (편지 키는 이미 있어 다시 보내지 않으니, 여기서 안 넣으면 모음첩·칭호 "편지 친구"에서 영영 빠짐)
 */
const lateNotes = new Map<string, LetterNote[]>();

/** 남겨 둔 편지를 지금 접속의 모음첩에 넣음 (정기 저장으로) */
function takeLateNotes(room: RoomCore, sim: Sim) {
  const notes = lateNotes.get(sim.characterId);
  if (!notes) return;
  lateNotes.delete(sim.characterId);
  const col = (sim.eco.collection ??= emptyCollection());
  for (const n of notes) col.letters = addLetterNote(col.letters, n);
  sim.ecoDirty = true;
  sendCollection(room, sim);
  refreshTitle(room, sim);
}

/**
 * 주민 편지 (shared residentLetters.ts): 사흘에 한 번, 하트 3 이상 주민이 차례로 안부 편지를 우편함으로.
 * 물건·골드가 없어 경제 저장을 기다리지 않음. ServerState 키(letter:<캐릭터>:<날>)를 처음 넣은 트랜잭션에서만 → 하루 한 통
 */
export async function sendResidentLetter(room: RoomCore, sim: Sim, sessionId: string) {
  if (isLive(room.ctx, sim, sessionId)) takeLateNotes(room, sim);
  const day = room.worldClock.today();
  if (letterDay.get(sim.characterId) === day || lettering.has(sim)) return;
  const from = letterDue(sim.eco.residents, day);
  if (!from) return;
  const def = residentById(from);
  // 지난 편지에 보낸 답장 (이 편지 첫머리에 답함)
  const usedPick = sim.eco.residents?.[from]?.replyPick;
  const usedReply = sim.eco.residents?.[from]?.replied;
  // 하트 5 주민은 답장을 받았으면 작은 선물을 같이 — 답장(편지 번호 replied)마다 한 번:
  // 선물 기록 reply-gift:<캐릭터>:<편지 번호>를 편지와 한 트랜잭션에 (접속 인계로 replyPick이 남아도 다시 주지 않음)
  let gift = replyGiftFor(from, residentHearts(sim.eco.residents?.[from]?.points ?? 0), usedPick);
  const giftKey = `reply-gift:${sim.characterId}:${usedReply ?? 0}`;
  if (gift) {
    lettering.add(sim);
    try {
      if ((await room.ctx.store.getServerState(giftKey)) !== null) gift = null;
    } catch (err) {
      console.error('[residents] 답장 선물 확인 실패', err);
      return;
    } finally {
      lettering.delete(sim);
    }
    if (!isLive(room.ctx, sim, sessionId) || letterDay.get(sim.characterId) === day) return;
  }
  const ctx = {
    season: room.worldClock.time().season,
    weather: room.worldClock.weather(day),
    houseLevel: sim.eco.house?.level ?? 0,
    fishKinds: Object.keys(sim.eco.collection?.found ?? {}).filter(
      (id) => itemById(id)?.kind === 'fish',
    ).length,
  };
  const text = letterText(from, day, ctx, usedPick, gift);
  if (!def || !text) return;
  const letterMail = (body: string, g: typeof gift): MailNew => ({
    toCharacterId: sim.characterId,
    fromCharacterId: letterSender(from),
    fromName: def.name,
    text: body,
    ...(g ? { itemId: g.itemId, quantity: g.quantity } : { quantity: 0 }),
    gold: 0,
  });
  lettering.add(sim);
  const { store } = room.ctx;
  try {
    // 우편함이 거의 차면 쉼 (안부 편지가 방문 기념품·사람 편지 자리를 차지하지 않게) — 오늘은 다시 보지 않음
    if ((await store.countMail(sim.characterId)).total >= MAIL_INBOX_MAX - LETTER_ROOM) {
      letterDay.set(sim.characterId, day);
      return;
    }
    if (!isLive(room.ctx, sim, sessionId)) return;
    const letterKey = `letter:${sim.characterId}:${day}`;
    let sentGift = gift;
    let fresh = await store.claimServerState(gift ? [letterKey, giftKey] : letterKey, true, [
      letterMail(text, gift),
    ]);
    // 선물 키만 먼저 잡혔으면 (다른 날 편지가 같은 답장으로 선물을 줌) 이 날 편지는 선물 없이
    if (!fresh && gift && (await store.getServerState(letterKey)) === null) {
      sentGift = null;
      fresh = await store.claimServerState(letterKey, true, [
        letterMail(letterText(from, day, ctx, usedPick, null) ?? text, null),
      ]);
    }
    letterDay.set(sim.characterId, day);
    if (!fresh) return;
    const note = letterNote(from, day, ctx, usedPick, sentGift);
    if (!isLive(room.ctx, sim, sessionId)) {
      lateNotes.set(sim.characterId, [...(lateNotes.get(sim.characterId) ?? []), note]);
      return;
    }
    // 편지에 쓴 답장이면 지움 (다음 편지에서 또 말하지 않게). 편지를 쓰는 사이 새로 온 답장은 남김.
    // 저장은 정기 저장(ecoDirty)으로 — 우편 받기·보내기가 확정되기 전의 가방이 실리지 않게
    const bond = sim.eco.residents?.[from];
    if (usedPick !== undefined && bond?.replyPick === usedPick && bond.replied === usedReply) {
      const rest = { ...bond };
      delete rest.replyPick;
      sim.eco.residents = { ...sim.eco.residents, [from]: rest };
      sim.ecoDirty = true;
    }
    // 편지 모음첩 (도감 '편지' 탭): 재료만 남김 — 우편함에서 지워도 다시 읽음
    const col = (sim.eco.collection ??= emptyCollection());
    col.letters = addLetterNote(col.letters, note);
    sim.ecoDirty = true;
    sendCollection(room, sim);
    // 모든 주민의 편지를 모으면 칭호 "편지 친구"
    refreshTitle(room, sim);
    notice(room, sim.client, `${def.name}에게서 편지가 왔어요 (우편함).`, 'town');
    const { unread } = await store.countMail(sim.characterId);
    if (isLive(room.ctx, sim, sessionId))
      sim.client.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
  } catch (err) {
    // 저장이 잠깐 안 되면 다음 접속·맵 이동 때 다시 (letterDay를 적지 않음)
    console.error('[residents] 주민 편지 실패', err);
  } finally {
    lettering.delete(sim);
  }
}

const replying = new WeakSet<Sim>();

/**
 * 주민 편지에 답장 (residentLetters.ts): 편지마다 한 번, 친밀도 +REPLY_POINTS, 다음 편지 첫머리에 답이 옴.
 * 우편 보내기·받기와 같은 차례(mailWork — sim.hold): 편지를 읽는 동안 다른 우편 일이 끼어 확정되지 않은 골드·물건이 이 저장에 실리지 않게
 */
export function handleResidentReply(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<ResidentReplyMessage>;
  if (!sim || !Number.isInteger(m.id) || !isReplyPick(m.pick)) return;
  if (!atMailbox(room, client) || replying.has(sim)) return;
  return mailWork(sim, replyNow(room, client, sim, m.id!, m.pick!));
}

async function replyNow(room: RoomCore, client: Client, sim: Sim, id: number, pick: number) {
  replying.add(sim);
  try {
    const mail = (await room.ctx.store.listMail(sim.characterId)).find((x) => x.id === id);
    if (!isLive(room.ctx, sim, client.sessionId)) return;
    const resident = mail ? letterResident(mail.fromCharacterId) : null;
    const def = resident ? residentById(resident) : undefined;
    if (!mail || !resident || !def) return;
    if (!canReply(sim.eco.residents?.[resident]?.replied, mail.id))
      return notice(room, client, '이 편지에는 벌써 답장했어요.', 'info');
    addResidentPoints(room, sim, resident, REPLY_POINTS);
    const bonds = sim.eco.residents!;
    bonds[resident] = { ...bonds[resident]!, replied: mail.id, replyPick: pick };
    await queueEconomySave(room, sim, []);
    if (!isLive(room.ctx, sim, client.sessionId)) return;
    notice(room, client, `${def.name}에게 답장을 보냈어요. 다음 편지에 답이 올 거예요.`, 'town');
    await sendMail(room, sim);
  } catch (err) {
    console.error('[residents] 답장 실패', err);
  } finally {
    replying.delete(sim);
  }
}

/** 내 새 놀이(닭장·외양간·온실…)를 알아보고 한 번 하는 말 (residentNews.ts, 다른 이야기 뒤에 하루 하나) */
function tellNews(room: RoomCore, sim: Sim, residentId: string, day: number): string | null {
  const bonds = (sim.eco.residents ??= {});
  const bond = bonds[residentId];
  const news = newsOnce(residentId, bond, newsOwner(sim), day);
  if (!news || !bond) return null;
  bonds[residentId] = { ...bond, news: [...(bond.news ?? []), news.id], newsDay: day };
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendResidents(room, sim);
  return news.line;
}

/** 등대 복구 뒤 한 번 하는 말 (talkResident가 다른 이야기 뒤에 부름). 말할 것이 있으면 그 말, 없으면 null */
function tellLighthouse(room: RoomCore, sim: Sim, residentId: string): string | null {
  const bonds = (sim.eco.residents ??= {});
  const bond = bonds[residentId];
  const line = lighthouseOnceLine(residentId, bond, room.ctx.board.isUnlocked(LIGHTHOUSE_UNLOCK));
  if (!line || !bond) return null;
  bonds[residentId] = { ...bond, lightSaid: true };
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendResidents(room, sim);
  return line;
}
