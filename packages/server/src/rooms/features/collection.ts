// MapRoom 기능: 도감 (shared/src/collection.ts) ────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  MESSAGE,
  itemById,
  toggleLetterKeep,
  type LetterKeepMessage,
  type CollectionMessage,
  COLLECTIBLES,
  recordShiny,
  starItemId,
  claimMilestones,
  discover,
  discoverFurniture,
  emptyCollection,
  foundCount,
  FURNITURE_CATALOG,
  bookStylesDue,
  emptyHouseStyle,
  houseStyleById,
  type HousePart,
  josa,
  playerTitle,
  allPaintsTried,
  PAINT_BOOK_STYLE,
  LETTER_BOOK_STYLE,
  TOWN_STYLE,
  TOWN2_STYLE,
  town2Done,
  town3Done,
  LEAF_STYLE,
  LEAF_STYLE_AT,
  MUSEUM_STYLE,
  MUSEUM_STYLE_AT,
  museumCount,
  TOWN3_STYLE,
  townDone,
  LETTER_STICKERS,
  allStickers,
  coverProblem,
  unlockSticker,
  type LetterCoverChoice,
  styleRewardLabel,
} from '@mmo/shared';
import type {
  ContributionSave,
  EconomyExtra,
  EconomySave,
  FarmSave,
  GoldLogEntry,
} from '../../store.ts';
import { type Sim } from '../roomTypes.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import { houseStyleOf } from './houseStyle.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 도감 (shared/src/collection.ts) ──────────────────
export function sendCollection(room: RoomCore, sim: Sim, added?: string[], coverSeq?: number) {
  const c = (sim.eco.collection ??= emptyCollection());
  sim.client.send(MESSAGE.collection, {
    found: { ...c.found },
    rewarded: c.rewarded,
    ...(added?.length ? { added } : {}),
    ...(c.sizes ? { sizes: { ...c.sizes } } : {}),
    ...(c.stars ? { stars: { ...c.stars } } : {}),
    ...(c.furniture ? { furniture: { ...c.furniture } } : {}),
    ...(c.teas ? { teas: [...c.teas] } : {}),
    ...(c.teaRewarded ? { teaRewarded: true } : {}),
    ...(c.blooms ? { blooms: { ...c.blooms } } : {}),
    ...(c.paints ? { paints: { ...c.paints } } : {}),
    ...(c.letters ? { letters: c.letters.map((n) => ({ ...n })) } : {}),
    ...(c.stickers ? { stickers: [...c.stickers] } : {}),
    ...(c.cover ? { cover: { c: c.cover.c, s: [...c.cover.s] } } : {}),
    ...(c.town ? { town: { ...c.town, ...(c.town.met ? { met: [...c.town.met] } : {}) } } : {}),
    ...(c.town2
      ? { town2: { ...c.town2, ...(c.town2.met ? { met: [...c.town2.met] } : {}) } }
      : {}),
    ...(c.town3 ? { town3: { ...c.town3 } } : {}),
    ...(c.fest ? { fest: structuredClone(c.fest) } : {}),
    ...(c.leaf ? { leaf: { ...c.leaf } } : {}),
    ...(c.picnic ? { picnic: { ...c.picnic, seasons: [...c.picnic.seasons] } } : {}),
    ...(c.museum ? { museum: { ...c.museum } } : {}),
    ...(c.kings ? { kings: { ...c.kings } } : {}),
    ...(c.shiny ? { shiny: { ...c.shiny } } : {}),
    ...(c.caveDepth ? { caveDepth: c.caveDepth } : {}),
    ...(coverSeq !== undefined ? { coverSeq } : {}),
  } satisfies CollectionMessage);
}

/** 편지 모음첩 ★ 켜고 끄기 (residentLetters.ts toggleLetterKeep) — 도감 JSON이라 다음 경제 저장에 실림 */
export function handleLetterKeep(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const d = (msg as Partial<LetterKeepMessage> | null)?.d;
  if (!Number.isInteger(d)) return;
  const col = (sim.eco.collection ??= emptyCollection());
  const r = toggleLetterKeep(col.letters, d as number);
  if ('problem' in r) {
    sendCollection(room, sim);
    return notice(room, client, r.problem, 'error');
  }
  col.letters = r.list;
  sim.ecoDirty = true;
  // 그 주민 편지에 처음 ★를 달면 모음첩 스티커 (★를 풀어도 남음) — 모두 모으면 한정 벽지
  const from = r.kept ? col.letters.find((n) => n.d === d)?.r : undefined;
  const stickers = from ? unlockSticker(col.stickers, from) : null;
  if (from && stickers) {
    col.stickers = stickers;
    const name = LETTER_STICKERS[from]!.name;
    notice(
      room,
      client,
      `모음첩에 붙일 '${name}'${josa(name, '을')} 얻었어요 (${stickers.length}/${Object.keys(LETTER_STICKERS).length}).`,
      'town',
    );
    grantBookStyles(room, sim);
  }
  sendCollection(room, sim);
}

