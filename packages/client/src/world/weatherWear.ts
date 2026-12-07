// 날씨 옷차림: 비 오는 날 바깥이면 우산, 눈 오는 날 바깥이면 목도리. 그림만 (판정·서버 바뀜 없음)
// 한 화면에 한 맵만 보이므로 그 맵의 모든 사람(나·다른 사람·주민)이 같이 —
// 목도리는 옷 그림에 직접 (art/outfitSprites.ts setOutfitWear), 우산은 사람 뒤에 겹친 그림 (art/character.ts drawUmbrella)
import type Phaser from 'phaser';
import { decodeOutfit, outfitFromLook, type Weather } from '@mmo/shared';
import {
  CHAR_H,
  EXTRA,
  EXTRA_COLS,
  SIT_DROP,
  UMBRELLA_H,
  UMBRELLA_LIFT,
  UMBRELLA_W,
  WALK_COLS,
  WALK_CYCLE,
  accentTone,
  drawUmbrella,
} from '../art/character.ts';
import { ACT_BASE, EXTRA_BASE, setOutfitWear, syncOutfitWear } from '../art/outfitSprites.ts';
import { INDOOR_MAPS } from './ambience.ts';

export interface WeatherWear {
  umbrella: boolean;
  scarf: boolean;
}

/** 이 날씨·맵에서 입는 것 (지붕 아래 INDOOR_MAPS는 아무것도) */
export function wearFor(weather: Weather | undefined, mapId: string): WeatherWear {
  const outside = !INDOOR_MAPS.includes(mapId);
  return { umbrella: outside && weather === 'rain', scarf: outside && weather === 'snow' };
}

/** 우산을 쓰면 머리 위 이름을 이만큼 올림 (덮개에 겹치지 않게, px) */
export const UMBRELLA_NAME_LIFT = 10;
const STATE_KEY = 'weatherWear';

interface WearState {
  wear: WeatherWear;
  /** 등록한 사람 → 그 사람의 우산 그림 (처음 쓸 때 만듦) */
  sprites: Map<Phaser.GameObjects.Sprite, Phaser.GameObjects.Image | null>;
}

/** 이 사람에게 우산을 씌울 수 있게 등록 (나·다른 사람·주민 스프라이트 — 옷 텍스처 'outfit:<코드>') */
export function attachWear(scene: Phaser.Scene, sprite: Phaser.GameObjects.Sprite) {
  const st = state(scene);
  if (st.sprites.has(sprite)) return;
  st.sprites.set(sprite, null);
  // 사람이 사라지면 우산도 함께 (destroy는 스프라이트 데이터를 먼저 지우므로 여기서 직접 치움)
  sprite.once('destroy', () => {
    st.sprites.get(sprite)?.destroy();
    st.sprites.delete(sprite);
  });
}

/** 이 장면의 날씨 옷차림을 정함 (매 프레임 불러도 됨 — 옷 그림은 쓰는 것만 postupdate에서 맞춤) */
export function setWeatherWear(scene: Phaser.Scene, wear: WeatherWear) {
  const st = state(scene);
  setOutfitWear({ scarf: wear.scarf });
  st.wear = wear;
}

/** 지금 이 사람이 우산을 쓰는지 — 같은 프레임의 판단 (이름표·말풍선을 올릴 때) */
export function hasUmbrella(sprite: Phaser.GameObjects.Sprite): boolean {
  const st = sprite.scene?.data?.get(STATE_KEY) as WearState | undefined;
  return !!st && st.sprites.has(sprite) && showsUmbrella(st, sprite);
}

/** 우산을 펴는지: 비 오는 바깥, 보이는 사람, 도구를 휘두르는 중이 아님 */
function showsUmbrella(st: WearState, sprite: Phaser.GameObjects.Sprite): boolean {
  if (!st.wear.umbrella || !sprite.visible || !sprite.active) return false;
  return !(sprite.anims.isPlaying && sprite.anims.currentAnim?.key.startsWith('act:'));
}

