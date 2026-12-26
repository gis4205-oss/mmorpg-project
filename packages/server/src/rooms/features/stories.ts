// MapRoom 기능: 이야기 (docs/STORY.md) — 주민 이야기(shared residentTales.ts)·마을 이야기 「첫 등불의 씨앗」(shared townStory.ts).
// 둘 다 talkResident가 심부름 다음, 고르기 대화 다음에 부름. 진행은 경제 저장(주민 사이 JSON·도감 JSON)에 실림
import {
  FEST_ERRAND_FIRST_POINTS,
  FEST_ERRAND_POINTS,
  allFestErrandsDone,
  festErrandDone,
  festErrandStep,
  isFestDay,
  type SeasonFest,
  MESSAGE,
  RESIDENT_TALES,
  RESIDENT_TALES2,
  tale2Step,
  TALE_POINTS,
  TOWN_BOX_MAP,
  TOWN_CHAPTERS,
  TOWN_KEY_ITEM,
  townDone,
  town2Done,
  type TownChapter,
  TOWN_LETTER,
  TOWN_LETTER_FROM,
  TOWN_POINTS,
  TOWN_RESIDENTS,
  TOWN_STORY_NAME,
  addItem,
  baseItemId,
  countAny,
  countItem,
  emptyCollection,
  josa,
  itemById,
  requestDay,
  removeAny,
  removeItem,
  residentById,
  taleNeedsText,
  taleStep,
  townBoxDue,
  townLetterDue,
  townStep,
  palKeeps,
  pendingChat,
  TOWN2_CHAPTERS,
  TOWN2_GIFT,
  TOWN2_MOSS,
  TOWN2_MOSS_COUNT,
  TOWN2_POINTS,
  TOWN2_STORY_NAME,
  TOWN2_USES,
  isBouquet,
  town2Step,
  town3Step,
  town3Use,
  town3Done,
  TOWN3_CHAPTERS,
  TOWN3_GIFT,
  TOWN3_POINTS,
  TOWN3_STORY_NAME,
  town4Step,
  town4Use,
  TOWN4_CHAPTERS,
  TOWN4_GIFT,
  TOWN4_POINTS,
  TOWN4_STORY_NAME,
  town4Done,
  town5Step,
  town5Use,
  town5Wants,
  TOWN5_CHAPTERS,
  TOWN5_GIFT,
  TOWN5_POINTS,
  TOWN5_STORY_NAME,
  isPartyDish,
  removeAt,
  type Collection,
  SECRET_TALE_CHAPTERS,
  SECRET_TALE_GIFT,
  SECRET_TALE_NAME,
  SECRET_TALE_POINTS,
  secretTaleStep,
  type MailboxMessage,
  type TaleNeed,
  type TaleProgress,
  type TaleStep,
  type SkyEvent,
  type TownFacts,
  type Weather,
} from '@mmo/shared';
import { isLive, type Sim } from '../roomTypes.ts';
import { TOWN3_MARK_KEY, TOWN_LETTER_KEY } from '../../lanternTree.ts';
import type { RoomCore } from '../MapRoom.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import { grantBookStyles, queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { addResidentPoints, sendResidents } from './residents.ts';

const itemName = (id: string) => itemById(id)?.name ?? id;

function noticeGift(room: RoomCore, sim: Sim, who: string, item: string) {
  const name = itemName(item);
  notice(room, sim.client, `${who}에게서 ${name}${josa(name, '을')} 받았어요!`, 'harvest');
}

const hasNeeds = (sim: Sim, needs: readonly TaleNeed[]) =>
  needs.every((n) => countAny(sim.eco.inventory, n.itemId) >= n.quantity);

/**
 * 주민 이야기(첫 장 residentTales.ts·둘째 장 residentTales2.ts): 조각·부탁·건네기. 말할 것이 있으면 그 말(주민 이름 뺀), 없으면 null.
 * 첫 장이 이 주민과 할 일이 없으면 둘째 장. 건네기는 부탁한 것을 가방에서 모두 뺀 뒤에만 (모자라면 아무것도 안 뺌)
 */
export function tellTale(room: RoomCore, sim: Sim, residentId: string, day: number): string | null {
  const bond = sim.eco.residents?.[residentId];
  const have = (needs: readonly TaleNeed[]) => hasNeeds(sim, needs);
  const first = taleStep(residentId, bond, day, have);
  if (first) return tellTaleStep(room, sim, residentId, day, 'tale', first);
  const second = tale2Step(residentId, bond, day, townFacts(room, sim), have);
  if (!second) return null;
  if (second.kind === 'hint') return second.line;
  return tellTaleStep(room, sim, residentId, day, 'tale2', second);
}