/** 편지 모음첩 표지·스티커 고르기 (residentLetters.ts coverProblem) — 다음 경제 저장에 실림 */
export function handleLetterCover(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const col = (sim.eco.collection ??= emptyCollection());
  const q = (msg as { q?: unknown } | null)?.q;
  const seq = Number.isInteger(q) ? (q as number) : undefined;
  const problem = coverProblem(col.letters, col.stickers, msg);
  if (problem) {
    sendCollection(room, sim, undefined, seq);
    return notice(room, client, problem, 'error');
  }
  const m = msg as LetterCoverChoice;
  col.cover = { c: m.c, s: [...m.s] };
  sim.ecoDirty = true;
  sendCollection(room, sim, undefined, seq);
}

/** 지난번보다 가방에서 개수가 늘어난 아이템 (기록을 지금 개수로 바꿈) */
export function takeGains(room: RoomCore, sim: Sim): string[] {
  const now = new Map<string, number>();
  for (const s of sim.eco.inventory)
    if (s) now.set(s.itemId, (now.get(s.itemId) ?? 0) + s.quantity);
  const gained = [...now].filter(([id, n]) => n > (sim.counts.get(id) ?? 0)).map(([id]) => id);
  sim.counts = now;
  return gained;
}

/** 가방과 내 상자에 있는 아이템 id */
export function ownedItemIds(room: RoomCore, sim: Sim): string[] {
  const ids: string[] = [];
  for (const s of sim.eco.inventory) if (s) ids.push(s.itemId);
  for (const d of sim.eco.decor)
    if (d.kind === 'chest') for (const s of d.items ?? []) if (s) ids.push(s.itemId);
  return ids;
}

/** 이름 아래 칭호를 지금 숙련도·가구 도감·심부름 이야기로 다시 정함 (바뀌면 알림) */
export function refreshTitle(room: RoomCore, sim: Sim, announce = true) {
  const title = playerTitle(
    sim.eco.skills,
    sim.eco.collection?.furniture,
    sim.eco.residents,
    sim.eco.collection?.paints,
    sim.eco.collection?.letters,
    sim.eco.collection?.town,
    sim.eco.collection?.stars,
    sim.eco.collection?.town2,
    sim.eco.collection?.town3,
    sim.eco.collection?.fest,
    sim.eco.collection?.leaf,
    sim.eco.collection?.picnic,
    sim.eco.pet,
    sim.eco.collection?.museum,
    sim.eco.collection?.kings,
  );
  const p = room.state.players.get(sim.client.sessionId);
  if (!p || p.title === title) return;
  p.title = title;
  if (title && announce)
    notice(room, sim.client, `새 칭호: "${title}"! 이름 아래에 보여요.`, 'town');
}

/**
 * 가구 도감 보상 (furnitureSets.ts FURNITURE_BOOK_STYLES): 모은 수가 닿은 한정 꾸밈을 집 고치기 산 목록에 넣음.
 * 골드가 아님 (부캐로 가구를 넘겨 받아도 팔거나 넘길 것이 없음). 집 고치기와 같은 경제 저장에 실림
 */
const PART_NAME: Record<HousePart, string> = {
  wall: '벽지',
  floor: '바닥',
  roof: '지붕',
  siding: '벽 색',
  mailbox: '우체통',
  nameplate: '문패',
};