/**
 * 그 칸에서 윗몸이 움직인 줄 수 (art/character.ts drawOutfit):
 * 걷기는 WALK_CYCLE의 body(올라감 -1·내려감 1), 숨쉬기 칸은 1px 아래로, 앉기는 SIT_DROP 아래로
 */
export function bodyBob(frame: number): number {
  if (frame < EXTRA_BASE) return WALK_CYCLE[frame % WALK_COLS]!.body;
  if (frame < ACT_BASE) {
    const col = (frame - EXTRA_BASE) % EXTRA_COLS;
    return col === EXTRA.breathe ? 1 : col === EXTRA.sit ? SIT_DROP : 0;
  }
  return 0;
}

function state(scene: Phaser.Scene): WearState {
  const had = scene.data.get(STATE_KEY) as WearState | undefined;
  if (had) return had;
  const st: WearState = { wear: { umbrella: false, scarf: false }, sprites: new Map() };
  // 장면의 update가 사람을 옮긴 뒤(postupdate)에 우산을 맞춤
  const tick = () => step(scene, st);
  scene.events.on('postupdate', tick);
  scene.events.once('shutdown', () => {
    scene.events.off('postupdate', tick);
    for (const img of st.sprites.values()) img?.destroy();
    st.sprites.clear();
    scene.data.remove(STATE_KEY);
  });
  scene.data.set(STATE_KEY, st);
  return st;
}

function step(scene: Phaser.Scene, st: WearState) {
  for (const [sprite, had] of st.sprites) {
    // 목도리: 이 사람의 옷 그림을 지금 날씨에 맞춤 (같으면 아무것도 안 함)
    syncOutfitWear(scene, sprite.texture.key);
    let img = had;
    if (!showsUmbrella(st, sprite)) {
      if (img?.visible) img.setVisible(false);
      continue;
    }
    const key = umbrellaTexture(scene, sprite.texture.key);
    if (!img) {
      img = scene.add.image(0, 0, key).setOrigin(0.5, 0);
      st.sprites.set(sprite, img);
    } else if (img.texture.key !== key) img.setTexture(key);
    // 사람 그림 맨 윗줄 = 스프라이트 위 끝. 우산 k줄 = 사람 (k − UMBRELLA_LIFT)줄
    const top = sprite.y - CHAR_H * sprite.originY;
    const frame = Number(sprite.frame.name);
    img.setPosition(
      Math.round(sprite.x),
      Math.round(top) - UMBRELLA_LIFT + bodyBob(Number.isFinite(frame) ? frame : 0),
    );
    if (!img.visible) img.setVisible(true);
    // 사람 바로 뒤 (자루는 머리에 가려짐)
    const depth = sprite.depth - 0.01;
    if (img.depth !== depth) img.setDepth(depth);
    if (img.alpha !== sprite.alpha) img.setAlpha(sprite.alpha);
  }
}

/** 옷 텍스처 키 → 우산 텍스처 키 (옷마다 한 번만 계산) */
const umbrellaKeys = new Map<string, string>();

/** 옷 텍스처 키 → 그 옷의 우산 텍스처 (색은 목도리와 같은 accentTone) */
function umbrellaTexture(scene: Phaser.Scene, outfitKey: string): string {
  let key = umbrellaKeys.get(outfitKey);
  if (key && scene.textures.exists(key)) return key;
  const code = outfitKey.startsWith('outfit:') ? outfitKey.slice('outfit:'.length) : '';
  const tone = accentTone(decodeOutfit(code) ?? outfitFromLook(0));
  key = `umbrella:${tone.base}`;
  umbrellaKeys.set(outfitKey, key);
  if (scene.textures.exists(key)) return key;
  const buf = drawUmbrella(tone);
  const tex = scene.textures.createCanvas(key, UMBRELLA_W, UMBRELLA_H);
  if (!tex) return key;
  tex.context.putImageData(
    new ImageData(new Uint8ClampedArray(buf.data), UMBRELLA_W, UMBRELLA_H),
    0,
    0,
  );
  tex.refresh();
  return key;
}
