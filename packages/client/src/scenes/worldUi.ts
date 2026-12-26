// WorldScene 나눔: 맵에 들어갈 때 만드는 창·NPC·상호작용 지점 (WorldScene.ts에서 옮김)
import { nearLabel } from '../world/labelFade.ts';
import Phaser from 'phaser';
import {
  type ResidentChoiceMessage,
  type SmeltMessage,
  GRADE_COLOR,
  gradeOf,
  giveProblem,
  isOwnedMap,
  type UnshipMessage,
  type DiscardMessage,
  type GuestReplyMessage,
  type ChestLabelMessage,
  MAP_NAMES,
  MESSAGE,
  TILE_SIZE,
  islandLayout,
  airportSpot,
  itemById,
  tileCenter,
  type BuyMessage,
  type ChestMoveMessage,
  type ContributeMessage,
  type FeedbackMessage,
  type MailSendMessage,
  type CraftMessage,
  type OutfitBuyMessage,
  type HouseStyleBuyMessage,
  type HouseFundMessage,
  type ErrandMessage,
  type PlateTextMessage,
  type OutfitWearMessage,
  type LetterKeepMessage,
  type FestivalEnterMessage,
  type PhotoPublicMessage,
  type RequestTurnInMessage,
  type SellMessage,
  type IslandMoveMessage,
  HARVEST_FEST,
  BLOSSOM_FEST,
  SEASIDE_FEST,
  STARGAZE_MAP,
  TEA_PRICE,
  type DrinkTeaMessage,
  TEA_STALL,
  type ResidentReplyMessage,
} from '@mmo/shared';
import { idleFrame } from './PreloadScene.ts';
import { InventoryUI } from '../ui/inventory.ts';
import { TradePanel } from '../ui/trade.ts';
import { FeedbackUI } from '../ui/feedback.ts';
import { MailPanel } from '../ui/mail.ts';
import { GuestbookPanel } from '../ui/guestbook.ts';
import { BoardPanel } from '../ui/board.ts';
import { SkillsPanel } from '../ui/skills.ts';
import { newReqId } from '../reqId.ts';
import { FishingUI } from '../ui/fishing.ts';
import { CraftPanel } from '../ui/craft.ts';
import { ChestPanel } from '../ui/chest.ts';
import { WardrobePanel } from '../ui/wardrobe.ts';
import { CollectionPanel } from '../ui/collection.ts';
import { StargazeUI } from '../ui/stargaze.ts';
import { StargazeView } from '../world/stargazeView.ts';
import { FestivalDecor } from '../world/festivalDecor.ts';
import { PartyView } from '../world/partyView.ts';
import { LanternTreeView } from '../world/lanternTreeView.ts';
import { PicnicView } from '../world/picnicView.ts';
import { FestView, StarlightView } from '../world/festView.ts';
import { floatText } from '../world/effects.ts';
import { ResidentChatPanel } from '../ui/residentChat.ts';
import { resizeWorldTexts } from '../world/worldText.ts';
import { textSize } from '../ui/textSize.ts';
import { FEET_DY, HEAD_DY, NAME_DY } from './worldTypes.ts';
import { openIslandMove } from '../ui/islandMove.ts';
import type { WorldScene } from './WorldScene.ts';
import { FishingFx } from '../world/fishingFx.ts';
import { addShadow } from '../world/footFx.ts';
import { LighthouseView } from '../world/lighthouseView.ts';
import { CampfireView } from '../world/campfire.ts';
import { TeaStallView } from '../world/teaStall.ts';
import { TeaPanel } from '../ui/teaPanel.ts';
import { NearSounds } from '../world/nearSounds.ts';
import { INDOOR_MAPS } from '../world/ambience.ts';
import { addShopView } from '../world/shopView.ts';

