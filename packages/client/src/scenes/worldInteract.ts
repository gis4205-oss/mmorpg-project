// WorldScene 나눔: E 상호작용 — 가까운 지점·가구·상자·침대, 지점 힌트 (WorldScene.ts에서 옮김)
import { promptLabel } from '../ui/gamepad.ts';
import Phaser from 'phaser';
import {
  isOwnedMap,
  type SleepMessage,
  type DecorTurnMessage,
  type DecorPushMessage,
  canTurn,
  decorTiles,
  isFlowerBed,
  decorDistance,
  decorFoot,
  INTERACT_RANGE,
  MESSAGE,
  type GoldenMessage,
  TILE_SIZE,
  FARM_EXPANSIONS,
  itemById,
  tileCenter,
  type ProjectsMessage,
  type NoticeMessage,
  marketGrid,
  fishById,
  isTank,
  isFavVase,
  bouquetColor,
  type Weather,
  PHOTO_FRAME,
  isPhoto,
  type PhotoFrameMessage,
  type PhotoLikeMessage,
  lanternTreeLit,
  leafProblem,
  nearLeafTree,
} from '@mmo/shared';
import { framePhoto } from '../ui/photoText.ts';
import { flyPlane } from '../ui/plane.ts';
import { audio } from '../audio/engine.ts';
import { campfireLit } from '../world/campfire.ts';
import { teaStallOpen } from '../world/teaStall.ts';
import type { WorldScene } from './WorldScene.ts';
import { talkPick } from './worldUse.ts';
import { lightLevel } from '../world/ambience.ts';
import { keeperSay } from '../world/shopView.ts';

/** 지금 서 있는 곳에서 닿는 상호작용 지점: 바라보는 칸의 지점이 먼저, 그다음 가까운 순
 * (목록 앞 지점이 먼저 열려 출하함을 보고 E를 눌렀는데 화덕이 열리던 것) */
export function nearSpot(scene: WorldScene) {
  const me = scene.myTile();
  const front = scene.facingTile();
  const dist = (p: { tileX: number; tileY: number }, t: { x: number; y: number }) =>
    Math.max(Math.abs(p.tileX - t.x), Math.abs(p.tileY - t.y));
  const near = scene.spots.filter(
    (p) =>
      (p.mode !== 'merchant' || scene.merchantHere()) &&
      (p.mode !== 'tea' || !!scene.teaStall?.open) &&
      dist(p, me) <= INTERACT_RANGE,
  );
  return (
    near.find((p) => dist(p, front) === 0) ??
    near.reduce<(typeof near)[number] | undefined>(
      (best, p) =>
        !best ||
        dist(p, me) < dist(best, me) ||
        (dist(p, me) === dist(best, me) && dist(p, front) < dist(best, front))
          ? p
          : best,
      undefined,
    )
  );
}

/** 내 집·내 농장에서 바로 앞 칸의 가구·꾸미기 (꾸미기를 들고 있으면 놓기가 먼저라 없음) */
export function furnitureTarget(scene: WorldScene) {
  if (!isOwnedMap(scene.mapId) || scene.owner) return undefined;
  if (itemById(scene.inv.selectedItem()?.itemId)?.kind === 'decor') return undefined;
  const front = scene.facingTile();
  const d = scene.decorView.furnitureAt(front.x, front.y);
  return d ? { ...d, front } : undefined;
}

/** 바로 앞의 돌릴 수 있는 가구 */
export function turnTarget(scene: WorldScene) {
  const d = scene.furnitureTarget();
  return d && (canTurn(d.kind) || isFlowerBed(d.kind)) ? d : undefined;
}

/** 바라보는 가구를 그쪽으로 한 칸 밀기 (서버가 자리를 보고 옮겨 줌) */
export function pushFurniture(scene: WorldScene) {
  const t = scene.furnitureTarget();
  if (!t || !scene.room) return;
  scene.room.send(MESSAGE.decorPush, {
    x: t.front.x,
    y: t.front.y,
    dir: scene.facing,
  } satisfies DecorPushMessage);
}

/** 내 집에서 바라보는 벽의 물고기 탁본 (E로 다음 물고기) */
export function printTarget(scene: WorldScene) {
  if (scene.mapId !== 'house' || scene.owner) return undefined;
  const front = scene.facingTile();
  return scene.decorView.ofKind('fish_print').find((d) => d.x === front.x && d.y === front.y);
}

