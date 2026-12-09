// WorldScene 나눔: 낚시·채집·도구 쓰기 (WorldScene.ts에서 옮김)
import { keyBinds } from '../ui/keyBinds.ts';
import { rumble } from '../ui/gamepad.ts';
import {
  isOwnedMap,
  isDecorKind,
  decorDistance,
  TOOL_RANGE,
  MESSAGE,
  TILE_GID,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  createCatch,
  gatherAvailableIn,
  gatherFrame,
  gatherKind,
  groundOf,
  inToolRange,
  itemById,
  tileCenter,
  type FishResultMessage,
  type FishStartMessage,
  type GatherHitMessage,
  type SpawnHitMessage,
  GIANTS,
  type GatheredMessage,
  type GatherPoint,
  type NoticeMessage,
  type UseToolMessage,
  slidingOnIce,
  PHOTO_FRAME,
  decorTiles,
  isPhoto,
} from '@mmo/shared';
import { audio } from '../audio/engine.ts';
import { keepFramePhoto } from '../ui/photoText.ts';
import { nodeTexture } from '../world/nodeArt.ts';
import { ACT_BUFFER_MS, FISH_RESULT_TIMEOUT_MS, HEAD_DY } from './worldTypes.ts';
import { bufferedActOk, type HeldSlot } from './worldUse.ts';
import type { WorldScene } from './WorldScene.ts';

/** 낚싯대를 바라보는 물 칸에 던짐. 물고기·시드는 서버가 정함 */
export function cast(scene: WorldScene) {
  if (!scene.room || scene.leaving) return;
  const front = scene.facingTile();
  if (groundOf(scene.mapData, front.x, front.y) !== TILE_GID.WATER) {
    scene.game.events.emit('notice', {
      text: '물을 바라보고 던지세요.',
      kind: 'error',
    } satisfies NoticeMessage);
    return;
  }
  // 얼음 위에서 미끄러지는 중이면 (shared ice.ts) 멈춘 뒤에
  // 발 위치(curr, 서버와 같은 기준)로: 그림은 발보다 조금 위에 그려져서 얼음 가장자리에서 어긋남
  if (slidingOnIce(scene.grid, scene.ice, scene.curr, scene.vel)) {
    scene.game.events.emit('notice', {
      text: '미끄러지는 중에는 낚싯대를 던질 수 없어요. 멈춘 뒤에 던지세요.',
      kind: 'error',
    } satisfies NoticeMessage);
    return;
  }
  const now = performance.now();
  if (!scene.toolReady()) return;
  scene.lastToolAt = now;
  scene.castTile = front;
  scene.playAct(scene.sprite, scene.skin, scene.facing, 'rod');
  scene.room.send(MESSAGE.fishCast, { slot: scene.inv.selected, x: front.x, y: front.y });
}

export function onFishStart(scene: WorldScene, m: FishStartMessage) {
  scene.fishing = {
    start: m,
    phase: 'wait',
    biteAt: performance.now() + m.biteMs,
    game: null,
    toggles: [],
    holding: false,
  };
  scene.fishingUi.waiting(m.bait);
  const at = scene.castTile ?? scene.facingTile();
  scene.fishingFx.cast(at.x, at.y, m.biteMs, m.seed);
  audio.play('cast');
}

/** 서버와 같은 50ms 틱으로 미니게임 진행. 누르고 뗀 틱만 기록해서 끝나면 보냄 */
export function fishTick(scene: WorldScene) {
  const f = scene.fishing;
  if (!f) return;
  if (f.phase === 'sent') {
    // 판정이 오지 않으면 (연결이 끊기는 등) 걷기·사용이 막힌 채 남지 않게 그만
    if (performance.now() - (f.sentAt ?? 0) > FISH_RESULT_TIMEOUT_MS) scene.stopFishing(true);
    return;
  }
  if (f.phase === 'wait') {
    if (performance.now() < f.biteAt) return;
    f.phase = 'play';
    f.game = createCatch(f.start);
    audio.play('bite');
    rumble(0.6, 0.3, 180);
    scene.fishingFx.bite({ x: scene.sprite.x, y: scene.sprite.y - HEAD_DY });
  }
  const g = f.game!;
  const holding =
    keyBinds.isDown('use') ||
    // 휴대폰은 사용 버튼만 (Phaser는 조이스틱·버튼을 누른 손가락도 화면 누름으로 셈)
    (!scene.touch && scene.input.activePointer.isDown) ||
    !!scene.touch?.holding;
  if (holding !== f.holding) {
    f.holding = holding;
    f.toggles.push(g.state.tick);
  }
  g.step(holding);
  scene.fishingUi.draw(g.state, f.start.bar);
  // 물고기가 잡기 칸 밖이면 찌가 더 세게 흔들림
  scene.fishingFx.fight(
    g.state.fish >= g.state.barPos && g.state.fish <= g.state.barPos + f.start.bar,
  );
  if (g.state.done) {
    f.phase = 'sent';
    f.sentAt = performance.now();
    scene.fishingUi.judging();
    scene.room?.send(MESSAGE.fishResult, {
      castId: f.start.castId,
      toggles: f.toggles,
    } satisfies FishResultMessage);
  }
}

