// 함께 채집물 그리기 (shared/src/spawns.ts): 반짝이는 자리(빛무리)·땅 파기 자리(들썩이는 흙) + 큰 나무·바위·수정과 체력 막대
import { nearLabel } from './labelFade.ts';
import type Phaser from 'phaser';
import { PIXEL_FONT } from '../ui/theme.ts';
import {
  actFrame,
  actKey,
  ensureOutfit,
  idle,
  playGesture,
  playIdle,
  sitFrame,
  walkKey,
  gestureFor,
  type Dir,
} from '../art/outfitSprites.ts';
import {
  GIANTS,
  TILE_SIZE,
  critterById,
  encodeOutfit,
  residentActivity,
  residentById,
  residentRestSpot,
  residentStays,
  type GiantDef,
  type MapId,
  type ResidentActivity,
  type Weather,
  type TreeNight,
} from '@mmo/shared';
import { WORLD_FONT, WORLD_STROKE, worldTextSize, textResolution } from './worldText.ts';
import { boxOf, type Box } from './declutter.ts';
import { SHADOW_DEPTH, SHADOW_DY, addShadow } from './footFx.ts';
import { UMBRELLA_NAME_LIFT, attachWear, hasUmbrella } from './weatherWear.ts';
import { motion } from '../ui/motion.ts';
import { placeResidentProps } from './residentProps.ts';

/** 서버 상태 (MapRoom의 Spawn) */
export interface SpawnState {
  kind: string;
  item: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
}

/** 손이 닿는 함께 채집물 (Space 안내를 띄울 자리 포함) */
export interface SpawnTarget {
  id: string;
  kind: string;
  name: string;
  /** 동물 id 등 */
  item: string;
  /** 안내를 띄울 곳 (px) */
  x: number;
  y: number;
  /** 서 있는 칸 */
  tileX: number;
  tileY: number;
}

interface Shown {
  state: SpawnState;
  /** 희귀: 아이템 그림, 큰 것: giants.png */
  img: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
  /** 주민 이름표 */
  label?: Phaser.GameObjects.Text;
  /** 주민 옷 코드 (걷기 애니메이션) */
  skin?: string;
  /** 주민이 보는 쪽 */
  dir?: Dir;
  /** 주민이 한 칸 걷는 중 */
  walking?: boolean;
  /** 걷는 중에 한 말 → 다 걸은 뒤 몸짓 */
  pending?: { text: string; listener?: Listener };
  /** 기뻐하며 깡충 (트윈) */
  hop?: Phaser.Tweens.Tween;
  /** 주민 말풍선 (하나만) */
  bubble?: Phaser.GameObjects.Text;
  /** 주민 발밑 그림자 (world/footFx.ts) */
  shadow?: Phaser.GameObjects.Image;
  sparkle?: Phaser.GameObjects.Image;
  bar?: Phaser.GameObjects.Graphics;
  /** 주민이 다음에 물뿌리개로 물을 줄 시각 (scene.time.now, 하는 일 can) */
  nextWater?: number;
  /** 지금 하는 일 (그림에 쓴 것 — 발자국·눈가루 world/snowSteps.ts가 읽음) */
  act?: ResidentActivity | null;
}

/** 주민 일과에 쓰는 지금 시각·날씨 (WorldScene이 줌) */
export type ResidentClock = () => {
  hour: number;
  weather: Weather | undefined;
  /** 광장 등불나무 밤마실 (마을만) */
  night?: TreeNight;
};

/** 말을 듣는 사람(나)의 발 위치 — 몸짓을 시작할 때 읽음 */
type Listener = () => { x: number; y: number };

/** 큰 그림(giants.png) 한 칸 크기 */
const GIANT_W = 32;
const GIANT_H = 48;
/** 주민(16×32 그림, 발밑 기준)의 이름표·말풍선·안내 높이 */
const RESIDENT_NAME_DY = 31;
const RESIDENT_BUBBLE_DY = 41;
/** 우산을 쓴 주민은 이름·말풍선을 덮개 위로 (world/weatherWear.ts) */
const residentNameDy = (spr: Phaser.GameObjects.Sprite) =>
  RESIDENT_NAME_DY + (hasUmbrella(spr) ? UMBRELLA_NAME_LIFT : 0);
