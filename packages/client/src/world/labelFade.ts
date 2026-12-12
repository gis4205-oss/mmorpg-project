// 가게·주민 이름표 정리 (docs/ART_STYLE.md 3장): 머리 위 이름이 늘 크게 떠 화면을 덮고 겹치던 것을
// 작은 이름판(어두운 바탕) 모양으로, 내가 가까이(LABEL_NEAR칸) 있을 때만 또렷하게 — LABEL_FAR칸 밖이면 숨김.
// 말 걸기 안내("E 빵집 보리")가 뜬 주민은 같은 이름을 두 번 보이지 않게 이름판을 숨김.
// 다른 사람(플레이어) 이름은 그대로 늘 보임 (함께 노는 사람을 찾기 쉽게)
// 이름판끼리 겹치면 나에게 가까운 것만 (등불나무 밤마실처럼 주민이 모여 앉으면 이름이 포개지던 것) —
// 사람 이름표(내 것·다른 사람)는 늘 보이니 먼저 자리를 차지함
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

/** 화면에 놓인 글 상자 (월드 px) */
export type LabelBox = { l: number; t: number; r: number; b: number };

/** 이름판 둘레 여유 (px) — 딱 붙어도 읽기 어려워서 */
const CROWD_GAP = 1;

const overlaps = (a: LabelBox, b: LabelBox) =>
  a.l < b.r + CROWD_GAP && b.l < a.r + CROWD_GAP && a.t < b.b + CROWD_GAP && b.t < a.b + CROWD_GAP;

/**
 * 겹치지 않게 보일 이름판 고르기: fixed(늘 보이는 사람 이름표)가 먼저 자리를 차지하고,
 * boxes는 가까운 차례(앞이 먼저)로 놓아 이미 놓인 것과 겹치면 뺌. 돌려주는 것은 boxes 중 보일 것의 번호
 */
export function uncrowded(boxes: readonly LabelBox[], fixed: readonly LabelBox[]): Set<number> {
  const placed = [...fixed];
  const keep = new Set<number>();
  boxes.forEach((b, i) => {
    if (placed.some((p) => overlaps(p, b))) return;
    placed.push(b);
    keep.add(i);
  });
  return keep;
}

const boxOf = (t: Phaser.GameObjects.Text): LabelBox => {
  const l = t.x - t.displayWidth * t.originX;
  const top = t.y - t.displayHeight * t.originY;
  return { l, t: top, r: l + t.displayWidth, b: top + t.displayHeight };
};

/**
 * 매 프레임: 내 발(me)에서 거리대로 투명도, hide는 안내가 대신 이름을 보여 주는 이름판,
 * people은 늘 보이는 사람 이름표 (겹치면 이름판 쪽이 숨음)
 */
export function updateLabelFade(
  scene: Phaser.Scene,
  me: { x: number; y: number },
  hide: Phaser.GameObjects.Text | null,
  people: readonly Phaser.GameObjects.Text[] = [],
) {
  const set = faders.get(scene);
  if (!set) return;
  const shown: { t: Phaser.GameObjects.Text; a: number; d: number }[] = [];
  for (const t of set) {
    if (!t.active) {
      set.delete(t);
      continue;
    }
    const foot = t.y + ((t.getData('footDy') as number | undefined) ?? LABEL_FOOT_DY);
    const d = Math.hypot(t.x - me.x, foot - me.y);
    const a = t === hide || !t.visible ? 0 : labelAlpha(d);
    if (a > 0) shown.push({ t, a, d });
    else if (t.alpha !== 0) t.setAlpha(0);
  }
  shown.sort((x, y) => x.d - y.d);
  const fixed = people.filter((p) => p.active && p.visible && p.alpha > 0).map(boxOf);
  const keep = uncrowded(
    shown.map((s) => boxOf(s.t)),
    fixed,
  );
  shown.forEach((s, i) => {
    const a = keep.has(i) ? s.a : 0;
    if (s.t.alpha !== a) s.t.setAlpha(a);
  });
}
