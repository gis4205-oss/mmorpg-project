// WorldScene 나눔: 룸에 붙기 — 서버 메시지·상태 변화를 화면에 연결 (WorldScene.ts에서 옮김)
import { Callbacks } from '@colyseus/sdk';
import {
  CLOSE_CODE,
  birthdaysOn,
  type SnowGatheredMessage,
  type SnowThrownMessage,
  type HarvestMessage,
  type DerbyMessage,
  tileCenter,
  type SmeltingMessage,
  isMapId,
  isOwnedMap,
  MAP_NAMES,
  STAR_THRESHOLDS,
  starText,
  type BreakfastMessage,
  MESSAGE,
  PROTOCOL_VERSION,
  type ChestMessage,
  type TreeShakenMessage,
  type MailMessage,
  type GmReplyMessage,
  type AdminMoveMessage,
  type MailboxMessage,
  type GuestbookMessage,
  type FishEndMessage,
  type FishStartMessage,
  type GatherHitMessage,
  type ActMessage,
  type SpawnPickedMessage,
  type HouseStyleMessage,
  type MarketMessage,
  type WardrobeMessage,
  type CollectionMessage,
  type StargazeMessage,
  type LeafLanternMessage,
  type CrittersMessage,
  type RequestsMessage,
  type ResidentsMessage,
  type FestivalMessage,
  type ResidentTalkMessage,
  type EventMessage,
  type MaintenanceMessage,
  type GatheredMessage,
  type SkillsMessage,
  type ProjectsMessage,
  type PrettyIslandsMessage,
  type ClockMessage,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type PalSceneEndMessage,
  type PalSceneMessage,
  sizeLabel,
  iceMask,
  isFrozenWater,
  type Weather,
  TOOL_POSES,
  type ToolPose,
  type PhotoLikeMessage,
} from '@mmo/shared';
import { ensureOutfit, lookCode } from '../art/outfitSprites.ts';
import { type MapConnection } from '../network.ts';
import { flyPlane } from '../ui/plane.ts';
import { showMessage } from '../ui/auth.ts';
import { type FarmTileState } from '../world/farmView.ts';
import { type DecorState } from '../world/decorView.ts';
import { type SpawnState } from '../world/spawnView.ts';
import { audio, type SfxName } from '../audio/engine.ts';
import { floatText, splash } from '../world/effects.ts';
import { rumble } from '../ui/gamepad.ts';
import type { HudNotice } from '../ui/noticeStack.ts';
import { playSnowball } from '../world/snowballFx.ts';
import {
  type PlayerState,
  type StateCallbacks,
  type WorldStatus,
  asFacing,
  nameText,
} from './worldTypes.ts';
import type { WorldScene } from './WorldScene.ts';
import { people } from '../ui/people.ts';
import { motion } from '../ui/motion.ts';