const residentBubbleDy = (spr: Phaser.GameObjects.Sprite) =>
  RESIDENT_BUBBLE_DY + (hasUmbrella(spr) ? UMBRELLA_NAME_LIFT : 0);
const RESIDENT_HINT_DY = 40;
/** 그림 아래 끝(발밑)이 발 위치보다 아래인 만큼 (scenes/worldTypes FEET_DY와 같은 기준) */
const FOOT_BELOW = 2.5;

export class SpawnView {
  private shown = new Map<string, Shown>();
  /** 내가 이미 주운 희귀 채집물 (이번 접속 동안 내 화면에서 숨김) */
  private picked = new Set<string>();
  private giantDef: GiantDef | undefined;

  constructor(
    private scene: Phaser.Scene,
    private mapId: MapId,
  ) {
    this.giantDef = GIANTS[mapId];
    // 움직임 줄이기를 바꾸면 서 있는 주민에 바로 (걷는 주민은 다 걸은 뒤 playIdle이 따름)
    const off = motion.onChange(() => {
      for (const it of this.shown.values()) {
        if (!it.skin || it.walking) continue;
        this.stopHop(it);
        playIdle(it.img as Phaser.GameObjects.Sprite, it.skin, it.dir ?? 'down');
      }
    });
    scene.events.once('shutdown', off);
    // 서 있는 주민: 우산을 쓰고 벗을 때 이름·말풍선 높이를 맞춤 (걷는 주민은 walk의 onUpdate가)
    const lift = () => {
      const now = this.clock?.();
      for (const it of this.shown.values()) {
        if (!it.skin) continue;
        // 일과 소품·앉기 (shared residentActivity — 그림만)
        let act = now
          ? residentActivity(it.state.item, now.hour, now.weather ?? 'sunny', now.night)
          : null;
        // 낚시·앉기는 일과 자리 그 칸에 도착했을 때만 (가는 길의 걸음 사이에는 서 있기)
        let face: Dir | undefined;
        if (now && residentStays(act)) {
          const spot = residentRestSpot(
            it.state.item,
            now.hour,
            now.weather ?? 'sunny',
            this.mapId,
            now.night,
          );
          if (!spot || spot.x !== it.state.x || spot.y !== it.state.y) act = null;
          else face = spot.face;
        }
        const sprite = it.img as Phaser.GameObjects.Sprite;
        it.act = act;
        if (!it.walking) this.rest(it, act, face);
        placeResidentProps(this.scene, sprite, act, !!it.walking, {
          x: it.state.x * TILE_SIZE + TILE_SIZE / 2,
          y: it.state.y * TILE_SIZE + TILE_SIZE,
        });
        if (it.walking) continue;
        // 발 위치 기준 (깡충 뛰어도 이름은 그대로)
        const spr = it.img as Phaser.GameObjects.Sprite;
        const foot = it.state.y * TILE_SIZE + TILE_SIZE;
        const ny = foot - residentNameDy(spr);
        if (it.label && it.label.y !== ny)
          it.label.setY(ny).setData('footDy', residentNameDy(spr) - TILE_SIZE / 2);
        const by = foot - residentBubbleDy(spr);
        if (it.bubble && it.bubble.y !== by) it.bubble.setY(by);
      }
    };
    scene.events.on('postupdate', lift);
    scene.events.once('shutdown', () => scene.events.off('postupdate', lift));
  }

  /** 주민 일과 시각·날씨를 받을 곳 (없으면 소품·앉기 없이 서 있기만) */
  private clock?: ResidentClock;
  setClock(clock: ResidentClock) {
    this.clock = clock;
  }