/** 인벤토리·상점 창(HTML)과 잡화점 주인·출하함 */
export function createUi(scene: WorldScene) {
  scene.inv = new InventoryUI((from, to) => scene.room?.send(MESSAGE.moveItem, { from, to }));
  scene.inv.select((scene.registry.get('selectedSlot') as number | undefined) ?? 0);
  scene.inv.onSelect = (i) => scene.registry.set('selectedSlot', i);
  const req = newReqId;
  scene.inv.bagActions = {
    sort: () => scene.room?.send(MESSAGE.sortBag),
    discard: (slot, quantity) =>
      scene.room?.send(MESSAGE.discard, { req: req(), slot, quantity } satisfies DiscardMessage),
  };
  scene.trade = new TradePanel(
    scene.inv,
    {
      buy: (itemId, quantity, merchant, price) =>
        scene.room?.send(MESSAGE.buy, {
          req: req(),
          itemId,
          quantity,
          ...(merchant ? { shop: 'merchant' as const } : {}),
          ...(price !== undefined ? { price } : {}),
        } satisfies BuyMessage),
      sell: (slot, quantity, expect) =>
        scene.room?.send(MESSAGE.sell, {
          req: req(),
          slot,
          quantity,
          expect,
        } satisfies SellMessage),
      ship: (slot, quantity, expect) =>
        scene.room?.send(MESSAGE.ship, {
          req: req(),
          slot,
          quantity,
          expect,
        } satisfies SellMessage),
      unship: (index) =>
        scene.room?.send(MESSAGE.unship, { req: req(), index } satisfies UnshipMessage),
      upgrade: (from) => scene.room?.send(MESSAGE.upgrade, { req: req(), from }),
      expand: () => scene.room?.send(MESSAGE.expand, { req: req() }),
      bagQuest: (itemId) => scene.room?.send(MESSAGE.bagQuest, { req: req(), itemId }),
      buyOutfit: (itemId) =>
        scene.room?.send(MESSAGE.outfitBuy, { req: req(), itemId } satisfies OutfitBuyMessage),
      houseStyle: (id) =>
        scene.room?.send(MESSAGE.houseStyle, { req: req(), id } satisfies HouseStyleBuyMessage),
      houseFund: (op, amount) =>
        scene.room?.send(MESSAGE.houseFund, {
          req: req(),
          op,
          ...(amount !== undefined ? { amount } : {}),
        } satisfies HouseFundMessage),
      plateText: (text) =>
        scene.room?.send(MESSAGE.plateText, { req: req(), text } satisfies PlateTextMessage),
      errand: (keeper, op) =>
        scene.room?.send(MESSAGE.errand, { req: req(), keeper, op } satisfies ErrandMessage),
      islandMove: () =>
        openIslandMove((seed) =>
          scene.room?.send(MESSAGE.islandMove, { req: req(), seed } satisfies IslandMoveMessage),
        ),
    },
    () => scene.skills?.xp ?? null,
    () => scene.wardrobe?.owned ?? [],
    () => scene.houseStyle,
    () => {
      const clock = scene.registry.get('clock') as { clockOffsetMs: number } | undefined;
      return Date.now() + (clock?.clockOffsetMs ?? 0);
    },
    () => scene.collection?.furniture,
    () => (scene.registry.get('clock') as { worldEpochMs?: number } | undefined)?.worldEpochMs,
  );
  scene.wardrobePanel = new WardrobePanel((outfit) =>
    scene.room?.send(MESSAGE.outfitWear, { outfit } satisfies OutfitWearMessage),
  );
  // 게임 날짜는 월드 시작부터 센 날(absoluteDay) — 생일·먹이 준 날이 서버와 같은 기준
  scene.collection = new CollectionPanel(
    () => scene.gameTime().absoluteDay,
    () => scene.room?.send(MESSAGE.residents),
    (d) => scene.room?.send(MESSAGE.letterKeep, { d } satisfies LetterKeepMessage),
    (choice) => scene.room?.send(MESSAGE.letterCover, choice),
  );
  scene.stargazeUi = new StargazeUI();
  scene.fishingUi = new FishingUI();
  scene.fishingFx = new FishingFx(scene);
  scene.craft = new CraftPanel(
    scene.inv,
    () => scene.skills.xp,
    (recipeId, quantity) =>
      scene.room?.send(MESSAGE.craft, { req: req(), recipeId, quantity } satisfies CraftMessage),
    (recipeId, quantity) =>
      scene.room?.send(MESSAGE.smelt, { req: req(), recipeId, quantity } satisfies SmeltMessage),
    () => scene.room?.state.day ?? 0,
    () => scene.room?.send(MESSAGE.sitFire, {}),
  );
  scene.skills = new SkillsPanel();
  scene.residentChat = new ResidentChatPanel((residentId, heart, choice, q) =>
    scene.room?.send(MESSAGE.residentChoice, {
      residentId,
      heart,
      choice,
      ...(q !== undefined ? { q } : {}),
    } satisfies ResidentChoiceMessage),
  );
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.residentChat.destroy());
  // 처마 찻집 창: 계절 차 한 잔 · 빈 의자에 앉기 (판정은 서버 — features/teaStall.ts)
  scene.teaPanel = new TeaPanel(
    (claim) =>
      scene.room?.send(MESSAGE.drinkTea, {
        req: req(),
        ...(claim ? { claim: true } : {}),
      } satisfies DrinkTeaMessage),
    () => scene.room?.send(MESSAGE.sitEaves, {}),
  );
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.teaPanel.destroy());
  // 글자 크게를 바꾸면 이미 있는 이름·말풍선도 바로
  const offSize = textSize.onChange(() => resizeWorldTexts(scene.children.list));
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, offSize);
  scene.feedback = new FeedbackUI(
    (kind, text, client) =>
      scene.room?.send(MESSAGE.feedback, {
        req: req(),
        kind,
        text,
        client,
      } satisfies FeedbackMessage),
    () => scene.game.loop.actualFps,
  );
  scene.mail = new MailPanel(scene.inv, {
    send: (to, text, attach, gold) =>
      scene.room?.send(MESSAGE.mailSend, {
        req: req(),
        to,
        text,
        ...(attach ? { slot: attach.slot, quantity: attach.quantity } : {}),
        ...(gold ? { gold } : {}),
      } satisfies MailSendMessage),
    claim: (id) => scene.room?.send(MESSAGE.mailClaim, { req: req(), id }),
    remove: (id) => scene.room?.send(MESSAGE.mailDelete, { id }),
    reply: (id, pick) =>
      scene.room?.send(MESSAGE.residentReply, { id, pick } satisfies ResidentReplyMessage),
    season: () => (scene.seasonKnown() ? scene.gameTime().season : null),
    giveProblem: () => giveProblem(scene.skills.xp),
  });
  scene.guestbook =
    scene.mapId === 'house'
      ? new GuestbookPanel(scene.session.character?.name ?? '', !scene.owner, {
          like: (liked) => scene.room?.send(MESSAGE.guestLike, { liked }),
          note: (text) => scene.room?.send(MESSAGE.guestNote, { text }),
          erase: (characterId) => scene.room?.send(MESSAGE.guestErase, { characterId }),
          reply: (characterId, text) =>
            scene.room?.send(MESSAGE.guestReply, {
              characterId,
              text,
            } satisfies GuestReplyMessage),
        })
      : null;
  scene.chest = new ChestPanel(
    scene.inv,
    (x, y, dir, slot) =>
      scene.room?.send(MESSAGE.chestMove, { x, y, dir, slot } satisfies ChestMoveMessage),
    (x, y, text) =>
      scene.room?.send(MESSAGE.chestLabel, { x, y, text } satisfies ChestLabelMessage),
  );
  scene.createNodes();
  scene.board = new BoardPanel(
    scene.inv,
    (slot, quantity) =>
      scene.room?.send(MESSAGE.contribute, {
        req: req(),
        slot,
        quantity,
      } satisfies ContributeMessage),
    (index, day) =>
      scene.room?.send(MESSAGE.requestTurnIn, {
        req: req(),
        index,
        day,
      } satisfies RequestTurnInMessage),
    () => scene.room?.send(MESSAGE.requests),
    (slot) =>
      scene.room?.send(MESSAGE.festivalEnter, { req: req(), slot } satisfies FestivalEnterMessage),
    () => scene.room?.send(MESSAGE.prettyIslands),
    () => scene.room?.send(MESSAGE.market),
    (on) => scene.room?.send(MESSAGE.photoPublic, { on } satisfies PhotoPublicMessage),
  );
  // 물건이 들어오면 머리 위로 "+N 이름" (등급 색). 여러 개면 조금씩 늦게 겹치지 않게
  scene.inv.onGain = (gains) => {
    gains.slice(0, 3).forEach((g, k) => {
      const def = itemById(g.itemId);
      if (!def) return;
      scene.time.delayedCall(k * 180, () => {
        if (!scene.sprite.active) return;
        floatText(
          scene,
          scene.sprite.x,
          scene.sprite.y - 4,
          `+${g.n} ${def.name}`,
          GRADE_COLOR[gradeOf(g.itemId)],
        );
      });
    });
  };
  scene.inv.onChange = () => {
    scene.trade.refresh();
    scene.board.refresh();
    scene.craft?.refresh();
    scene.chest?.refresh();
    scene.mail?.refresh();
    scene.social.inventoryChanged();
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.inv.destroy();
    scene.trade.destroy();
    scene.board.destroy();
    scene.skills.destroy();
    scene.wardrobePanel.destroy();
    scene.collection.destroy();
    scene.stargazeUi.destroy();
    scene.stargazeView?.destroy();
    scene.festivalDecor?.destroy();
    scene.party?.destroy();
    scene.harvestView?.destroy();
    scene.starlightView?.destroy();
    scene.blossomView?.destroy();
    scene.seasideView?.destroy();
    scene.picnicView?.destroy();
    scene.winterView?.destroy();
    scene.treeView?.destroy();
    scene.mapLife?.destroy();
    scene.propView?.destroy();
    scene.sunShadows?.destroy();
    scene.sunShadows = null;
    scene.scatterView?.destroy();
    scene.fishingUi.destroy();
    scene.fishingFx.destroy();
    scene.craft.destroy();
    scene.chest.destroy();
    scene.feedback.destroy();
    scene.mail.destroy();
    scene.guestbook?.destroy();
  });

  scene.spots = [];
  // 마을 상점: 가게 주인 여섯 (world/shopView.ts — 분류마다 따로 사고팜, shared shops.ts)
  if (scene.mapId === 'shops') {
    for (const k of addShopView(
      scene,
      scene.mapData,
      scene.info,
      (t, c) => scene.nameLabel(t, c),
      scene.gameTime().season,
    ))
      scene.spots.push({
        mode: 'shop',
        keeper: k.id,
        tileX: k.tileX,
        tileY: k.tileY,
        hint: scene.hint(k.hintX, k.hintY),
      });
  }
  // 마을: 상점 문 위 이름 (주인들은 문 안 마을 상점에 있음)
  const door = scene.info.points.shop_door;
  if (door) {
    const c = tileCenter(door);
    nearLabel(scene, scene.nameLabel('마을 상점', '#ffe38a'), 24)
      .setPosition(c.x, c.y - 24)
      .setDepth(100000);
  }
  // 마을 의뢰 게시판지기
  const keeper = scene.info.points.npc_board;
  if (keeper) {
    const c = tileCenter(keeper);
    scene.add.sprite(c.x, c.y - FEET_DY, 'player', idleFrame(2, 'down')).setDepth(c.y);
    addShadow(scene, c.x, c.y);
    nearLabel(scene, scene.nameLabel('게시판지기', '#ffe38a'))
      .setPosition(c.x, c.y - FEET_DY - NAME_DY)
      .setDepth(100000);
    scene.spots.push({ mode: 'board', ...keeper, hint: scene.hint(c.x, c.y - FEET_DY - HEAD_DY) });
  }
  // 장터 노점 (의뢰 1 해금 후)과 떠돌이 상인 (+ 주말)
  scene.unlocks = [];
  scene.market = [];
  scene.merchant = [];
  const stall = scene.info.points.market;
  if (stall) {
    const c = tileCenter(stall);
    scene.market.push(
      scene.add
        .image(c.x, c.y + 8, 'props')
        .setOrigin(0.5, 1)
        .setDepth(c.y + 8)
        .setVisible(false),
      nearLabel(scene, scene.nameLabel('장터', '#ffe38a'), 26)
        .setPosition(c.x, c.y - 26)
        .setDepth(100000)
        .setVisible(false),
    );
  }
  scene.flowers = [];
  scene.festivalDecor = scene.mapId === 'town' ? new FestivalDecor(scene) : null;
  scene.party = scene.mapId === 'town' ? new PartyView(scene) : null;
  const label = (t: string, c: string) => scene.nameLabel(t, c);
  scene.harvestView = scene.mapId === 'town' ? new FestView(scene, HARVEST_FEST, label) : null;
  scene.starlightView = scene.mapId === 'town' ? new StarlightView(scene, label) : null;
  scene.blossomView = scene.mapId === 'town' ? new FestView(scene, BLOSSOM_FEST, label) : null;
  scene.seasideView = scene.mapId === 'town' ? new FestView(scene, SEASIDE_FEST, label) : null;
  scene.lanternTree?.destroy();
  scene.lanternTree = scene.mapId === 'town' ? new LanternTreeView(scene, label) : null;
  scene.picnicView?.destroy();
  scene.picnicView = scene.mapId === 'town' ? new PicnicView(scene, label) : null;
  if (scene.mapId === 'town') {
    for (const [x, y] of [
      [23, 14],
      [36, 14],
      [23, 25],
      [36, 25],
      [27, 16],
      [32, 16],
      [26, 21],
      [33, 21],
    ]) {
      const c = tileCenter({ tileX: x!, tileY: y! });
      // tiles.png 29번(화분) = 프레임 28
      scene.flowers.push(
        scene.add.image(c.x, c.y, 'tilesheet', 28).setDepth(c.y).setVisible(false),
      );
    }
  }
  const trader = scene.info.points.npc_merchant;
  if (trader) {
    const c = tileCenter(trader);
    scene.merchant.push(
      scene.add
        .sprite(c.x, c.y - FEET_DY, 'player', idleFrame(1, 'down'))
        .setDepth(c.y)
        .setVisible(false),
      addShadow(scene, c.x, c.y).setVisible(false),
      nearLabel(scene, scene.nameLabel('떠돌이 상인', '#ffd0a0'))
        .setPosition(c.x, c.y - FEET_DY - NAME_DY)
        .setDepth(100000)
        .setVisible(false),
    );
    scene.spots.push({
      mode: 'merchant',
      ...trader,
      hint: scene.hint(c.x, c.y - FEET_DY - HEAD_DY),
    });
  }
  // 화덕(농장)·작업대(광장): 요리·제작
  for (const station of ['stove', 'workbench'] as const) {
    const p = scene.info.points[station];
    if (!p) continue;
    const c = tileCenter(p);
    scene.add
      .sprite(c.x, c.y + TILE_SIZE / 2, 'nodes', station === 'stove' ? 14 : 15)
      .setOrigin(0.5, 1)
      .setDepth(c.y + 7);
    scene.spots.push({ mode: station, ...p, hint: scene.hint(c.x, c.y - 18) });
  }
  // 우편함 (광장): 편지가 오면 깃발이 섬
  scene.mailbox = null;
  const post = scene.info.points.mailbox;
  if (post) {
    const c = tileCenter(post);
    const unread = (scene.registry.get('mailUnread') as number | undefined) ?? 0;
    scene.mailbox = scene.add
      .sprite(c.x, c.y + TILE_SIZE / 2, 'nodes', unread > 0 ? 17 : 16)
      .setOrigin(0.5, 1)
      .setDepth(c.y + 7);
    nearLabel(scene, scene.nameLabel('우편함', '#ffe38a'), 26)
      .setPosition(c.x, c.y - 26)
      .setDepth(100000);
    scene.spots.push({ mode: 'mailbox', ...post, hint: scene.hint(c.x, c.y - 34) });
  }
  // 집 방명록 받침대 (문 옆): 손님은 ♥·한마디, 주인은 받은 것 보기
  scene.guestbookLabel = null;
  const book = scene.info.points.guestbook;
  if (book) {
    const c = tileCenter(book);
    scene.guestbookLabel = nearLabel(scene, scene.nameLabel('방명록', '#ffe38a'), 14)
      .setPosition(c.x, c.y - 14)
      .setDepth(100000);
    scene.spots.push({ mode: 'guestbook', ...book, hint: scene.hint(c.x, c.y - 22) });
  }
  // 섬 비행장 (마을 문 옆): E로 비행기를 타고 마을로 (초대장 손님이 돌아갈 때)
  if (scene.mapId === 'farm') {
    const a = airportSpot(scene.mapData);
    const c = tileCenter(a);
    scene.add
      .sprite(c.x, c.y + TILE_SIZE / 2, 'nodes', 26)
      .setOrigin(0.5, 1)
      .setDepth(c.y + 7);
    nearLabel(scene, scene.nameLabel('비행장', '#ffffff'), 24)
      .setPosition(c.x, c.y - 24)
      .setDepth(100000);
    scene.spots.push({
      mode: 'airport',
      ...a,
      hint: scene.hint(c.x, c.y - 34, '비행기'),
    });
  }
  // 황금섬 선착장: E로 내 섬에 돌아감
  const dock = scene.info.points.golden_dock;
  if (dock) {
    const c = tileCenter(dock);
    nearLabel(scene, scene.nameLabel('선착장', '#ffe38a'), -10)
      .setPosition(c.x, c.y + 10)
      .setDepth(100000);
    scene.spots.push({
      mode: 'dock',
      ...dock,
      hint: scene.hint(c.x, c.y - 10, '내 섬으로'),
    });
  }
  // 황금섬: 섬 전체에 금빛을 덧칠, 지도 밖도 바다색 (섬이 화면보다 작음)
  if (scene.mapId === 'golden') scene.cameras.main.setBackgroundColor('#5f9fc4');
  if (scene.mapId === 'golden')
    scene.add
      .rectangle(
        0,
        0,
        scene.mapData.width * TILE_SIZE,
        scene.mapData.height * TILE_SIZE,
        0xffc23a,
        0.16,
      )
      .setOrigin(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(99990);
  // 등대 (등대언덕): 탑 그림 + 밤 불빛 (의뢰 4 "등대 복구" 뒤엔 도는 빛줄기)
  scene.lighthouse?.destroy();
  scene.lighthouse = null;
  const lh = scene.info.points.lighthouse;
  if (lh) scene.lighthouse = new LighthouseView(scene, { x: lh.tileX, y: lh.tileY });
  // 모닥불 (바닷가): 밤에 불이 붙음
  scene.campfire?.destroy();
  scene.campfire = null;
  const fire = scene.info.points.campfire;
  if (fire) {
    scene.campfire = new CampfireView(scene, { x: fire.tileX, y: fire.tileY });
    // 불이 붙어 있으면 E로 굽기 (shared CAMPFIRE_RECIPES)
    const c = tileCenter(fire);
    // 안내는 둘레에 앉은 주민·사람 이름표보다 위에
    scene.spots.push({ mode: 'campfire', ...fire, hint: scene.hint(c.x, c.y - 66, '굽기') });
  }
  // 처마 찻집 (마을): 비·눈 오는 저녁에만 상자·주전자가 놓이고 E로 차 한 잔 (shared teaStall.ts)
  scene.teaStall?.destroy();
  scene.teaStall = null;
  if (scene.mapId === 'town') {
    scene.teaStall = new TeaStallView(scene);
    const c = tileCenter(TEA_STALL);
    scene.spots.push({
      mode: 'tea',
      ...TEA_STALL,
      hint: scene.hint(c.x, c.y - 50, `처마 찻집 · 차 ${TEA_PRICE}G`),
    });
  }
  // 가까운 소리: 바깥 맵만 (집·동굴 안은 바다·모닥불이 없음)
  scene.nearSounds = INDOOR_MAPS.includes(scene.mapId) ? null : new NearSounds(scene.mapData);
  // 별 보기 안내: 등대언덕 등대 옆 (shared stars.ts)
  scene.stargazeView =
    lh && scene.mapId === STARGAZE_MAP
      ? new StargazeView(lh, (t, c) => scene.nameLabel(t, c))
      : null;
  // 농장 확장 땅: 흙 그림 (단계가 오르면 보임)
  scene.expansion = [];
  if (scene.mapId === 'farm') {
    const areas = islandLayout(scene.island).expansions;
    for (const area of areas) {
      const imgs: Phaser.GameObjects.Image[] = [];
      const [ax, ay, aw, ah] = area;
      for (let y = ay; y < ay + ah; y++)
        for (let x = ax; x < ax + aw; x++) {
          const c = tileCenter({ tileX: x, tileY: y });
          // tiles.png 8번(흙) = 프레임 7
          imgs.push(scene.add.image(c.x, c.y, 'tilesheet', 7).setDepth(0.1).setVisible(false));
        }
      scene.expansion.push(imgs);
    }
  }
  const bin = scene.info.points.shipping_bin;
  if (bin) {
    const c = tileCenter(bin);
    scene.spots.push({ mode: 'bin', ...bin, hint: scene.hint(c.x, c.y - 10) });
  }
  scene.chestHint = scene.hint(0, 0);
  scene.bedHint = scene.hint(0, 0, '자기');
  scene.turnHint = scene.hint(0, 0).setText('E 돌리기');
  scene.spawnHint = scene.nameLabel('', '#ffe38a').setDepth(100001).setVisible(false);
  // 맵 가장자리 나가는 곳: "← 농장" (어디로 가는지)
  const W = scene.info.grid.width * TILE_SIZE;
  const H = scene.info.grid.height * TILE_SIZE;
  for (const p of scene.info.portals) {
    const cx = p.x + p.width / 2;
    const cy = p.y + p.height / 2;
    const left = cx < TILE_SIZE * 2;
    const right = cx > W - TILE_SIZE * 2;
    const top = cy < TILE_SIZE * 2;
    const bottom = cy > H - TILE_SIZE * 2;
    const arrow = left ? '← ' : right ? '' : top ? '↑ ' : bottom ? '↓ ' : '';
    const tail = right ? ' →' : '';
    // 친구 농장·집에서는 "내 농장"이 아니라 그 친구의 농장·집으로 감
    const place =
      scene.owner && isOwnedMap(p.targetMap)
        ? p.targetMap === 'house'
          ? '집'
          : '농장'
        : MAP_NAMES[p.targetMap];
    scene
      .nameLabel(`${arrow}${place}${tail}`, '#fff4c0')
      .setPosition(
        Phaser.Math.Clamp(cx, TILE_SIZE * 2.5, W - TILE_SIZE * 2.5),
        Phaser.Math.Clamp(cy - 6, TILE_SIZE * 2, H - TILE_SIZE),
      )
      .setDepth(100000);
  }
}
