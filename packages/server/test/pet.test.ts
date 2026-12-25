// 반려동물 (shared pet.ts, rooms/features/pet.ts): 바구니에서 만나기, 하루 한 번 돌보기, 손님, 물고 오기, 집 안
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  PET_BASKET,
  PET_HOUSE_ITEM,
  PET_MEET_XP,
  PET_TITLE,
  PET_TRICKS,
  PET_TRICK_MS,
  PET_TRICK_TITLE,
  REAL_MS_PER_GAME_DAY,
  TILE_SIZE,
  addItem,
  countItem,
  emptySkills,
  islandInfo,
  tileBlocked,
  tileCenter,
  type NoticeMessage,
  type Pet,
  type PetMessage,
  type PetTrickShow,
} from '@mmo/shared';
import { economyFromJson, economyToJson } from '../src/snapshot.ts';
import { emptyEconomy, type Economy } from '../src/store.ts';
import type { createMapRoom, MapState } from '../src/rooms/MapRoom.ts';
import { tickPet } from '../src/rooms/features/pet.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;

const PORT = 2688;
const HERE = { map: 'farm', ...tileCenter(islandInfo(null).spawn) };

const PET: Pet = {
  kind: 'dog',
  coat: 'brown',
  name: '초코',
  hearts: 0,
  petDay: -1,
  fedDay: -1,
  giftDay: -1,
};

interface Session {
  room: Room;
  core: RoomCore;
  notices: string[];
  pets: PetMessage[];
  happy: string[];
  shows: PetTrickShow[];
  charId: string;
  accountId: string;
}

const wait = (ms = 260) => new Promise((r) => setTimeout(r, ms));