  /**
   * 서 있는 주민의 모양 (매 프레임): 앉기는 의자에 앉은 그림, 낚시는 낚싯대를 드리운 그림,
   * 물뿌리개는 몇 초마다 물 주기, 나머지는 숨쉬기. 몸짓·물 주기 중이면 끝날 때까지 그대로
   */
  private rest(it: Shown, act: ResidentActivity | null, face?: Dir) {
    const spr = it.img as Phaser.GameObjects.Sprite;
    const skin = it.skin;
    if (!skin) return;
    const playing = spr.anims.isPlaying ? (spr.anims.currentAnim?.key ?? '') : '';
    if (/^(nod|cheer|act):/.test(playing) || it.hop) return;
    const still = (f: { key: string; frame: number }) => {
      if (spr.anims.isPlaying) spr.anims.stop();
      // 프레임 이름은 숫자로 등록됨 (같은 칸이면 다시 정하지 않음)
      if (spr.texture.key !== f.key || String(spr.frame.name) !== String(f.frame))
        spr.setTexture(f.key, f.frame);
    };
    if (act === 'sit') {
      // 의자에 앉으면 앞(아래)을 봄 — 모닥불 자리는 불 쪽 (shared residentRestSpot face)
      it.dir = face ?? 'down';
      return still(sitFrame(skin, it.dir));
    }
    // 낚시는 물 쪽을 봄 (말을 건 뒤에도 다시 물 쪽으로)
    if (act === 'rod') {
      it.dir = face ?? it.dir ?? 'down';
      return still(actFrame(skin, it.dir, 'rod', 2));
    }
    const dir = it.dir ?? 'down';
    if (act === 'can' && !motion.reduced) {
      const t = this.scene.time.now;
      it.nextWater ??= t + 1500;
      if (t >= it.nextWater) {
        it.nextWater = t + 3500 + Math.random() * 2500;
        spr.anims.play(actKey(skin, dir, 'water'));
        return;
      }
    }
    playIdle(spr, skin, dir);
  }

  /** 주민 이름표·말풍선 자리 (사람 이름·말풍선이 이것을 피해서 올라감, world/declutter.ts) */
  textBoxes(): Box[] {
    const out: Box[] = [];
    for (const it of this.shown.values())
      for (const t of [it.label, it.bubble])
        if (t?.visible && t.active && t.alpha > 0) out.push(boxOf(t));
    return out;
  }