function tellTaleStep(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  day: number,
  key: 'tale' | 'tale2',
  step: Exclude<TaleStep, null>,
): string | null {
  const bonds = (sim.eco.residents ??= {});
  const bond = bonds[residentId];
  const tale = (key === 'tale' ? RESIDENT_TALES : RESIDENT_TALES2)[residentId];
  const def = residentById(residentId);
  if (!tale || !def || !bond) return null;
  const pieces = tale.pieces.length;
  const label = key === 'tale' ? '이야기' : '둘째 이야기';
  if (step.kind === 'piece') {
    bonds[residentId] = { ...bond, [key]: { n: step.index + 1, day } };
  } else if (step.kind === 'ask') {
    bonds[residentId] = { ...bond, [key]: { n: pieces, f: 1, day } };
    notice(
      room,
      sim.client,
      `${def.name}의 부탁: ${taleNeedsText(tale.needs, itemName)} — 가지고 다시 말을 걸면 건네요.`,
      'town',
    );
  } else if (step.kind === 'gift') {
    // 꾸밈이 생기기 전에 마친 사람·가방이 차서 못 받은 사람에게 늦게 (가방이 차면 다음에 다시)
    const r = addItem(sim.eco.inventory, tale.gift, 1);
    if (!r.ok) {
      notice(
        room,
        sim.client,
        `${def.name}${josa(def.name, '이')} 줄 것이 있대요. 가방에 한 칸을 비우고 다시 말을 걸어요.`,
        'error',
      );
      return null;
    }
    sim.eco.inventory = r.inventory;
    bonds[residentId] = { ...bond, [key]: { ...bond[key]!, g: 1 } };
    noticeGift(room, sim, def.name, tale.gift);
    sendUpdate(room, sim, { slots: r.changed });
  } else {
    let inv = sim.eco.inventory;
    const changed: number[] = [];
    for (const n of tale.needs) {
      const r = removeAny(inv, n.itemId, n.quantity);
      if (!r.ok) return null;
      inv = r.inventory;
      changed.push(...r.changed);
    }
    // 고마움의 꾸밈도 같은 가방에 (자리가 없으면 아무것도 건네지 않음)
    const g = addItem(inv, tale.gift, 1);
    if (!g.ok) {
      notice(room, sim.client, '가방이 가득 찼어요. 한 칸을 비우고 다시 건네요.', 'error');
      return null;
    }
    inv = g.inventory;
    changed.push(...g.changed);
    sim.eco.inventory = inv;
    bonds[residentId] = { ...bond, [key]: { n: pieces, f: 2, g: 1, day } };
    // 부탁은 하트 5(친밀도 가득)에서 나와 그 주민은 더 오르지 않을 수 있음 → 실제로 오른 만큼만 알림
    const gain = (id: string, n: number) => {
      const before = bonds[id]?.points ?? 0;
      addResidentPoints(room, sim, id, n);
      return (bonds[id]?.points ?? 0) - before;
    };
    const mine = gain(residentId, TALE_POINTS);
    const also = tale.also ? residentById(tale.also.id) : undefined;
    const alsoGain = tale.also ? gain(tale.also.id, tale.also.points) : 0;
    const parts = [
      mine > 0 ? `친밀도 +${mine}` : '',
      also && alsoGain > 0 ? `${also.name} +${alsoGain}` : '',
    ].filter(Boolean);
    notice(
      room,
      sim.client,
      `${def.name}의 ${label} 「${tale.title}」를 마쳤어요!${parts.length ? ` ${parts.join(' · ')}` : ''}`,
      'harvest',
    );
    noticeGift(room, sim, def.name, tale.gift);
    sendUpdate(room, sim, { slots: [...new Set(changed)] });
    refreshTitle(room, sim);
  }
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendResidents(room, sim);
  return step.line;
}

/** 장을 여는 사실 (하트·본 별자리·구리 주괴·게임 시각) */
function townFacts(room: RoomCore, sim: Sim): TownFacts {
  return {
    bonds: sim.eco.residents,
    stars: Object.keys(sim.eco.collection?.stars ?? {}),
    copper: countItem(sim.eco.inventory, TOWN_KEY_ITEM) > 0,
    hour: room.worldClock.time().hour,
    weather: room.state.weather as Weather,
    found: Object.keys(sim.eco.collection?.found ?? {}),
    count: (id) => countAny(sim.eco.inventory, id),
    bouquet: sim.eco.inventory.some((s) => isBouquet(s?.itemId)),
    season: room.worldClock.time().season,
    sky: room.state.sky as SkyEvent,
    kite: sim.eco.collection?.kite?.best,
    place: room.mapId,
    dish: sim.eco.inventory.some((s) => !!s && s.quantity > 0 && isPartyDish(s.itemId)),
  };
}

/** 마을 이야기: 이 주민에게 말을 걸 때 나아가면 그 말, 아니면 null (held = 들고 있는 칸, 5부 집들이 요리) */
export function tellTownStory(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  day: number,
  held = -1,
): string | null {
  const col = (sim.eco.collection ??= emptyCollection());
  const facts = townFacts(room, sim);
  const step = townStep(col.town, residentId, day, facts);
  // 1부가 이 주민과 할 일이 없으면 2부 (1부를 마친 다음 날부터)
  if (!step) return tellTown2(room, sim, residentId, day, facts, held);
  if (step.kind === 'hint') return step.line;
  const c = TOWN_CHAPTERS[step.ch]!;
  if (step.kind === 'met') {
    const met = [...(col.town?.met ?? []), residentId];
    col.town = step.last
      ? { ch: step.ch + 1, day }
      : { ch: step.ch, day: col.town?.day ?? day, met };
    if (step.last) chapterDone(room, sim, step.ch);
    else
      notice(room, sim.client, `다섯 집 표시: ${met.length}/${c.each!.length} — ${c.todo}`, 'info');
  } else {
    // 7장 녹슨 자물쇠: 구리 주괴 하나를 씀 (없으면 열리지 않음 — townFacts가 이미 봄)
    if (step.ch === 6) {
      const r = removeItem(sim.eco.inventory, TOWN_KEY_ITEM, 1);
      if (!r.ok) return null;
      sim.eco.inventory = r.inventory;
      sendUpdate(room, sim, { slots: r.changed });
    }
    col.town = { ch: step.ch + 1, day };
    chapterDone(room, sim, step.ch);
  }
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendCollection(room, sim);
  return step.line;
}

