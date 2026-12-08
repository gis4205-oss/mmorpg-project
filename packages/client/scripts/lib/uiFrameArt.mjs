// 화면 창 테두리 (docs/ART_STYLE.md 3장): 9칸 나눠 늘리는 작은 그림 — CSS border-image·Phaser NineSlice가 씀
// 모두 SLICE(6)칸 모서리, 화면에서는 2배(12px)로 그림. 빛은 왼쪽 위에서
//  - ui_paper.png 16×16: 종이 창 (잉크 선·둥근 모서리·안쪽 빛과 그늘·바느질 점선, 가운데 종이색 채움)
//  - ui_wood.png 16×16: 나무 틀 (툴바·가방·HUD 정보 — 나뭇결·모서리 놋쇠 못, 가운데 비움: 뒤의 어두운 바탕이 보임)
//  - ui_slot.png 12×12 / ui_slot_on.png: 칸 (안으로 파인 홈, 고른 칸은 금빛 테)
import { Pixels } from './pixels.mjs';

export const UI_SLICE = 6;
export const UI_SLOT_SLICE = 4;

const INK = '#2b2233';
const PAPER = '#f4e9d8';
const PAPER_HI = '#fffaf0';
const PAPER_LO = '#d4c2a2';
const STITCH = '#c9b28c';
const WOOD_HI = '#c8925a';
const WOOD = '#9a6a3c';
const WOOD_GRAIN = '#86582f';
const WOOD_LO = '#6a4428';
const BRASS = '#f2c94c';
const BRASS_LO = '#a8742a';
const NIGHT = '#1b2430';

/** 둥근 모서리 잉크 테두리 한 줄 (바깥 모서리 한 칸은 비움) */
function inkRing(p, w, h) {
  for (let x = 2; x < w - 2; x++) {
    p.set(x, 0, INK);
    p.set(x, h - 1, INK);
  }
  for (let y = 2; y < h - 2; y++) {
    p.set(0, y, INK);
    p.set(w - 1, y, INK);
  }
  p.set(1, 1, INK);
  p.set(w - 2, 1, INK);
  p.set(1, h - 2, INK);
  p.set(w - 2, h - 2, INK);
}

/** (x,y)가 바깥에서 몇 칸째인지 (0 = 가장 바깥) */
const ring = (x, y, w, h) => Math.min(x, y, w - 1 - x, h - 1 - y);

function paper() {
  const S = 16;
  const p = new Pixels(S, S);
  for (let y = 1; y < S - 1; y++)
    for (let x = 1; x < S - 1; x++) {
      if ((x === 1 || x === S - 2) && (y === 1 || y === S - 2)) continue;
      const r = ring(x, y, S, S);
      // 첫째 안쪽 줄: 위·왼쪽 밝게, 아래·오른쪽 그늘 (둘째 줄까지 아래는 그늘을 한 번 더 — 종이가 두툼하게)
      if (r === 1) p.set(x, y, x === S - 2 || y === S - 2 ? PAPER_LO : PAPER_HI);
      else if (r === 2 && (y === S - 3 || x === S - 3)) p.set(x, y, '#e6d6ba');
      else p.set(x, y, PAPER);
    }
  inkRing(p, S, S);
  // 바느질 점선: 안쪽 4칸째 줄을 한 칸씩 건너 (모서리 6칸 안에서만 — 늘어나는 변에는 같은 무늬가 이어짐)
  for (let i = 4; i < S - 4; i++) {
    if (i % 2 === 0) {
      p.set(i, 4, STITCH);
      p.set(i, S - 5, STITCH);
      p.set(4, i, STITCH);
      p.set(S - 5, i, STITCH);
    }
  }
  return p;
}

function wood() {
  const S = 16;
  const p = new Pixels(S, S);
  for (let y = 1; y < S - 1; y++)
    for (let x = 1; x < S - 1; x++) {
      if ((x === 1 || x === S - 2) && (y === 1 || y === S - 2)) continue;
      const r = ring(x, y, S, S);
      if (r > 4) continue; // 가운데는 비움
      if (r === 4) {
        p.set(x, y, INK); // 안쪽 잉크 선
        continue;
      }
      // 이 줄의 아래 변·오른쪽 변인지
      const bottomRight = y === S - 1 - r || x === S - 1 - r;
      let c = WOOD;
      if (r === 1) c = bottomRight ? WOOD_LO : WOOD_HI;
      else if (r === 3)
        c = bottomRight ? WOOD_HI : WOOD_LO; // 안쪽 턱: 빛이 반대로 (파인 홈)
      // 나뭇결: 가로 변은 가로줄, 세로 변은 세로줄 (한 칸 건너 짧게)
      else if ((y <= 3 || y >= S - 4) && x % 5 === 2) c = WOOD_GRAIN;
      else if ((x <= 3 || x >= S - 4) && y % 5 === 3) c = WOOD_GRAIN;
      p.set(x, y, c);
    }
  inkRing(p, S, S);
  // 모서리 놋쇠 못
  for (const [x, y] of [
    [2, 2],
    [S - 4, 2],
    [2, S - 4],
    [S - 4, S - 4],
  ]) {
    p.rect(x, y, 2, 2, BRASS);
    p.set(x + 1, y + 1, BRASS_LO);
  }
  return p;
}

function slot(on) {
  const S = 12;
  const p = new Pixels(S, S);
  const rim = on ? '#ffe38a' : '#4a4058';
  const rimLo = on ? '#e8c45a' : '#3a3346';
  for (let y = 1; y < S - 1; y++)
    for (let x = 1; x < S - 1; x++) {
      if ((x === 1 || x === S - 2) && (y === 1 || y === S - 2)) continue;
      const r = ring(x, y, S, S);
      let c = '#1b2430b0';
      if (r === 1) c = x === S - 2 || y === S - 2 ? rimLo : rim;
      else if (r === 2) c = x === S - 3 || y === S - 3 ? '#5a5068c0' : `${NIGHT}e0`; // 홈: 위·왼쪽 그늘
      p.set(x, y, c);
    }
  inkRing(p, S, S);
  return p;
}

export function buildUiFrames() {
  return {
    ui_paper: paper(),
    ui_wood: wood(),
    ui_slot: slot(false),
    ui_slot_on: slot(true),
  };
}
