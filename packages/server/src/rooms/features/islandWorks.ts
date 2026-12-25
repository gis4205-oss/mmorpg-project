// MapRoom 기능: 섬 설비 (shared/src/islandWorks.ts) — 건조대에 널고 거두기, 벌통에서 꿀 거두기.
// 둘 다 도구 쓰기(MESSAGE.useTool)로 바라보고 사용. 가방과 꾸미기(label·planted)를 한 저장으로
import { type Client } from 'colyseus';
import {
  BARN,
  COOP,
  DRYING_RACK,
  DRY_SET,
  GREENHOUSE,
  HONEY_DAYS,
  HONEY_JARS,
  HONEY_XP,
  addItem,
  bedsNear,
  countItem,
  dryRecipeOf,
  encodeRack,
  honeyDays,
  honeyOf,
  itemById,
  josa,
  rackDaysLeft,
  rackLoad,
  rackSets,
  removeItem,
  type DecorRecord,
  type Skill,
} from '@mmo/shared';
import { type Sim } from '../roomTypes.ts';
import { noteFound, noteDid } from './collection.ts';
import { barnPickup, useBarn } from './barn.ts';
import { coopPickup, useCoop } from './coop.ts';
import { useGreenhouse } from './greenhouse.ts';
import { decorChanged, withRoomDecor } from './decor.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

const nameOf = (id: string) => itemById(id)?.name ?? id;

/**
 * 다 된 것을 가방에 (다 들어갈 때만). 들어갔으면 true.
 * 설비를 비우는 일(settle)이 경험치·도감보다 먼저 — 그쪽이 먼저 저장해도 거둔 것과 빈 설비가 한 저장에 들어가게
 */
function takeOut(
  room: RoomCore,
  client: Client,
  sim: Sim,
  itemId: string,
  quantity: number,
  skill: Skill,
  xp: number,
  settle: () => void,
): boolean {
  const r = addItem(sim.eco.inventory, itemId, quantity);
  if (!r.ok) {
    notice(room, client, '가방에 자리가 모자라요. 비우고 오면 그대로 거둘 수 있어요.', 'error');
    return false;
  }
  sim.eco.inventory = r.inventory;
  settle();
  noteDid(room, sim, [[itemId, quantity]]);
  sim.eco.decor = withRoomDecor(room, sim.eco.decor);
  sim.decorDirty = true;
  gainXp(room, sim, skill, xp, false);
  noteFound(room, sim, [itemId], false);
  sendUpdate(room, sim, { slots: r.changed });
  return true;
}

/** 건조대·벌통·닭장·온실·외양간을 바라보고 사용 (주인만) */
export function useIslandWork(
  room: RoomCore,
  client: Client,
  sim: Sim,
  d: DecorRecord,
  slot: number,
  guest: boolean,
) {
  if (d.kind === COOP) return useCoop(room, client, sim, slot, guest);
  if (d.kind === GREENHOUSE) return useGreenhouse(room, client, sim, slot, guest);
  if (d.kind === BARN) return useBarn(room, client, sim, slot, guest);
  if (guest) return notice(room, client, '섬 주인만 쓸 수 있어요.', 'error');
  if (d.kind === DRYING_RACK) return useRack(room, client, sim, d, slot);
  return useHive(room, client, sim, d);
}

function useRack(room: RoomCore, client: Client, sim: Sim, d: DecorRecord, slot: number) {
  const today = room.state.day;
  const load = rackLoad(d.label);
  if (load) {
    const name = nameOf(load.recipe.id);
    const left = rackDaysLeft(load, d.planted, today);
    if (left > 0)
      return notice(
        room,
        client,
        `${nameOf(load.recipe.input)}${josa(nameOf(load.recipe.input), '이')} 마르는 중이에요. ${left}일 뒤 아침에 ${name} ${load.n}개가 돼요.`,
        'info',
      );
    const clear = () => {
      delete d.label;
      delete d.planted;
    };
    const xp = load.recipe.xp * load.n;
    if (!takeOut(room, client, sim, load.recipe.id, load.n, 'cooking', xp, clear)) return;
    decorChanged(room, sim);
    return notice(room, client, `잘 말랐어요! ${name} ${load.n}개를 거뒀어요.`, 'harvest');
  }
  const held = sim.eco.inventory[slot]?.itemId;
  const recipe = dryRecipeOf(held);
  if (!held || !recipe)
    return notice(
      room,
      client,
      `시금치·들꽃·해초·숲버섯·고구마·겨울무·문어를 ${DRY_SET}개씩 널어 말릴 수 있어요. 들고 바라보며 사용하세요.`,
      'info',
    );
  const n = rackSets(countItem(sim.eco.inventory, recipe.input));
  if (n < 1)
    return notice(
      room,
      client,
      `${nameOf(recipe.input)}${josa(nameOf(recipe.input), '이')} ${DRY_SET}개는 있어야 널 수 있어요.`,
      'info',
    );
  const paid = removeItem(sim.eco.inventory, recipe.input, n * DRY_SET);
  sim.eco.inventory = paid.inventory;
  d.label = encodeRack({ recipe, n });
  d.planted = today;
  sendUpdate(room, sim, { slots: paid.changed });
  decorChanged(room, sim);
  return notice(
    room,
    client,
    `${nameOf(recipe.input)} ${n * DRY_SET}개를 널었어요. ${recipe.days}일 뒤 아침에 ${nameOf(recipe.id)} ${n}개가 돼요.`,
    'info',
  );
}

function useHive(room: RoomCore, client: Client, sim: Sim, d: DecorRecord) {
  const today = room.state.day;
  const days = honeyDays(d.planted, today);
  if (days < HONEY_DAYS)
    return notice(
      room,
      client,
      room.worldClock.time().season === 'winter'
        ? '벌들이 옹기종기 모여 겨울을 나는 중이에요. 봄이 오면 다시 꿀을 모아요.'
        : `벌들이 부지런히 꿀을 모으고 있어요. ${HONEY_DAYS - days}일 더 기다리면 돼요.`,
      'info',
    );
  const honey = honeyOf(bedsNear(d, room.decor.values()));
  const restart = () => {
    d.planted = today;
  };
  if (!takeOut(room, client, sim, honey, HONEY_JARS, 'foraging', HONEY_XP, restart)) return;
  decorChanged(room, sim);
  return notice(room, client, `${nameOf(honey)} ${HONEY_JARS}병을 거뒀어요!`, 'harvest');
}

/** 낫으로 거둘 때: 다 된 것이 있으면 먼저 거두라는 까닭, 널어 둔 것은 돌려줄 물건으로 */
export function workPickup(
  room: RoomCore,
  sim: Sim,
  d: DecorRecord,
): { problem: string } | { back: { itemId: string; quantity: number } | null } {
  const today = room.state.day;
  if (d.kind === COOP) return coopPickup(room, sim);
  if (d.kind === BARN) return barnPickup(room, sim);
  // 온실에 심은 것은 그대로 들고 다님
  if (d.kind === GREENHOUSE) return { back: null };
  if (d.kind !== DRYING_RACK)
    return honeyDays(d.planted, today) >= HONEY_DAYS
      ? { problem: '꿀이 가득 찼어요. 꿀을 먼저 거둔 뒤에 옮겨 주세요.' }
      : { back: null };
  const load = rackLoad(d.label);
  if (!load) return { back: null };
  if (rackDaysLeft(load, d.planted, today) <= 0)
    return { problem: '다 마른 것이 널려 있어요. 먼저 거둔 뒤에 옮겨 주세요.' };
  return { back: { itemId: load.recipe.input, quantity: load.n * DRY_SET } };
}
