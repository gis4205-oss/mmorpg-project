// 사진 찍기 (P 키 · 휴대폰 ⋯ "사진"): 지금 게임 화면을 PNG로 저장. 글·지도·알림·"Space" 안내는 빼고,
// 시간대 빛·날씨·이름표는 그대로. 오른쪽 아래에 작은 도장 (장소 · 게임 날짜). 이 기기에만 저장 (서버에 안 올림).
// 찍을 때마다 24×16 작은 판도 이 기기에 남김 → 내 집 사진 액자 앞에서 E로 걸면 그 작은 판만 서버로 (shared photoFrame.ts)
import type Phaser from 'phaser';
import { audio } from '../audio/engine.ts';
import { motion } from './motion.ts';
import { isTouchDevice } from './touch.ts';
import { WORLD_FONT } from '../world/worldText.ts';
import type { WorldScene } from '../scenes/WorldScene.ts';
import { keepFramePhoto, photoFileName, stampText } from './photoText.ts';
import { encodePhoto, photoFromPixels } from '@mmo/shared';
import './photo.css';

/** Phaser.Core.Events.PRE_RENDER (phaser를 값으로 불러오지 않으려고 — touch.ts 테스트) */
const PRE_RENDER = 'prerender';

/** HUD에서 이 depth 이상(지도·글·알림)은 사진에서 뺌. 시간대 어둠·불빛·날씨(-3~-1)는 남김 */
const HUD_HIDE_DEPTH = -0.5;

let game: Phaser.Game | null = null;
let busy = false;

const isField = (el: EventTarget | null) =>
  el instanceof HTMLElement && !!el.closest('input, textarea, select, [contenteditable]');

/** HudScene.create에서 한 번 (P 키) */
export function installPhoto(g: Phaser.Game) {
  if (game) return;
  game = g;
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isField(e.target)) return;
    takePhoto();
  });
}

const notice = (text: string, kind: 'info' | 'error' = 'info') =>
  game?.events.emit('notice', { text, kind });

export function takePhoto() {
  const g = game;
  if (!g || busy) return;
  const world = g.scene.getScene('world') as WorldScene | null;
  const hud = g.scene.getScene('hud');
  if (!world?.sys.isActive() || !world.ready)
    return notice('게임 화면에서 찍을 수 있어요.', 'error');
  busy = true;
  const hidden: Phaser.GameObjects.GameObject[] = [];
  const restore: (() => void)[] = [];
  const hide = (
    o: Phaser.GameObjects.GameObject & { visible: boolean; setVisible(v: boolean): unknown },
  ) => {
    if (!o.visible) return;
    o.setVisible(false);
    hidden.push(o);
  };
  let stamp = '';
  // 모든 장면의 update가 끝난 뒤, 그리기 직전에 숨김 (update가 다시 켜지 않게)
  g.events.once(PRE_RENDER, () => {
    for (const o of hud?.children.list ?? []) {
      const v = o as Phaser.GameObjects.Text;
      if (v.depth >= HUD_HIDE_DEPTH) {
        if (v.type === 'Text' && !stamp && v.text?.includes('\n')) stamp = stampText(v.text);
        hide(v);
      }
    }
    // 도구 칸 테두리, 머리 위 안내 ("E 열기", "Space 다람쥐", "E 돌리기 · Q 밀기" …)
    hide(world.target);
    for (const s of world.spots) hide(s.hint);
    for (const h of [world.chestHint, world.bedHint, world.turnHint, world.spawnHint])
      if (h) hide(h);
    // 안내가 대신 보여 주던 주민 이름판은 사진에 남김 (안내는 말 걸기 거리 안이라 또렷하게)
    const named = world.hintLabel;
    if (named && named.alpha === 0) {
      named.setAlpha(1);
      restore.push(() => named.setAlpha(0));
    }
  });
  g.renderer.snapshot((img) => {
    for (const o of hidden) (o as Phaser.GameObjects.Image).setVisible(true);
    for (const r of restore) r();
    if (!(img instanceof HTMLImageElement)) {
      busy = false;
      return notice('사진을 찍지 못했어요.', 'error');
    }
    flash();
    audio.play('shutter');
    void save(img, stamp).finally(() => (busy = false));
  });
}

/** 찰칵: 화면이 잠깐 하얗게 (움직임 줄이기면 없음) */
function flash() {
  if (motion.reduced) return;
  const el = Object.assign(document.createElement('div'), { className: 'photo-flash' });
  document.body.append(el);
  setTimeout(() => el.remove(), 400);
}

async function save(img: HTMLImageElement, stamp: string) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d');
  if (!g) return notice('사진을 찍지 못했어요.', 'error');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0);
  // 사진 액자에 걸 작은 판 (24×16, 16색 — 도장을 찍기 전 화면으로)
  try {
    keepFramePhoto(
      encodePhoto(photoFromPixels(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)),
    );
  } catch {
    // 읽을 수 없는 화면: 액자 사진만 건너뜀
  }
  if (stamp) drawStamp(g, c.width, c.height, `✿ ${stamp}`);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!blob) return notice('사진을 찍지 못했어요.', 'error');
  const name = photoFileName(new Date());
  // 휴대폰: 공유 창(사진 앱에 저장·보내기), 안 되면 내려받기
  const file = new File([blob], name, { type: 'image/png' });
  if (isTouchDevice() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return notice('사진을 보냈어요.');
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  notice(`사진을 저장했어요: ${name}`);
}

/** 오른쪽 아래 도장: 어두운 바탕 + 크림색 글 (화면 크기에 맞춰 글자 크기) */
function drawStamp(g: CanvasRenderingContext2D, w: number, h: number, text: string) {
  const size = Math.max(12, Math.round(Math.min(w, h) / 40));
  g.font = `bold ${size}px ${WORLD_FONT}`;
  const pad = Math.round(size * 0.5);
  const tw = Math.ceil(g.measureText(text).width);
  const bw = tw + pad * 2;
  const bh = size + pad * 2;
  const x = w - bw - pad;
  const y = h - bh - pad;
  g.fillStyle = 'rgba(27, 36, 48, 0.72)';
  g.fillRect(x, y, bw, bh);
  g.fillStyle = '#fff6c8';
  g.textBaseline = 'middle';
  g.fillText(text, x + pad, y + bh / 2 + 1);
}