describe('반려동물', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let clock: WorldClock;
  let n = 0;
  let offset = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now(), () => Date.now() + offset);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(eco: Partial<Economy>, items: [string, number][] = []) {
    const u = await t.makeUser(`pet${++n}`, HERE);
    const base = emptyEconomy();
    let inventory = base.inventory;
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        ...base,
        inventoryReady: true,
        inventory,
        skills: { ...emptySkills(), farming: PET_MEET_XP },
        ...eco,
      },
      [],
    );
    return u;
  }

  async function join(
    u: Awaited<ReturnType<typeof user>>,
    owner = u.account.id,
    map = 'farm',
  ): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(map, { owner });
    const s: Session = {
      room,
      core: t.colyseus.getRoomById(room.roomId) as unknown as RoomCore,
      notices: [],
      pets: [],
      happy: [],
      shows: [],
      charId: u.character.id,
      accountId: u.account.id,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.pet, (m: PetMessage) => s.pets.push(m));
    room.onMessage(MESSAGE.petTrick, (m: PetTrickShow) => s.shows.push(m));
    room.onMessage(MESSAGE.petHappy, (m: { id: string }) => s.happy.push(m.id));
    room.send(MESSAGE.hello);
    await wait(100);
    return s;
  }

  const petOf = (s: Session) => {
    const [id, sp] = [...s.core.state.spawns.entries()].find(([, v]) => v.kind === 'pet') ?? [];
    return id && sp ? { id, item: sp.item, x: sp.x, y: sp.y, hp: sp.hp, maxHp: sp.maxHp } : null;
  };
  /** 주인을 반려동물 옆 칸으로 */
  const near = (s: Session) => {
    const p = s.core.state.players.get(s.room.sessionId)!;
    const at = petOf(s)!;
    const c = tileCenter({ tileX: at.x, tileY: at.y });
    p.x = c.x;
    p.y = c.y;
  };
  const eco = (s: Session) => s.core.sims.get(s.room.sessionId)!.eco;
  const hit = async (s: Session, slot = 0) => {
    near(s);
    s.room.send(MESSAGE.spawnHit, { id: petOf(s)!.id, slot });
    await wait();
  };
  const adopt = async (s: Session, over: object = {}) => {
    s.room.send(MESSAGE.petAdopt, {
      req: `a${Math.random()}`,
      kind: 'cat',
      coat: 'gray',
      name: '구름',
      ...over,
    });
    await wait();
  };

  it('숙련도가 쌓이기 전에는 바구니가 없음', async () => {
    const s = await join(await user({ skills: emptySkills() }));
    await wait(300);
    expect(petOf(s)).toBeNull();
    await adopt(s);
    expect(eco(s).pet).toBeNull();
    await s.room.leave();
  });

  it('바구니를 들여다보고 가족으로 맞음: 가까이에서, 한 마리만, 저장까지', async () => {
    const u = await user({});
    const s = await join(u);
    await vi.waitFor(() => expect(petOf(s)?.item).toBe(PET_BASKET));
    await vi.waitFor(() => expect(s.notices.join()).toContain('바구니가 놓여'));
    // 화덕 같은 높은 것 바로 뒤에 놓여 가려지지 않음
    for (const d of [1, 2])
      expect(tileBlocked(s.core.grid, petOf(s)!.x, petOf(s)!.y + d)).toBe(false);
    const stove = s.core.info.points.stove!;
    expect(
      Math.max(Math.abs(stove.tileX - petOf(s)!.x), Math.abs(stove.tileY - petOf(s)!.y)),
    ).toBeGreaterThan(1);
    // 집 문을 막지 않음
    const door = s.core.info.portals.find((p) => p.targetMap === 'house')!;
    expect(petOf(s)!.x).not.toBe(door.x / TILE_SIZE);
    await hit(s);
    expect(s.pets.at(-1)).toEqual({ pet: null, meet: true });
    // 멀리서는 안 됨
    const p = s.core.state.players.get(s.room.sessionId)!;
    p.x += 8 * TILE_SIZE;
    await adopt(s);
    expect(eco(s).pet).toBeNull();
    near(s);
    for (const bad of [{ kind: 'dragon' }, { coat: 'brown' }, { name: '시발' }, { name: '' }])
      await adopt(s, bad);
    expect(eco(s).pet).toBeNull();
    await adopt(s);
    expect(eco(s).pet).toMatchObject({ kind: 'cat', coat: 'gray', name: '구름', hearts: 0 });
    expect(petOf(s)?.item).toBe('cat:gray');
    expect((s.core.state as MapState).petName).toBe('구름');
    // 두 번째는 안 됨
    await adopt(s, { name: '바람' });
    expect(eco(s).pet!.name).toBe('구름');
    await s.room.leave();
    expect((await t.store.loadEconomy(s.charId)).pet).toMatchObject({ name: '구름' });
  });

  it('하루 한 번 쓰다듬기·간식, 다음 날 다시. 먹이는 하나만 줄어듦', async () => {
    const s = await join(await user({ pet: PET }, [['carrot', 2]]));
    await vi.waitFor(() => expect(petOf(s)?.item).toBe('dog:brown'));
    await hit(s);
    expect(eco(s).pet!.hearts).toBe(1);
    expect(countItem(eco(s).inventory, 'carrot')).toBe(1);
    await hit(s);
    expect(eco(s).pet!.hearts).toBe(2);
    await hit(s);
    expect(eco(s).pet!.hearts).toBe(2);
    expect(countItem(eco(s).inventory, 'carrot')).toBe(1);
    expect(s.happy).toHaveLength(3);
    expect(petOf(s)!.maxHp).toBe(2);
    offset += REAL_MS_PER_GAME_DAY;
    await hit(s);
    expect(eco(s).pet!.hearts).toBe(3);
    expect(s.notices.join()).toContain('집 안에도');
    await s.room.leave();
  });

  it('하트 10: 가방이 꽉 찼으면 미루고, 자리가 나면 반려동물 집과 칭호', async () => {
    const full = emptyEconomy().inventory.map(() => ({ itemId: 'wood', quantity: 99 }));
    const s = await join(await user({ pet: { ...PET, hearts: 9, giftDay: 99 }, inventory: full }));
    await vi.waitFor(() => expect(petOf(s)).not.toBeNull());
    await hit(s);
    expect(eco(s).pet).toMatchObject({ hearts: 9, petDay: -1 });
    expect(s.notices.at(-1)).toContain('가방을 한 칸');
    eco(s).inventory[3] = null;
    await hit(s);
    expect(eco(s).pet!.hearts).toBe(10);
    expect(countItem(eco(s).inventory, PET_HOUSE_ITEM)).toBe(1);
    expect(s.core.state.players.get(s.room.sessionId)!.title).toBe(PET_TITLE);
    await s.room.leave();
  });

  it('손님은 쓰다듬을 수만 있음 (하트·주인 것 그대로)', async () => {
    const owner = await user({ pet: PET });
    const s = await join(owner);
    const g = await user({}, [['carrot', 1]]);
    await t.store.addFriend(owner.character.id, g.character.id);
    const guest = await join(g, owner.account.id);
    await vi.waitFor(() => expect(petOf(guest)).not.toBeNull());
    await hit(guest);
    expect(guest.notices.at(-1)).toContain('꼬리를');
    expect(guest.happy).toHaveLength(1);
    expect(eco(s).pet!.hearts).toBe(0);
    expect(countItem(eco(guest).inventory, 'carrot')).toBe(1);
    // 손님이 가족으로 데려가려 해도 안 됨
    await adopt(guest);
    expect(eco(guest).pet).toBeNull();
    expect(eco(s).pet!.name).toBe('초코');
    await guest.room.leave();
    await s.room.leave();
  });

  it('주인에게 달려오고, 하트 6부터 하루 한 번 물고 옴', async () => {
    const s = await join(await user({ pet: { ...PET, hearts: 6 } }));
    await vi.waitFor(() => expect(petOf(s)).not.toBeNull());
    const p = s.core.state.players.get(s.room.sessionId)!;
    const c = tileCenter({ tileX: petOf(s)!.x, tileY: petOf(s)!.y + 4 });
    p.x = c.x;
    p.y = c.y;
    const today = clock.today();
    await vi.waitFor(() => expect(eco(s).pet!.giftDay).toBe(today), { timeout: 4000 });
    const at = petOf(s)!;
    const me = { x: Math.floor(p.x / TILE_SIZE), y: Math.floor(p.y / TILE_SIZE) };
    expect(Math.abs(at.x - me.x) + Math.abs(at.y - me.y)).toBe(1);
    // 주인 뒤에 가려지지 않게 옆이나 앞에
    expect(at.y).toBeGreaterThanOrEqual(me.y);
    // rand 0.99 → 목록 끝 (돌)
    expect(countItem(eco(s).inventory, 'stone')).toBe(1);
    await wait(500);
    expect(countItem(eco(s).inventory, 'stone')).toBe(1);
    // 반기기가 끝나면 쉬던 자리까지 다 돌아감 (한 축으로 여섯 칸 떨어진 곳에서도 멈추지 않음)
    const later = Date.now() + 10 * 60_000;
    // 기본 섬의 쉬는 자리 (문 왼쪽 처마 밑)
    const home = { x: 8, y: 8 };
    const goesHome = () => {
      for (let i = 0; i < 40; i++) {
        tickPet(s.core, later);
        const now = petOf(s)!;
        if (now.x === home.x && now.y === home.y) return true;
      }
      return false;
    };
    expect(goesHome()).toBe(true);
    p.x = tileCenter({ tileX: home.x, tileY: home.y + 6 }).x;
    p.y = tileCenter({ tileX: home.x, tileY: home.y + 6 }).y;
    tickPet(s.core);
    const sp = [...s.core.state.spawns.values()].find((v) => v.kind === 'pet')!;
    sp.y = home.y + 6;
    expect(goesHome()).toBe(true);
    await s.room.leave();
  });

  it('집 안에는 하트 3부터', async () => {
    const shy = await join(await user({ pet: { ...PET, hearts: 2 } }), undefined, 'house');
    await wait(300);
    expect(petOf(shy)).toBeNull();
    await shy.room.leave();
    const s = await join(await user({ pet: { ...PET, hearts: 3 } }), undefined, 'house');
    await vi.waitFor(() => expect(petOf(s)?.item).toBe('dog:brown'));
    await hit(s);
    expect(eco(s).pet!.hearts).toBe(4);
    await s.room.leave();
  });

  it('재주: 하루 한 번 연습해 배우고, 배운 것은 언제든. 다 배우면 별 목줄과 칭호', async () => {
    const [sit, paw] = PET_TRICKS as [(typeof PET_TRICKS)[0], (typeof PET_TRICKS)[0]];
    const last = PET_TRICKS.at(-1)!;
    const tricks = Object.fromEntries(PET_TRICKS.map((x) => [x.id, x.need]));
    const u = await user({
      pet: { ...PET, hearts: 9, giftDay: 9e6, tricks: { ...tricks, sit: 1, paw: 0 } },
    });
    const s = await join(u);
    await vi.waitFor(() => expect(petOf(s)).not.toBeNull());
    const ask = async (trick: string) => {
      near(s);
      s.room.send(MESSAGE.petTrick, { trick });
      await wait();
    };
    await ask(sit.id);
    expect(eco(s).pet!.tricks!.sit).toBe(sit.need);
    expect(s.notices.at(-1)).toContain('배웠어요');
    expect(s.shows).toEqual([{ id: petOf(s)!.id, trick: sit.id }]);
    // 보여 주는 동안에는 다음 재주를 기다림
    await ask(last.id);
    expect(s.shows).toHaveLength(1);
    await wait(PET_TRICK_MS);
    // 배운 것은 연습 날짜와 상관없이
    await ask(last.id);
    expect(s.shows).toHaveLength(2);
    await wait(PET_TRICK_MS);
    // 오늘 연습은 끝
    await ask(paw.id);
    expect(s.shows).toHaveLength(2);
    expect(s.notices.at(-1)).toContain('내일');
    // 별 목줄은 아직
    s.room.send(MESSAGE.petCollar, { collar: 'star' });
    await wait();
    expect(eco(s).pet!.collar).toBeUndefined();
    for (let day = 1; day <= paw.need; day++) {
      offset += REAL_MS_PER_GAME_DAY;
      await ask(paw.id);
      expect(s.shows.at(-1)!.learning).toBe(day < paw.need ? true : undefined);
      await wait(PET_TRICK_MS);
    }
    expect(s.core.state.players.get(s.room.sessionId)!.title).toBe(PET_TRICK_TITLE);
    near(s);
    s.room.send(MESSAGE.petCollar, { collar: 'star' });
    await wait();
    expect(petOf(s)!.item).toBe('dog:brown:star');
    await s.room.leave();
    expect((await t.store.loadEconomy(s.charId)).pet).toMatchObject({
      collar: 'star',
      tricks,
    });
  }, 25_000);

  it('재주·목줄은 주인이 곁에서만', async () => {
    const owner = await user({ pet: { ...PET, hearts: 5 } });
    const s = await join(owner);
    const g = await user({});
    await t.store.addFriend(owner.character.id, g.character.id);
    const guest = await join(g, owner.account.id);
    await vi.waitFor(() => expect(petOf(guest)).not.toBeNull());
    near(guest);
    guest.room.send(MESSAGE.petTrick, { trick: 'sit' });
    guest.room.send(MESSAGE.petCollar, { collar: 'blue' });
    const p = s.core.state.players.get(s.room.sessionId)!;
    p.x += 12 * TILE_SIZE;
    for (const bad of [null, 3, { trick: 'fly' }, { trick: 'sit' }])
      s.room.send(MESSAGE.petTrick, bad);
    await wait();
    expect(eco(s).pet).toMatchObject({ hearts: 5 });
    expect(eco(s).pet!.tricks).toBeUndefined();
    expect(eco(s).pet!.collar).toBeUndefined();
    expect(s.notices.at(-1)).toContain('가까이');
    await guest.room.leave();
    await s.room.leave();
  });

  it('스냅샷: 반려동물도 되돌리고, 생기기 전 스냅샷이면 지금 것을 둠', () => {
    const e = { ...emptyEconomy(), pet: { ...PET, hearts: 5 } };
    expect(economyFromJson(economyToJson(e))!.pet).toEqual(e.pet);
    expect(economyFromJson(economyToJson(emptyEconomy()))!.pet).toBeNull();
    const old = economyToJson(emptyEconomy());
    delete old.pet;
    expect(economyFromJson(old)!.pet).toBeUndefined();
  });
});