export function grantBookStyles(room: RoomCore, sim: Sim): string[] {
  // 화면이 알림을 받을 준비가 된 뒤에 (접속할 때는 hello에서 다시 부름)
  if (!sim.helloed) return [];
  const owned = sim.eco.house?.owned ?? [];
  const due = bookStylesDue(sim.eco.collection?.furniture, owned);
  // 칠해 본 색을 모두 모으면 칠 견본 벽지 (furniturePaint.ts)
  if (allPaintsTried(sim.eco.collection?.paints) && !owned.includes(PAINT_BOOK_STYLE))
    due.push(PAINT_BOOK_STYLE);
  // 모음첩 스티커를 모두 모으면 편지지 벽지 (residentLetters.ts)
  if (allStickers(sim.eco.collection?.stickers) && !owned.includes(LETTER_BOOK_STYLE))
    due.push(LETTER_BOOK_STYLE);
  // 마을 이야기를 마치면 첫 등불 벽지 (townStory.ts)
  if (townDone(sim.eco.collection?.town) && !owned.includes(TOWN_STYLE)) due.push(TOWN_STYLE);
  // 2부를 마치면 등불나무 벽지 (townStory2.ts)
  if (town2Done(sim.eco.collection?.town2) && !owned.includes(TOWN2_STYLE)) due.push(TOWN2_STYLE);
  if (town3Done(sim.eco.collection?.town3) && !owned.includes(TOWN3_STYLE)) due.push(TOWN3_STYLE);
  if ((sim.eco.collection?.leaf?.n ?? 0) >= LEAF_STYLE_AT && !owned.includes(LEAF_STYLE))
    due.push(LEAF_STYLE);
  // 마을 전시실에 12종을 맡기면 진열장 벽지 (museum.ts)
  if (museumCount(sim.eco.collection?.museum) >= MUSEUM_STYLE_AT && !owned.includes(MUSEUM_STYLE))
    due.push(MUSEUM_STYLE);
  if (!due.length) return due;
  const h = (sim.eco.house ??= emptyHouseStyle());
  h.owned = [...h.owned, ...due];
  sim.ecoDirty = true;
  for (const id of due) {
    const def = houseStyleById(id);
    const name = def?.name ?? id;
    notice(
      room,
      sim.client,
      `${def ? styleRewardLabel(def) : '가구 도감'}! 한정 ${PART_NAME[def?.part ?? 'wall']} '${name}'${josa(name, '을')} 받았어요. 목공방 "집 고치기"에서 바꿔요.`,
      'town',
    );
  }
  sim.client.send(MESSAGE.houseStyle, houseStyleOf(room, sim));
  return due;
}

/**
 * 가구 도감 (furnitureSets.ts): 처음 가진 가구를 기록 (모은 수 보상은 한정 벽지·바닥·칭호뿐). 도감 아이템은 건드리지 않음 —
 * 접속할 때 가진·놓은 가구를 채우는 데도 씀 (선물 받은 도감 아이템이 여기서 기록되지 않게)
 */
export function noteFurniture(
  room: RoomCore,
  sim: Sim,
  itemIds: Iterable<string>,
  quiet = false,
): string[] {
  const c = (sim.eco.collection ??= emptyCollection());
  const book = (c.furniture ??= {});
  const added = discoverFurniture(book, itemIds, Date.now());
  // 보상은 기록이 없어도 확인 (기능이 생기기 전에 이미 모은 수)
  if (!added.length) {
    grantBookStyles(room, sim);
    return added;
  }
  sim.ecoDirty = true;
  if (!quiet)
    for (const id of added)
      notice(
        room,
        sim.client,
        `가구 도감에 새로 기록: ${itemById(id)?.name ?? id} (${Object.keys(book).length}/${FURNITURE_CATALOG.length})`,
        'harvest',
      );
  grantBookStyles(room, sim);
  refreshTitle(room, sim, !quiet);
  return added;
}

/** 밭에서 반짝 작물을 처음 거둠: 도감 작물 칸에 별 (보상 없음, 밭 주인 keeper의 기록) */
export function noteShiny(room: RoomCore, sim: Sim, keeper: Sim, cropId: string) {
  const c = (keeper.eco.collection ??= emptyCollection());
  if (!recordShiny(c, cropId, Date.now())) return;
  keeper.ecoDirty = true;
  const name = itemById(starItemId(cropId))?.name ?? cropId;
  const text = `${name}${josa(name, '을')} 처음 거뒀어요! 도감 작물 칸에 별이 붙었어요.`;
  // 친구가 거뒀으면 소식으로 (주인 화면이 자기 요청의 답으로 세지 않게)
  if (keeper === sim) notice(room, keeper.client, text, 'harvest');
  else room.ctx.social.notice(keeper.characterId, text);
  sendCollection(room, keeper);
}

