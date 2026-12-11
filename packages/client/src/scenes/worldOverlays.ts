// WorldScene 나눔: 말풍선·이모트·황금 워프·집 벽지 (WorldScene.ts에서 옮김)
import { tankTarget } from './worldInteract.ts';
import {
  MESSAGE,
  GOLDEN_WARP_REACH,
  type GoldenMessage,
  TILE_SIZE,
  emoteIndex,
  itemById,
  tileCenter,
  DEFAULT_HOUSE_STYLE,
  houseTileSwap,
  HOUSE_BASE_TILES,
  mapLayer,
  type EmoteId,
} from '@mmo/shared';
import { motion } from '../ui/motion.ts';
import { WORLD_FONT, worldTextSize, textResolution } from '../world/worldText.ts';
import { BUBBLE_MS, EMOTE_MS } from './worldTypes.ts';
import { boxOf, liftOverlaps, type Box } from '../world/declutter.ts';
import { HousePaint } from '../world/housePaint.ts';
import type { WorldScene } from './WorldScene.ts';

/** 내 섬의 황금 워프 그림 ("x,y,끝시각", 빈 문자열이면 없음) */
export function showGoldenWarp(scene: WorldScene, value: string) {
  scene.goldenWarp?.sprite.destroy();
  scene.goldenWarp?.label.destroy();
  scene.goldenWarp = null;
  const [x, y, until] = value.split(',').map(Number);
  const open = value !== '' && Number.isFinite(x) && Number.isFinite(y) && until! > Date.now();
  scene.registry.set('goldenWarpUntil', open && !scene.owner ? until : 0);
  if (!open) return;
  const c = tileCenter({ tileX: x!, tileY: y! });
  const sprite = scene.add
    .sprite(c.x, c.y + TILE_SIZE / 2, 'nodes', 25)
    .setOrigin(0.5, 1)
    .setDepth(c.y + 7);
  if (!motion.reduced)
    scene.tweens.add({
      targets: sprite,
      alpha: 0.65,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  const label = scene
    .nameLabel(scene.owner ? '황금 워프' : '황금 워프 (밟으면 출발)', '#ffd84a')
    .setPosition(c.x, c.y - 22)
    .setDepth(100000);
  scene.goldenWarp = { x: x!, y: y!, sprite, label };
}

/** 내 섬에서 황금 워프를 밟으면 서버에 알림 (서버가 자리·시간을 다시 확인) */
export function checkGoldenWarp(scene: WorldScene) {
  const w = scene.goldenWarp;
  if (!w || scene.owner || scene.leaving || !scene.room || scene.mapId !== 'farm') return;
  const me = scene.myTile();
  if (Math.max(Math.abs(me.x - w.x), Math.abs(me.y - w.y)) > GOLDEN_WARP_REACH - 1) return;
  const now = Date.now();
  if (now - scene.goldenSentAt < 2000) return;
  scene.goldenSentAt = now;
  scene.room.send(MESSAGE.golden, { action: 'enter' } satisfies GoldenMessage);
}

/** 근처 채팅 말풍선 (5초) */
export function showBubble(scene: WorldScene, session: string, text: string) {
  const zoom = scene.cameras.main.zoom;
  const t = scene.add
    .text(0, 0, text.length > 40 ? text.slice(0, 39) + '…' : text, {
      fontFamily: WORLD_FONT,
      fontSize: worldTextSize('small'),
      color: '#2b2233',
      backgroundColor: '#fffaf0',
      padding: { x: 3, y: 2 },
      wordWrap: { width: 104, useAdvancedWrap: true },
      resolution: textResolution(zoom),
    })
    .setOrigin(0.5, 1);
  scene.addBubble(session, t, BUBBLE_MS, 2);
}

/** 이모트 아이콘 (잠깐 위로 튀어 오름) */
export function showEmote(scene: WorldScene, session: string, id: EmoteId) {
  const frame = emoteIndex(id);
  if (frame < 0) return;
  const icon = scene.add.image(0, 0, 'emotes', frame).setOrigin(0.5, 1);
  scene.addBubble(session, icon, EMOTE_MS, 0);
  scene.tweens.add({
    targets: icon,
    scale: { from: 0.4, to: 1 },
    duration: 160,
    ease: 'Back.Out',
  });
}

export function updateBubbles(scene: WorldScene) {
  const now = performance.now();
  // 다른 사람·주민의 이름과 말풍선을 가리지 않게: 이름표·주민 글은 고정, 말풍선은 차례로 놓으며 겹치면 위로
  const me = scene.room?.sessionId;
  const order = [...scene.bubbles.keys()].sort((a, b) => (a === me ? -1 : b === me ? 1 : 0));
  const placed: { obj: Bubble['obj']; box: Box }[] = [];
  for (const session of order) {
    const list = scene.bubbles.get(session)!;
    const head = scene.headOf(session);
    const alive = list.filter((b) => {
      if (!head || now > b.until) {
        b.obj.destroy();
        return false;
      }
      return true;
    });
    // 이모트 위에 말풍선이 있으면 그 위로
    let y = head ? head.y - 4 : 0;
    for (const b of alive) {
      b.obj.setPosition(Math.round(head!.x), Math.round(y - b.dy));
      if (b.obj.depth !== 200000) b.obj.setDepth(200000);
      y -= (b.obj as unknown as { height: number }).height + 2;
      placed.push({ obj: b.obj, box: boxOf(b.obj as unknown as Parameters<typeof boxOf>[0]) });
    }
    if (alive.length > 0) scene.bubbles.set(session, alive);
    else scene.bubbles.delete(session);
  }
  if (!placed.length) return;
  const labels = [scene.label, ...[...scene.remotes.values()].map((r) => r.label)].filter(
    (l) => l.visible,
  );
  const lift = liftOverlaps(
    [...labels.map(boxOf), ...scene.spawnView.textBoxes()],
    placed.map((p) => p.box),
  );
  placed.forEach((p, i) => {
    if (lift[i]) p.obj.setPosition(p.box.x + p.box.w / 2, Math.round(p.box.y + p.box.h + lift[i]!));
  });
}

type Bubble = NonNullable<ReturnType<WorldScene['bubbles']['get']>>[number];

/** 집 안에서 가구를 들었거나, 낫으로 가구를 바라볼 때 (놓을·거둘 칸 표시) */
/** 집 안 벽지·바닥 칸을 주인이 고른 그림으로 (맵 데이터는 그대로, 화면만) */
export function paintHouse(scene: WorldScene) {
  const st = scene.room?.state as { wall?: string; floor?: string } | undefined;
  const swap = houseTileSwap(
    st?.wall || DEFAULT_HOUSE_STYLE.wall,
    st?.floor || DEFAULT_HOUSE_STYLE.floor,
  );
  // 지금 그린 단계의 집 안 지도 (houseLevel.ts houseMapFor)
  const map = scene.mapData;
  (['ground', 'decor'] as const).forEach((name, i) => {
    const layer = scene.houseLayers[i];
    mapLayer(map, name).data?.forEach((gid, k) => {
      if (HOUSE_BASE_TILES.has(gid))
        layer?.putTileAt(swap.get(gid) ?? gid, k % map.width, Math.floor(k / map.width));
    });
  });
  // 구운 그림도 다시
  for (const b of scene.bakedLayers) b.redraw();
  // 빽빽한 도트 벽·바닥 그림 (world/housePaint.ts — 타일 위를 덮음)
  if (scene.mapId === 'house') {
    scene.housePaint ??= new HousePaint(scene);
    scene.housePaint.paint(
      st?.wall || DEFAULT_HOUSE_STYLE.wall,
      st?.floor || DEFAULT_HOUSE_STYLE.floor,
      scene.mapData,
    );
  }
}

export function houseTarget(scene: WorldScene): boolean {
  return scene.mapId === 'house' && !scene.owner && scene.houseAction();
}

/** 가구를 들었거나 낫으로 가구를 바라봄 (손님이면 서버가 안 된다고 알려 줌) */
export function houseAction(scene: WorldScene): boolean {
  const held = itemById(scene.inv.selectedItem()?.itemId);
  const front = scene.facingTile();
  return (
    held?.kind === 'decor' ||
    ((held?.tool === 'sickle' || !!held?.brush) && !!scene.decorView.at(front.x, front.y)) ||
    // 물고기를 들고 내 어항 앞: 넣기 (꽃다발을 들고 답례 꽃병 앞: 꽂기)
    !!tankTarget(scene)
  );
}