/** 장을 마침: 알림, 끝 장이면 다섯 주민 친밀도·칭호·벽지·편지 */
function chapterDone(room: RoomCore, sim: Sim, ch: number) {
  const c = TOWN_CHAPTERS[ch]!;
  notice(
    room,
    sim.client,
    `마을 이야기 「${TOWN_STORY_NAME}」 ${ch + 1}장 「${c.title}」 — ${c.notice}`,
    'town',
  );
  if (ch < TOWN_CHAPTERS.length - 1) return;
  for (const id of TOWN_RESIDENTS) addResidentPoints(room, sim, id, TOWN_POINTS);
  notice(
    room,
    sim.client,
    `「${TOWN_STORY_NAME}」를 마쳤어요! 다섯 주민 친밀도 +${TOWN_POINTS}`,
    'harvest',
  );
  refreshTitle(room, sim);
  grantBookStyles(room, sim);
  // 옛 편지는 talkResident가 대화 처리를 모두 마친 뒤 sendTownLetter로 (접속할 때도 다시 봄)
}

/**
 * 이 주민에게 지금 이 물건을 내는 이야기 장이 있는지 (주민 대화의 생일·꽃다발 선물보다 먼저 —
 * 들고 온 이끼꽃·꽃다발·부탁 물건이 선물로 먼저 쓰여 장이 안 넘어가지 않게)
 */
export function storyWants(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  itemId: string,
  day: number,
): boolean {
  itemId = baseItemId(itemId);
  // talkResident의 이야기 차례 그대로: 고르기 대화 → 1부(귀띔 포함) → 2부 → 주민 이야기
  if (pendingChat(residentId, sim.eco.residents?.[residentId])) return false;
  // 축제 부탁을 건넬 수 있으면 그것이 먼저 (talkResident 차례)
  const fest = festErrandNow(room, sim, residentId);
  if (fest?.step.kind === 'deliver') return fest.step.errand.wants.some((w) => w.itemId === itemId);
  const col = sim.eco.collection;
  const facts = townFacts(room, sim);
  const one = townStep(col?.town, residentId, day, facts);
  if (one) return one.kind === 'done' && one.ch === 6 && itemId === TOWN_KEY_ITEM;
  const step = town2Step(col?.town, col?.town2, residentId, day, facts);
  if (step) {
    if (step.kind !== 'done') return false;
    const use = TOWN2_USES[step.ch];
    return (use === 'moss' && itemId === TOWN2_MOSS) || (use === 'bouquet' && isBouquet(itemId));
  }
  const step3 = town3Step(col?.town2, col?.town3, residentId, day, facts);
  if (step3) {
    if (step3.kind !== 'done') return false;
    // 그 계절이라 물건 없이 넘어가는 장: 든 물건(꽃다발 등)을 선물로 쓰지 않고 이야기부터 (물건은 그대로)
    const use = town3Use(step3.ch, facts);
    return use ? use.itemId === itemId : true;
  }
  const step4 = town4Step(col?.town3, col?.town4, residentId, day, facts);
  if (step4) {
    if (step4.kind === 'hint') return false;
    const use = step4.kind === 'done' ? town4Use(step4.ch) : null;
    return use ? use.itemId === itemId : true;
  }
  const step5 = town5Step(col?.town4, col?.town5, residentId, day, facts);
  if (step5) {
    if (step5.kind === 'hint') return false;
    return step5.kind === 'done' && town5Use(step5.ch) ? town5Wants(step5.ch, itemId) : true;
  }
  // 주민 이야기: 첫 장이 할 일이 있으면 그것, 아니면 둘째 장 (tellTale과 같은 차례)
  const bond = sim.eco.residents?.[residentId];
  const have = (needs: readonly TaleNeed[]) => hasNeeds(sim, needs);
  const tale = taleStep(residentId, bond, day, have);
  if (tale)
    return (
      tale.kind === 'deliver' &&
      !!RESIDENT_TALES[residentId]?.needs.some((n) => n.itemId === itemId)
    );
  const tale2 = tale2Step(residentId, bond, day, facts, have);
  return (
    tale2?.kind === 'deliver' &&
    !!RESIDENT_TALES2[residentId]?.needs.some((n) => n.itemId === itemId)
  );
}