/** 놓아 둔 꾸미기 종류 (가구 도감 채우기 — 도감 아이템은 아님) */
export function placedKinds(room: RoomCore, sim: Sim): string[] {
  return sim.eco.decor.map((d) => d.kind);
}

/**
 * 처음 얻은 도감 아이템을 기록하고, 모은 수가 닿은 보상(골드)을 줌.
 * quiet: 접속할 때 이미 가진 것을 채울 때 (새로 기록 알림 없이)
 */
export function noteFound(room: RoomCore, sim: Sim, itemIds: Iterable<string>, quiet = false) {
  const c = (sim.eco.collection ??= emptyCollection());
  const ids = [...itemIds];
  const added = discover(c, ids, Date.now());
  const furniture = noteFurniture(room, sim, ids, quiet);
  const rewards = claimMilestones(c);
  if (added.length === 0 && rewards.length === 0) {
    if (furniture.length && !quiet) sendCollection(room, sim, furniture);
    return;
  }
  const total = COLLECTIBLES.length;
  if (!quiet && added.length > 3)
    notice(
      room,
      sim.client,
      `도감에 새로 기록: ${added.length}종 (${foundCount(c)}/${total})`,
      'harvest',
    );
  else if (!quiet)
    for (const id of added)
      notice(
        room,
        sim.client,
        `도감에 새로 기록: ${itemById(id)?.name ?? id} (${foundCount(c)}/${total})`,
        'harvest',
      );
  if (!quiet || rewards.length) sendCollection(room, sim, quiet ? [] : [...added, ...furniture]);
  if (rewards.length === 0) {
    sim.ecoDirty = true;
    return;
  }
  const logs: GoldLogEntry[] = rewards.map((m) => {
    sim.eco.gold += m.gold;
    notice(
      room,
      sim.client,
      m.count >= total
        ? `도감을 모두 채웠어요! 보상 ${m.gold.toLocaleString('ko-KR')}G`
        : `도감 ${m.count}종 달성! 보상 ${m.gold.toLocaleString('ko-KR')}G`,
      'town',
    );
    return {
      reason: 'collection',
      delta: m.gold,
      balance: sim.eco.gold,
      detail: `도감 ${m.count}종`,
    };
  });
  void queueEconomySave(room, sim, logs);
  sendUpdate(room, sim, { gold: true });
}

/** 줄 서 있거나 끝난 밭 저장 하나 */
interface FarmTry {
  farm: FarmSave;
  pending: boolean;
  ok: boolean;
}
const farmTries = new WeakMap<RoomCore, FarmTry>();

/**
 * 이 저장에 실을 밭. 밭이 그대로라 실을 것이 없어도, 앞에 줄 선 밭 저장이 실패하면 그 밭을 이 저장에 같이 실음
 * (이 가방 스냅샷은 그 밭에서 거둔 뒤의 것 — 가방만 저장되고 서버가 꺼지면 같은 작물을 다시 거둘 수 있음)
 */
function claimFarm(room: RoomCore, sim: Sim) {
  const own = takeFarm(room, sim);
  const mine: FarmTry | undefined = own && { farm: own, pending: true, ok: false };
  const last = farmTries.get(room);
  const ahead = !own && sim.accountId === room.owner && last?.pending ? last : undefined;
  if (mine) farmTries.set(room, mine);
  return {
    /** 저장이 실제로 시작될 때 */
    farm: () => own ?? (ahead && !ahead.ok ? ahead.farm : undefined),
    done(ok: boolean) {
      if (mine) Object.assign(mine, { pending: false, ok });
      if (ahead && ok) ahead.ok = true;
      if (own && !ok) room.farmDirty = true;
    },
  };
}

/**
 * 밭을 실은 함께 저장(심기·거두기 돕기·거래)이 실패해, 아직 저장되지 않은 가방이 그 밭과 짝인 사람들.
 * 다음에 그 밭을 실을 때 이 사람들 가방도 한 트랜잭션에 (심은 밭만 저장되고 친구의 씨앗이 남지 않게)
 */
const farmDebts = new WeakMap<RoomCore, Set<Sim>>();
/** 줄 서 있거나 저장 중인 경제 저장 수 */
const savesInFlight = new WeakMap<Sim, number>();

