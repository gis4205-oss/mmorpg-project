// WorldScene 나눔: 내 캐릭터 맞추기·다른 플레이어 그리기 (WorldScene.ts에서 옮김)
import Phaser from 'phaser';
import {
  MESSAGE,
  TICK_MS,
  TILE_SIZE,
  decodeInput,
  stepSlide,
  houseStairWarp,
  walkSpeedFor,
  type Facing,
  type Vec,
  type ToolPose,
} from '@mmo/shared';
import { ACT_MS, actKey, ensureOutfit, idle, lookCode } from '../art/outfitSprites.ts';
import { placeResidentProps } from '../world/residentProps.ts';
import { FEET_DY, type PlayerState, SNAP_DISTANCE, asFacing, nameText } from './worldTypes.ts';
import type { WorldScene } from './WorldScene.ts';
import { people } from '../ui/people.ts';
import { addShadow, attachSteps, dustKindAt, feetOnScreen } from '../world/footFx.ts';
import { attachToolFx } from '../world/toolFx.ts';
import { attachWear } from '../world/weatherWear.ts';

export function showSelf(scene: WorldScene) {
  scene.sprite.setVisible(true);
  scene.label.setVisible(true);
  scene.ready = true;
  // 처음 받은 농장 칸·꾸미기는 다 그렸으니, 이제부터 바뀌는 것만 튀어 보이게
  scene.farmView.live = true;
  scene.decorView.live = true;
  // 집: 방명록 ♥ 수 (받침대 위 이름표)
  if (scene.guestbook) scene.room?.send(MESSAGE.guestbook);
}

/**
 * 서버 위치를 받으면: 서버가 아직 처리하지 않은 내 입력을 그 위에 다시 적용 → 예측 위치.
 * 예측이 맞았다면 차이 0. 틀렸으면(서버가 막았거나 입력을 버림) 서버 쪽으로 맞춤.
 */
export function reconcile(scene: WorldScene, p: PlayerState) {
  scene.updateMe(p);
  scene.pending = scene.pending.filter((m) => m.seq > p.seq);
  let pos: Vec = { x: p.x, y: p.y };
  // 얼음 위 속도도 서버 값에서 다시 계산 (shared ice.ts)
  let vel = { vx: p.vx ?? 0, vy: p.vy ?? 0 };
  for (const m of scene.pending) {
    const r = stepSlide(
      scene.grid,
      scene.ice,
      pos,
      vel,
      decodeInput(m.input),
      TICK_MS / 1000,
      walkSpeedFor(scene.energy),
    );
    pos = { x: r.x, y: r.y };
    vel = { vx: r.vx, vy: r.vy };
    // 다락 계단 (서버 tick과 같은 차례 — houseLevel.ts houseStairWarp)
    const warp = scene.mapId === 'house' ? houseStairWarp(scene.houseLevel, pos, scene.grid) : null;
    if (warp) pos = { x: warp.x, y: warp.y };
  }
  scene.vel = vel;
  const err = Math.hypot(pos.x - scene.curr.x, pos.y - scene.curr.y);
  if (err < 0.01) return;
  if (err > SNAP_DISTANCE) scene.prev = { ...pos };
  scene.curr = pos;
}

/** 스냅샷 사이가 이보다 멀면 순간 이동으로 봄 (걷기·미끄럼은 한 번에 이만큼 못 감) */
const WARP_DISTANCE = 64;

export function addRemote(scene: WorldScene, id: string, p: PlayerState) {
  const skin = ensureOutfit(scene, p.outfit || lookCode(p.look));
  const stand = idle(skin, asFacing(p.facing));
  const sprite = scene.add.sprite(p.x, p.y - FEET_DY, stand.key, stand.frame);
  // 발밑 그림자·흙먼지 (발소리는 나만 — world/footFx.ts)
  addShadow(scene, p.x, p.y, sprite);
  attachSteps(scene, sprite, {
    sound: false,
    dust: () =>
      scene.mapId !== 'house' &&
      scene.mapId !== 'shops' &&
      feetOnScreen(scene.cameras.main.worldView, sprite),
    floor: () => 'step',
    ground: (x, y) => dustKindAt(scene.mapData, x, y, TILE_SIZE),
  });
  attachToolFx(scene, sprite, () => feetOnScreen(scene.cameras.main.worldView, sprite));
  attachWear(scene, sprite);
  sprite.setInteractive({ cursor: 'pointer' }).setData({ session: id, name: p.name });
  const label = scene.nameLabel(nameText(p), '#ffffff').setAlign('center');
  scene.remotes.set(id, {
    sprite,
    label,
    snaps: [{ t: performance.now(), x: p.x, y: p.y }],
    facing: asFacing(p.facing),
    moving: p.moving,
    seated: !!p.seated,
    skin,
  });
}