export function attach(scene: WorldScene, { room, welcome }: MapConnection, generation: number) {
  // 연결되는 사이에 다른 맵으로 이동했으면 이 룸은 버림
  if (generation !== scene.generation || scene.leaving) {
    void room.leave();
    return;
  }
  if (welcome.protocolVersion !== PROTOCOL_VERSION) {
    void room.leave();
    scene.setNet({ state: 'version', players: 0 });
    return;
  }
  scene.room = room;
  // 이 룸이 아직 이 장면의 룸일 때만 받음: 맵을 옮긴 뒤 늦게 온 이전 룸의 메시지(주민 대화·거래 초대 …)가
  // 새 맵 화면에 창을 열지 않게 (떠날 때는 WorldScene이 이 룸의 받기를 모두 끊음)
  const on = <T>(type: string, fn: (m: T) => void) =>
    room.onMessage(type, (m: T) => {
      if (scene.room === room) fn(m);
    });
  scene.registry.set('clock', {
    worldEpochMs: welcome.worldEpochMs,
    clockOffsetMs: welcome.serverTimeMs - Date.now(),
  });
  scene.setNet({ state: 'online', db: welcome.db });

  const me = room.sessionId;
  const $ = Callbacks.get(room) as unknown as StateCallbacks;
  const state = room.state as { day: number; weather: string; sky?: string };
  $.onAdd('players', (p: PlayerState, id: string) => {
    if (id === me) {
      // 처음 받은 위치로 바로 옮김 (로그인하면 저장된 위치에서 시작)
      scene.prev = { x: p.x, y: p.y };
      scene.curr = { x: p.x, y: p.y };
      scene.facing = asFacing(p.facing);
      scene.look = p.look;
      scene.skin = ensureOutfit(scene, p.outfit || lookCode(p.look));
      scene.updateMe(p);
      scene.label.setText(nameText(p));
      $.onChange(p, () => {
        scene.reconcile(p);
        if (scene.label.text !== nameText(p)) scene.label.setText(nameText(p));
        // 옷장에서 옷을 갈아입으면
        if (p.outfit && p.outfit !== scene.skin) scene.skin = ensureOutfit(scene, p.outfit);
      });
      scene.showSelf();
    } else {
      scene.addRemote(id, p);
      $.onChange(p, () => scene.pushSnapshot(id, p));
    }
    scene.setNet({ players: scene.remotes.size + 1 });
  });
  $.onRemove('players', (_p: PlayerState, id: string) => {
    scene.removeRemote(id);
    scene.setNet({ players: scene.remotes.size + 1 });
  });
  $.onAdd('tiles', (t: FarmTileState) => {
    scene.farmView.set(t);
    $.onChange(t, () => scene.farmView.set(t));
  });
  $.onRemove('tiles', (t: FarmTileState) => scene.farmView.remove(t.x, t.y));
  $.onAdd('decor', (d: DecorState) => {
    scene.decorView.set(d);
    $.onChange(d, () => scene.decorView.update(d));
  });
  $.onRemove('decor', (d: DecorState) => scene.decorView.remove(d));
  $.onAdd('spawns', (s: SpawnState, id: string) => {
    scene.spawnView.add(id, s);
    $.onChange(s, () => scene.spawnView.change(id, s));
  });
  $.onRemove('spawns', (_s: SpawnState, id: string) => scene.spawnView.remove(id));
  on(MESSAGE.spawnPicked, (m: SpawnPickedMessage) => scene.spawnView.markPicked(m.id));
  on(MESSAGE.chest, (m: ChestMessage) => scene.chest.set(m));
  on(MESSAGE.treeShaken, (m: TreeShakenMessage) => {
    scene.decorView.shake(m.x, m.y, m.itemId, m.quantity);
    if (m.itemId) rumble(0.2, 0.5, 120);
  });
  // 손님이 사진 액자에 남긴 ♥: 액자 위로 떠오름 (방 모두)
  on(MESSAGE.photoLike, (m: PhotoLikeMessage) => {
    const c = tileCenter({ tileX: m.x + 1, tileY: m.y });
    floatText(scene, c.x - 8, c.y - 14, m.name ? `♥ ${m.name}` : '♥', '#ff8fb1');
  });
  // 눈 오는 날 맨손으로 뭉친 눈덩이: 눈 가루 + "+1 눈덩이"
  on(MESSAGE.snowGathered, (m: SnowGatheredMessage) => {
    const c = tileCenter({ tileX: m.x, tileY: m.y });
    splash(scene, c.x, c.y, 0xf4f8ff);
    floatText(scene, c.x, c.y + 12, '+1 눈덩이', '#e8f4ff');
    audio.play('rustle');
  });
  // 눈싸움: 날아가는 눈덩이 (나·근처 사람이 던진 것)
  on(MESSAGE.snowball, (m: SnowThrownMessage) => {
    // 맵을 옮기는 중 늦게 온 옛 맵 눈덩이는 그리지 않음
    if (scene.room !== room) return;
    playSnowball(
      {
        scene,
        spriteOf: (id) => (id === room.sessionId ? scene.sprite : scene.remotes.get(id)?.sprite),
        throwPose: (id) => {
          const r = scene.remotes.get(id);
          if (r) scene.playAct(r.sprite, r.skin, r.facing);
        },
        mySession: () => room.sessionId,
        rumble: () => rumble(0.3, 0.6, 140),
      },
      m,
    );
  });
  on(MESSAGE.smelting, (m: SmeltingMessage) => scene.craft.setSmelting(m.jobs));
  on(MESSAGE.sleep, () => scene.sleepFade());
  // 든든한 아침: 머리 위로 글자가 떠오름
  on(MESSAGE.breakfast, (m: BreakfastMessage) => {
    floatText(
      scene,
      scene.sprite.x,
      scene.sprite.y,
      m.weatherMatch ? '날씨 딱 맞는 아침!' : '든든한 아침!',
      '#ffe38a',
    );
    audio.play('harvest');
  });
  on(MESSAGE.mail, (m: MailMessage) => {
    if (m.letters) scene.mail.set(m.letters);
    if (m.sent) scene.mail.sent();
  });
  on(MESSAGE.mailbox, (m: MailboxMessage) => scene.onMailbox(m.unread));
  on(MESSAGE.harvest, (m: HarvestMessage) => scene.harvestView?.set(m));
  on(MESSAGE.starlight, (m: HarvestMessage) => scene.starlightView?.set(m));
  on(MESSAGE.blossom, (m: HarvestMessage) => scene.blossomView?.set(m));
  on(MESSAGE.seaside, (m: HarvestMessage) => scene.seasideView?.set(m));
  // 마을 낚시 대회 순위 (HUD 한 줄 — 내 이름으로 내 등수를 찾음)
  on(MESSAGE.derby, (m: DerbyMessage) =>
    scene.registry.set('derby', { ...m, me: scene.session.character?.name }),
  );
  // 입장 직후 서버가 보낸 수는 핸들러를 등록하기 전이면 놓침 → 다시 요청
  room.send(MESSAGE.mailbox);
  const onWorld = () => {
    scene.registry.set('world', {
      day: state.day,
      weather: state.weather,
      sky: state.sky ?? '',
    } satisfies WorldStatus);
    scene.refreshNodes();
    // 어린 나무가 다 자랐는지 (날짜가 바뀌면 열매나무로)
    scene.decorView.setDay(state.day);
    scene.decorView.setWeather(state.weather);
    scene.winterView?.show(state.weather === 'snow');
    // 눈 오는 날 언 물 위는 걸을 수 있고 미끄러움 (shared ice.ts, 서버와 같은 칸)
    scene.ice = isFrozenWater(scene.mapId, state.weather as Weather)
      ? iceMask(scene.mapData)
      : null;
    // 오늘 생일인 주민이 있으면 광장 생일 잔치 (residents.ts)
    scene.party?.show(birthdaysOn(state.day).length > 0);
    // 계절 축제: 날짜가 바뀌면 다시 물어봄 (시작·끝)
    if (scene.harvestView) room.send(MESSAGE.harvest);
    if (scene.starlightView) room.send(MESSAGE.starlight);
    if (scene.blossomView) room.send(MESSAGE.blossom);
    if (scene.seasideView) room.send(MESSAGE.seaside);
    // 낚시 대회: 맵에 들어올 때·날짜가 바뀔 때 다시 물어봄 (시작·끝은 서버가 모두에게 알림)
    room.send(MESSAGE.derby);
    // 눈 오는 날 섬에 오면 하루 한 번: 눈덩이 뭉치는 법 (눈사람 재료)
    if (
      state.weather === 'snow' &&
      scene.mapId === 'farm' &&
      scene.registry.get('snowTipDay') !== state.day
    ) {
      scene.registry.set('snowTipDay', state.day);
      scene.game.events.emit('notice', {
        text: '눈이 와요! 맨손(빈 칸)으로 빈 땅에 서서 쓰면 눈덩이를 뭉쳐요. 작업대에서 눈사람을 만들 수 있어요.',
        kind: 'info',
      } satisfies NoticeMessage);
    }
  };
  $.listen('day', onWorld, true);
  $.listen('weather', onWorld, true);
  $.listen('sky', onWorld, true);
  // 광장 첫 등불 나무: 마을 이야기를 마친 사람 수
  if (scene.lanternTree)
    $.listen(
      'lanterns',
      () => scene.lanternTree?.set((room.state as { lanterns?: number }).lanterns ?? 0),
      true,
    );
  // 잎등: 그날 밤 마을이 띄운 수 (5·10·20에 나무가 밝아짐)
  if (scene.lanternTree)
    $.listen(
      'leafTonight',
      () =>
        scene.lanternTree?.setTonight((room.state as { leafTonight?: number }).leafTonight ?? 0),
      true,
    );
  // 광장 나무 계절 등불: 마을 이야기 3부를 마친 사람 수
  if (scene.lanternTree)
    $.listen(
      'seasonLanterns',
      () =>
        scene.lanternTree?.setSeasonal(
          (room.state as { seasonLanterns?: number }).seasonLanterns ?? 0,
        ),
      true,
    );
  // 농장: 룸이 알려 준 섬이 그린 섬과 다르면 그 섬으로 다시 (시드를 모르고 들어온 친구 농장 등)
  if (scene.mapId === 'farm')
    $.listen(
      'island',
      () => {
        const seed = (room.state as { island?: string }).island;
        if (!seed || seed === scene.island || scene.leaving) return;
        scene.travel({ ...scene.lastData, island: seed });
      },
      true,
    );
  // 섬: 주인 집 겉모습 (공사 비계·넓힌 집)
  if (scene.mapId === 'farm') {
    const exterior = () => {
      const st = room.state as {
        houseLevel?: number;
        houseBuilding?: boolean;
        houseLook?: string;
        ownerName?: string;
        plateText?: string;
      };
      scene.houseExterior?.update(
        st.houseLevel ?? 0,
        !!st.houseBuilding,
        st.houseLook ?? '',
        st.ownerName ?? '',
        st.plateText ?? '',
      );
    };
    $.listen('houseLevel', exterior, true);
    $.listen('houseBuilding', exterior, true);
    $.listen('houseLook', exterior, true);
    $.listen('ownerName', exterior, true);
    $.listen('plateText', exterior, true);
  }
  // 집 안: 룸이 알려 준 집 단계가 그린 것과 다르면 그 너비로 다시 (친구 집에 처음 들어옴·공사가 막 끝남)
  if (scene.mapId === 'house')
    $.listen(
      'houseLevel',
      () => {
        const lv = (room.state as { houseLevel?: number }).houseLevel ?? 0;
        if (lv === scene.houseLevel || scene.leaving) return;
        // 다시 들어갈 때는 "어디서 왔는지" 없이 (같은 집 안에서 다시 그리는 것 — 내 집은 서 있던 자리)
        const next = { ...scene.lastData, houseLevel: lv };
        delete next.from;
        scene.travel(next);
      },
      true,
    );
  // 집 안: 작은 방 대들보 (상량한 날·주인 이름)
  if (scene.mapId === 'house') {
    const beam = () => {
      const st = room.state as { houseRaised?: number; ownerName?: string };
      scene.houseBeam?.update((st.houseRaised ?? 0) - 1, st.ownerName ?? '');
    };
    $.listen('houseRaised', beam, true);
    $.listen('ownerName', beam, true);
  }
  // 집 안: 주인이 고른 벽지·바닥 (잡화점에서 바꾸면 바로)
  if (scene.houseLayers.length) {
    $.listen('wall', () => scene.paintHouse(), true);
    $.listen('floor', () => scene.paintHouse(), true);
  }
  // 운영자 명령 결과: 채팅창에 여러 줄
  on(MESSAGE.gmReply, (m: GmReplyMessage) => {
    for (const line of m.lines) scene.social.chat.system(line, m.kind === 'error' ? 'error' : 'gm');
  });
  // 운영자가 다른 맵으로 옮김 (소환·구출·가기)
  on(MESSAGE.adminMove, (m: AdminMoveMessage) => {
    if (scene.leaving || !isMapId(m.map)) return;
    scene.travel({ map: m.map, ...(m.owner ? { owner: m.owner } : {}) });
  });
  on(MESSAGE.notice, (n: NoticeMessage) => {
    const logged = n.kind === 'social' || n.kind === 'town';
    // 채팅창에도 남는 알림은 HUD가 길면 한 줄로 줄여 보여 줌 (ui/noticeStack.ts)
    scene.game.events.emit('notice', { ...n, logged } satisfies HudNotice);
    const sound: Partial<Record<NoticeMessage['kind'], SfxName>> = {
      error: 'error',
      harvest: 'harvest',
      social: 'bell',
      town: 'fanfare',
    };
    // 숙련도 레벨업·주민과 더 친해짐은 전용 소리 (마을 소식 팡파르 대신)
    const s = n.text.includes('숙련도 Lv')
      ? 'levelup'
      : n.text.includes('더 친해졌어요')
        ? 'heart'
        : sound[n.kind];
    if (s) audio.play(s);
    if (logged) scene.social.chat.system(n.text);
  });
  // 친구 농장이면 "OO의 농장", 주인이 접속하지 않았으면 "· 구경만", 농장이면 섬 별점 "★★★☆☆"
  const ownerLabel = () => {
    const st = room.state as {
      ownerName?: string;
      ownerAway?: boolean;
      islandStars?: number;
      islandPoints?: number;
    };
    const stars = scene.mapId === 'farm' && st.islandStars ? ` · ${starText(st.islandStars)}` : '';
    if (isOwnedMap(scene.mapId) && scene.owner && st.ownerName) {
      const place = `${st.ownerName}의 ${scene.mapId === 'house' ? '집' : '농장'}${stars}`;
      scene.registry.set('mapLabel', st.ownerAway ? `${place} · 주인 없음(구경만)` : place);
    } else if (scene.mapId === 'farm') {
      scene.registry.set('mapLabel', `${MAP_NAMES.farm}${stars}`);
      // 내 섬: HUD에 점수·다음 별까지
      scene.registry.set(
        'islandStars',
        st.islandStars
          ? {
              stars: st.islandStars,
              points: st.islandPoints ?? 0,
              next: STAR_THRESHOLDS[st.islandStars] ?? null,
            }
          : null,
      );
    }
  };
  $.listen('ownerName', ownerLabel, true);
  $.listen('ownerAway', ownerLabel, true);
  $.listen('islandStars', ownerLabel, true);
  $.listen('islandPoints', ownerLabel, true);
  // 황금섬: 내 섬의 워프 / 황금섬에서 남은 시간 (HUD)
  $.listen(
    'goldenWarp',
    () => scene.showGoldenWarp((room.state as { goldenWarp?: string }).goldenWarp ?? ''),
    true,
  );
  $.listen(
    'goldenUntil',
    () =>
      scene.registry.set('goldenUntil', (room.state as { goldenUntil?: number }).goldenUntil ?? 0),
    true,
  );
  scene.social.attach({
    room,
    bubble: (session, text) => scene.showBubble(session, text),
    emote: (session, id) => scene.showEmote(session, id),
    visitFarm: (friend, map) => {
      if (scene.leaving) return;
      scene.travel({
        map,
        from: 'town',
        owner: friend.accountId,
        ...(friend.island ? { island: friend.island } : {}),
      });
    },
    mine: () => ({ slots: scene.inv.slots, gold: scene.inv.gold, selected: scene.inv.selected }),
    dev: (command) => room.send(MESSAGE.dev, { command }),
    flyTo: (go) => {
      if (scene.leaving) return;
      // 비행기 연출 뒤 그 섬의 마을 문(비행장) 옆에 내림
      void flyPlane(`${go.ownerName}님의 섬으로 날아가는 중…`).then(() => {
        if (!scene.leaving)
          scene.travel({ map: 'farm', from: 'town', owner: go.owner, island: go.island });
      });
    },
    canKick: () => isOwnedMap(scene.mapId) && !scene.owner,
  });
  on(MESSAGE.inventory, (m: InventoryMessage) => {
    scene.inv.setFull(m);
    scene.firstSteps?.shipping(m.shipping, false);
  });
  on(MESSAGE.guestbook, (m: GuestbookMessage) => {
    scene.guestbook?.set(m);
    scene.guestbookLabel?.setText(`방명록 ♥${m.likes}`);
  });
  on(MESSAGE.projects, (m: ProjectsMessage) => scene.onProjects(m));
  on(MESSAGE.prettyIslands, (m: PrettyIslandsMessage) => scene.board.setPretty(m));
  on(MESSAGE.requests, (m: RequestsMessage) => scene.board.setRequests(m));
  on(MESSAGE.residentTalk, (m: ResidentTalkMessage) => {
    // 말은 나에게만 옴 → 주민이 내 쪽으로 돌아서서 몸짓
    scene.spawnView.say(m.id, m.text, () => scene.curr);
    if (m.chat) scene.residentChat.open(m.text, m.chat);
  });
  // 단짝 이웃 약속의 하루: 그림 창은 새 화면(Godot)에만 — 여기서는 고르기 창과 알림으로 이어감
  on(MESSAGE.palScene, (m: PalSceneMessage) =>
    scene.residentChat.open(`${m.place} — ${[...m.lines, m.question].join(' ')}`, {
      residentId: m.residentId,
      heart: 0,
      options: m.options,
      q: m.q,
    }),
  );
  on(MESSAGE.palSceneEnd, (m: PalSceneEndMessage) =>
    scene.game.events.emit('notice', {
      text: m.lines.join(' '),
      kind: 'town',
      logged: true,
    } satisfies HudNotice),
  );
  on(MESSAGE.residents, (m: ResidentsMessage) => {
    scene.collection.setResidents(m);
    scene.trade.setResidents(m);
    scene.firstSteps?.residents(m.bonds);
  });
  // 마을 축제: HUD 남은 시간, 광장 장식(마을에서만), 게시판 축제 탭
  on(MESSAGE.festival, (m: FestivalMessage) => {
    // 모두에게 보내는 순위에는 내 출품이 없으니 이전 것을 지킴
    const prev = scene.registry.get('festival') as FestivalMessage | undefined;
    const msg = m.mine || !prev?.mine || !m.festival ? m : { ...m, mine: prev.mine };
    scene.registry.set('festival', msg);
    scene.board.setFestival(msg);
    scene.festivalDecor?.show(scene.mapId === 'town' && !!msg.festival?.active);
  });
  room.send(MESSAGE.festival);
  room.send(MESSAGE.residents);
  on(MESSAGE.gathered, (m: GatheredMessage) => scene.onGathered(m));
  on(MESSAGE.act, (m: ActMessage) => {
    const r = scene.remotes.get(m.session);
    // 모르는 모양(서버가 더 새 버전)은 맨손
    const pose = TOOL_POSES.includes(m.pose as ToolPose) ? (m.pose as ToolPose) : 'hand';
    if (r && !r.moving) scene.playAct(r.sprite, r.skin, r.facing, pose);
  });
  on(MESSAGE.fishStart, (m: FishStartMessage) => scene.onFishStart(m));
  on(MESSAGE.fishEnd, (m: FishEndMessage) => {
    scene.fishing = null;
    audio.play(m.caught ? 'catch' : 'miss');
    if (m.caught) rumble(0.4, 0.8, 250);
    scene.fishingUi.result(m.caught, m.itemId, m.size, m.record);
    if (m.caught) scene.fishingFx.caught(m.itemId, { x: scene.sprite.x, y: scene.sprite.y });
    // 크기 기록을 넘으면 머리 위에 "새 기록!" (잡은 물고기가 날아온 뒤)
    if (m.caught && m.record && m.size)
      scene.time.delayedCall(450, () =>
        floatText(
          scene,
          scene.sprite.x,
          scene.sprite.y - 8,
          `새 기록! ${sizeLabel(m.size!)}`,
          '#ffd84a',
        ),
      );
    else scene.fishingFx.escaped();
  });
  on(MESSAGE.gatherHit, (m: GatherHitMessage) => scene.onGatherHit(m));
  on(MESSAGE.skills, (m: SkillsMessage) => {
    scene.skills.set(m.xp);
    scene.trade.refresh();
    scene.firstSteps?.skills(m.xp);
  });
  // 섬 이사 끝: 다음에 내 농장에 갈 때 새 섬을 바로 그리게
  on(MESSAGE.islandMoved, (m: { island: string }) => {
    if (scene.session.character) scene.session.character.island = m.island;
  });
  // 오늘의 귀한 것 (hello·06시·팔 때 서버가 보냄): 팔기 창 값·게시판 시세 탭
  on(MESSAGE.market, (m: MarketMessage) => {
    scene.trade.setMarket(m);
    scene.board.setMarket(m);
  });
  on(MESSAGE.houseStyle, (m: HouseStyleMessage) => {
    scene.houseStyle = m;
    scene.trade.refresh();
  });
  room.send(MESSAGE.houseStyle);
  on(MESSAGE.wardrobe, (m: WardrobeMessage) => {
    scene.wardrobe = m;
    scene.wardrobePanel.set(m);
    scene.trade.refresh();
  });
  room.send(MESSAGE.gathered);
  on(MESSAGE.collection, (m: CollectionMessage) => {
    scene.collection.set(m);
    // 가구 도감이 바뀌면 열린 가게의 세트 맞추기 도움·다시 사기 값도 바뀜 (가방 갱신이 먼저 와서 옛 도감으로 그렸을 수 있음)
    scene.trade.refresh();
  });
  on(MESSAGE.stargaze, (m: StargazeMessage) => scene.stargazeUi.show(m));
  // 누군가 잎등을 띄움 (마을): 그 자리에서 위로 — 차단한 사람 것은 흐리게
  on(MESSAGE.leafLantern, (m: LeafLanternMessage) => {
    const r = scene.remotes.get(m.sessionId);
    const dim = !!r && people.blocked.has(r.sprite.getData('name') as string);
    scene.lanternTree?.launch(m.x, m.y, m.season, dim, motion.reduced);
  });
  // 운영자 이벤트: HUD에 남은 시간 (맵을 옮겨도 registry에 남음)
  on(MESSAGE.event, (m: EventMessage) => scene.registry.set('event', m));
  room.send(MESSAGE.event);
  // 점검 예정: HUD에 카운트다운 (맵을 옮겨도 registry에 남음)
  on(MESSAGE.maintenance, (m: MaintenanceMessage) => scene.registry.set('maintenance', m));
  room.send(MESSAGE.maintenance);
  on(MESSAGE.critters, (m: CrittersMessage) => {
    scene.collection.setBonds(m.bonds);
    if (m.fed) scene.spawnView.heart(m.fed);
  });
  room.send(MESSAGE.critters);
  room.send(MESSAGE.wardrobe);
  room.send(MESSAGE.collection);
  room.send(MESSAGE.skills);
  room.send(MESSAGE.projects);
  on(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
    scene.inv.applyUpdate(m);
    scene.firstSteps?.shipping(m.shipping);
  });
  // 핸들러를 등록한 뒤 인벤토리를 요청 (입장 직후 서버가 보낸 것은 놓쳤을 수 있음)
  room.send(MESSAGE.inventory);
  on(MESSAGE.clock, (c: ClockMessage) => {
    scene.registry.set('clock', {
      worldEpochMs: welcome.worldEpochMs,
      clockOffsetMs: c.serverTimeMs - Date.now(),
    });
  });
  room.onLeave((code: number) => {
    if (scene.room !== room) return;
    scene.social.detach(room);
    scene.room = null;
    scene.pending = [];
    for (const id of [...scene.remotes.keys()]) scene.removeRemote(id);
    scene.setNet({ state: 'lost', players: 0 });
    const message =
      code === CLOSE_CODE.duplicateLogin
        ? '다른 곳에서 같은 계정으로 접속해서 이 화면의 연결을 끊었습니다.'
        : code === CLOSE_CODE.kicked
          ? '운영자가 접속을 끊었습니다. 진행은 저장되어 있어요.'
          : code === CLOSE_CODE.banned
            ? '운영자가 접속을 차단했습니다.'
            : code === CLOSE_CODE.maintenance
              ? '점검을 시작했어요. 진행은 저장되어 있어요. 잠시 뒤에 다시 접속해 주세요.'
              : code === CLOSE_CODE.visitorKicked
                ? '섬 주인이 나를 내보냈어요. 다시 접속하면 마을에서 시작해요.'
                : '서버와 연결이 끊겼습니다. 마지막 위치는 저장되어 있어요.';
    void showMessage(message, '다시 접속').then(() => location.reload());
  });
}