/**
 * 평소 선물로 쓰지 않을 물건 (residentGift — storyWants 는 말 걸기 차례용: 건넬 수 있을 때만, 물건 없는 장이면 무엇이든 true라 여기엔 안 맞음)
 * - 지금 건넬 수 있는 주민 이야기 물건, 오늘 이 주민의 축제 부탁 물건 (모자라도)
 * - 이 주민의 이야기(첫째·둘째 장) 부탁을 들은 뒤(f = 1) 아직 마치지 않았고 그 부탁에 드는 물건
 * - 지금 이 주민 차례인 마을 이야기 장(1부 열쇠·2부 이끼꽃·3부 그 장 물건·4부 조개·5부 구리와 마지막 남은 요리)에 드는 물건
 */
export function storyKeeps(room: RoomCore, sim: Sim, residentId: string, itemId: string): boolean {
  itemId = baseItemId(itemId);
  const bond = sim.eco.residents?.[residentId];
  const asked = (p: TaleProgress | undefined, needs: readonly TaleNeed[] | undefined) =>
    p?.f === 1 && !!needs?.some((n) => n.itemId === itemId);
  if (
    asked(bond?.tale, RESIDENT_TALES[residentId]?.needs) ||
    asked(bond?.tale2, RESIDENT_TALES2[residentId]?.needs)
  )
    return true;
  // 주민 이야기를 지금 건넬 수 있으면 (부탁을 듣기 전에 물건을 다 모았을 때도)
  const day = requestDay(Date.now());
  const facts = townFacts(room, sim);
  const have = (needs: readonly TaleNeed[]) => hasNeeds(sim, needs);
  // 단짝 이웃의 준비에 드는 물건 (residentPal.ts)
  if (palKeeps(residentId, bond, itemId)) return true;
  const deliver = (s: { kind: string } | null, needs: readonly TaleNeed[] | undefined) =>
    s?.kind === 'deliver' && !!needs?.some((n) => n.itemId === itemId);
  if (
    deliver(taleStep(residentId, bond, day, have), RESIDENT_TALES[residentId]?.needs) ||
    deliver(tale2Step(residentId, bond, day, facts, have), RESIDENT_TALES2[residentId]?.needs)
  )
    return true;
  // 오늘 이 주민의 축제 부탁 (모자라도 — 가진 개수와 귀띔 시각은 보지 않음)
  const t = room.worldClock.time();
  const open = openSeasonFest(room, t.absoluteDay);
  const fest =
    open &&
    festErrandStep(open.fest, residentId, t.absoluteDay, 0, sim.eco.collection?.fest, () => 1e9);
  if (fest?.kind === 'deliver' && fest.errand.wants.some((w) => w.itemId === itemId)) return true;
  // 마을 이야기: 지금 장이 이 주민 차례면 그 장 물건 (귀띔이 나오지 않는 날·하루 한 장을 기다리는 날도 — 장 번호로 봄)
  const col = sim.eco.collection;
  const turn = (chapters: readonly TownChapter[], ch: number) => {
    const c = chapters[ch];
    return !!c && (c.who === residentId || !!c.each?.includes(residentId));
  };
  if (!townDone(col?.town)) {
    const ch = col?.town?.ch ?? 0;
    return turn(TOWN_CHAPTERS, ch) && ch === 6 && itemId === TOWN_KEY_ITEM;
  }
  if (!town2Done(col?.town2)) {
    const ch = col?.town2?.ch ?? 0;
    return turn(TOWN2_CHAPTERS, ch) && TOWN2_USES[ch] === 'moss' && itemId === TOWN2_MOSS;
  }
  if (!town3Done(col?.town3)) {
    const ch = col?.town3?.ch ?? 0;
    return turn(TOWN3_CHAPTERS, ch) && town3Use(ch, facts)?.itemId === itemId;
  }
  if (!town4Done(col?.town4)) {
    const ch = col?.town4?.ch ?? 0;
    return turn(TOWN4_CHAPTERS, ch) && town4Use(ch)?.itemId === itemId;
  }
  const ch = col?.town5?.ch ?? 0;
  if (!turn(TOWN5_CHAPTERS, ch) || !town5Wants(ch, itemId)) return false;
  // 집들이 요리는 아무거나라, 하나만 남았을 때만 아껴 둠 (요리 선물을 며칠씩 막지 않게)
  return (
    town5Use(ch) !== 'dish' ||
    sim.eco.inventory.reduce((n, s) => n + (s && isPartyDish(s.itemId) ? s.quantity : 0), 0) <= 1
  );
}
/** 오늘 열린 계절 축제와 마을 합계 (없으면 null) — 축제 날 대사·부탁 (festStories.ts) */
export function openSeasonFest(
  room: RoomCore,
  day = room.worldClock.today(),
): { fest: SeasonFest; total: number } | null {
  const boards = [room.ctx.blossom, room.ctx.seaside, room.ctx.harvest, room.ctx.starlight];
  for (const b of boards)
    if (b && isFestDay(b.fest, day)) return { fest: b.fest, total: b.message().total };
  return null;
}

function festErrandNow(room: RoomCore, sim: Sim, residentId: string) {
  // 게임 시각은 한 번만 읽음 (판정과 기록 사이에 06시가 지나도 같은 날로)
  const t = room.worldClock.time();
  const open = openSeasonFest(room, t.absoluteDay);
  if (!open) return null;
  const step = festErrandStep(
    open.fest,
    residentId,
    t.absoluteDay,
    t.hour,
    sim.eco.collection?.fest,
    (id) => countAny(sim.eco.inventory, id),
  );
  return step ? { step, fest: open.fest, day: t.absoluteDay } : null;
}