/** 채집 지점 그림 (플레이어마다 따로: 내가 오늘 채집했으면 그루터기·숨김) */
export function createNodes(scene: WorldScene) {
  scene.nodes = new Map();
  scene.gathered = new Set();
  for (const point of scene.info.gather) {
    const kind = gatherKind(point.kind);
    if (!kind) continue;
    const c = tileCenter(point);
    // 나무·바위·광맥 같은 것은 큰 그림 (world/nodeArt.ts)
    const art = nodeTexture(kind.frame);
    const sprite = scene.add
      .sprite(c.x, c.y + TILE_SIZE / 2, art.key, art.frame)
      .setOrigin(0.5, 1)
      .setDepth(c.y + 7);
    scene.nodes.set(point.id, { point, sprite });
  }
  scene.refreshNodes();
}

export function refreshNodes(scene: WorldScene) {
  const season = scene.gameTime().season;
  for (const [id, { point, sprite }] of scene.nodes) {
    const kind = gatherKind(point.kind)!;
    const done = scene.gathered.has(id);
    const empty = done || !gatherAvailableIn(kind, season);
    if (empty && kind.emptyFrame === undefined) sprite.setVisible(false);
    else {
      const art = nodeTexture(empty ? kind.emptyFrame! : gatherFrame(kind, season));
      sprite.setVisible(true);
      if (sprite.texture.key !== art.key) sprite.setTexture(art.key, art.frame);
      else sprite.setFrame(art.frame);
    }
  }
}

/** 지금 채집할 수 있는 지점: 바라보는 칸 먼저, 그다음 서 있는 칸 */
export function gatherTarget(scene: WorldScene): GatherPoint | undefined {
  if (scene.nodes.size === 0) return undefined;
  const season = scene.gameTime().season;
  const ok = (t: { x: number; y: number }) =>
    [...scene.nodes.values()].find(
      ({ point }) =>
        point.tileX === t.x &&
        point.tileY === t.y &&
        !scene.gathered.has(point.id) &&
        gatherAvailableIn(gatherKind(point.kind)!, season),
    )?.point;
  return ok(scene.facingTile()) ?? ok(scene.myTile());
}

/**
 * 도구 쿨다운이 끝났는지. 끝나기 직전(ACT_BUFFER_MS 안)에 누른 것은 버리지 않고 끝나는 순간 한 번 다시 실행
 * (줄지어 밭을 갈거나 물 줄 때 빠르게 눌러도 빠지지 않게)
 */
export function toolReady(scene: WorldScene): boolean {
  const wait = TOOL_COOLDOWN_MS - (performance.now() - scene.lastToolAt);
  if (wait <= 0) return true;
  if (wait <= ACT_BUFFER_MS) {
    scene.queuedAct?.remove();
    // 누른 때 든 칸·물건을 기억: 그사이 툴바를 바꿨으면 버림 (괭이로 누른 것이 음식 먹기·눈덩이 던지기로 되던 것)
    const queued = heldNow(scene);
    scene.queuedAct = scene.time.delayedCall(wait + 5, () => {
      scene.queuedAct = null;
      if (bufferedActOk(queued, heldNow(scene), scene.leaving || !!scene.fishing)) scene.retryAct();
    });
  }
  return false;
}

/** 지금 든 툴바 칸과 물건 */
const heldNow = (scene: WorldScene): HeldSlot => ({
  slot: scene.inv.selected,
  itemId: scene.inv.selectedItem()?.itemId ?? null,
});