const saveStarted = (sims: Sim[]) => {
  for (const s of sims) savesInFlight.set(s, (savesInFlight.get(s) ?? 0) + 1);
};
const saveEnded = (room: RoomCore, sims: Sim[], ok: boolean) => {
  for (const s of sims) {
    savesInFlight.set(s, (savesInFlight.get(s) ?? 1) - 1);
    if (ok) farmDebts.get(room)?.delete(s);
  }
};

/**
 * 밭을 실은 저장을 시작하기 바로 전에, 그 밭과 짝인 사람들의 지금 가방도 가져감 (saving: 이미 이 저장에 있는 사람들).
 * 그 사람의 저장이 따로 줄 서 있거나 우편이 확정되기 전이면 이번에는 저장하지 않고 다음 주기에 다시
 */
function takeDebtors(room: RoomCore, saving: Sim[]) {
  const debts = farmDebts.get(room);
  const here = new Set(room.sims.values());
  const taken: { sim: Sim; save: EconomySave }[] = [];
  const sims = [...(debts ?? [])].filter((s) => {
    if (saving.includes(s)) return false;
    // 떠난 사람의 가방은 떠날 때의 저장(LeftoverSaves)이 맡음
    if (s.dead || !here.has(s)) debts!.delete(s);
    return debts!.has(s);
  });
  if (sims.some((s) => s.mailPending || (savesInFlight.get(s) ?? 0) > 0))
    throw new Error('밭과 같이 저장할 친구의 저장이 끝나지 않아 다음에 다시');
  for (const sim of sims) taken.push({ sim, save: takeLeftovers(room, sim) });
  return {
    saves: taken.map((t) => t.save),
    /** 저장이 끝날 때까지 그 사람들의 다음 저장도 기다리게 */
    follow(run: Promise<unknown>) {
      saveStarted(sims);
      for (const { sim, save } of taken)
        sim.saveChain = run.then(
          () => saveEnded(room, [sim], true),
          () => {
            saveEnded(room, [sim], false);
            sim.ecoDirty = true;
            if (save.withDecor) sim.decorDirty = true;
            sim.pendingContributions = [...(save.contributions ?? []), ...sim.pendingContributions];
            returnLogs(room, sim, save.logs);
          },
        );
    },
  };
}

/** 지금 상태를 찍어서 저장 큐에 넣음. 같은 플레이어의 저장은 들어온 순서대로 실행 */
export function queueEconomySave(
  room: RoomCore,
  sim: Sim,
  newLogs: GoldLogEntry[],
  /** 기력·아침 기록도 같은 트랜잭션으로 (음식 먹기) */
  extra: Pick<EconomyExtra, 'vitals'> = {},
): Promise<void> {
  // 밀려난 접속: 새 접속이 이미 경제를 읽었으니 저장하지 않음 (늦게 끝난 요청이 복제를 만들지 않게)
  if (sim.dead) {
    console.warn(`[save] 밀려난 접속의 저장을 건너뜀 ${sim.characterId}`);
    return sim.saveChain;
  }
  // 두 사람을 곧 한 트랜잭션에 저장할 참 (함께 농사 saveHelped): 도중의 확장권 지급 등은 따로 저장하지 않고 거기에 실음
  if (room.jointSave) {
    sim.ecoDirty = true;
    sim.pendingLogs.push(...newLogs);
    return sim.saveChain;
  }
  const snapshot = structuredClone(sim.eco);
  // 꾸미기도 실을지는 저장 차례가 왔을 때 다시 봄: 앞선 꾸미기 저장이 실패해 decorDirty가 돌아왔으면 이 저장
  // (그 뒤의 가방·꾸미기 스냅샷)에 같이 — 가방만 저장되고 꾸미기가 빠지지 않게 (꽃병·어항에 쓴 것이 사라지는 것)
  let withDecor = sim.decorDirty;
  const logs = takeLogs(room, sim, newLogs);
  const field = claimFarm(room, sim);
  // 기여는 저장이 실제로 시작될 때 가져감: 앞선 축제·의뢰 저장이 실패해 돌려놓은 기여도 이 저장(가방에서 이미 빠진 스냅샷)에 같이
  let contributions: ContributionSave[] = [];
  // 기력·아침 기록은 늘 가방과 같은 때의 값으로 같이 (앞선 먹기 저장이 실패해도 뒤 저장에 먹은 음식만 빠지고
  // 기력은 옛 값으로 남지 않게)
  const vitals = extra.vitals ?? vitalsOf(room, sim);
  sim.ecoDirty = false;
  sim.decorDirty = false;
  saveStarted([sim]);
  sim.saveChain = sim.saveChain
    .then(() => {
      const farm = field.farm();
      const debtors = farm && takeDebtors(room, [sim]);
      contributions = sim.pendingContributions.splice(0);
      if (!withDecor && sim.decorDirty) {
        withDecor = true;
        sim.decorDirty = false;
      }
      const more = {
        farm,
        contributions: contributions.length ? contributions : undefined,
        ...(vitals ? { vitals } : {}),
      };
      if (!debtors?.saves.length)
        return room.ctx.store.saveEconomy(sim.characterId, snapshot, logs, withDecor, more);
      const run = room.ctx.store.saveEconomies([
        { characterId: sim.characterId, economy: snapshot, logs, withDecor, ...more },
        ...debtors.saves,
      ]);
      debtors.follow(run);
      return run;
    })
    .then(() => {
      field.done(true);
      saveEnded(room, [sim], true);
    })
    .catch((err: unknown) => {
      field.done(false);
      saveEnded(room, [sim], false);
      sim.ecoDirty = true;
      if (withDecor) sim.decorDirty = true;
      sim.pendingContributions = [...contributions, ...sim.pendingContributions];
      returnLogs(room, sim, logs);
      console.error(`[save] economy ${sim.characterId} 저장 실패`, err);
    });
  return sim.saveChain;
}