/** 축제 부탁: 물건이 모자라면 부탁·귀띔 (그날의 말 대신), 아니면 null */
export function askFestErrand(room: RoomCore, sim: Sim, residentId: string): string | null {
  const now = festErrandNow(room, sim, residentId);
  return now?.step.kind === 'ask' ? now.step.line : null;
}

/** 축제 부탁: 가방에 다 있으면 건넴 — 물건 빼기·(그해 처음이면 작은 것)·친밀도·도감 기록을 한 저장으로 */
export function deliverFestErrand(room: RoomCore, sim: Sim, residentId: string): string | null {
  const now = festErrandNow(room, sim, residentId);
  if (now?.step.kind !== 'deliver') return null;
  const { step, fest, day } = now;
  const e = step.errand;
  let inv = sim.eco.inventory;
  const changed: number[] = [];
  for (const w of e.wants) {
    const r = removeAny(inv, w.itemId, w.quantity);
    if (!r.ok) return null;
    inv = r.inventory;
    changed.push(...r.changed);
  }
  if (step.first) {
    const g = addItem(inv, e.gift.itemId, e.gift.quantity);
    if (!g.ok) {
      notice(room, sim.client, '가방이 가득 찼어요. 한 칸을 비우고 다시 말을 걸어요.', 'error');
      return null;
    }
    inv = g.inventory;
    changed.push(...g.changed);
  }
  sim.eco.inventory = inv;
  sendUpdate(room, sim, { slots: [...new Set(changed)] });
  const col = (sim.eco.collection ??= emptyCollection());
  const had = allFestErrandsDone(col.fest);
  col.fest = festErrandDone(col.fest, fest, day);
  const points = step.first ? FEST_ERRAND_FIRST_POINTS : FEST_ERRAND_POINTS;
  addResidentPoints(room, sim, residentId, points);
  const giftName = itemById(e.gift.itemId)?.name ?? e.gift.itemId;
  notice(
    room,
    sim.client,
    `${fest.name} 부탁을 들어줬어요! 친밀도 +${points}` +
      (step.first
        ? ` · 답례로 ${giftName}${e.gift.quantity > 1 ? ` ${e.gift.quantity}개` : ''}`
        : ''),
    'harvest',
  );
  if (!had && allFestErrandsDone(col.fest)) refreshTitle(room, sim);
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendCollection(room, sim);
  return step.line;
}

/** 마을 이야기 2부 「등불나무 아래에서」: 이 주민에게 말을 걸 때 나아가면 그 말, 아니면 null */
function tellTown2(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  day: number,
  facts: TownFacts,
  held: number,
): string | null {
  const col = (sim.eco.collection ??= emptyCollection());
  const step = town2Step(col.town, col.town2, residentId, day, facts);
  // 2부가 이 주민과 할 일이 없으면 3부 (2부를 마친 다음 날부터)
  if (!step) return tellTown3(room, sim, residentId, day, facts, held);
  if (step.kind === 'hint') return step.line;
  const c = TOWN2_CHAPTERS[step.ch]!;
  if (step.kind === 'met') {
    const met = [...(col.town2?.met ?? []), residentId];
    col.town2 = step.last
      ? { ch: step.ch + 1, day }
      : { ch: step.ch, day: col.town2?.day ?? col.town?.day ?? day, met };
    if (step.last) chapter2Done(room, sim, step.ch);
    else
      notice(
        room,
        sim.client,
        `다섯 집의 손길: ${met.length}/${c.each!.length} — ${c.todo}`,
        'info',
      );
  } else {
    // 가방에서 쓰는 장 (이끼꽃 둘·꽃다발 하나)과 끝 장의 묘목 — 모두 된 뒤에만 장을 넘김
    let inv = sim.eco.inventory;
    const changed: number[] = [];
    const use = TOWN2_USES[step.ch];
    if (use === 'moss') {
      const r = removeItem(inv, TOWN2_MOSS, TOWN2_MOSS_COUNT);
      if (!r.ok) return null;
      inv = r.inventory;
      changed.push(...r.changed);
    } else if (use === 'bouquet') {
      const id = inv.find((s) => isBouquet(s?.itemId))?.itemId;
      const r = id ? removeItem(inv, id, 1) : null;
      if (!r?.ok) return null;
      inv = r.inventory;
      changed.push(...r.changed);
    }
    if (step.ch === TOWN2_CHAPTERS.length - 1) {
      const g = addItem(inv, TOWN2_GIFT, 1);
      if (!g.ok) {
        notice(room, sim.client, '가방이 가득 찼어요. 한 칸을 비우고 다시 말을 걸어요.', 'error');
        return null;
      }
      inv = g.inventory;
      changed.push(...g.changed);
    }
    if (changed.length) {
      sim.eco.inventory = inv;
      sendUpdate(room, sim, { slots: [...new Set(changed)] });
    }
    col.town2 = { ch: step.ch + 1, day };
    chapter2Done(room, sim, step.ch);
  }
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendCollection(room, sim);
  return step.line;
}