/**
 * Space로 무언가를 넣는 내 꾸미기: 집에서 물고기를 들고 바라보는 어항, 집·섬에서 색 꽃다발을 들고
 * 바라보는 답례 꽃병 (꽂기)
 */
export function tankTarget(scene: WorldScene) {
  if (!isOwnedMap(scene.mapId) || scene.owner) return undefined;
  const held = scene.inv.selectedItem()?.itemId ?? '';
  const front = scene.facingTile();
  const d = scene.decorView.furnitureAt(front.x, front.y);
  if (!d) return undefined;
  if (isFavVase(d.kind) && bouquetColor(held) > 0) return d;
  if (scene.mapId !== 'house' || !fishById(held)) return undefined;
  return isTank(d.kind) ? d : undefined;
}

/** 바라보는 벽의 사진 액자: 내 집이면 E로 마지막에 찍은 사진 걸기, 남의 집이면 사진이 걸린 액자에 ♥ (guest) */
export function photoFrameTarget(scene: WorldScene) {
  if (scene.mapId !== 'house') return undefined;
  const front = scene.facingTile();
  const d = scene.decorView
    .ofKind(PHOTO_FRAME)
    .find((f) => decorTiles(f).some(([x, y]) => x === front.x && y === front.y));
  if (!d) return undefined;
  const guest = !!scene.owner;
  if (guest && !isPhoto(d.label)) return undefined;
  return { ...d, front, guest };
}

/** 바라보는 가구 돌리기·탁본 물고기 바꾸기·액자에 사진 걸기 (서버가 판정). 할 것이 없으면 false */
export function turnFurniture(scene: WorldScene): boolean {
  if (!scene.room) return false;
  const t = scene.turnTarget();
  const frame = t ? undefined : photoFrameTarget(scene);
  if (frame?.guest) {
    scene.room.send(MESSAGE.photoLike, {
      x: frame.front.x,
      y: frame.front.y,
    } satisfies PhotoLikeMessage);
    return true;
  }
  if (frame) {
    const photo = framePhoto();
    if (!photo)
      scene.game.events.emit('notice', {
        text: '먼저 P로 사진을 찍어 주세요. 마지막에 찍은 사진이 액자에 걸려요.',
        kind: 'info',
      });
    else
      scene.room.send(MESSAGE.photoFrame, {
        x: frame.front.x,
        y: frame.front.y,
        photo,
      } satisfies PhotoFrameMessage);
    return true;
  }
  const print = t ? undefined : printTarget(scene);
  const at = t ? t.front : print;
  if (!at) return false;
  scene.room.send(MESSAGE.decorTurn, { x: at.x, y: at.y } satisfies DecorTurnMessage);
  return true;
}

/** 내 집에서 바로 옆(1칸)의 침대: 바라보는 침대가 먼저 */
export function nearBed(scene: WorldScene) {
  if (scene.mapId !== 'house' || scene.owner) return undefined;
  const beds = scene.decorView.ofKind('bed');
  const front = scene.facingTile();
  const me = scene.myTile();
  return (
    beds.find((b) => decorDistance(front.x, front.y, b) === 0) ??
    beds.find((b) => decorDistance(me.x, me.y, b) <= 1)
  );
}

/** 잠: 화면 전체(밤 불빛·UI 포함)가 어두워졌다가 밝아짐 */
export function sleepFade() {
  const veil = document.createElement('div');
  veil.className = 'sleep-veil';
  veil.textContent = 'Z z z';
  document.body.append(veil);
  requestAnimationFrame(() => veil.classList.add('on'));
  window.setTimeout(() => veil.classList.remove('on'), 1500);
  window.setTimeout(() => veil.remove(), 2400);
}

/** 내 농장에서 바라보는(없으면 바로 옆) 보관 상자 */
export function nearChest(scene: WorldScene) {
  if (!isOwnedMap(scene.mapId) || scene.owner) return undefined;
  const chests = scene.decorView.chests();
  if (chests.length === 0) return undefined;
  const front = scene.facingTile();
  const me = scene.myTile();
  return (
    chests.find((c) => c.x === front.x && c.y === front.y) ??
    chests.find((c) => Math.max(Math.abs(c.x - me.x), Math.abs(c.y - me.y)) <= 1)
  );
}