/** 지금 기력·아침 기록 (가방과 같은 저장에) */
function vitalsOf(room: RoomCore, sim: Sim): EconomyExtra['vitals'] {
  const player = room.state.players.get(sim.client.sessionId);
  return player
    ? {
        energy: player.energy,
        energyDay: sim.energyDay,
        breakfastDay: sim.breakfastDay,
        fireDay: sim.fireDay,
        fireWarmth: sim.fireWarmth,
        teaDay: sim.teaDay,
      }
    : undefined;
}

/** 이 농장의 주인이고 칸이 바뀌었으면 칸 전부를 주인의 경제 저장에 같이 (실패하면 farmDirty로 되돌림) */
export function takeFarm(room: RoomCore, sim: Sim): FarmSave | undefined {
  if (!ownsDirtyFarm(room, sim)) return undefined;
  room.farmDirty = false;
  return { ownerId: room.owner!, tiles: structuredClone([...room.farm.values()]) };
}

export function ownsDirtyFarm(room: RoomCore, sim: Sim) {
  return !!room.owner && room.farmDirty && sim.accountId === room.owner;
}

/** 아직 저장하지 못한 것이 남았는지 (가방·꾸미기·밭·기여·골드 기록) */
export const hasLeftovers = (room: RoomCore, sim: Sim) =>
  sim.ecoDirty ||
  sim.decorDirty ||
  sim.pendingContributions.length > 0 ||
  sim.pendingLogs.length > 0 ||
  ownsDirtyFarm(room, sim);

/** 남은 것을 모두 한 저장으로 가져감 (떠날 때 끝내 저장하지 못하면 LeftoverSaves에 맡김) */
export function takeLeftovers(room: RoomCore, sim: Sim): EconomySave {
  const farm = takeFarm(room, sim);
  const vitals = vitalsOf(room, sim);
  const save: EconomySave = {
    characterId: sim.characterId,
    economy: structuredClone(sim.eco),
    logs: takeLogs(room, sim, []),
    withDecor: sim.decorDirty,
    contributions: sim.pendingContributions.splice(0),
    ...(farm ? { farm } : {}),
    ...(vitals ? { vitals } : {}),
  };
  sim.ecoDirty = false;
  sim.decorDirty = false;
  return save;
}

/** 못 실은 골드 기록 + 새 기록을 이번 저장에 (실패하면 returnLogs로 되돌림) */
export function takeLogs(room: RoomCore, sim: Sim, logs: GoldLogEntry[]): GoldLogEntry[] {
  const all = [...sim.pendingLogs, ...logs];
  sim.pendingLogs = [];
  return all;
}

/** 저장 실패: 그 저장에 실었던 기록을 다음 저장 앞에 */
export function returnLogs(room: RoomCore, sim: Sim, logs: GoldLogEntry[]) {
  if (logs.length) sim.pendingLogs = [...logs, ...sim.pendingLogs];
}

/**
 * 이 사람의 다음 요청들을 p가 끝난 뒤로 미룸 (MapRoom.onLive가 sim.hold를 봄). p가 실패해도 풀림.
 * 미룬 요청은 받은 순서대로 처리
 */