/** 2부 장을 마침: 알림, 끝 장이면 다섯 주민 친밀도·칭호·벽지·묘목 알림 */
function chapter2Done(room: RoomCore, sim: Sim, ch: number) {
  const c = TOWN2_CHAPTERS[ch]!;
  notice(
    room,
    sim.client,
    `마을 이야기 2부 「${TOWN2_STORY_NAME}」 ${ch + 1}장 「${c.title}」 — ${c.notice}`,
    'town',
  );
  if (ch < TOWN2_CHAPTERS.length - 1) return;
  for (const id of TOWN_RESIDENTS) addResidentPoints(room, sim, id, TOWN2_POINTS);
  notice(
    room,
    sim.client,
    `「${TOWN2_STORY_NAME}」를 마쳤어요! 다섯 주민 친밀도 +${TOWN2_POINTS}`,
    'harvest',
  );
  noticeGift(room, sim, '다섯 집', TOWN2_GIFT);
  refreshTitle(room, sim);
  grantBookStyles(room, sim);
}

/** 마을 이야기 3부 「계절을 다는 나무」: 이 주민에게 말을 걸 때 나아가면 그 말, 아니면 null */
function tellTown3(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  day: number,
  facts: TownFacts,
  held: number,
): string | null {
  const col = (sim.eco.collection ??= emptyCollection());
  const step = town3Step(col.town2, col.town3, residentId, day, facts);
  // 3부가 이 주민과 할 일이 없으면 4부 (3부를 마친 다음 날부터)
  if (!step) return tellLaterTown(room, sim, residentId, day, facts, held);
  if (step.kind === 'hint') return step.line;
  if (step.kind !== 'done') return null;
  // 가방에서 쓰는 것(갈대 넷·계절 물건·철 주괴)과 끝 장의 계절 등불 — 판정과 같은 facts로, 모두 된 뒤에만 장을 넘김
  let inv = sim.eco.inventory;
  const changed: number[] = [];
  const use = town3Use(step.ch, facts);
  if (use) {
    const r = removeAny(inv, use.itemId, use.n);
    if (!r.ok) return null;
    inv = r.inventory;
    changed.push(...r.changed);
  }
  if (step.ch === TOWN3_CHAPTERS.length - 1) {
    const g = addItem(inv, TOWN3_GIFT, 1);
    if (!g.ok) {
      notice(room, sim.client, '가방이 가득 찼어요. 한 칸을 비우고 다시 말을 걸어요.', 'error');
      return null;
    }
    inv = g.inventory;
    changed.push(...g.changed);
  }
  if (changed.length) {
    sim.eco.inventory = inv;
    sendUpdate(room, sim, { slots: [...new Set(changed)] });
  }
  col.town3 = { ch: step.ch + 1, day };
  const c = TOWN3_CHAPTERS[step.ch]!;
  notice(
    room,
    sim.client,
    `마을 이야기 3부 「${TOWN3_STORY_NAME}」 ${step.ch + 1}장 「${c.title}」 — ${c.notice}`,
    'town',
  );
  if (step.ch === TOWN3_CHAPTERS.length - 1) {
    for (const id of TOWN_RESIDENTS) addResidentPoints(room, sim, id, TOWN3_POINTS);
    notice(
      room,
      sim.client,
      `「${TOWN3_STORY_NAME}」를 마쳤어요! 다섯 주민 친밀도 +${TOWN3_POINTS}`,
      'harvest',
    );
    noticeGift(room, sim, '다섯 집', TOWN3_GIFT);
    refreshTitle(room, sim);
    grantBookStyles(room, sim);
    // 광장 나무 계절 등불은 talkResident가 대화 처리를 모두 마친 뒤 sendTown3Mark로
  }
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendCollection(room, sim);
  return step.line;
}

/** 가방에 있는 요리(귀속 음식 빼고) 가운데 이야기에 낼 칸: 들고 있는 요리, 없으면 가장 싼 것 (없으면 -1) */
function storyDishSlot(sim: Sim, held: number): number {
  const inv = sim.eco.inventory;
  const dish = (i: number) => !!inv[i] && inv[i]!.quantity > 0 && isPartyDish(inv[i]!.itemId);
  if (dish(held)) return held;
  const price = (i: number) => itemById(inv[i]!.itemId)?.sellPrice ?? 0;
  let best = -1;
  for (let i = 0; i < inv.length; i++)
    if (dish(i) && (best < 0 || price(i) < price(best))) best = i;
  return best;
}

