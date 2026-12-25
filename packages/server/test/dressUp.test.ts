// 반려동물 옷·장신구 사기와 입기, 시세 찜, 축제 등불, 숨은 길 뒷이야기 (서버 판정·저장)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  FEST_LANTERN_ENERGY,
  FEST_LANTERN_POINTS,
  LANTERN_TREE_SPOT,
  MARKET_FAV_BONUS,
  MESSAGE,
  SECRETS,
  SECRET_TALE_CHAPTERS,
  SECRET_TALE_GIFT,
  SECRET_TALE_TITLE,
  TOWN3_CHAPTERS,
  addItem,
  countItem,
  emptyCollection,
  emptyInventory,
  encodeOutfit,
  itemById,
  islandInfo,
  marketUnit,
  outfitFromLook,
  requestDay,
  tileCenter,
  type Collection,
  type FestLanternMessage,
  type Inventory,
  type MarketMessage,
  type NoticeMessage,
  type Pet,
  type PetMessage,
  type WardrobeMessage,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { tellSecretTale } from '../src/rooms/features/stories.ts';
import { emptyEconomy, type Economy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { atKeeper, bootTestServer } from './helpers.ts';

type Core = InstanceType<ReturnType<typeof createMapRoom>>;
const PORT = 2751;
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const TREE = {
  map: 'town',
  ...tileCenter({ tileX: LANTERN_TREE_SPOT.tileX + 1, tileY: LANTERN_TREE_SPOT.tileY + 1 }),
};
const PET: Pet = {
  kind: 'cat',
  coat: 'gray',
  name: '구름',
  hearts: 2,
  petDay: 0,
  fedDay: 0,
  giftDay: 0,
};

describe('꾸미기와 덤 (164)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 1000);
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    // 봄 22일 낮, 바람: 봄 꽃 축제 첫날
    clock.addDays(21);
    clock.setTime(18, 0);
    clock.setWeather('wind');
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
    await t.market.load();
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(
    at: { map: string; x: number; y: number },
    eco: Partial<Economy> = {},
    col: Partial<Collection> = {},
  ) {
    const u = await t.makeUser(`du${++n}`, at);
    await t.store.saveEconomy(
      u.character.id,
      {
        ...emptyEconomy(),
        inventoryReady: true,
        gold: 5000,
        ...eco,
        collection: { ...emptyCollection(), filled: true, ...col },
      },
      [],
    );
    return u;
  }
  async function enter(u: Awaited<ReturnType<typeof user>>, map: string, options = {}) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, options);
    const s = {
      room,
      notices: [] as string[],
      pet: null as PetMessage | null,
      wardrobe: null as WardrobeMessage | null,
      market: null as MarketMessage | null,
      lanterns: [] as FestLanternMessage[],
      core: () => t.colyseus.getRoomById(room.roomId) as unknown as Core,
      sim: () => s.core().sims.get(room.sessionId)!,
      player: () => s.core().state.players.get(room.sessionId)!,
      send: async (type: string, msg: object = {}) => {
        room.send(type, msg);
        await wait();
      },
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.pet, (m: PetMessage) => (s.pet = m));
    room.onMessage(MESSAGE.wardrobe, (m: WardrobeMessage) => (s.wardrobe = m));
    room.onMessage(MESSAGE.market, (m: MarketMessage) => (s.market = m));
    room.onMessage(MESSAGE.festLantern, (m: FestLanternMessage) => s.lanterns.push(m));
    room.send(MESSAGE.hello);
    await wait();
    return s;
  }
  const stored = (u: { character: { id: string } }) => t.store.loadEconomy(u.character.id);

  it('반려동물 옷: 옷가게에서만, 골드를 내고 한 번 — 섬에서 입히면 모습에 보이고 저장됨', async () => {
    const u = await user(atKeeper('tailor'), { pet: PET });
    const s = await enter(u, 'shops');
    await s.send(MESSAGE.petClothesBuy, { req: 'same', id: 'bow' });
    await s.send(MESSAGE.petClothesBuy, { req: 'same', id: 'bow' });
    await s.send(MESSAGE.petClothesBuy, { req: `r${++req}`, id: 'bow' });
    expect(s.notices.at(-1)).toContain('이미');
    await s.send(MESSAGE.petClothesBuy, { req: `r${++req}`, id: 'knit' });
    expect(s.notices.at(-1)).toContain('계절');
    expect(s.sim().eco.gold).toBe(4700);
    expect(s.pet!.pet!.clothes).toEqual(['bow']);
    // 섬이 아닌 곳에서는 못 입힘
    await s.send(MESSAGE.petWear, { wear: 'bow' });
    expect(s.sim().eco.pet!.wear).toBeUndefined();
    await s.room.leave();
    await vi.waitFor(async () => expect((await stored(u)).pet!.clothes).toEqual(['bow']));

    const home = await user(
      { map: 'farm', ...tileCenter(islandInfo(null).spawn) },
      { pet: { ...PET, clothes: ['bow'], collar: 'blue' } },
    );
    const h = await enter(home, 'farm', { owner: home.account.id });
    await wait(1200);
    const at = [...h.core().state.spawns.values()].find((x) => x.kind === 'pet')!;
    Object.assign(h.player(), tileCenter({ tileX: at.x, tileY: at.y }));
    await h.send(MESSAGE.petWear, { wear: 'scarf' });
    expect(h.notices.at(-1)).toContain('아직');
    for (const bad of [null, 3, {}]) h.room.send(MESSAGE.petWear, bad);
    await h.send(MESSAGE.petWear, { wear: 'bow' });
    expect(at.item).toBe('cat:gray:blue:bow');
    await h.send(MESSAGE.petWear, { wear: '' });
    expect(at.item).toBe('cat:gray:blue');
    await h.send(MESSAGE.petWear, { wear: 'bow' });
    await h.room.leave();
    await vi.waitFor(async () => expect((await stored(home)).pet!.wear).toBe('bow'));
  }, 20_000);

  it('반려동물이 없거나 골드가 모자라면 못 삼', async () => {
    const s = await enter(await user(atKeeper('tailor')), 'shops');
    await s.send(MESSAGE.petClothesBuy, { req: `r${++req}`, id: 'bow' });
    expect(s.notices.at(-1)).toContain('반려동물이 생기면');
    expect(s.sim().eco.gold).toBe(5000);
    await s.room.leave();
    const poor = await enter(await user(atKeeper('tailor'), { pet: PET, gold: 299 }), 'shops');
    await poor.send(MESSAGE.petClothesBuy, { req: `r${++req}`, id: 'bow' });
    expect(poor.notices.at(-1)).toContain('모자라요');
    expect(poor.sim().eco).toMatchObject({ gold: 299, pet: PET });
    await poor.room.leave();
  });

  it('장신구: 사서 입으면 다른 사람에게 보이는 옷 글에 붙음, 안 산 것은 못 입음', async () => {
    const u = await user(atKeeper('tailor'));
    const s = await enter(u, 'shops');
    await s.send(MESSAGE.outfitBuy, { req: `r${++req}`, itemId: 'glasses_brown' });
    expect(s.wardrobe!.owned).toContain('glasses_brown');
    const look = [...t.store.characters.values()].find((c) => c.id === u.character.id)!.look;
    const base = outfitFromLook(look);
    await s.send(MESSAGE.outfitWear, {
      outfit: encodeOutfit({ ...base, pack: 'backpack', packColor: 'green' }),
    });
    expect(s.notices.at(-1)).toContain('가방');
    const on = encodeOutfit({ ...base, acc: 'glasses', accColor: 'brown' });
    await s.send(MESSAGE.outfitWear, { outfit: on });
    expect(s.player().outfit).toBe(on);
    await s.room.leave();
    await vi.waitFor(async () => expect((await stored(u)).outfit).toBe(on));
  });

  it('털실 귀마개·털모자: 들고 쓰면 가방에서 빠지고 옷장에. 이미 있거나 반려동물이 없으면 그대로', async () => {
    let inventory: Inventory = addItem(emptyInventory(), 'wool_earmuffs', 2).inventory;
    inventory = addItem(inventory, 'pet_beanie', 2).inventory;
    const u = await user(atKeeper('tailor'), { inventory });
    const s = await enter(u, 'shops');
    const left = (id: string) => countItem(s.sim().eco.inventory, id);
    const slot = (id: string) => s.sim().eco.inventory.findIndex((x) => x?.itemId === id);
    const wear = (id: string, r = `r${++req}`) => ({ req: r, slot: slot(id), itemId: id });
    for (const bad of [null, {}, { req: 'x', slot: 99 }, { req: 'y', slot: '0' }, { slot: 0 }])
      s.room.send(MESSAGE.knitWear, bad);
    // 그사이 칸이 바뀌었으면 엉뚱한 것을 쓰지 않음
    await s.send(MESSAGE.knitWear, { ...wear('wool_earmuffs'), slot: slot('pet_beanie') });
    expect([s.notices.at(-1), left('wool_earmuffs'), left('pet_beanie')]).toEqual([
      '가방이 바뀌었어요. 다시 골라 주세요.',
      2,
      2,
    ]);
    await s.send(MESSAGE.knitWear, wear('wool_earmuffs', 'one'));
    // 같은 요청이 두 번 와도 하나만
    await s.send(MESSAGE.knitWear, wear('wool_earmuffs', 'one'));
    expect(left('wool_earmuffs')).toBe(1);
    expect(s.wardrobe!.owned).toContain('earmuffs_white');
    await s.send(MESSAGE.knitWear, wear('wool_earmuffs'));
    expect([s.notices.at(-1)!.includes('이미'), left('wool_earmuffs')]).toEqual([true, 1]);
    const look = [...t.store.characters.values()].find((c) => c.id === u.character.id)!.look;
    const on = encodeOutfit({ ...outfitFromLook(look), acc: 'earmuffs', accColor: 'white' });
    await s.send(MESSAGE.outfitWear, { outfit: on });
    expect(s.player().outfit).toBe(on);
    // 가게에서는 살 수 없음
    await s.send(MESSAGE.outfitBuy, { req: `r${++req}`, itemId: 'earmuffs_white' });
    await s.send(MESSAGE.petClothesBuy, { req: `r${++req}`, id: 'beanie' });
    expect(s.sim().eco.gold).toBe(5000);

    await s.send(MESSAGE.knitWear, wear('pet_beanie'));
    expect([s.notices.at(-1)!.includes('반려동물이 생기면'), left('pet_beanie')]).toEqual([
      true,
      2,
    ]);
    s.sim().eco.pet = PET;
    await s.send(MESSAGE.knitWear, wear('pet_beanie'));
    expect([s.pet!.pet!.clothes, left('pet_beanie')]).toEqual([['beanie'], 1]);
    await s.room.leave();
    await vi.waitFor(async () => {
      const e = await stored(u);
      expect(e.outfit).toBe(on);
      expect(e.pet!.clothes).toEqual(['beanie']);
      expect([
        countItem(e.inventory, 'wool_earmuffs'),
        countItem(e.inventory, 'pet_beanie'),
      ]).toEqual([1, 1]);
    });
  });

  it('시세 찜: 하루 하나만, 그 값으로 팔리고 다시 들어와도 남음', async () => {
    const pick = t.market.picks().find((p) => p.kind === 'crop')!;
    const other = t.market.picks().find((p) => p.kind === 'fish')!;
    const inventory: Inventory = addItem(emptyInventory(), pick.itemId, 3).inventory;
    const u = await user(atKeeper('produce'), { gold: 0, inventory });
    const s = await enter(u, 'shops');
    expect(s.market!.fav).toBeNull();
    for (const bad of [null, {}, { itemId: 'wood' }])
      await s.send(MESSAGE.marketFav, bad as object);
    expect(s.sim().eco.collection!.marketFav).toBeUndefined();
    await s.send(MESSAGE.marketFav, { itemId: pick.itemId });
    const mult = Math.round((pick.mult + MARKET_FAV_BONUS) * 100) / 100;
    expect(s.market!.fav).toBe(pick.itemId);
    expect(s.market!.picks.find((p) => p.itemId === pick.itemId)!.mult).toBe(mult);
    await s.send(MESSAGE.marketFav, { itemId: other.itemId });
    expect(s.notices.at(-1)).toContain('벌써');
    expect(s.market!.fav).toBe(pick.itemId);
    const unit = marketUnit(itemById(pick.itemId)!.sellPrice!, mult);
    await s.send(MESSAGE.sell, { req: `r${++req}`, slot: 0, quantity: 2, expect: unit * 2 });
    expect(s.sim().eco.gold).toBe(unit * 2);
    await s.room.leave();
    const again = await enter(u, 'shops');
    expect(again.market!.fav).toBe(pick.itemId);
    await again.room.leave();
  });

  it('축제 등불: 3부를 마친 사람이 나무 곁에서 한 해에 한 번 — 기력·다섯 주민 친밀도, 모두에게 보임', async () => {
    const no = await enter(await user(TREE), 'town');
    await no.send(MESSAGE.festLantern);
    expect(no.notices.at(-1)).toContain('3부');
    const u = await user(TREE, {}, { town3: { ch: TOWN3_CHAPTERS.length, day: 1, sent: true } });
    const s = await enter(u, 'town');
    expect(s.notices.some((x) => x.includes('축제 등불을 달 수'))).toBe(true);
    const p = s.player();
    p.energy = p.energyMax - 50;
    await s.send(MESSAGE.festLantern);
    expect(p.energy).toBe(p.energyMax - 50 + FEST_LANTERN_ENERGY);
    expect(s.sim().eco.collection!.festLantern).toEqual({ blossom: 0 });
    for (const id of ['solip', 'mulgyeol', 'bori', 'morak', 'neoul'])
      expect(s.sim().eco.residents![id]!.points).toBe(FEST_LANTERN_POINTS);
    expect(no.lanterns).toEqual([{ sessionId: s.room.sessionId, season: 'spring' }]);
    await s.send(MESSAGE.festLantern);
    expect(s.notices.at(-1)).toContain('벌써');
    // 멀리서는 안 됨
    Object.assign(p, tileCenter({ tileX: 30, tileY: 20 }));
    s.sim().eco.collection!.festLantern = undefined;
    await s.send(MESSAGE.festLantern);
    expect(s.notices.at(-1)).toContain('가까이');
    await s.room.leave();
    await no.room.leave();
  });

  it('뒷이야기: 쪽지 넷을 찾은 사람만, 끝 장은 가방에 자리가 있어야 — 호박수프·칭호', async () => {
    const secrets = Object.fromEntries(SECRETS.map((x) => [x.id, 1]));
    const none = await enter(await user(TREE), 'town');
    const day = requestDay(Date.now());
    expect(tellSecretTale(none.core(), none.sim(), 'solip', day)).toBeNull();
    await none.room.leave();

    const u = await user(TREE, {}, { secrets });
    const s = await enter(u, 'town');
    const say = (who: string, d: number) => tellSecretTale(s.core(), s.sim(), who, d);
    SECRET_TALE_CHAPTERS.slice(0, 4).forEach((c, i) => {
      expect(say(c.who!, day + i)).toBe(c.line);
      expect(say(SECRET_TALE_CHAPTERS[i + 1]!.who!, day + i)).toBeNull();
    });
    // 가방이 가득하면 장이 넘어가지 않음
    const full = emptyInventory().map(() => ({ itemId: 'wood', quantity: 99 }));
    const empty = s.sim().eco.inventory;
    s.sim().eco.inventory = full;
    expect(say('morak', day + 4)).toBeNull();
    expect(s.sim().eco.collection!.secretTale!.ch).toBe(4);
    s.sim().eco.inventory = empty;
    expect(say('morak', day + 4)).toBe(SECRET_TALE_CHAPTERS[4]!.line);
    expect(countItem(s.sim().eco.inventory, SECRET_TALE_GIFT.itemId)).toBe(
      SECRET_TALE_GIFT.quantity,
    );
    expect(s.player().title).toBe(SECRET_TALE_TITLE);
    expect(say('morak', day + 9)).toBeNull();
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await stored(u)).collection!.secretTale!.ch).toBe(SECRET_TALE_CHAPTERS.length),
    );
  });
});