/** 희귀 채집물 줍기 / 큰 나무 치기 (판정은 서버) */
export function hitSpawn(scene: WorldScene, id: string, kind: string) {
  if (!scene.room || scene.leaving) return;
  const now = performance.now();
  if (!scene.toolReady()) return;
  scene.lastToolAt = now;
  if (kind !== 'resident') scene.playAct(scene.sprite, scene.skin, scene.facing, scene.heldPose());
  if (kind === 'giant') audio.play(GIANTS[scene.mapId]?.tool === 'axe' ? 'chop' : 'mine');
  else if (kind === 'dig') audio.play('till');
  scene.room.send(MESSAGE.spawnHit, { id, slot: scene.inv.selected } satisfies SpawnHitMessage);
}

export function gather(scene: WorldScene, point: GatherPoint) {
  if (!scene.room || scene.leaving) return;
  const now = performance.now();
  if (!scene.toolReady()) return;
  scene.lastToolAt = now;
  scene.playAct(scene.sprite, scene.skin, scene.facing, scene.heldPose());
  scene.room.send(MESSAGE.gather, { pointId: point.id, slot: scene.inv.selected });
}

export function onGathered(scene: WorldScene, m: GatheredMessage) {
  if (m.reset) scene.gathered = new Set(m.pointIds);
  else for (const id of m.pointIds) scene.gathered.add(id);
  scene.refreshNodes();
}

/** 도끼·곡괭이로 한 번 침: 살짝 흔들기 */
export function onGatherHit(scene: WorldScene, m: GatherHitMessage) {
  const node = scene.nodes.get(m.pointId);
  if (!node) return;
  const tool = gatherKind(scene.info.gather.find((p) => p.id === m.pointId)?.kind)?.tool;
  audio.play(tool === 'axe' ? 'chop' : tool === 'pickaxe' ? 'mine' : 'rustle');
  scene.tweens.add({
    targets: node.sprite,
    x: node.sprite.x + 1,
    duration: 40,
    yoyo: true,
    repeat: 2,
  });
}

/** 도구 사용 요청. 결과(칸·기력)는 서버 상태로 돌아옴 */
export function useTool(scene: WorldScene, x: number, y: number) {
  if (!scene.room || scene.leaving) return;
  if (!isOwnedMap(scene.mapId)) {
    // 마을에서 괭이·물뿌리개·씨앗을 쓰면 아무 일도 없어 고장 난 줄 앎 → 왜 안 되는지 알려 줌
    const held = itemById(scene.inv.selectedItem()?.itemId);
    if (held?.tool || held?.kind === 'seed') {
      const notice: NoticeMessage = { text: '도구는 농장에서 쓸 수 있어요.', kind: 'error' };
      scene.game.events.emit('notice', notice);
    }
    return;
  }
  // 집 안: 가구를 들었거나 낫으로 가구를 바라볼 때만 (그 밖의 클릭은 아무 일 없음)
  if (scene.mapId === 'house' && !scene.houseAction()) return;
  const now = performance.now();
  if (!scene.toolReady()) return;
  const me = scene.myTile();
  const held = itemById(scene.inv.selectedItem()?.itemId);
  const near =
    held?.kind === 'decor' && isDecorKind(held.id)
      ? decorDistance(me.x, me.y, { x, y, kind: held.id }) <= TOOL_RANGE
      : inToolRange(me.x, me.y, x, y);
  if (!near) {
    const notice: NoticeMessage = { text: '너무 멀어요. 2칸 안으로 다가가세요.', kind: 'error' };
    scene.game.events.emit('notice', notice);
    return;
  }
  scene.lastToolAt = now;
  scene.playAct(scene.sprite, scene.skin, scene.facing, scene.heldPose());
  // 내 집 사진 액자를 낫으로 거둠: 걸려 있던 사진을 다음에 걸 사진으로 (옮겨 달 때 사진이 사라지지 않게)
  if (held?.tool === 'sickle' && scene.mapId === 'house' && !scene.owner) {
    const frame = scene.decorView
      .ofKind(PHOTO_FRAME)
      .find((f) => decorTiles(f).some(([tx, ty]) => tx === x && ty === y));
    if (frame?.label && isPhoto(frame.label)) keepFramePhoto(frame.label);
  }
  const msg: UseToolMessage = { slot: scene.inv.selected, x, y };
  scene.room.send(MESSAGE.useTool, msg);
}
