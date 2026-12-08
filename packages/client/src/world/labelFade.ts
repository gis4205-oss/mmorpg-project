// 가게·주민 이름표 정리 (docs/ART_STYLE.md 3장): 머리 위 이름이 늘 크게 떠 화면을 덮고 겹치던 것을
// 작은 이름판(어두운 바탕) 모양으로, 내가 가까이(LABEL_NEAR칸) 있을 때만 또렷하게 — LABEL_FAR칸 밖이면 숨김.
// 말 걸기 안내("E 빵집 보리")가 뜬 주민은 같은 이름을 두 번 보이지 않게 이름판을 숨김.
// 다른 사람(플레이어) 이름은 그대로 늘 보임 (함께 노는 사람을 찾기 쉽게)
import type Phaser from 'phaser';
import { TILE_SIZE } from '@mmo/shared';

/** 이 거리(칸) 안이면 또렷 */
export const LABEL_NEAR = 3;
/** 이 거리(칸) 밖이면 숨김 (그 사이는 차츰 흐려짐) */
export const LABEL_FAR = 6;
/** 이름판 아래 끝에서 그 사람(가게)의 발까지 (월드 px) — 거리는 발끼리 잼 */
export const LABEL_FOOT_DY = 29;
/** 이름판 바탕 (밤에도 읽히게 조금 진하게) */
export const PLATE_BG = '#1b2430c0';

/** 발끼리 거리(px) → 이름판 투명도 */
export function labelAlpha(distPx: number): number {
  const t = distPx / TILE_SIZE;
  if (t <= LABEL_NEAR) return 1;
  if (t >= LABEL_FAR) return 0;
  // 0.05 단위로 (매 프레임 조금씩 바뀌어도 글자 그림을 다시 올리지 않게 — 투명도는 글자 그림과 따로지만 비교를 줄임)
  return Math.round((1 - (t - LABEL_NEAR) / (LABEL_FAR - LABEL_NEAR)) * 20) / 20;
}

const faders = new WeakMap<Phaser.Scene, Set<Phaser.GameObjects.Text>>();

/**
 * 이름판 모양으로 바꾸고 거리에 따라 흐려지게 등록 (장면이 끝나거나 글이 없어지면 저절로 빠짐).
 * footDy = 이름판 아래 끝에서 그 사람·물건의 발(바닥)까지 (월드 px, 이름판이 물건 아래에 있으면 음수)
 */
export function nearLabel<T extends Phaser.GameObjects.Text>(
  scene: Phaser.Scene,
  t: T,
  footDy = LABEL_FOOT_DY,
): T {
  let set = faders.get(scene);
  if (!set) {
    set = new Set();
    faders.set(scene, set);
  }
  set.add(t);
  t.setData('footDy', footDy);
  t.once('destroy', () => set.delete(t));
  t.setBackgroundColor(PLATE_BG).setPadding(3, 1, 3, 1).setStroke('#1b2430', 0);
  // 처음엔 숨김 (첫 updateLabelFade에서 거리대로)
  t.setAlpha(0);
  return t;
}

/** 매 프레임: 내 발(me)에서 거리대로 투명도, hide는 안내가 대신 이름을 보여 주는 이름판 */
export function updateLabelFade(
  scene: Phaser.Scene,
  me: { x: number; y: number },
  hide: Phaser.GameObjects.Text | null,
) {
  const set = faders.get(scene);
  if (!set) return;
  for (const t of set) {
    if (!t.active) {
      set.delete(t);
      continue;
    }
    const foot = t.y + ((t.getData('footDy') as number | undefined) ?? LABEL_FOOT_DY);
    const a = t === hide ? 0 : labelAlpha(Math.hypot(t.x - me.x, foot - me.y));
    if (t.alpha !== a) t.setAlpha(a);
  }
}