export function pushSnapshot(scene: WorldScene, id: string, p: PlayerState) {
  const r = scene.remotes.get(id);
  if (!r) return;
  // 옷을 갈아입었으면
  if (p.outfit && p.outfit !== r.skin) r.skin = ensureOutfit(scene, p.outfit);
  // 크게 옮겼으면(다락 계단 등 같은 맵 안 이동) 사이를 미끄러지듯 그리지 않고 바로
  const last = r.snaps[r.snaps.length - 1];
  if (last && Math.hypot(p.x - last.x, p.y - last.y) > WARP_DISTANCE) r.snaps.length = 0;
  r.snaps.push({ t: performance.now(), x: p.x, y: p.y });
  if (r.snaps.length > 30) r.snaps.splice(0, r.snaps.length - 30);
  r.facing = asFacing(p.facing);
  r.moving = p.moving;
  r.seated = !!p.seated;
  if (r.label.text !== nameText(p)) r.label.setText(nameText(p));
}

export function removeRemote(scene: WorldScene, id: string) {
  const r = scene.remotes.get(id);
  if (!r) return;
  (r.sprite.getData('shadow') as Phaser.GameObjects.Image | undefined)?.destroy();
  r.sprite.destroy();
  r.label.destroy();
  scene.remotes.delete(id);
  for (const b of scene.bubbles.get(id) ?? []) b.obj.destroy();
  scene.bubbles.delete(id);
}

/** renderTime 시점의 위치를 앞뒤 스냅샷 사이 보간으로 구함 (순간이동 방지) */
export function renderRemotes(scene: WorldScene, renderTime: number) {
  for (const r of scene.remotes.values()) {
    const s = r.snaps;
    let x = s[s.length - 1]!.x;
    let y = s[s.length - 1]!.y;
    for (let i = s.length - 1; i > 0; i--) {
      const a = s[i - 1]!;
      const b = s[i]!;
      if (a.t <= renderTime && renderTime <= b.t) {
        const k = b.t === a.t ? 1 : (renderTime - a.t) / (b.t - a.t);
        x = a.x + (b.x - a.x) * k;
        y = a.y + (b.y - a.y) * k;
        break;
      }
      if (i === 1 && renderTime < a.t) {
        x = a.x;
        y = a.y;
      }
    }
    // 오래된 스냅샷 정리 (보간에 필요한 2개는 남김)
    while (s.length > 2 && s[1]!.t < renderTime) s.shift();
    // 차단한 사람: 흐리게, 이름 숨김 (누르면 메뉴는 그대로 — 신고·차단 풀기). place보다 먼저 → 그림자도 같은 프레임에 흐려짐
    const blocked = people.blocked.has(r.sprite.getData('name') as string);
    const alpha = blocked ? BLOCKED_ALPHA : 1;
    if (r.sprite.alpha !== alpha) r.sprite.setAlpha(alpha);
    if (r.label.visible === blocked) r.label.setVisible(!blocked);
    scene.place(r.sprite, r.label, x, y);
    scene.animate(r.sprite, r.skin, r.facing, r.moving, r.seated);
    placeResidentProps(scene, r.sprite, r.seated && !r.moving ? 'sit' : null, r.moving);
  }
}

/** 차단한 사람의 캐릭터 불투명도 (지나가다 겹쳐도 보이긴 하게) */
const BLOCKED_ALPHA = 0.35;

/** 도구를 휘두르는 동작 (나: 보낼 때, 다른 사람: 서버의 act 알림) */
export function playAct(
  scene: WorldScene,
  sprite: Phaser.GameObjects.Sprite,
  skin: string,
  facing: Facing,
  pose: ToolPose = 'hand',
) {
  sprite.setData('actUntil', performance.now() + ACT_MS);
  sprite.anims.play(actKey(skin, facing, pose));
}