export function holdFor(sim: Sim, run: Promise<unknown> | (() => unknown)) {
  const prev = sim.hold ?? Promise.resolve();
  const next: Promise<void> =
    typeof run === 'function'
      ? prev.then(async () => {
          // 미룬 요청이 끝날 때까지(비동기 처리 포함) 다음 요청은 기다림 — 받기 둘이 다시 겹치지 않게
          try {
            await run();
          } catch (err) {
            console.error('[hold] 미룬 요청 처리 실패', err);
          }
        })
      : prev.then(
          () => run.then(noop, noop),
          () => run.then(noop, noop),
        );
  sim.hold = next;
  void next.then(() => {
    if (sim.hold === next) sim.hold = null;
  });
}
const noop = () => {};

/** 거래·선물 저장을 다시 해 보는 횟수·간격: 실패한 뒤 각자 따로 저장되면, 그 사이 서버가 꺼질 때 한쪽만 남음 */
export const JOINT_RETRY = { tries: 3, ms: 1000 };

/** 두 사람 저장을 한 트랜잭션으로, 잠깐 실패하면 같은 내용을 같이 다시 (그 사이 다른 저장은 이 뒤에 줄 섬) */
async function saveJointly(room: RoomCore, saves: EconomySave[]) {
  for (let i = 1; ; i++) {
    try {
      await room.ctx.store.saveEconomies(saves);
      return;
    } catch (err) {
      if (i >= JOINT_RETRY.tries) throw err;
      console.warn(`[save] 거래·선물 저장 실패, 다시 (${i}/${JOINT_RETRY.tries})`, err);
      await new Promise((r) => setTimeout(r, JOINT_RETRY.ms));
    }
  }
}

/** 두 사람(거래·선물)을 한 트랜잭션으로. 두 사람의 이전 저장이 끝난 뒤에 실행 */
export function queueEconomies(room: RoomCore, entries: [Sim, GoldLogEntry[]][]): Promise<void> {
  if (entries.some(([sim]) => sim.dead)) {
    console.warn('[save] 밀려난 접속이 낀 거래·선물 저장을 건너뜀');
    return Promise.all(entries.map(([sim]) => sim.saveChain)).then(() => {});
  }
  const fields: ReturnType<typeof claimFarm>[] = [];
  const saves: EconomySave[] = entries.map(([sim, newLogs]) => {
    const logs = takeLogs(room, sim, newLogs);
    const withDecor = sim.decorDirty;
    // 농장 주인이면 바뀐 밭도 같이 (수확한 작물을 바로 선물: 밭에서 없어진 것과 받은 사람 가방이 함께)
    fields.push(claimFarm(room, sim));
    const vitals = vitalsOf(room, sim);
    sim.ecoDirty = false;
    sim.decorDirty = false;
    return {
      characterId: sim.characterId,
      economy: structuredClone(sim.eco),
      logs,
      withDecor,
      ...(vitals ? { vitals } : {}),
    };
  });
  const sims = entries.map(([sim]) => sim);
  saveStarted(sims);
  const chain = Promise.all(sims.map((sim) => sim.saveChain))
    .then(() => {
      fields.forEach((f, i) => {
        const farm = f.farm();
        if (farm) saves[i]!.farm = farm;
      });
      const debtors = saves.some((s) => s.farm) ? takeDebtors(room, sims) : undefined;
      const run = saveJointly(room, [...saves, ...(debtors?.saves ?? [])]);
      debtors?.follow(run);
      return run;
    })
    .then(() => {
      fields.forEach((f) => f.done(true));
      saveEnded(room, sims, true);
    })
    .catch((err: unknown) => {
      fields.forEach((f) => f.done(false));
      saveEnded(room, sims, false);
      if (saves.some((s) => s.farm)) {
        const debts = farmDebts.get(room) ?? new Set<Sim>();
        for (const s of sims) if (s.accountId !== room.owner) debts.add(s);
        farmDebts.set(room, debts);
      }
      entries.forEach(([sim], i) => {
        sim.ecoDirty = true;
        if (saves[i]!.withDecor) sim.decorDirty = true;
        returnLogs(room, sim, saves[i]!.logs);
      });
      console.error('[save] 거래·선물 저장 실패', err);
    });
  for (const [sim] of entries) sim.saveChain = chain;
  return chain;
}