/**
 * 말 걸기 키가 닿는 것: 바로 옆(1칸) 주민과 가까운 지점(우편함·상점 …) 중 하나.
 * 바라보는 쪽이 먼저, 그다음 더 가까운 쪽, 같으면 주민 (주민 옆에서 E를 눌렀는데 광장 우편함이 열리던 것)
 */
export function talkTarget(
  scene: WorldScene,
):
  | { kind: 'resident'; id: string; name: string; x: number; y: number }
  | { kind: 'spot'; spot: NonNullable<ReturnType<WorldScene['nearSpot']>> }
  | null {
  const me = scene.myTile();
  const front = scene.facingTile();
  const res = scene.spawnView.target(me.x, me.y, 'resident', front);
  const spot = scene.nearSpot();
  if (!res) return spot ? { kind: 'spot', spot } : null;
  const resident = { kind: 'resident' as const, id: res.id, name: res.name, x: res.x, y: res.y };
  if (!spot) return resident;
  const pick = talkPick(
    me,
    front,
    { x: res.tileX, y: res.tileY },
    { x: spot.tileX, y: spot.tileY },
  );
  return pick === 'resident' ? resident : { kind: 'spot', spot };
}

export function interact(scene: WorldScene) {
  if (scene.trade.mode) return scene.trade.close();
  if (scene.board.open) return scene.board.close();
  if (scene.craft.station) return scene.craft.close();
  if (scene.chest.at) return scene.chest.close();
  if (scene.mail.open) return scene.mail.close();
  if (scene.guestbook?.open) return scene.guestbook.close();
  // 내 집에서 바라보는 가구가 돌릴 수 있는 것이면 돌리기 (바로 앞이라 가장 분명한 뜻)
  if (scene.turnFurniture()) return;
  const chest = scene.nearChest();
  if (chest && scene.room) {
    scene.room.send(MESSAGE.chestOpen, { x: chest.x, y: chest.y });
    return;
  }
  // 내 집 침대: 자기 (밤인지·오늘 잤는지는 서버가 알려 줌)
  const bed = scene.nearBed();
  if (bed && scene.room) {
    scene.room.send(MESSAGE.sleep, { x: bed.x, y: bed.y } satisfies SleepMessage);
    return;
  }
  const target = talkTarget(scene);
  if (!target || !scene.room) return;
  // 주민: 사용 키와 같은 말 걸기 (들고 있는 것은 생일 선물 판정에 씀)
  if (target.kind === 'resident') return scene.hitSpawn(target.id, 'resident');
  const spot = target.spot;
  if (spot.mode === 'board') {
    scene.board.show();
    scene.room.send(MESSAGE.projects);
    scene.room.send(MESSAGE.requests);
  } else if (spot.mode === 'tea') {
    // 처마 찻집: 계절 차 한 잔·빈 의자에 앉기를 고르는 창 (골드·기력·하루 한 번은 서버가 판정하고 알림으로 답함)
    scene.teaPanel.open(
      scene.gameTime().season,
      scene.collection.teaStamps,
      scene.collection.teaRewarded,
    );
  } else if (spot.mode === 'campfire') {
    // 바닷가 모닥불: 굽기는 불이 붙어 있을 때만 (서버도 같은 규칙으로 다시 확인), 앉기는 언제나
    scene.craft.open('campfire', !!scene.campfire?.isLit);
  } else if (spot.mode === 'stove' || spot.mode === 'workbench') {
    scene.craft.open(spot.mode);
    if (spot.mode === 'workbench') scene.room?.send(MESSAGE.smelting);
  } else if (spot.mode === 'mailbox') {
    scene.mail.show();
    scene.room.send(MESSAGE.mailOpen);
  } else if (spot.mode === 'guestbook') {
    scene.guestbook?.show();
    scene.room.send(MESSAGE.guestbook);
  } else if (spot.mode === 'airport') {
    if (scene.leaving) return;
    void flyPlane('마을로 날아가는 중…').then(() => {
      if (!scene.leaving) scene.travel({ map: 'town', from: 'farm' });
    });
  } else if (spot.mode === 'dock') {
    scene.room.send(MESSAGE.golden, { action: 'leave' } satisfies GoldenMessage);
  } else {
    const weather =
      (scene.room?.state as { weather?: Weather } | undefined)?.weather ??
      (scene.registry.get('world') as { weather?: Weather } | undefined)?.weather;
    scene.trade.open(spot.mode, scene.gameTime(), spot.keeper, weather);
    // 가게 주인이 머리 위로도 한마디 (shopView.ts)
    if (spot.keeper && scene.trade.greeting) keeperSay(scene, spot.keeper, scene.trade.greeting);
    // 심부름 이야기 칸은 주민 친밀도로 그림 — 열 때마다 새로 받음 (오전 6시가 지나 다음 장이 열렸을 수 있음)
    if (spot.keeper) scene.room?.send(MESSAGE.residents);
  }
}