/** 4부부터는 장을 넘기는 처리가 같음: 이름·장 목록·선물과 그 장에서 쓰는 것만 다름 */
const LATER_PARTS = [
  {
    key: 'town4',
    no: 4,
    name: TOWN4_STORY_NAME,
    chapters: TOWN4_CHAPTERS,
    gift: TOWN4_GIFT,
    points: TOWN4_POINTS,
    step: (c: Collection, id: string, day: number, f: TownFacts) =>
      town4Step(c.town3, c.town4, id, day, f),
    take: (sim: Sim, ch: number) => {
      const use = town4Use(ch);
      return use ? removeAny(sim.eco.inventory, use.itemId, use.n) : null;
    },
  },
  {
    key: 'town5',
    no: 5,
    name: TOWN5_STORY_NAME,
    chapters: TOWN5_CHAPTERS,
    gift: TOWN5_GIFT,
    points: TOWN5_POINTS,
    step: (c: Collection, id: string, day: number, f: TownFacts) =>
      town5Step(c.town4, c.town5, id, day, f),
    take: (sim: Sim, ch: number, held: number) => {
      const use = town5Use(ch);
      if (!use) return null;
      if (use !== 'dish') return removeAny(sim.eco.inventory, use.itemId, 1);
      const slot = storyDishSlot(sim, held);
      if (slot < 0) return { ok: false, inventory: sim.eco.inventory, changed: [] };
      const r = removeAt(sim.eco.inventory, slot, 1);
      return { ok: r.ok, inventory: r.inventory, changed: [slot] };
    },
  },
] as const;

/** 마을 이야기 4·5부: 이 주민에게 말을 걸 때 나아가면 그 말, 아니면 null (앞 부가 할 일이 없으면 다음 부) */
function tellLaterTown(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  day: number,
  facts: TownFacts,
  held: number,
): string | null {
  const col = (sim.eco.collection ??= emptyCollection());
  for (const part of LATER_PARTS) {
    const step = part.step(col, residentId, day, facts);
    if (!step) continue;
    if (step.kind === 'hint') return step.line;
    const c = part.chapters[step.ch]!;
    const end = step.ch === part.chapters.length - 1;
    const now = col[part.key];
    if (step.kind === 'met' && !step.last) {
      const met = [...(now?.met ?? []), residentId];
      col[part.key] = { ch: step.ch, day: now?.day ?? day, met };
      notice(room, sim.client, `${c.title}: ${met.length}/${c.each!.length} — ${c.todo}`, 'info');
    } else {
      // 그 장에 쓰는 물건과 끝 장의 꾸밈 — 모두 된 뒤에만 장을 넘김
      let inv = sim.eco.inventory;
      const changed: number[] = [];
      let used = '';
      const r = part.take(sim, step.ch, held);
      if (r) {
        if (!r.ok) return null;
        used = inv[r.changed[0]!]?.itemId ?? '';
        inv = r.inventory;
        changed.push(...r.changed);
      }
      if (end) {
        const g = addItem(inv, part.gift, 1);
        if (!g.ok) {
          notice(room, sim.client, '가방이 가득 찼어요. 한 칸을 비우고 다시 말을 걸어요.', 'error');
          return null;
        }
        inv = g.inventory;
        changed.push(...g.changed);
      }
      if (changed.length) {
        sim.eco.inventory = inv;
        sendUpdate(room, sim, { slots: [...new Set(changed)] });
      }
      // 어느 요리를 냈는지 (들고 있지 않았으면 고른 것을 모르니까)
      if (part.key === 'town5' && town5Use(step.ch) === 'dish') {
        const name = itemName(used);
        notice(room, sim.client, `집들이에 ${name}${josa(name, '을')} 냈어요.`, 'info');
      }
      col[part.key] = { ch: step.ch + 1, day };
      notice(
        room,
        sim.client,
        `마을 이야기 ${part.no}부 「${part.name}」 ${step.ch + 1}장 「${c.title}」 — ${c.notice}`,
        'town',
      );
      if (end) {
        for (const id of TOWN_RESIDENTS) addResidentPoints(room, sim, id, part.points);
        notice(
          room,
          sim.client,
          `「${part.name}」${josa(part.name, '을')} 마쳤어요! 다섯 주민 친밀도 +${part.points}`,
          'harvest',
        );
        noticeGift(room, sim, '다섯 집', part.gift);
        refreshTitle(room, sim);
      }
    }
    sim.ecoDirty = true;
    void queueEconomySave(room, sim, []);
    sendCollection(room, sim);
    return step.line;
  }
  return null;
}

/** 숨은 길 뒷이야기 「쉬어 가는 자리」 (shared secretTale.ts): 이 주민에게 말을 걸 때 나아가면 그 말, 아니면 null */
export function tellSecretTale(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  day: number,
): string | null {
  const col = (sim.eco.collection ??= emptyCollection());
  const step = secretTaleStep(col.secrets, col.secretTale, residentId, day, townFacts(room, sim));
  if (!step) return null;
  if (step.kind === 'hint') return step.line;
  const last = step.ch === SECRET_TALE_CHAPTERS.length - 1;
  if (last) {
    const g = addItem(sim.eco.inventory, SECRET_TALE_GIFT.itemId, SECRET_TALE_GIFT.quantity);
    if (!g.ok) {
      notice(room, sim.client, '가방이 가득 찼어요. 한 칸을 비우고 다시 말을 걸어요.', 'error');
      return null;
    }
    sim.eco.inventory = g.inventory;
    sendUpdate(room, sim, { slots: g.changed });
  }
  col.secretTale = { ch: step.ch + 1, day };
  const c = SECRET_TALE_CHAPTERS[step.ch]!;
  notice(
    room,
    sim.client,
    `숨은 길 뒷이야기 「${SECRET_TALE_NAME}」 ${step.ch + 1}장 「${c.title}」 — ${c.notice}`,
    'town',
  );
  if (last) {
    for (const id of TOWN_RESIDENTS) addResidentPoints(room, sim, id, SECRET_TALE_POINTS);
    notice(
      room,
      sim.client,
      `「${SECRET_TALE_NAME}」를 다 들었어요! 다섯 주민 친밀도 +${SECRET_TALE_POINTS} · ${itemName(SECRET_TALE_GIFT.itemId)} ${SECRET_TALE_GIFT.quantity}개`,
      'harvest',
    );
    refreshTitle(room, sim);
  }
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendCollection(room, sim);
  return step.line;
}