  /** 주민들이 지금 서 있는 곳 (화면 px, 지도 표시용) */
  residents(): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (const it of this.shown.values())
      if (it.state.kind === 'resident') out.push({ x: it.img.x, y: it.img.y });
    return out;
  }

  /** 주민 발 자리 (화면 px)·하는 일 — 눈 발자국·눈 쓸기 (world/snowSteps.ts) */
  residentFeet(): { id: string; x: number; y: number; act: ResidentActivity | null }[] {
    const out: { id: string; x: number; y: number; act: ResidentActivity | null }[] = [];
    for (const [id, it] of this.shown)
      if (it.state.kind === 'resident' && it.img.visible)
        out.push({ id, x: it.img.x, y: it.img.y - FOOT_BELOW, act: it.act ?? null });
    return out;
  }

  add(id: string, s: SpawnState) {
    this.remove(id);
    // 반려동물·닭·소는 새 화면(Godot)에서만 그림
    if (s.kind === 'pet' || s.kind === 'hen' || s.kind === 'livestock') return;
    const cx = s.x * TILE_SIZE + TILE_SIZE / 2;
    const cy = s.y * TILE_SIZE + TILE_SIZE / 2;
    if (s.kind === 'rare') {
      // 반짝이는 자리: 무엇이 나올지는 운 (rarity.ts) → 아이템 그림 대신 땅 위의 빛무리
      const img = this.scene.add
        .image(cx, cy + 2, 'glow')
        .setScale(0.55)
        .setBlendMode('ADD')
        .setTint(0xfff0a0)
        .setDepth(cy);
      this.scene.tweens.add({
        targets: img,
        scale: 0.75,
        alpha: 0.6,
        duration: 900,
        yoyo: true,
        repeat: -1,
      });
      const sparkle = this.scene.add
        .image(cx + 5, cy - 6, 'edges', 11)
        .setDepth(cy + 1)
        .setAlpha(0);
      this.scene.tweens.add({
        targets: sparkle,
        alpha: 1,
        duration: 300,
        yoyo: true,
        hold: 200,
        repeat: -1,
        repeatDelay: 900,
      });
      this.shown.set(id, { state: s, img, sparkle });
      if (this.picked.has(id)) this.hide(id);
    } else if (s.kind === 'resident') {
      // 주민 (residents.ts): 자기 옷을 입은 사람, 이름표, 걸을 때 걷기 애니메이션
      const def = residentById(s.item);
      // 서버가 더 새 버전이라 모르는 주민이면 그리지 않음
      if (!def) return;
      const skin = ensureOutfit(this.scene, encodeOutfit(def.outfit));
      const stand = idle(skin, 'down');
      const img = this.scene.add
        .sprite(cx, cy + TILE_SIZE / 2, stand.key, stand.frame)
        .setOrigin(0.5, 1)
        .setDepth(cy + TILE_SIZE / 2);
      const label = this.scene.add
        .text(cx, cy + TILE_SIZE / 2 - RESIDENT_NAME_DY, def?.name ?? '', {
          fontFamily: WORLD_FONT,
          fontSize: worldTextSize('name'),
          fontStyle: 'bold',
          color: '#c8f0a0',
          stroke: '#1b2430',
          strokeThickness: WORLD_STROKE,
          resolution: textResolution(this.scene.cameras.main.zoom),
        })
        .setOrigin(0.5, 1)
        .setDepth(100000);
      // 이름판: 가까이 있을 때만 또렷하게 (world/labelFade.ts)
      nearLabel(this.scene, label, RESIDENT_NAME_DY - TILE_SIZE / 2);
      // 발밑 그림자: 그림 아래 끝(발밑)은 발 위치 + 2.5px. 깊이는 주민(그림 아래 끝) 바로 아래
      const shadow = addShadow(this.scene, cx, cy + TILE_SIZE / 2 - FOOT_BELOW).setDepth(
        cy + TILE_SIZE / 2 + SHADOW_DEPTH,
      );
      playIdle(img, skin, 'down');
      attachWear(this.scene, img);
      this.shown.set(id, { state: s, img, label, skin, shadow, dir: 'down' });
    } else if (s.kind === 'critter') {
      // 친해지기 동물: 서 있다가 움직일 때 깡충 (critters.png 줄 = frame, 열 1 = 깡충)
      const row = critterById(s.item)?.frame ?? 0;
      const img = this.scene.add
        .image(cx, cy + TILE_SIZE / 2, 'critters', row * 2)
        .setOrigin(0.5, 1)
        .setDepth(cy + TILE_SIZE / 2);
      this.shown.set(id, { state: s, img });
    } else if (s.kind === 'dig') {
      // 땅 파기 자리: 작은 흙더미가 가끔 들썩임 (괭이로 팜)
      ensureMound(this.scene);
      const img = this.scene.add
        .image(cx, cy + 6, DIG_TEXTURE)
        .setOrigin(0.5, 1)
        .setDepth(cy);
      this.scene.tweens.add({
        targets: img,
        scaleY: 1.3,
        scaleX: 0.9,
        duration: 140,
        yoyo: true,
        repeat: 2,
        repeatDelay: 60,
        loop: -1,
        loopDelay: 1600,
      });
      this.shown.set(id, { state: s, img });
      if (this.picked.has(id)) this.hide(id);
    } else {
      const frame = this.giantDef?.frame ?? 0;
      const img = this.scene.add
        .image(cx, cy + TILE_SIZE / 2, 'giants', frame)
        .setOrigin(0.5, 1)
        .setDepth(cy + TILE_SIZE / 2);
      const bar = this.scene.add.graphics().setDepth(100000 + cy);
      this.shown.set(id, { state: s, img, bar });
      this.drawBar(id);
    }
  }

  change(id: string, s: SpawnState) {
    const it = this.shown.get(id);
    if (!it) return this.add(id, s);
    const hit = s.hp < it.state.hp;
    const moved = s.x !== it.state.x || s.y !== it.state.y;
    const dx = s.x - it.state.x;
    it.state = { ...s };
    if (moved && s.kind === 'critter') return this.hop(it, dx);
    if (moved && s.kind === 'resident')
      return this.walk(it, dx, s.y - (it.img.y - TILE_SIZE) / TILE_SIZE);
    this.drawBar(id);
    // 맞으면 살짝 흔들림
    if (hit)
      this.scene.tweens.add({
        targets: it.img,
        x: it.img.x + 1,
        duration: 40,
        yoyo: true,
        repeat: 1,
      });
  }

  /** 동물이 한 칸 깡충 (왼쪽으로 가면 뒤집음) */
  private hop(it: Shown, dx: number) {
    const row = critterById(it.state.item)?.frame ?? 0;
    const x = it.state.x * TILE_SIZE + TILE_SIZE / 2;
    const y = it.state.y * TILE_SIZE + TILE_SIZE;
    if (dx !== 0) it.img.setFlipX(dx < 0);
    it.img.setFrame(row * 2 + 1);
    this.scene.tweens.killTweensOf(it.img);
    this.scene.tweens.add({
      targets: it.img,
      x,
      y,
      duration: 260,
      onUpdate: () => it.img.setDepth(it.img.y),
      onComplete: () => it.img.setFrame(row * 2),
    });
  }

  /** 주민이 한 칸 걸음 (방향에 맞는 걷기 애니메이션, 다 오면 서 있기) */
  private walk(it: Shown, dx: number, dy: number) {
    const spr = it.img as Phaser.GameObjects.Sprite;
    const dir: Dir = dx > 0 ? 'right' : dx < 0 ? 'left' : dy < 0 ? 'up' : 'down';
    const x = it.state.x * TILE_SIZE + TILE_SIZE / 2;
    const y = it.state.y * TILE_SIZE + TILE_SIZE;
    it.dir = dir;
    it.walking = true;
    it.hop = undefined;
    if (it.skin) spr.anims.play(walkKey(it.skin, dir), true);
    this.scene.tweens.killTweensOf(spr);
    this.scene.tweens.add({
      targets: spr,
      x,
      y,
      duration: 420,
      onUpdate: () => {
        spr.setDepth(spr.y);
        it.shadow
          ?.setPosition(Math.round(spr.x), Math.round(spr.y - FOOT_BELOW) + SHADOW_DY)
          .setDepth(spr.y + SHADOW_DEPTH);
        it.label
          ?.setPosition(spr.x, spr.y - residentNameDy(spr))
          .setData('footDy', residentNameDy(spr) - TILE_SIZE / 2);
        it.bubble?.setPosition(spr.x, spr.y - residentBubbleDy(spr));
      },
      onComplete: () => {
        it.walking = false;
        if (it.skin) playIdle(spr, it.skin, dir);
        const p = it.pending;
        it.pending = undefined;
        if (p) this.react(it, p.text, p.listener);
      },
    });
  }

  /** 주민이 한 말 (머리 위 말풍선, 몇 초 뒤 사라짐) */
  say(id: string, text: string, listener?: Listener) {
    const it = this.shown.get(id);
    if (!it) return;
    this.react(it, text, listener);
    it.bubble?.destroy();
    const t = this.scene.add
      .text(it.img.x, it.img.y - residentBubbleDy(it.img as Phaser.GameObjects.Sprite), text, {
        fontFamily: WORLD_FONT,
        fontSize: worldTextSize('small'),
        color: '#2b2233',
        backgroundColor: '#fffaf0',
        padding: { x: 3, y: 2 },
        wordWrap: { width: 124, useAdvancedWrap: true },
        resolution: textResolution(this.scene.cameras.main.zoom),
      })
      .setOrigin(0.5, 1)
      .setDepth(200001);
    it.bubble = t;
    this.scene.tweens.add({
      targets: t,
      alpha: 0,
      delay: 4500,
      duration: 400,
      onComplete: () => {
        if (it.bubble === t) it.bubble = undefined;
        t.destroy();
      },
    });
  }

  /**
   * 말할 때 몸짓: 가까이 있는 사람(나) 쪽으로 돌아서고, 느낌표 말이면 두 팔을 번쩍(+깡충), 아니면 끄덕임.
   * 걷는 중이면 그대로 (그림만, 판정 없음)
   */
  private react(it: Shown, text: string, listener?: Listener) {
    const spr = it.img as Phaser.GameObjects.Sprite;
    if (!it.skin) return;
    if (it.walking) {
      it.pending = { text, listener };
      return;
    }
    let dir = it.dir ?? 'down';
    const at = listener?.();
    if (at) {
      const dx = at.x - spr.x;
      const dy = at.y - spr.y;
      if (Math.hypot(dx, dy) < TILE_SIZE * 3)
        dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy < 0 ? 'up' : 'down';
    }
    it.dir = dir;
    const g = gestureFor(text);
    // 앞의 깡충이 남아 있으면 끊고 발 위치로
    this.stopHop(it);
    playGesture(spr, it.skin, dir, g);
    if (g === 'cheer' && !motion.reduced) {
      // 서 있는 자리(발 위치)에서 깡충
      const y = it.state.y * TILE_SIZE + TILE_SIZE;
      it.hop = this.scene.tweens.add({
        targets: spr,
        y: y - 3,
        duration: 140,
        yoyo: true,
        repeat: 1,
        ease: 'Quad.easeOut',
        onComplete: () => {
          spr.setY(y);
          it.hop = undefined;
        },
      });
    }
  }

  /** 깡충 중이면 멈추고 발 위치로 */
  private stopHop(it: Shown) {
    if (!it.hop) return;
    it.hop.stop();
    it.hop = undefined;
    it.img.setY(it.state.y * TILE_SIZE + TILE_SIZE);
  }

  /** 먹이를 받은 동물 위에 하트가 떠오름 */
  heart(id: string) {
    const it = this.shown.get(id);
    if (!it) return;
    const t = this.scene.add
      .text(it.img.x, it.img.y - 18, '♥', {
        fontFamily: `${PIXEL_FONT}, system-ui, sans-serif`,
        fontSize: '15px',
        color: '#ff7a9a',
        stroke: '#2b2233',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(200000);
    this.scene.tweens.add({
      targets: t,
      y: t.y - 14,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  remove(id: string) {
    const it = this.shown.get(id);
    if (!it) return;
    this.scene.tweens.killTweensOf([it.img, ...(it.sparkle ? [it.sparkle] : [])]);
    it.img.destroy();
    it.label?.destroy();
    it.shadow?.destroy();
    it.bubble?.destroy();
    it.sparkle?.destroy();
    it.bar?.destroy();
    this.shown.delete(id);
  }

  /** 서버가 "주웠음"이라고 하면 내 화면에서 숨김 */
  markPicked(id: string) {
    this.picked.add(id);
    this.hide(id);
  }

  private hide(id: string) {
    const it = this.shown.get(id);
    if (!it) return;
    it.img.setVisible(false);
    it.label?.setVisible(false);
    it.sparkle?.setVisible(false);
  }

  /** 큰 것의 체력 막대 (맞았을 때만) */
  private drawBar(id: string) {
    const it = this.shown.get(id);
    if (!it?.bar) return;
    const { hp, maxHp, x, y } = it.state;
    it.bar.clear();
    if (maxHp <= 0 || hp >= maxHp) return;
    const w = 24;
    const bx = x * TILE_SIZE + TILE_SIZE / 2 - w / 2;
    const by = y * TILE_SIZE + TILE_SIZE / 2 + TILE_SIZE / 2 - GIANT_H - 4;
    it.bar.fillStyle(0x2b2233, 1).fillRect(bx - 1, by - 1, w + 2, 5);
    it.bar.fillStyle(0x8fd066, 1).fillRect(bx, by, Math.max(1, Math.round((w * hp) / maxHp)), 3);
  }

  /**
   * (tx, ty)에 서 있을 때 손이 닿는 함께 채집물: 희귀(아직 안 주운 것) → 큰 것 순.
   * 큰 것은 그림이 커서 옆 칸에서도 칠 수 있음
   */
  /** 이 자리(주민)의 이름표 — 말 걸기 안내가 뜨면 이름판을 숨기려고 */
  labelOf(id: string): Phaser.GameObjects.Text | null {
    return this.shown.get(id)?.label ?? null;
  }

  target(
    tx: number,
    ty: number,
    only?: string,
    front?: { x: number; y: number },
  ): SpawnTarget | null {
    let best: (SpawnTarget & { d: number }) | null = null;
    for (const [id, it] of this.shown) {
      if (only && it.state.kind !== only) continue;
      if (it.state.kind !== 'giant' && this.picked.has(id)) continue;
      const near = Math.max(Math.abs(it.state.x - tx), Math.abs(it.state.y - ty));
      if (near > 1) continue;
      // 거리가 같으면 바라보는 칸에 있는 것이 먼저 (주민 둘이 나란히 있을 때)
      const d = front && it.state.x === front.x && it.state.y === front.y ? near - 0.5 : near;
      const name =
        it.state.kind === 'rare'
          ? '반짝이는 자리'
          : it.state.kind === 'dig'
            ? '땅 파기 자리'
            : it.state.kind === 'resident'
              ? (residentById(it.state.item)?.name ?? '')
              : it.state.kind === 'critter'
                ? (critterById(it.state.item)?.name ?? '')
                : (this.giantDef?.name ?? '');
      if (!best || d < best.d)
        best = {
          id,
          kind: it.state.kind,
          name,
          item: it.state.item,
          x: it.img.x,
          // 주민은 이름표 위에
          y:
            it.img.y -
            (it.state.kind === 'giant'
              ? GIANT_H
              : it.state.kind === 'resident'
                ? RESIDENT_HINT_DY +
                  (hasUmbrella(it.img as Phaser.GameObjects.Sprite) ? UMBRELLA_NAME_LIFT : 0)
                : 14),
          tileX: it.state.x,
          tileY: it.state.y,
          d,
        };
    }
    if (!best) return null;
    const { d: _d, ...t } = best;
    void _d;
    return t;
  }

  destroy() {
    for (const id of [...this.shown.keys()]) this.remove(id);
  }
}

export { GIANT_W, GIANT_H };

const DIG_TEXTURE = 'dig-mound';

/** 땅 파기 자리 그림 (14×8 흙더미, 한 번만 만듦) */
function ensureMound(scene: Phaser.Scene) {
  if (scene.textures.exists(DIG_TEXTURE)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x3e2818, 1).fillRect(1, 7, 12, 1); // 그림자
  g.fillStyle(0x5a3a24, 1).fillRect(1, 4, 12, 3).fillRect(3, 2, 8, 2);
  g.fillStyle(0x7a5236, 1).fillRect(2, 3, 10, 3).fillRect(4, 1, 6, 2);
  g.fillStyle(0x9a6a46, 1).fillRect(4, 2, 2, 1).fillRect(8, 4, 2, 1).fillRect(5, 1, 2, 1);
  g.fillStyle(0xc9d0d8, 1).fillRect(10, 3, 1, 1); // 작은 돌
  g.fillStyle(0xe8b0a0, 1).fillRect(2, 2, 1, 2); // 꿈틀거리는 지렁이 끝
  g.generateTexture(DIG_TEXTURE, 14, 8);
  g.destroy();
}