/** "E" 안내 표시, 멀어지면 창 닫기, 해금·주말에 따라 장터·상인 보이기 */
let shownTalk = '';
export function updateSpots(scene: WorldScene) {
  // 키보드 ↔ 패드를 바꿔 쓰면 머리 위 안내 글자도 (E ↔ X)
  const talk = promptLabel('talk');
  if (talk !== shownTalk) {
    shownTalk = talk;
    for (const h of [...scene.spots.map((p) => p.hint), scene.chestHint, scene.bedHint]) {
      const suffix = (h.getData('suffix') as string | undefined) ?? '';
      h.setText(talk + (suffix ? ` ${suffix}` : ''));
    }
  }
  const near = scene.ready ? scene.nearSpot() : undefined;
  const busy =
    !!scene.trade.mode ||
    scene.board.open ||
    !!scene.craft.station ||
    !!scene.chest.at ||
    scene.mail.open ||
    !!scene.guestbook?.open;
  // 바라보는 내 가구·꾸미기: "E 돌리기 · Q 밀기" (침대 "E 자기", 상자 "E 열기", 휴대폰은 밀기 버튼)
  const furn = scene.ready && !busy ? scene.furnitureTarget() : undefined;
  const turn = furn && (canTurn(furn.kind) || isFlowerBed(furn.kind)) ? furn : undefined;
  // 벽의 물고기 탁본 "E 물고기 바꾸기" (E가 탁본에 먼저 감 → 상자·침대 안내는 숨김), 물고기를 들고 어항 "Space 넣기"
  const print = scene.ready && !busy && !furn ? printTarget(scene) : undefined;
  const frame = scene.ready && !busy && !furn && !print ? photoFrameTarget(scene) : undefined;
  const tank = furn && tankTarget(scene) ? furn : undefined;
  const chest = scene.ready && !turn && !print ? scene.nearChest() : undefined;
  const bed = scene.ready && !chest && !turn && !print ? scene.nearBed() : undefined;
  const bedInFront = !!bed && furn?.kind === 'bed';
  const chestInFront =
    !!chest && furn?.kind === 'chest' && furn.x === chest.x && furn.y === chest.y;
  // 말 걸기 키가 갈 곳: 주민이 더 가까우면 지점 안내 대신 주민 안내
  const tt = scene.ready && !busy ? talkTarget(scene) : null;
  const hintSpot = tt?.kind === 'spot' ? tt.spot : undefined;
  for (const p of scene.spots)
    p.hint.setVisible(p === hintSpot && !chest && !bed && !furn && !print);
  scene.chestHint.setVisible(!!chest && !busy && !chestInFront);
  scene.bedHint.setVisible(!!bed && !busy && !bedInFront);
  const label = print
    ? `${talk} 물고기 바꾸기`
    : frame
      ? `${talk} ${frame.guest ? '♥ 남기기' : '사진 걸기'}`
      : [
          tank
            ? `${scene.touch ? '사용' : promptLabel('use')} ${isFavVase(tank.kind) ? '꽂기' : '넣기'}`
            : '',
          turn
            ? `${talk} ${turn.kind === 'snowman' ? '꾸미기' : isFlowerBed(turn.kind) ? '꽃 색' : '돌리기'}`
            : bedInFront
              ? `${talk} 자기`
              : chestInFront
                ? `${talk} 열기`
                : '',
          scene.touch ? '' : `${promptLabel('push')} 밀기`,
        ]
          .filter(Boolean)
          .join(' · ');
  const hintAt = furn ?? print ?? frame;
  scene.turnHint.setVisible(!!hintAt && label !== '');
  scene.touch?.setPush(!!furn);
  if (hintAt) {
    const [w] = decorFoot(hintAt.kind, hintAt.rot);
    if (scene.turnHint.text !== label) scene.turnHint.setText(label);
    scene.turnHint.setPosition((hintAt.x + w / 2) * TILE_SIZE, hintAt.y * TILE_SIZE - 10);
  }
  if (bed) scene.bedHint.setPosition((bed.x + 1) * TILE_SIZE, bed.y * TILE_SIZE - 10);
  // 손이 닿는 땅 파기 자리·반짝이는 자리·동물·큰 나무: "Space 다람쥐", 주민: "E 너울"
  const me = scene.myTile();
  const sp =
    tt?.kind === 'resident'
      ? tt
      : scene.ready && !busy && !hintSpot && !chest
        ? scene.spawnView.target(me.x, me.y)
        : null;
  scene.spawnHint.setVisible(!!sp);
  // 말 걸기 안내("E 빵집 보리")가 이름을 대신 보여 주면 주민 이름판은 숨김 (labelFade)
  scene.hintLabel = sp?.kind === 'resident' ? scene.spawnView.labelOf(sp.id) : null;
  if (sp) {
    const key = sp.kind === 'resident' ? talk : scene.touch ? '사용' : promptLabel('use');
    const text = `${key} ${sp.name}`;
    if (scene.spawnHint.text !== text) scene.spawnHint.setText(text);
    scene.spawnHint.setPosition(sp.x, sp.y);
  }
  if (chest) {
    const c = tileCenter({ tileX: chest.x, tileY: chest.y });
    scene.chestHint.setPosition(c.x, c.y - 4);
  }
  // 상자에서 멀어지면 닫기 (서버는 2칸까지 허락)
  const openChest = scene.chest.at;
  if (openChest) {
    const me = scene.myTile();
    const far =
      Math.max(Math.abs(openChest.x - me.x), Math.abs(openChest.y - me.y)) > INTERACT_RANGE;
    if (far || scene.decorView.at(openChest.x, openChest.y) !== 'chest') scene.chest.close();
  }
  // 가게는 연 주인에게서 멀어져도 닫음 (옆 가게 주인 앞이면 그 가게 창이 아님)
  if (
    scene.trade.mode &&
    (near?.mode !== scene.trade.mode || (near.keeper ?? null) !== (scene.trade.keeper?.id ?? null))
  )
    scene.trade.close();
  if (scene.board.open && near?.mode !== 'board') scene.board.close();
  if (scene.mail.open && near?.mode !== 'mailbox') scene.mail.close();
  if (scene.guestbook?.open && near?.mode !== 'guestbook') scene.guestbook.close();
  if (scene.craft.station && near?.mode !== scene.craft.station) scene.craft.close();
  const useKey = scene.touch ? '사용' : promptLabel('use');
  const heldId = scene.inv.selectedItem()?.itemId;
  scene.harvestView?.update(scene.myTile(), heldId, useKey);
  scene.starlightView?.update(scene.myTile(), heldId, useKey);
  scene.blossomView?.update(scene.myTile(), heldId, useKey);
  scene.seasideView?.update(scene.myTile(), heldId, useKey);
  const t = scene.gameTime();
  // 잎등 밤 (leafLantern.ts): 나무 2칸 안·21시부터·오늘 아직이면 안내 (서버가 다시 판정)
  if (scene.lanternTree) {
    const st = scene.room?.state as
      { leafNight?: boolean; lanterns?: number; weather?: Weather; day?: number } | undefined;
    const can =
      !!st?.weather &&
      nearLeafTree(scene.myTile()) &&
      leafProblem(
        t.hour,
        st.weather,
        !!st.leafNight,
        lanternTreeLit(st.lanterns ?? 0),
        scene.collection.leafDay() === st.day,
      ) === null;
    scene.lanternTree.updateLeaf(can, useKey);
  }
  // 계절 소풍 (picnic.ts): 소풍 중이면 돗자리, 요리를 들고 가까이·오늘 아직이면 안내 (서버가 다시 판정)
  if (scene.picnicView) {
    const st = scene.room?.state as
      { picnicDay?: boolean; picnicSpread?: number; weather?: Weather } | undefined;
    scene.picnicView.update(scene.myTile(), {
      hour: t.hour,
      weather: st?.weather,
      picnicDay: !!st?.picnicDay,
      spread: st?.picnicSpread ?? 0,
      heldId,
      doneToday: scene.collection.picnicDay() === t.absoluteDay,
      useKey,
    });
  }
  scene.stargazeView?.update(
    scene.myTile(),
    t,
    (scene.room?.state as { weather?: Weather } | undefined)?.weather,
    useKey,
    scene.collection.residentStarPending(),
  );
  scene.starlightView?.tick(scene.time.now, lightLevel(t.hour, t.minute));
  scene.lighthouse?.update(
    scene.time.now,
    lightLevel(t.hour, t.minute),
    scene.unlocks.includes('lighthouse'),
  );
  // 가까운 소리 (모닥불 타닥·물가 파도): 0.2초마다 내 칸으로 크기를 맞춤
  if (scene.time.now - scene.nearSoundsAt > 200) {
    scene.nearSoundsAt = scene.time.now;
    const me = scene.myTile();
    const near = scene.nearSounds?.levels(
      (me.x + 0.5) * TILE_SIZE,
      (me.y + 0.5) * TILE_SIZE,
      TILE_SIZE,
      scene.campfire?.isLit ? scene.campfire : null,
    );
    // 물가 파도는 비 와도 그대로 (바닷가 기본 파도 ambienceFor와 같음). 모닥불은 비 오면 꺼져서 소리도 없음
    audio.setNear(near?.fire ?? 0, near?.surf ?? 0);
  }
  // 날씨는 룸이 없을 때(끊김·입장 지연)도 HUD와 같은 마지막 값 (registry 'world')
  scene.campfire?.update(
    scene.time.now,
    lightLevel(t.hour, t.minute),
    campfireLit(
      t.hour,
      t.minute,
      (scene.room?.state as { weather?: Weather } | undefined)?.weather ??
        (scene.registry.get('world') as { weather?: Weather } | undefined)?.weather,
    ),
  );
  scene.teaStall?.update(
    scene.time.now,
    teaStallOpen(
      scene.mapId,
      t.hour,
      (scene.room?.state as { weather?: Weather } | undefined)?.weather ??
        (scene.registry.get('world') as { weather?: Weather } | undefined)?.weather,
    ),
  );
  const level = (scene.room?.state as { farmLevel?: number } | undefined)?.farmLevel ?? 0;
  scene.expansion.forEach((imgs, i) => {
    const on = level >= FARM_EXPANSIONS[i]!.level;
    if (imgs[0]?.visible !== on) for (const img of imgs) img.setVisible(on);
  });
  const open = scene.unlocks.includes('market');
  const here = scene.merchantHere();
  for (const o of scene.market) (o as Phaser.GameObjects.Image).setVisible(open);
  for (const o of scene.merchant) (o as Phaser.GameObjects.Image).setVisible(here);
  const bloom = scene.unlocks.includes('flowers');
  for (const o of scene.flowers) o.setVisible(bloom);
}

/** 안 읽은 편지 수: 우편함 깃발, 새로 늘었으면 알림 (맵을 옮겨도 registry에 남음) */
export function onMailbox(scene: WorldScene, unread: number) {
  const before = (scene.registry.get('mailUnread') as number | undefined) ?? 0;
  scene.registry.set('mailUnread', unread);
  scene.mailbox?.setFrame(unread > 0 ? 17 : 16);
  if (unread > before) audio.play('bell');
  if (unread > before)
    scene.game.events.emit('notice', {
      text: `편지가 ${unread}통 와 있어요. 광장 우편함에서 받아 보세요.`,
      kind: 'social',
    } satisfies NoticeMessage);
}

/** 게시판 내용 (기여가 생기면 서버가 모두에게 보냄) */
export function onProjects(scene: WorldScene, m: ProjectsMessage) {
  scene.unlocks = m.unlocks;
  // 장터 노점 카운터는 막힘 (서버와 같은 marketGrid)
  if (scene.mapId === 'town') scene.grid = marketGrid(scene.info, m.unlocks.includes('market'));
  scene.board.set(m);
}