/** 6장: 바람골 동굴에 들어오면 (hello 때) 상자를 찾음 */
export function findTownBox(room: RoomCore, sim: Sim) {
  if (room.mapId !== TOWN_BOX_MAP) return;
  const col = (sim.eco.collection ??= emptyCollection());
  const day = requestDay(Date.now());
  if (!townBoxDue(col.town, day)) return;
  col.town = { ch: 6, day };
  chapterDone(room, sim, 5);
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendCollection(room, sim);
}

const lettering = new WeakSet<Sim>();

/**
 * 마친 진행이 저장될 때까지 (대화 처리가 저장 표시를 다시 켤 수 있어 몇 번 기다림).
 * 저장 표시가 꺼져도 쓰는 중일 수 있어 지금 차례는 늘 기다림. 저장됐고 아직 접속 중이면 true
 */
async function savedNow(room: RoomCore, sim: Sim, sessionId: string): Promise<boolean> {
  for (let i = 0; i < 5; i++) {
    while (sim.hold) await sim.hold;
    if (sim.ecoDirty) void queueEconomySave(room, sim, []);
    await sim.saveChain;
    if (!sim.ecoDirty) break;
  }
  return !sim.ecoDirty && isLive(room.ctx, sim, sessionId);
}

const marking = new WeakSet<Sim>();

/**
 * 3부를 마친 기록 (한 번): ServerState 키 `town3-story:<캐릭터>` — 광장 나무 계절 등불 수.
 * 마친 진행이 먼저 저장된 뒤에 (접속할 때도 다시 봄)
 */
export async function sendTown3Mark(room: RoomCore, sim: Sim, sessionId: string) {
  const p = sim.eco.collection?.town3;
  if (marking.has(sim) || !town3Done(p) || p?.sent) return;
  marking.add(sim);
  try {
    if (!(await savedNow(room, sim, sessionId))) return;
    const fresh = await room.ctx.store.claimServerState(TOWN3_MARK_KEY(sim.characterId), true);
    // 기록이 들어간 뒤 광장 나무 계절 등불 수를 다시 셈
    if (fresh) room.ctx.seasonLanterns.add();
    if (!isLive(room.ctx, sim, sessionId)) return;
    const town3 = sim.eco.collection?.town3;
    if (town3) sim.eco.collection!.town3 = { ...town3, sent: true };
    sim.ecoDirty = true;
    if (fresh) notice(room, sim.client, '광장 등불나무에 계절 등불이 하나 더 걸렸어요.', 'town');
  } catch (err) {
    console.error('[stories] 3부 기록 실패', err);
  } finally {
    marking.delete(sim);
  }
}

/**
 * 끝에 오는 다섯 집의 옛 편지 (한 번): ServerState 키 `town-story:<캐릭터>`를 처음 넣은 트랜잭션에서만 우편.
 * 마친 진행이 먼저 저장된 뒤에 (생일 감사 편지와 같음) — 접속할 때(hello)도 다시 봄
 */
export async function sendTownLetter(room: RoomCore, sim: Sim, sessionId: string) {
  if (lettering.has(sim) || !townLetterDue(sim.eco.collection?.town)) return;
  lettering.add(sim);
  const { store } = room.ctx;
  try {
    if (!(await savedNow(room, sim, sessionId))) return;
    const fresh = await store.claimServerState(TOWN_LETTER_KEY(sim.characterId), true, [
      {
        toCharacterId: sim.characterId,
        fromCharacterId: 'system',
        fromName: TOWN_LETTER_FROM,
        text: TOWN_LETTER,
        quantity: 0,
        gold: 0,
      },
    ]);
    // 광장 첫 등불 나무에 등불 하나 (모두의 마을 룸에)
    if (fresh) room.ctx.lanterns.add();
    if (!isLive(room.ctx, sim, sessionId)) return;
    const town = sim.eco.collection?.town;
    if (town) sim.eco.collection!.town = { ...town, sent: true };
    // 저장 표시만 (우편 처리 중이면 정기 저장이 미룸 — 그 사이의 가방을 지금 찍지 않게)
    sim.ecoDirty = true;
    if (fresh) {
      notice(room, sim.client, `${TOWN_LETTER_FROM}의 옛 편지가 왔어요 (우편함).`, 'town');
      const { unread } = await store.countMail(sim.characterId);
      if (isLive(room.ctx, sim, sessionId))
        sim.client.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
    }
  } catch (err) {
    console.error('[stories] 마을 이야기 편지 실패', err);
  } finally {
    lettering.delete(sim);
  }
}
