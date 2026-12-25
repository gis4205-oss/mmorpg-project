// 도트 그림 생성기: tiles.png(16×16 타일 64칸), player.png(외형 프리셋 4방향 걷기, 16×32 프레임) 등
// 실행: pnpm gen:art   — 출력: packages/client/public/assets/
// 나중에 진짜 에셋으로 바꿀 때는 같은 크기·같은 칸 순서로 PNG만 교체하면 됨.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pixels, bayer, rng } from './lib/pixels.mjs';
import { T, TILESET } from './lib/tiles.mjs';
import { C, GROUND, TREE } from './lib/palette.mjs';
import { buildTrees } from './lib/treeArt.mjs';
import { buildLife } from './lib/lifeArt.mjs';
import { buildUiFrames } from './lib/uiFrameArt.mjs';
import {
  PROP_COLS,
  PROP_H,
  PROP_W,
  buildNodes2,
  buildProps,
  buildScatter,
} from './lib/propArt.mjs';
import { FURNITURE, LOOK_COUNT, canTurn, itemById, outfitFromLook } from '@mmo/shared';
import { CHAR_H, CHAR_W, WALK_COLS, drawOutfit } from '../src/art/character.ts';
import { buildProduceSheet } from './lib/produce.mjs';
import { drawTallCrop } from './lib/tallCropArt.mjs';
import { TALL_CROPS } from '../src/world/tallCrops.ts';
import {
  buildEdgeSheet,
  buildFxSheet,
  buildGlow,
  buildLighthouse,
  buildPartyBunting,
  buildPartyMat,
  buildHarvestDeco,
  buildStarlightTree,
  buildBlossomCart,
  buildSandcastle,
} from './lib/mapArt.mjs';
import { buildGiants, drawRareIcons } from './lib/spawnArt.mjs';
import { buildCritters } from './lib/critterArt.mjs';
import { BIG_FURNITURE, SIDE_FURNITURE } from './lib/furnitureArt.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../public/assets');
const S = TILESET.size;

const sheet = new Pixels(TILESET.columns * S, TILESET.rows * S);

/** 타일 번호(GID) 칸에 그리기. draw(p, rand)는 16×16 Pixels에 그림 */
function tile(gid, draw, seed = gid) {
  const p = new Pixels(S, S);
  draw(p, rng(seed));
  const i = gid - 1;
  sheet.blit(p, (i % TILESET.columns) * S, Math.floor(i / TILESET.columns) * S);
}

function speckle(p, rand, base, dots, count) {
  p.rect(0, 0, S, S, base);
  for (let n = 0; n < count; n++)
    p.set(Math.floor(rand() * S), Math.floor(rand() * S), dots[n % dots.length]);
}

const grass = (p, rand) => speckle(p, rand, C.grass, [C.grassDark, C.grassLight], 18);

// ── 바닥 ───────────────────────────────────────────────
tile(T.GRASS, grass);
tile(T.GRASS_FLOWERS, (p, rand) => {
  grass(p, rand);
  for (const [x, y, c] of [
    [3, 4, C.pink],
    [11, 3, C.yellow],
    [7, 10, C.white],
    [13, 12, C.pink],
    [2, 13, C.yellow],
  ]) {
    p.set(x, y, c);
    p.set(x, y + 1, C.grassDark);
  }
});
tile(T.GRASS_TUFT, (p, rand) => {
  grass(p, rand);
  for (const [x, y] of [
    [3, 6],
    [10, 11],
  ]) {
    p.set(x, y, C.grassDark);
    p.set(x + 2, y, C.grassDark);
    p.set(x + 1, y - 1, C.leafDark);
    p.set(x + 1, y, C.leafDark);
  }
});
tile(T.PATH, (p, rand) => speckle(p, rand, C.path, [C.pathDark, C.pathLight, C.pathDark], 22));
tile(T.PLAZA, (p) => {
  p.rect(0, 0, S, S, C.stone);
  // 벽돌 줄눈 (윗줄과 아랫줄을 반 칸 엇갈림)
  p.rect(0, 7, S, 1, C.stoneDark);
  p.rect(0, 15, S, 1, C.stoneDark);
  p.rect(7, 0, 1, 7, C.stoneDark);
  p.rect(15, 8, 1, 7, C.stoneDark);
  p.rect(1, 0, 5, 1, C.stoneLight);
  p.rect(9, 8, 5, 1, C.stoneLight);
});
tile(T.WATER, (p, rand) => {
  speckle(p, rand, C.water, [C.waterDark], 10);
  p.rect(2, 4, 4, 1, C.waterLight);
  p.rect(9, 10, 5, 1, C.waterLight);
  p.rect(11, 2, 2, 1, C.waterLight);
});
tile(T.SAND, (p, rand) => speckle(p, rand, C.sand, [C.sandDark], 16));
tile(T.SOIL, (p, rand) => {
  speckle(p, rand, C.soil, [C.soilDark], 14);
  for (let n = 0; n < 3; n++) p.set(Math.floor(rand() * S), Math.floor(rand() * S), C.soilPebble);
});

// ── 건물 ─────────────────────────────────────────────── (빽빽한 도트 2: 기와·회벽·화분 — 칸끼리 이어지게)
/** 회벽: 옅은 얼룩 + 아래 나무 걸레받이 */
// 회벽 (빽빽한 도트 5 — 다시 칠하기): 처마 그늘이 위에서 점찍기로 옅어지고, 밑동은 땅에서 올라온 그늘.
// 회벽 두 색(C.wall·wallDark)만 써서 바깥 꾸밈 벽 색 바꾸기(client houseExterior.ts)와 맞음
const wall = (p) => {
  p.rect(0, 0, S, S, C.wall);
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < S; x++) if ((5.5 - y) / 7 > bayer(x, y)) p.set(x, y, C.wallDark);
  // 회벽 결: 작은 얼룩 (한두 점)
  for (const [x, y] of [
    [2, 8],
    [9, 7],
    [13, 10],
    [5, 10],
    [11, 6],
  ]) {
    p.set(x, y, C.wallDark);
    if (bayer(x + 1, y) < 0.5) p.set(x + 1, y, C.wallDark);
  }
  for (let x = 0; x < S; x++) {
    if (bayer(x, 11) < 0.25) p.set(x, 11, C.wallDark);
    if (bayer(x, 12) < 0.5) p.set(x, 12, C.wallDark);
  }
  p.rect(0, 13, S, 1, C.wallDark);
  p.rect(0, 14, S, 1, TREE.beam[2]);
  p.rect(0, 15, S, 1, TREE.beam[1]);
};
tile(T.WALL, wall);
tile(T.WINDOW, (p) => {
  wall(p);
  // 창틀·유리 (왼쪽 위에서 빛: 유리에 비스듬한 반사)
  p.rect(2, 1, 12, 11, TREE.beam[0]);
  p.rect(3, 2, 10, 9, C.glass);
  p.rect(3, 8, 10, 2, C.waterLight);
  for (let i = 0; i < 3; i++) p.set(8 + i, 4 - i, C.white);
  p.set(9, 4, C.white);
  // 커튼 (양쪽, 가운데 끈)
  p.rect(3, 2, 2, 9, TREE.curtain);
  p.rect(11, 2, 2, 9, TREE.curtain);
  p.set(4, 6, C.pink);
  p.set(11, 6, C.pink);
  // 창살
  p.rect(7, 2, 2, 9, TREE.beam[1]);
  p.rect(3, 6, 10, 1, TREE.beam[1]);
  // 창턱 + 꽃 상자
  p.rect(1, 12, 14, 1, TREE.beam[2]);
  p.rect(2, 13, 12, 2, C.wood);
  p.rect(2, 14, 12, 1, C.woodDark);
  for (const [x, c] of [
    [3, C.pink],
    [5, C.yellow],
    [7, C.red],
    [9, C.pink],
    [11, C.yellow],
    [12, C.white],
  ]) {
    p.set(x, 11, c);
    p.set(x, 12, C.leaf);
    p.set(x + 1, 12, C.leafDark);
  }
});
tile(T.DOOR, (p) => {
  wall(p);
  // 둥근 문틀 + 세로 널빤지 + 작은 창 + 손잡이 + 돌 디딤판
  p.rect(2, 2, 12, 14, TREE.beam[0]);
  p.rect(3, 1, 10, 1, TREE.beam[0]);
  p.rect(3, 3, 10, 12, C.wood);
  p.rect(4, 2, 8, 1, C.wood);
  for (const x of [5, 8, 11]) p.rect(x, 3, 1, 12, C.woodDark);
  p.rect(3, 3, 1, 12, C.woodLight);
  p.rect(6, 4, 4, 3, C.glass);
  p.set(6, 4, C.white);
  p.rect(6, 7, 4, 1, TREE.beam[0]);
  p.set(10, 10, C.yellow);
  p.set(10, 11, C.woodDark);
  p.rect(1, 15, 14, 1, C.stoneLight);
  p.rect(2, 14, 1, 1, C.stoneDark);
  p.rect(13, 14, 1, 1, C.stoneDark);
});
/** 기와: 4px 줄, 8px 폭으로 반씩 엇갈림. 줄마다 위는 빛·아래는 그늘, 틈은 진하게 (16px에 딱 맞아 칸끼리 이어짐) */
const shingles = (p, rows) => {
  for (let y = 0; y < rows * 4; y++)
    for (let x = 0; x < S; x++) {
      const r = Math.floor(y / 4);
      const ly = y % 4;
      const lx = (x + (r % 2) * 4) % 8;
      // 기와 한 장: 위는 빛, 아래 끝은 둥글게 (모서리 두 픽셀이 틈 색)
      let s = 3;
      if (ly === 0) s = lx >= 1 && lx <= 5 ? 4 : 3;
      if (ly === 2) s = lx === 0 || lx === 6 ? 2 : 3;
      if (ly === 3) s = lx === 0 || lx >= 6 ? 1 : 2;
      if (lx === 7 && ly < 3) s = 1;
      // 기와 한 장 안에서도 빛 → 그늘을 점찍기로 섞음 (윗줄 반짝임 조금, 셋째 줄은 반쯤 그늘)
      if (ly === 1 && lx >= 1 && lx <= 5 && bayer(x + r * 2, y + 1) < 0.15) s = 4; // y+1: 둘째 줄 문턱은 0.28 이상이라 그대로면 안 켜짐
      if (ly === 2 && lx >= 1 && lx <= 5 && bayer(x, y) < 0.5) s = 2;
      // 몇 장은 살짝 어두운 기와 (칸 안에서만 — 같은 칸이 되풀이돼도 고르게 보이게)
      if ((r * 3 + Math.floor((x + (r % 2) * 4) / 8)) % 5 === 2 && s > 1 && s < 4) s--;
      p.set(x, y, TREE.roof[s]);
    }
};
tile(T.ROOF, (p) => shingles(p, 4));
tile(T.ROOF_EAVE, (p) => {
  shingles(p, 3);
  // 처마 끝: 기와 끝줄 → 그늘진 처마 밑 → 나무 받침 → 그늘진 벽 윗부분
  p.rect(0, 9, S, 1, TREE.roof[2]);
  p.rect(0, 10, S, 1, TREE.roof[1]);
  p.rect(0, 11, S, 1, TREE.roof[0]);
  p.rect(0, 12, S, 1, TREE.beam[0]);
  p.rect(0, 13, S, 3, C.wallDark);
  p.rect(0, 15, S, 1, C.wall);
  for (const x of [3, 11]) p.rect(x, 12, 2, 3, TREE.beam[1]);
});

// ── 나무·울타리 ────────────────────────────────────────
tile(T.TREE_TOP, (p) => {
  p.circle(8, 10, 8, C.leafDark);
  p.circle(8, 9.5, 7, C.leaf);
  p.circle(6, 7, 3, C.leafLight);
  p.set(10, 5, C.leafLight);
  p.set(11, 11, C.leafDark);
  p.set(4, 12, C.leafDark);
});
tile(T.TREE_TRUNK, (p) => {
  p.circle(8, -6, 9, C.leafDark);
  p.circle(8, -6.5, 8, C.leaf);
  p.rect(3, 13, 10, 2, C.shadow);
  p.rect(6, 2, 4, 12, C.trunk);
  p.rect(6, 2, 1, 12, C.woodDark);
  p.rect(5, 12, 6, 2, C.trunk);
});
tile(T.FENCE, (p) => {
  p.rect(0, 5, S, 2, C.wood);
  p.rect(0, 10, S, 2, C.wood);
  p.rect(0, 6, S, 1, C.woodDark);
  p.rect(0, 11, S, 1, C.woodDark);
  for (const x of [1, 12]) {
    p.rect(x, 2, 3, 13, C.woodLight);
    p.rect(x + 2, 2, 1, 13, C.woodDark);
  }
});

// ── 분수 (2×2 타일) ──────────────────────────────────── (빽빽한 도트 3: 돌 테두리·물 깊이·물결 고리)
{
  const f = new Pixels(32, 32);
  // 바깥 돌 테두리: 돌 조각마다 빛·그늘, 아래쪽은 그늘
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const dx = x + 0.5 - 16;
      const dy = y + 0.5 - 16.5;
      const d = Math.hypot(dx, dy);
      if (d > 15) continue;
      if (d > 11.5) {
        const a = Math.atan2(dy, dx);
        const seg = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 14);
        const edge = Math.abs(((a + Math.PI) / (Math.PI * 2)) * 14 - seg - 0.5) > 0.42;
        let c = seg % 2 ? C.stone : C.stoneLight;
        if (dy > 4) c = seg % 2 ? C.stoneDark : C.stone;
        if (d > 14.2 || edge) c = C.stoneDark;
        if (d < 12.3) c = dy < 0 ? C.stoneDark : C.stoneLight;
        f.set(x, y, c);
      } else {
        // 물: 가장자리는 얕고(밝게) 가운데로 갈수록 깊게, 위쪽 안벽 그늘
        let c = d > 9.5 ? C.water : d > 6 ? C.waterDark : GROUND.water[1];
        if (dy < -8.5) c = GROUND.water[1];
        f.set(x, y, c);
      }
    }
  // 물결 고리 (가운데 받침을 둘러싼 두 줄 — 군데군데 끊김)
  for (const [r, c] of [
    [6.5, C.waterLight],
    [9.5, GROUND.water[5]],
  ])
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      if (Math.sin(a * 3 + r) > 0.35) continue;
      f.set(
        Math.round(16 + Math.cos(a) * r - 0.5),
        Math.round(16.5 + Math.sin(a) * r * 0.9 - 0.5),
        c,
      );
    }
  // 가운데 받침 + 위 그릇 + 물줄기
  f.circle(16, 17, 4, C.stoneDark);
  f.circle(16, 16.5, 3.5, C.stone);
  f.rect(14, 15, 2, 1, C.stoneLight);
  f.rect(15, 9, 2, 7, C.stone);
  f.rect(15, 9, 1, 7, C.stoneLight);
  f.rect(13, 8, 6, 2, C.stoneDark);
  f.rect(13, 8, 6, 1, C.stoneLight);
  f.rect(15, 3, 2, 5, C.waterLight);
  f.set(15, 3, C.white);
  for (const [x, y] of [
    [13, 5],
    [18, 5],
    [12, 7],
    [19, 7],
  ])
    f.set(x, y, C.waterLight);
  f.set(14, 4, C.white);
  f.set(17, 4, C.white);
  const parts = [
    [T.FOUNTAIN_TL, 0, 0],
    [T.FOUNTAIN_TR, 16, 0],
    [T.FOUNTAIN_BL, 0, 16],
    [T.FOUNTAIN_BR, 16, 16],
  ];
  for (const [gid, sx, sy] of parts) tile(gid, (p) => p.blit(f, 0, 0, { sx, sy, w: S, h: S }));
}

// ── 소품 ───────────────────────────────────────────────
/** 소품 그림 뒤 그늘 (외곽선 뒤에 — 그늘은 외곽선을 두르지 않음) */
const propShadow = (p, x, y, w) => {
  for (let i = 0; i < w; i++)
    for (let j = 0; j < 2; j++) if (!p.alpha(x + i, y + j)) p.set(x + i, y + j, C.shadow);
};
tile(T.BENCH, (p) => {
  // 등받이 널 두 장(위) + 앉는 널(아래) + 가는 쇠 다리·팔걸이 (왼쪽 위에서 빛)
  const I = ['#4a4a55', '#6a6a78'];
  p.rect(2, 2, 12, 2, C.woodLight);
  p.rect(2, 3, 12, 1, C.wood);
  p.rect(2, 5, 12, 2, C.woodLight);
  p.rect(2, 6, 12, 1, C.wood);
  for (const x of [3, 12]) p.rect(x, 7, 1, 2, I[0]);
  p.rect(1, 9, 14, 2, C.woodLight);
  p.rect(1, 10, 14, 1, C.wood);
  p.rect(1, 11, 14, 1, C.woodDark);
  for (const x of [5, 10]) p.set(x, 9, C.wood);
  for (const x of [2, 13]) {
    p.rect(x, 12, 1, 2, I[0]);
    p.set(x, 12, I[1]);
  }
  p.rect(0, 8, 2, 1, I[0]);
  p.rect(14, 8, 2, 1, I[0]);
  p.outline(0, 0, S, S, C.ink);
  propShadow(p, 1, 14, 14);
});
tile(T.BUSH, (p) => {
  // 둥근 덩어리 셋이 겹친 덤불: 덩어리마다 왼쪽 위 빛, 아래 그늘, 작은 꽃
  const blobs = [
    [5, 9, 4.5],
    [11, 9, 4.5],
    [8, 6.5, 5],
  ];
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let best = null;
      let bv = -1;
      for (const b of blobs) {
        const v = b[2] - Math.hypot(x + 0.5 - b[0], y + 0.5 - b[1]);
        if (v > bv) {
          bv = v;
          best = b;
        }
      }
      if (bv < 0 || y > 13) continue;
      const lam = -((x + 0.5 - best[0]) * 0.6 + (y + 0.5 - best[1]) * 0.8) / best[2];
      let s = 2 + Math.round(lam * 1.6);
      if (y > 11) s--;
      p.set(x, y, TREE.leaf[Math.max(1, Math.min(5, s))]);
    }
  for (const [x, y] of [
    [6, 5],
    [10, 8],
    [4, 10],
  ]) {
    p.set(x, y, TREE.leaf[1]);
    p.set(x + 1, y - 1, TREE.leaf[4]);
  }
  p.set(11, 6, C.pink);
  p.set(5, 8, C.pink);
  p.set(9, 11, C.white);
  p.outline(0, 0, S, S, TREE.ink);
  propShadow(p, 2, 14, 12);
});
tile(T.ROCK, (p) => {
  // 둥근 돌: 빛 쪽 면·그늘 면·금 하나·이끼 조금
  const R = ['#5f5c58', '#7a7670', '#8d8a85', '#a9a6a0', '#c8c5bf'];
  for (let y = 3; y < 14; y++)
    for (let x = 1; x < 15; x++) {
      const nx = (x + 0.5 - 8) / 6.5;
      const ny = (y + 0.5 - 9) / (y < 9 ? 5.5 : 4.6);
      if (nx * nx + ny * ny > 1) continue;
      const lam = -(nx * 0.6 + ny * 0.8);
      let s = 2 + Math.round(lam * 1.7);
      if ((x * 7 + y * 3) % 11 === 0) s--;
      p.set(x, y, R[Math.max(0, Math.min(4, s))]);
    }
  p.set(9, 8, R[0]);
  p.set(10, 9, R[0]);
  p.set(10, 10, R[1]);
  for (const [x, y] of [
    [5, 4],
    [6, 4],
    [4, 5],
  ])
    p.set(x, y, C.leafLight);
  p.set(5, 5, C.leaf);
  p.outline(0, 0, S, S, '#3e3b38');
  propShadow(p, 2, 14, 12);
});
tile(T.BOARD, (p) => {
  p.rect(2, 7, 2, 9, C.woodDark);
  p.rect(12, 7, 2, 9, C.woodDark);
  p.rect(1, 1, 14, 10, C.woodDark);
  p.rect(2, 2, 12, 8, C.wood);
  p.rect(3, 3, 4, 5, C.white);
  p.rect(8, 4, 5, 3, C.yellow);
  p.rect(9, 8, 3, 1, C.white);
});
tile(T.MAILBOX, (p) => {
  p.rect(5, 13, 6, 2, C.shadow);
  p.rect(7, 8, 2, 7, C.woodDark);
  p.rect(3, 2, 10, 7, C.red);
  p.rect(3, 2, 10, 1, '#f07a6a');
  p.rect(5, 4, 6, 1, '#a8443a');
  p.rect(12, 3, 1, 3, C.yellow);
});
tile(T.SIGN, (p) => {
  p.rect(7, 7, 2, 9, C.woodDark);
  p.rect(2, 2, 12, 7, C.woodDark);
  p.rect(3, 3, 10, 5, C.woodLight);
  p.rect(5, 5, 6, 1, C.woodDark);
});
tile(T.BIN, (p) => {
  p.rect(1, 13, 14, 2, C.shadow);
  p.rect(1, 5, 14, 9, C.woodDark);
  p.rect(2, 6, 12, 7, C.wood);
  p.rect(2, 9, 12, 1, C.woodDark);
  p.rect(0, 3, 16, 3, C.woodLight);
  p.rect(0, 5, 16, 1, C.woodDark);
});
tile(T.CHEST, (p) => {
  p.rect(2, 13, 12, 2, C.shadow);
  p.rect(2, 5, 12, 9, C.woodDark);
  p.rect(3, 6, 10, 7, C.wood);
  p.rect(2, 8, 12, 1, C.woodDark);
  p.rect(7, 7, 2, 3, C.yellow);
});
tile(T.FLOWER_POT, (p) => {
  // 테라코타 화분 (테두리·몸통 둥근 그늘) + 잎 덩어리 + 꽃
  p.rect(4, 9, 8, 2, '#d98a62');
  p.rect(4, 10, 8, 1, '#a0613c');
  p.rect(5, 11, 6, 3, '#c07a4f');
  p.rect(5, 11, 1, 3, '#d98a62');
  p.rect(10, 11, 1, 3, '#9c5a3c');
  p.circle(8, 6, 4, C.leaf);
  p.circle(7, 5, 2.2, C.leafLight);
  p.rect(5, 8, 6, 1, C.leafDark);
  for (const [x, y, c] of [
    [6, 4, C.pink],
    [9, 3, C.yellow],
    [10, 6, C.pink],
    [5, 7, C.white],
  ]) {
    p.set(x, y, c);
    p.set(x + 1, y, C.white);
  }
  p.outline(0, 0, S, S, C.ink);
  propShadow(p, 4, 14, 8);
});
tile(T.LAMP, (p) => {
  // 쇠 가로등: 받침·기둥(빛 쪽 한 줄)·등 머리(유리 네 칸에 불빛)·지붕
  const I = ['#34343e', '#4a4a55', '#6a6a78'];
  p.rect(5, 13, 6, 2, I[1]);
  p.rect(5, 13, 6, 1, I[2]);
  p.rect(7, 5, 2, 8, I[1]);
  p.rect(7, 5, 1, 8, I[2]);
  p.rect(6, 7, 4, 1, I[0]);
  p.rect(5, 1, 6, 1, I[0]);
  p.rect(4, 0, 8, 1, I[1]);
  p.rect(5, 2, 6, 3, I[0]);
  p.rect(6, 2, 4, 2, C.yellow);
  p.set(6, 2, C.white);
  p.rect(8, 2, 1, 2, '#e8c45a');
  p.rect(5, 4, 6, 1, I[1]);
  p.outline(0, 0, S, S, C.ink);
  propShadow(p, 5, 15, 6);
});
// 큰 소품 (8행): 게임은 props2.png의 큰 그림을 세우고(src/world/propView.ts) 이 칸은 Tiled에서 보는 작은 그림.
// props2.png 칸의 아래 가운데 16×16을 잘라 씀
const bigProps = buildProps();
for (const [gid, frame] of [
  [T.BARREL, 6],
  [T.CRATES, 7],
  [T.STUMP, 8],
  [T.WELL, 9],
  [T.LOG_PILE, 10],
  [T.BOULDER, 11],
  [T.PLANTER, 12],
  [T.HAY, 14],
])
  tile(gid, (p) =>
    p.blit(bigProps, 0, 0, {
      sx: (frame % PROP_COLS) * PROP_W + 8,
      sy: Math.floor(frame / PROP_COLS) * PROP_H + PROP_H - 16,
      w: S,
      h: S,
    }),
  );
// 충돌 표시용 (Tiled에서만 보임, 게임에서는 숨김)
tile(T.COLLIDE, (p) => {
  p.rect(0, 0, S, S, '#ff3b3b55');
  for (let i = 0; i < S; i++) {
    p.set(i, i, '#ff3b3bcc');
    p.set(S - 1 - i, i, '#ff3b3bcc');
  }
});

// ── 열린 문·집 안 ─────────────────────────────────────
tile(T.DOOR_OPEN, (p) => {
  wall(p);
  p.rect(3, 2, 10, 14, C.woodDark);
  p.rect(4, 3, 8, 13, C.ink);
  // 안쪽 마루가 살짝 보임
  p.rect(4, 12, 8, 4, C.trunk);
  p.rect(4, 12, 8, 1, C.woodDark);
});
/** 마룻바닥: 가로 널빤지 4장, 이음매는 줄마다 엇갈림 */
const floor = (p, rand) => {
  p.rect(0, 0, S, S, C.wood);
  for (const y of [3, 7, 11, 15]) p.rect(0, y, S, 1, C.woodDark);
  for (const [x, y] of [
    [5, 0],
    [12, 4],
    [2, 8],
    [10, 12],
  ])
    p.rect(x, y, 1, 3, C.woodDark);
  for (let n = 0; n < 5; n++) p.set(Math.floor(rand() * S), Math.floor(rand() * S), C.woodLight);
};
tile(T.FLOOR, floor);
/** 벽지: 크림색에 분홍 세로줄, 아래 나무 걸레받이 */
const inWall = (p) => {
  p.rect(0, 0, S, S, C.wall);
  for (const x of [2, 10]) p.rect(x, 0, 2, 13, C.wallDark);
  for (const [x, y] of [
    [6, 3],
    [14, 8],
  ])
    p.set(x, y, C.pink);
  p.rect(0, 13, S, 3, C.wood);
  p.rect(0, 13, S, 1, C.woodLight);
  p.rect(0, 15, S, 1, C.woodDark);
};
tile(T.IN_WALL, inWall);
tile(T.IN_WINDOW, (p) => {
  inWall(p);
  p.rect(2, 2, 12, 10, C.woodDark);
  p.rect(3, 3, 10, 8, C.glass);
  p.rect(7, 3, 2, 8, C.woodDark);
  p.rect(3, 6, 10, 1, C.woodDark);
  p.rect(4, 4, 2, 1, C.white);
  // 커튼
  p.rect(1, 1, 2, 11, C.pink);
  p.rect(13, 1, 2, 11, C.pink);
});
// ── 집 고치기: 벽지 4종(벽·창문)과 바닥 4종 (shared houseStyle.ts) ──
/** 벽지 바탕 + 무늬 + 아래 나무 걸레받이 */
const wallpaper = (base, pattern) => (p) => {
  p.rect(0, 0, S, S, base);
  pattern(p);
  p.rect(0, 13, S, 3, C.wood);
  p.rect(0, 13, S, 1, C.woodLight);
  p.rect(0, 15, S, 1, C.woodDark);
};
/** 벽지 위 창문 (커튼 색만 다름) */
const windowOn = (wallFn, curtain) => (p) => {
  wallFn(p);
  p.rect(2, 2, 12, 10, C.woodDark);
  p.rect(3, 3, 10, 8, C.glass);
  p.rect(7, 3, 2, 8, C.woodDark);
  p.rect(3, 6, 10, 1, C.woodDark);
  p.rect(4, 4, 2, 1, C.white);
  p.rect(1, 1, 2, 11, curtain);
  p.rect(13, 1, 2, 11, curtain);
};
const mintWall = wallpaper(C.mintWall, (p) => {
  for (const x of [1, 5, 9, 13]) p.rect(x, 0, 1, 13, C.mintWallDark);
});
const skyWall = wallpaper(C.skyWall, (p) => {
  for (const [x, y] of [
    [3, 2],
    [11, 2],
    [7, 7],
    [15, 7],
    [3, 11],
    [11, 11],
  ]) {
    p.set(x, y, C.white);
    p.set(x - 1, y, C.skyWallDark);
  }
});
const roseWall = wallpaper(C.roseWall, (p) => {
  for (const [x, y] of [
    [4, 3],
    [12, 8],
  ]) {
    p.rect(x - 1, y, 3, 1, C.roseWallDark);
    p.rect(x, y - 1, 1, 3, C.roseWallDark);
    p.set(x, y, C.pink);
  }
  p.set(10, 2, C.roseWallDark);
  p.set(2, 10, C.roseWallDark);
});
const panelWall = wallpaper(C.panel, (p) => {
  for (const x of [0, 5, 10, 15]) p.rect(x, 0, 1, 13, C.panelDark);
  for (const x of [1, 6, 11]) p.rect(x, 0, 1, 13, C.panelLight);
  p.rect(0, 4, S, 1, C.panelDark);
});
tile(T.WALL_MINT, mintWall);
tile(T.WINDOW_MINT, windowOn(mintWall, C.white));
tile(T.WALL_SKY, skyWall);
tile(T.WINDOW_SKY, windowOn(skyWall, C.yellow));
tile(T.WALL_ROSE, roseWall);
tile(T.WINDOW_ROSE, windowOn(roseWall, C.red));
tile(T.WALL_PANEL, panelWall);
tile(T.WINDOW_PANEL, windowOn(panelWall, C.leaf));
tile(T.FLOOR_CHECK, (p) => {
  p.rect(0, 0, S, S, C.checkLight);
  p.rect(0, 0, 8, 8, C.checkDark);
  p.rect(8, 8, 8, 8, C.checkDark);
});
tile(T.FLOOR_DARK, (p, rand) => {
  p.rect(0, 0, S, S, C.floorDark);
  for (const y of [3, 7, 11, 15]) p.rect(0, y, S, 1, C.floorDarkLine);
  for (const [x, y] of [
    [7, 0],
    [2, 4],
    [13, 8],
    [5, 12],
  ])
    p.rect(x, y, 1, 3, C.floorDarkLine);
  for (let n = 0; n < 4; n++) p.set(Math.floor(rand() * S), Math.floor(rand() * S), C.woodDark);
});
tile(T.FLOOR_STONE, (p, rand) => {
  p.rect(0, 0, S, S, C.stone);
  p.rect(0, 7, S, 1, C.stoneDark);
  p.rect(0, 15, S, 1, C.stoneDark);
  p.rect(5, 0, 1, 7, C.stoneDark);
  p.rect(12, 8, 1, 7, C.stoneDark);
  for (let n = 0; n < 6; n++) p.set(Math.floor(rand() * S), Math.floor(rand() * S), C.stoneLight);
});
tile(T.FLOOR_CARPET, (p) => {
  p.rect(0, 0, S, S, C.carpet);
  // 마름모 무늬 (옆 칸과 이어짐)
  for (let i = 0; i < 8; i++) {
    p.set(8 + i, i, C.carpetDark);
    p.set(8 - i, i, C.carpetDark);
    p.set(i, 8 + i, C.carpetDark);
    p.set(15 - i, 8 + i, C.carpetDark);
  }
  p.set(8, 8, C.carpetLight);
  p.set(0, 0, C.carpetLight);
});
tile(T.IN_TOP, (p) => {
  p.rect(0, 0, S, S, C.trunk);
  p.rect(0, 0, S, 1, C.woodDark);
  for (const [x, y] of [
    [3, 4],
    [11, 10],
  ])
    p.rect(x, y, 3, 1, C.woodDark);
});
tile(T.DOORMAT, (p, rand) => {
  floor(p, rand);
  p.rect(2, 3, 12, 11, C.roofDark);
  p.rect(3, 4, 10, 9, C.red);
  for (let y = 5; y < 12; y += 2) p.rect(4, y, 8, 1, C.roofDark);
});
// 방명록 받침대: 나무 받침 위에 펼친 책 (오른쪽 쪽에 작은 하트)
tile(T.GUESTBOOK, (p) => {
  p.rect(7, 9, 2, 6, C.woodDark);
  p.rect(4, 14, 8, 2, C.woodDark);
  p.rect(5, 14, 6, 1, C.wood);
  p.rect(2, 6, 12, 4, C.wood);
  p.rect(2, 9, 12, 1, C.woodDark);
  p.rect(3, 3, 5, 5, C.white);
  p.rect(8, 3, 5, 5, C.white);
  p.rect(7, 3, 2, 5, '#d8cfc0');
  for (const y of [4, 6]) p.rect(4, y, 3, 1, '#9a8f86');
  p.rect(9, 4, 1, 1, C.red);
  p.rect(11, 4, 1, 1, C.red);
  p.rect(9, 5, 3, 1, C.red);
  p.rect(10, 6, 1, 1, C.red);
});

// ── 플레이어: 외형 프리셋 4종의 옷 조합을 게임과 같은 코드로 그림 → src/art/character.ts ──
// (NPC·캐릭터 만들기 미리보기용. 플레이어는 게임이 입은 옷대로 바로 그림 → art/outfitSprites.ts)
// 프레임 16×32 (CHAR_W × CHAR_H): 외형마다 128×128 (걷기 8칸 WALK_COLS)
const player = new Pixels(CHAR_W * WALK_COLS, CHAR_H * 4 * LOOK_COUNT);
for (let look = 0; look < LOOK_COUNT; look++) {
  const { walk } = drawOutfit(outfitFromLook(look));
  player.data.set(walk.data, look * walk.data.length);
}

// ── 농사: crops.png (16×16, 4열) ───────────────────────
// 0줄: 갈아 둔 흙(마름), 갈아 둔 흙(젖음), 시든 덩굴
// 1~16줄: 작물 (packages/shared/data/crops.json 순서, 13~16줄은 떠돌이 상인 희귀 작물), 열 = 씨앗·새싹·자라는 중·다 자람
const CROP_ART = [
  { id: 'spinach', shape: 'leafy', fruit: '#3f8f3a', light: '#62b04f' },
  { id: 'potato', shape: 'root', fruit: '#c9a06a', light: '#e0bf8a' },
  { id: 'strawberry', shape: 'berry', fruit: '#e0443c', light: '#ff7a6e' },
  { id: 'tomato', shape: 'round', fruit: '#e04a3a', light: '#ff8068' },
  { id: 'corn', shape: 'tall', fruit: '#f2cf4a', light: '#ffe68a' },
  { id: 'watermelon', shape: 'big', fruit: '#3f8f45', light: '#7cc46c' },
  { id: 'carrot', shape: 'root', fruit: '#ee8a2c', light: '#ffb060' },
  { id: 'sweet_potato', shape: 'root', fruit: '#a0507a', light: '#c8789e' },
  { id: 'pumpkin', shape: 'big', fruit: '#e8862a', light: '#ffae58' },
  { id: 'winter_radish', shape: 'root', fruit: '#f2efe6', light: '#ffffff' },
  { id: 'napa_cabbage', shape: 'leafy', fruit: '#b8dc8a', light: '#e2f4c0' },
  { id: 'broccoli', shape: 'round', fruit: '#4f8f3e', light: '#78b85c' },
  { id: 'cherry_radish', shape: 'root', fruit: '#f07aa8', light: '#ffc0d8' },
  { id: 'star_melon', shape: 'big', fruit: '#e8c83a', light: '#fff08a' },
  { id: 'violet_corn', shape: 'tall', fruit: '#8a4ac8', light: '#c09af0' },
  { id: 'snow_cabbage', shape: 'leafy', fruit: '#bcdcee', light: '#ffffff' },
  { id: 'green_onion', shape: 'tall', fruit: '#5fae4e', light: '#a8dc8a' },
];
const crops = new Pixels(S * 4, S * (CROP_ART.length + 1));
const cell = (col, row, draw, seed = row * 4 + col) => {
  const p = new Pixels(S, S);
  draw(p, rng(seed + 900));
  crops.blit(p, col * S, row * S);
};
// 간 칸: 밭보다 확실히 어두운 이랑 + 테두리. 물 준 칸은 더 어둡게
const tilled = (wet) => (p, rand) => {
  const edge = wet ? '#3a2216' : '#5a3823';
  const base = wet ? '#523222' : '#7a4e32';
  const dark = wet ? '#3e2518' : '#603d27';
  const light = wet ? '#664330' : '#946240';
  p.rect(0, 0, S, S, edge);
  p.rect(1, 1, 14, 14, base);
  for (const y of [4, 8, 12]) {
    p.rect(2, y - 1, 12, 1, light);
    p.rect(2, y, 12, 1, dark);
  }
  for (let n = 0; n < 5; n++)
    p.set(2 + Math.floor(rand() * 12), 2 + Math.floor(rand() * 12), light);
};
cell(0, 0, tilled(false));
cell(1, 0, tilled(true));
cell(2, 0, (p) => {
  for (const [x, y] of [
    [4, 12],
    [7, 8],
    [10, 11],
    [6, 13],
    [11, 7],
    [5, 9],
  ])
    p.rect(x, y, 2, 2, '#8a6a3c');
  p.rect(7, 6, 1, 8, '#6a5030');
  p.rect(4, 10, 8, 1, '#6a5030');
  p.set(9, 5, '#9a7a48');
});
const leaf = '#4f9a3f';
const leafDark = '#3a7a2e';
const leafLight = '#7ccf5c';
/** 밭(흙) 위에서 잘 보이게 작물 그림에 두르는 선 */
const CROP_LINE = '#24361c';
CROP_ART.forEach((c, i) => {
  const row = i + 1;
  // 막 심음: 흙무더기 위 작은 새싹 (흙과 같은 색 점만 그리면 심었는지 안 보임)
  cell(0, row, (p) => {
    p.rect(5, 12, 6, 2, '#a07048');
    p.rect(6, 11, 4, 1, '#b8845a');
    p.rect(7, 9, 2, 3, leafDark);
    p.rect(5, 8, 2, 2, '#7ccf5c');
    p.rect(9, 8, 2, 2, '#7ccf5c');
    p.set(5, 8, '#a8ec84');
    p.set(10, 8, '#a8ec84');
  });
  // 새싹
  cell(1, row, (p) => {
    p.rect(7, 9, 2, 4, leafDark);
    p.rect(5, 8, 3, 2, leaf);
    p.rect(8, 7, 3, 2, leaf);
  });
  // 자라는 중: 다 자랐을 때 모양을 미리 보여 줌 (어떤 작물인지 밭에서 알아보게)
  cell(2, row, (p) => {
    switch (c.shape) {
      case 'leafy':
        p.circle(8, 10, 4, leafDark);
        p.circle(8, 9.5, 3.2, leaf);
        p.set(7, 8, leafLight);
        break;
      case 'root':
        p.rect(6, 5, 1, 6, leafDark);
        p.rect(9, 5, 1, 6, leafDark);
        p.circle(6, 6, 2, leaf);
        p.circle(10, 6, 2, leaf);
        p.rect(7, 11, 2, 2, c.fruit);
        break;
      case 'berry':
        p.circle(8, 9, 4.5, leaf);
        p.circle(6, 8, 1.5, leafLight);
        p.set(10, 10, '#f2efe6');
        break;
      case 'round':
        p.rect(7, 4, 2, 10, '#7a5236');
        p.circle(5, 8, 2.5, leaf);
        p.circle(11, 7, 2.5, leaf);
        p.circle(8, 4.5, 2, leaf);
        break;
      case 'tall':
        p.rect(7, 3, 2, 11, leafDark);
        p.rect(4, 7, 3, 2, leaf);
        p.rect(9, 5, 3, 2, leaf);
        p.rect(9, 10, 3, 2, leaf);
        break;
      case 'big':
        p.rect(3, 9, 10, 1, leafDark);
        p.circle(5, 8, 2.5, leaf);
        p.circle(11, 9, 2.5, leaf);
        p.circle(8, 10, 1.8, c.fruit);
        break;
    }
  });
  // 다 자람
  cell(3, row, (p) => {
    switch (c.shape) {
      case 'leafy':
        p.circle(8, 9, 6, leafDark);
        p.circle(8, 8.5, 5, c.fruit);
        p.circle(6, 7, 2, c.light);
        p.rect(7, 5, 2, 7, leafDark);
        break;
      case 'root':
        p.rect(6, 3, 1, 5, leaf);
        p.rect(9, 3, 1, 5, leaf);
        p.circle(8, 4, 2, leaf);
        p.circle(8, 11, 3.5, c.fruit);
        p.rect(6, 9, 2, 1, c.light);
        break;
      case 'berry':
        p.circle(8, 8, 5.5, leaf);
        for (const [x, y] of [
          [5, 9],
          [10, 7],
          [8, 11],
        ]) {
          p.circle(x, y, 1.8, c.fruit);
          p.set(x - 1, y - 1, c.light);
        }
        break;
      case 'round':
        p.rect(7, 2, 2, 12, '#7a5236');
        p.circle(8, 6, 4, leaf);
        p.circle(5, 10, 2.5, c.fruit);
        p.circle(11, 9, 2.5, c.fruit);
        p.set(4, 9, c.light);
        p.set(10, 8, c.light);
        break;
      case 'tall':
        p.rect(7, 1, 2, 14, leafDark);
        p.rect(4, 6, 3, 2, leaf);
        p.rect(9, 9, 3, 2, leaf);
        p.rect(9, 3, 3, 5, c.fruit);
        p.rect(10, 4, 1, 3, c.light);
        break;
      case 'big':
        p.rect(3, 6, 10, 1, leaf);
        p.circle(8, 10, 5, c.fruit);
        p.circle(6.5, 8.5, 2, c.light);
        for (const x of [5, 8, 11]) p.rect(x, 6, 1, 8, leafDark);
        break;
    }
  });
});

// 새싹·자라는 중·다 자람에 외곽선 (씨앗 칸은 흙무더기라 그대로)
for (let row = 1; row <= CROP_ART.length; row++)
  for (let col = 1; col < 4; col++) crops.outline(col * S, row * S, S, S, CROP_LINE);

// ── 키 큰 작물: crops_tall.png (16×32, 2열 = 자라는 중·다 자람), 줄 = src/world/tallCrops.ts ──
const cropsTall = new Pixels(S * 2, S * 2 * TALL_CROPS.length);
TALL_CROPS.forEach(({ id, shape }, row) => {
  const c = CROP_ART.find((a) => a.id === id);
  if (!c) throw new Error(`키 큰 작물 ${id}가 CROP_ART에 없어요`);
  for (const stage of [2, 3]) {
    const p = new Pixels(S, S * 2);
    drawTallCrop(p, shape, stage, c);
    cropsTall.blit(p, (stage - 2) * S, row * S * 2);
    cropsTall.outline((stage - 2) * S, row * S * 2, S, S * 2, CROP_LINE);
  }
});

// ── 수확물 아이콘: produce.png (16×16, 8열), crops.json 순서 → scripts/lib/produce.mjs ──
const cropOrder = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../shared/data/crops.json'),
    'utf8',
  ),
);
const cropIds = (Array.isArray(cropOrder) ? cropOrder : cropOrder.crops).map((c) => c.id);
if (cropIds.join() !== CROP_ART.map((c) => c.id).join())
  throw new Error('CROP_ART 순서가 crops.json과 달라요');
const produce = buildProduceSheet(cropIds);

// ── 화면 아이콘: ui.png (16×16, 9열) 괭이·물뿌리개·씨앗·낫·맑음·비·바람·기력·눈 ──
// 열 수는 shared/src/items.ts ICON_SHEETS.ui.cols와 같아야 함
const ui = new Pixels(S * 9, S);
const icon = (col, draw) => {
  const p = new Pixels(S, S);
  draw(p);
  p.outline(0, 0, S, S, '#1b2430');
  ui.blit(p, col * S, 0);
};
icon(0, (p) => {
  p.rect(7, 4, 2, 11, C.wood);
  p.rect(3, 2, 8, 3, '#9aa3ad');
  p.rect(3, 2, 2, 5, '#9aa3ad');
});
icon(1, (p) => {
  p.rect(4, 7, 8, 6, '#6fa8dc');
  p.rect(4, 7, 8, 1, '#9fd0f0');
  p.rect(12, 8, 3, 1, '#6fa8dc');
  p.rect(14, 6, 1, 2, '#6fa8dc');
  p.rect(6, 4, 4, 1, '#4f86b8');
  p.rect(5, 5, 1, 2, '#4f86b8');
  p.rect(10, 5, 1, 2, '#4f86b8');
});
icon(2, (p) => {
  p.rect(4, 5, 8, 9, '#cfa86a');
  p.rect(5, 3, 6, 2, '#b08850');
  p.rect(6, 8, 4, 3, '#7a5236');
  p.set(7, 9, '#4f9a3f');
  p.set(8, 8, '#4f9a3f');
});
icon(3, (p) => {
  p.rect(7, 8, 2, 7, C.wood);
  p.rect(4, 3, 7, 2, '#c8ccd2');
  p.rect(3, 4, 2, 3, '#c8ccd2');
  p.rect(10, 5, 2, 3, '#c8ccd2');
});
icon(4, (p) => {
  p.circle(8, 8, 4, '#ffd24a');
  for (const [x, y] of [
    [8, 1],
    [8, 14],
    [1, 8],
    [14, 8],
    [3, 3],
    [12, 3],
    [3, 12],
    [12, 12],
  ])
    p.rect(x, y, 1, 1, '#ffd24a');
});
icon(5, (p) => {
  p.circle(6, 6, 3, '#dfe6ee');
  p.circle(10, 6, 3.5, '#dfe6ee');
  p.rect(4, 6, 9, 3, '#dfe6ee');
  for (const [x, y] of [
    [5, 11],
    [8, 12],
    [11, 11],
    [6, 14],
    [10, 14],
  ])
    p.rect(x, y, 1, 2, '#6fb0e0');
});
icon(6, (p) => {
  for (const [y, w] of [
    [4, 9],
    [8, 12],
    [12, 7],
  ])
    p.rect(2, y, w, 1, '#dfe6ee');
  p.rect(11, 3, 2, 1, '#dfe6ee');
  p.rect(14, 7, 1, 1, '#dfe6ee');
});
icon(7, (p) => {
  for (const [x, y, w] of [
    [8, 2, 3],
    [7, 4, 3],
    [6, 6, 3],
    [5, 8, 6],
    [8, 10, 3],
    [7, 12, 3],
    [6, 14, 2],
  ])
    p.rect(x, y, w, 2, '#ffd24a');
});
// 눈: 가로·세로·대각선 가지 8개의 눈송이, 가지 끝 갈래는 하늘색
icon(8, (p) => {
  const c = '#dfe6ee';
  const tip = '#a8d8f0';
  p.rect(8, 2, 1, 13, c);
  p.rect(2, 8, 13, 1, c);
  for (let k = 1; k <= 4; k++)
    for (const [sx, sy] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ])
      p.set(8 + sx * k, 8 + sy * k, c);
  for (const [x, y] of [
    [7, 3],
    [9, 3],
    [7, 13],
    [9, 13],
    [3, 7],
    [3, 9],
    [13, 7],
    [13, 9],
  ])
    p.set(x, y, tip);
  p.set(8, 8, '#ffffff');
});

// ── 이모트: emotes.png (16×16, 6열) 손 흔들기·하트·웃음·놀람·슬픔·콧노래. 흰 말풍선 위 그림 ──
const emotes = new Pixels(S * 6, S);
const emote = (col, draw) => {
  const p = new Pixels(S, S);
  // 말풍선: 둥근 사각형 + 아래 꼬리
  p.rect(2, 1, 12, 11, '#fffaf0');
  p.rect(1, 2, 14, 9, '#fffaf0');
  p.rect(6, 12, 3, 1, '#fffaf0');
  p.rect(7, 13, 1, 1, '#fffaf0');
  draw(p);
  p.outline(0, 0, S, S, '#1b2430');
  emotes.blit(p, col * S, 0);
};
// 손 흔들기: 손바닥 + 손가락 + 흔드는 선
emote(0, (p) => {
  p.rect(5, 6, 5, 4, '#f2c79a');
  for (const x of [5, 7, 9]) p.rect(x, 3, 1, 3, '#f2c79a');
  p.rect(10, 5, 2, 2, '#f2c79a');
  p.rect(3, 4, 1, 2, '#8a6a52');
  p.rect(12, 3, 1, 2, '#8a6a52');
});
// 하트
emote(1, (p) => {
  p.rect(4, 4, 3, 2, '#e0605a');
  p.rect(9, 4, 3, 2, '#e0605a');
  p.rect(3, 5, 10, 2, '#e0605a');
  p.rect(4, 7, 8, 1, '#e0605a');
  p.rect(5, 8, 6, 1, '#e0605a');
  p.rect(6, 9, 4, 1, '#e0605a');
  p.rect(7, 10, 2, 1, '#e0605a');
  p.rect(5, 5, 1, 1, '#ffb4a8');
});
// 웃음: 노란 얼굴, 감은 눈, 웃는 입
emote(2, (p) => {
  p.rect(4, 3, 8, 8, '#ffd24a');
  p.rect(3, 4, 10, 6, '#ffd24a');
  p.rect(5, 5, 2, 1, '#2b2233');
  p.rect(9, 5, 2, 1, '#2b2233');
  p.rect(5, 8, 6, 1, '#2b2233');
  p.rect(6, 9, 4, 1, '#e0605a');
});
// 놀람: 느낌표
emote(3, (p) => {
  p.rect(7, 2, 2, 6, '#e0605a');
  p.rect(7, 9, 2, 2, '#e0605a');
});
// 슬픔: 파란 눈물방울
emote(4, (p) => {
  p.rect(7, 3, 2, 2, '#6fa8dc');
  p.rect(6, 5, 4, 2, '#6fa8dc');
  p.rect(5, 7, 6, 3, '#6fa8dc');
  p.rect(6, 10, 4, 1, '#6fa8dc');
  p.rect(6, 7, 1, 2, '#cfe6f8');
});
// 콧노래: 음표
emote(5, (p) => {
  p.rect(9, 2, 1, 7, '#2b2233');
  p.rect(10, 2, 3, 1, '#2b2233');
  p.rect(12, 3, 1, 2, '#2b2233');
  p.rect(6, 8, 4, 2, '#2b2233');
  p.rect(5, 9, 1, 1, '#2b2233');
  p.rect(4, 5, 1, 4, '#8a6aa8');
  p.rect(2, 7, 2, 2, '#8a6aa8');
});

// ── 소품: props.png (48×32) 장터 노점 (마을 의뢰 1 해금) ──
const props = new Pixels(48, 32);
{
  const p = props;
  // 기둥
  p.rect(3, 8, 2, 22, '#7a5230');
  p.rect(43, 8, 2, 22, '#7a5230');
  // 줄무늬 차양 (빨강·크림), 아래 물결
  for (let x = 0; x < 48; x++) {
    const red = Math.floor(x / 6) % 2 === 0;
    p.rect(x, 2, 1, 8, red ? '#d9534f' : '#fff3d6');
    if (x % 6 < 3) p.set(x, 10, red ? '#d9534f' : '#fff3d6');
  }
  p.rect(0, 1, 48, 1, '#8a3a36');
  // 진열대
  p.rect(2, 20, 44, 3, '#a0704c');
  p.rect(2, 23, 44, 7, '#8a5d3a');
  p.rect(2, 23, 44, 1, '#6a4428');
  // 진열대 위 바구니와 작물
  for (const [x, c] of [
    [6, '#e0605a'],
    [15, '#ffd24a'],
    [24, '#8fd066'],
    [33, '#f29a3a'],
  ]) {
    p.rect(x, 16, 8, 4, '#c49a6c');
    p.rect(x + 1, 14, 6, 3, c);
    p.set(x + 2, 14, '#ffffff');
  }
  p.outline(0, 0, 48, 32, '#1b2430');
}

// ── 아이콘: items.png (16×16, 8열 × 29줄) ──
// 순서 = packages/shared/src/items.ts의 FORAGE 순서, 13 도끼, 14 곡괭이
const items = new Pixels(S * 8, S * 31);
const itemIconAt = (i, draw) => {
  const p = new Pixels(S, S);
  draw(p);
  p.outline(0, 0, S, S, '#1b2430');
  items.blit(p, (i % 8) * S, Math.floor(i / 8) * S);
};
const WOOD = '#9a6a3c';
const WOOD_D = '#6a4428';
const STONE = '#9aa3ad';
const STONE_D = '#6b7480';
// 0 나뭇가지
itemIconAt(0, (p) => {
  for (let i = 0; i < 9; i++) p.rect(3 + i, 11 - i, 2, 1, WOOD_D);
  p.rect(7, 7, 1, 3, WOOD_D);
  p.rect(8, 9, 3, 1, WOOD_D);
});
// 1 나무 (통나무)
itemIconAt(1, (p) => {
  p.rect(2, 6, 12, 6, WOOD);
  p.rect(2, 6, 12, 1, '#b8844f');
  p.rect(2, 11, 12, 1, WOOD_D);
  p.circle(12, 9, 3, '#d9b07a');
  p.circle(12, 9, 1, WOOD_D);
});
// 2 산딸기
itemIconAt(2, (p) => {
  for (const [x, y] of [
    [5, 7],
    [9, 6],
    [7, 10],
    [11, 10],
  ])
    p.circle(x, y, 2, '#c8324a');
  p.set(5, 6, '#ff8aa0');
  p.set(9, 5, '#ff8aa0');
  p.rect(7, 2, 3, 2, '#5fa84a');
});
// 3 숲버섯
itemIconAt(3, (p) => {
  p.rect(3, 4, 10, 4, '#b8643c');
  p.rect(4, 3, 8, 1, '#b8643c');
  p.set(5, 5, '#f4e9d8');
  p.set(9, 4, '#f4e9d8');
  p.rect(6, 8, 4, 6, '#f4e9d8');
});
// 4 솔방울
itemIconAt(4, (p) => {
  p.rect(5, 3, 6, 10, '#8a5a34');
  p.rect(4, 5, 8, 6, '#8a5a34');
  for (const y of [5, 8, 11]) p.rect(5, y, 6, 1, '#5a3a20');
});
// 5 조개
itemIconAt(5, (p) => {
  p.rect(3, 6, 10, 6, '#f2d2b0');
  p.rect(4, 5, 8, 1, '#f2d2b0');
  for (const x of [5, 8, 11]) p.rect(x, 6, 1, 6, '#c89a7a');
});
// 6 해초
itemIconAt(6, (p) => {
  for (const x of [5, 8, 11])
    for (let y = 3; y < 14; y++) p.set(x + (y % 4 < 2 ? 0 : 1), y, '#3f8f5a');
});
// 7 소라
itemIconAt(7, (p) => {
  p.rect(4, 4, 8, 8, '#f0b8a0');
  p.rect(6, 2, 4, 2, '#f0b8a0');
  p.rect(5, 6, 6, 1, '#c8786a');
  p.rect(5, 9, 6, 1, '#c8786a');
  p.rect(3, 12, 6, 2, '#f8e0d0');
});
// 8 들꽃
itemIconAt(8, (p) => {
  p.rect(7, 7, 2, 7, '#5fa84a');
  for (const [x, y] of [
    [7, 3],
    [5, 5],
    [9, 5],
    [7, 6],
  ])
    p.rect(x, y, 2, 2, '#f2a7d0');
  p.rect(7, 5, 2, 1, '#ffd24a');
});
// 9 돌
itemIconAt(9, (p) => {
  p.rect(3, 6, 10, 7, STONE);
  p.rect(5, 4, 6, 2, STONE);
  p.rect(3, 12, 10, 1, STONE_D);
  p.set(6, 6, '#c9d0d8');
});
// 10 구리 광석
itemIconAt(10, (p) => {
  p.rect(3, 6, 10, 7, STONE_D);
  p.rect(5, 4, 6, 2, STONE_D);
  for (const [x, y] of [
    [5, 7],
    [9, 6],
    [7, 10],
    [11, 10],
  ])
    p.rect(x, y, 2, 2, '#e08a4a');
});
// 11 이끼꽃
itemIconAt(11, (p) => {
  p.rect(3, 10, 10, 4, '#4f8f3e');
  p.circle(8, 6, 3, '#9fe0ff');
  p.circle(8, 6, 1, '#ffffff');
  p.rect(8, 8, 1, 3, '#4f8f3e');
});
// 12 고목
itemIconAt(12, (p) => {
  p.rect(2, 6, 12, 6, '#5a4030');
  p.rect(2, 6, 12, 1, '#7a5a40');
  p.circle(12, 9, 3, '#a88a60');
  p.circle(12, 9, 1, '#4a3020');
  p.set(5, 8, '#8fd066');
  p.set(8, 10, '#8fd066');
});
// 13 도끼
itemIconAt(13, (p) => {
  p.rect(7, 4, 2, 11, WOOD);
  p.rect(8, 2, 5, 5, STONE);
  p.rect(12, 2, 1, 5, '#dfe6ee');
});
// 14 곡괭이
itemIconAt(14, (p) => {
  p.rect(7, 4, 2, 11, WOOD);
  p.rect(2, 3, 12, 2, STONE);
  p.rect(2, 5, 2, 2, STONE);
  p.rect(12, 5, 2, 2, STONE);
});

// ── 채집 지점 그림: nodes.png (16×32, 8열 × 4줄) ──
// 0 나뭇가지 더미, 1 덤불(산딸기), 2 덤불(버섯), 3 덤불(솔방울), 4 나무, 5 바위, 6 구리 광맥,
// 7 조개 자리, 8 해초, 9 들꽃, 10 고목, 11 이끼꽃, 12 그루터기, 13 돌 부스러기,
// 14 화덕, 15 작업대, 16 우편함, 17 우편함(편지 옴: 깃발)
const nodes = new Pixels(S * 8, S * 10);
const node = (i, draw) => {
  const p = new Pixels(S, S * 2);
  draw(p);
  nodes.blit(p, (i % 8) * S, Math.floor(i / 8) * S * 2);
};
const shrub = (p, dots) => {
  p.rect(2, 22, 12, 9, '#3f8f3e');
  p.rect(3, 20, 10, 2, '#4f9f4e');
  p.rect(2, 30, 12, 1, '#2f6f2e');
  for (const [x, y, c] of dots) p.rect(x, y, 2, 2, c);
};
node(0, (p) => {
  for (let i = 0; i < 8; i++) p.rect(3 + i, 30 - Math.floor(i / 2), 2, 1, WOOD_D);
  p.rect(5, 27, 7, 1, WOOD);
});
node(1, (p) =>
  shrub(p, [
    [4, 23, '#c8324a'],
    [9, 22, '#c8324a'],
    [7, 27, '#c8324a'],
  ]),
);
node(2, (p) =>
  shrub(p, [
    [4, 28, '#b8643c'],
    [10, 27, '#b8643c'],
  ]),
);
node(3, (p) =>
  shrub(p, [
    [5, 24, '#8a5a34'],
    [9, 27, '#8a5a34'],
  ]),
);
// 나무: 잎 + 줄기 (16×32)
const treeArt = (p, leaf, leafD, bark) => {
  p.rect(6, 22, 4, 10, bark);
  p.circle(8, 12, 7, leaf);
  p.rect(2, 12, 12, 6, leaf);
  p.rect(3, 18, 10, 2, leafD);
  p.set(5, 9, '#8fd066');
  p.set(10, 11, '#8fd066');
};
node(4, (p) => treeArt(p, '#3f8f3e', '#2f6f2e', WOOD));
const rockArt = (p, spots) => {
  p.rect(2, 22, 12, 9, STONE);
  p.rect(4, 20, 8, 2, STONE);
  p.rect(2, 30, 12, 1, STONE_D);
  p.rect(5, 22, 3, 1, '#c9d0d8');
  for (const [x, y] of spots) p.rect(x, y, 2, 2, '#e08a4a');
};
node(5, (p) => rockArt(p, []));
node(6, (p) =>
  rockArt(p, [
    [4, 24],
    [9, 23],
    [7, 27],
    [11, 27],
  ]),
);
node(7, (p) => {
  p.rect(4, 27, 8, 4, '#d9c7a0');
  p.rect(5, 26, 6, 1, '#f2d2b0');
  p.rect(7, 27, 1, 3, '#c89a7a');
  p.rect(10, 27, 1, 3, '#c89a7a');
});
node(8, (p) => {
  for (const x of [4, 8, 11])
    for (let y = 22; y < 31; y++) p.set(x + (y % 4 < 2 ? 0 : 1), y, '#3f8f5a');
});
node(9, (p) => {
  for (const [x, y, c] of [
    [3, 25, '#f2a7d0'],
    [8, 23, '#ffd24a'],
    [11, 26, '#9fc8ff'],
  ]) {
    p.rect(x + 1, y + 2, 1, 31 - y - 2, '#5fa84a');
    p.rect(x, y, 3, 3, c);
  }
});
node(10, (p) => treeArt(p, '#2f5f3a', '#1f4f2a', '#5a4030'));
// 23 겨울 들꽃 자리: 짙은 잎 덤불에 빨간 동백꽃 (들꽃 자리의 겨울 그림)
node(23, (p) => {
  p.circle(8, 26, 5, '#1f5a3a');
  p.circle(5, 27, 3, '#2a6a44');
  p.circle(11, 27, 3, '#2a6a44');
  p.rect(3, 30, 10, 1, '#16432c');
  for (const [x, y] of [
    [5, 24],
    [10, 23],
    [8, 27],
  ]) {
    p.rect(x - 1, y, 3, 2, '#d8324a');
    p.rect(x, y - 1, 1, 4, '#d8324a');
    p.set(x, y, '#ffd24a');
  }
  p.set(12, 26, '#f4f4ff'); // 눈 한 점
  p.set(4, 22, '#f4f4ff');
});
node(11, (p) => {
  p.rect(3, 27, 10, 4, '#4f8f3e');
  p.circle(8, 23, 3, '#9fe0ff');
  p.circle(8, 23, 1, '#ffffff');
});
node(12, (p) => {
  p.rect(5, 26, 6, 5, WOOD);
  p.rect(5, 26, 6, 1, '#d9b07a');
  p.rect(4, 30, 8, 1, WOOD_D);
});
node(13, (p) => {
  for (const [x, y] of [
    [4, 28],
    [8, 29],
    [11, 27],
  ])
    p.rect(x, y, 3, 2, STONE);
});

// ── M8-2 아이콘 (items.png 15번부터): 낚싯대, 물고기 8, 음식 6, 미끼, 스프링클러, 구리 도구 4, 좋은 낚싯대 ──
const COPPER = '#d98a4a';
const COPPER_L = '#f2b07a';
const rodArt = (p, line) => {
  for (let i = 0; i < 11; i++) p.set(3 + i, 13 - i, WOOD);
  p.rect(12, 2, 1, 10, line);
  p.rect(11, 12, 3, 2, '#e0605a');
};
itemIconAt(15, (p) => rodArt(p, '#dfe6ee'));
const fishArt = (p, body, belly, fin) => {
  p.rect(3, 6, 9, 5, body);
  p.rect(4, 5, 7, 1, body);
  p.rect(4, 11, 7, 1, belly);
  p.rect(5, 9, 5, 2, belly);
  p.rect(12, 5, 2, 2, fin);
  p.rect(12, 9, 2, 2, fin);
  p.rect(13, 7, 1, 2, fin);
  p.set(5, 7, '#1b2430');
};
for (const [i, body, belly, fin] of [
  [16, '#8a8a5a', '#c9c08a', '#6a6a3a'], // 붕어
  [17, '#c8783a', '#f2c08a', '#a85a2a'], // 잉어
  [18, '#ffd24a', '#fff0a0', '#e0a020'], // 금빛잉어
  [19, '#6a8aa8', '#c9d6e2', '#4a6a88'], // 전갱이
  [20, '#3a6a8a', '#dfe6ee', '#2a4a6a'], // 고등어
  [21, '#e07a8a', '#f8c8d0', '#c05a6a'], // 도미
  [22, '#9a7a5a', '#e0d0b0', '#7a5a3a'], // 넙치
  [23, '#5a6ad0', '#c8d0ff', '#9fe0ff'], // 달빛가오리
])
  itemIconAt(i, (p) => fishArt(p, body, belly, fin));
const bowl = (p, soup) => {
  p.rect(2, 8, 12, 5, '#f4e9d8');
  p.rect(3, 13, 10, 1, '#c9b8a0');
  p.rect(3, 7, 10, 2, soup);
};
itemIconAt(24, (p) => {
  p.rect(3, 6, 10, 7, '#c8904a');
  p.rect(4, 5, 8, 1, '#c8904a');
  p.rect(6, 4, 4, 2, '#fff3d6');
  p.set(5, 8, '#8a5a2a');
  p.set(10, 10, '#8a5a2a');
});
itemIconAt(25, (p) => bowl(p, '#3f8f5a'));
itemIconAt(26, (p) => {
  p.rect(4, 4, 8, 9, '#c8324a');
  p.rect(4, 3, 8, 2, '#f4e9d8');
  p.rect(5, 6, 2, 3, '#ff8aa0');
});
itemIconAt(27, (p) => {
  p.rect(1, 11, 14, 2, '#f4e9d8');
  fishArt(p, '#a8783a', '#e0b070', '#7a5a2a');
});
itemIconAt(28, (p) => {
  bowl(p, '#b8643c');
  p.set(5, 7, '#f4e9d8');
  p.set(9, 8, '#f4e9d8');
});
itemIconAt(29, (p) => bowl(p, '#f29a3a'));
// 미끼: 작은 지렁이 통
itemIconAt(30, (p) => {
  p.rect(4, 6, 8, 8, '#8a6a52');
  p.rect(4, 5, 8, 1, '#a88a6a');
  p.rect(6, 3, 1, 3, '#e08aa0');
  p.rect(9, 2, 1, 4, '#e08aa0');
});
// 스프링클러
itemIconAt(31, (p) => {
  p.rect(6, 7, 4, 7, COPPER);
  p.rect(3, 6, 10, 2, STONE);
  p.rect(7, 4, 2, 2, COPPER_L);
  for (const [x, y] of [
    [2, 3],
    [13, 3],
    [4, 1],
    [11, 1],
  ])
    p.set(x, y, '#6fa8dc');
});
// 구리 물뿌리개
itemIconAt(32, (p) => {
  p.rect(4, 7, 8, 6, COPPER);
  p.rect(11, 8, 3, 2, COPPER);
  p.rect(13, 6, 1, 2, COPPER);
  p.rect(6, 5, 4, 2, COPPER_L);
});
// 구리 괭이 / 도끼 / 곡괭이 / 좋은 낚싯대
itemIconAt(33, (p) => {
  p.rect(7, 4, 2, 11, WOOD);
  p.rect(3, 2, 8, 3, COPPER);
  p.rect(3, 2, 2, 5, COPPER);
});
itemIconAt(34, (p) => {
  p.rect(7, 4, 2, 11, WOOD);
  p.rect(8, 2, 5, 5, COPPER);
  p.rect(12, 2, 1, 5, COPPER_L);
});
itemIconAt(35, (p) => {
  p.rect(7, 4, 2, 11, WOOD);
  p.rect(2, 3, 12, 2, COPPER);
  p.rect(2, 5, 2, 2, COPPER);
  p.rect(12, 5, 2, 2, COPPER);
});
itemIconAt(36, (p) => rodArt(p, COPPER_L));

// ── 철 도구 (items.png 120~123): 구리 도구와 같은 모양, 푸른 회색 쇠 + 날 끝 반짝임 ──
const IRON = '#8e9aa8';
const IRON_L = '#c9d3dd';
const IRON_D = '#5d6876';
// 120 철 물뿌리개 (구리보다 조금 크고 테두리 띠)
itemIconAt(120, (p) => {
  p.rect(3, 6, 9, 7, IRON);
  p.rect(3, 9, 9, 1, IRON_D);
  p.rect(11, 8, 3, 2, IRON);
  p.rect(13, 5, 2, 3, IRON);
  p.rect(5, 4, 5, 2, IRON_L);
  p.set(14, 5, IRON_L);
});
// 121 철 괭이
itemIconAt(121, (p) => {
  p.rect(7, 4, 2, 11, WOOD);
  p.rect(3, 2, 8, 3, IRON);
  p.rect(3, 2, 2, 6, IRON);
  p.rect(3, 2, 8, 1, IRON_L);
  p.set(3, 7, IRON_L);
});
// 122 철 도끼
itemIconAt(122, (p) => {
  p.rect(7, 4, 2, 11, WOOD);
  p.rect(8, 2, 5, 6, IRON);
  p.rect(12, 2, 1, 6, IRON_L);
  p.rect(8, 7, 4, 1, IRON_D);
});
// 123 철 곡괭이
itemIconAt(123, (p) => {
  p.rect(7, 4, 2, 11, WOOD);
  p.rect(2, 3, 12, 2, IRON);
  p.rect(2, 3, 12, 1, IRON_L);
  p.rect(2, 5, 2, 2, IRON);
  p.rect(12, 5, 2, 2, IRON);
  p.set(2, 6, IRON_L);
  p.set(13, 6, IRON_L);
});

// ── 주괴 (items.png 124·125, 화로 제련): 사다리꼴 덩어리, 윗면 밝게 + 반짝 한 점 ──
const barArt = (p, base, light, dark) => {
  p.rect(3, 8, 10, 4, base); // 몸통
  p.rect(4, 6, 8, 2, light); // 윗면
  p.rect(3, 11, 10, 1, dark); // 아랫단 그림자
  p.rect(2, 9, 1, 3, dark);
  p.rect(13, 9, 1, 3, dark);
  p.set(5, 6, '#ffffff');
};
itemIconAt(124, (p) => barArt(p, COPPER, COPPER_L, '#a8602e'));
itemIconAt(125, (p) => barArt(p, IRON, IRON_L, IRON_D));
// 126 비료: 갈색 자루 + 묶은 끈 + 초록 새싹 표시
itemIconAt(126, (p) => {
  p.rect(4, 5, 8, 9, '#a07848');
  p.rect(5, 4, 6, 1, '#a07848');
  p.rect(4, 6, 8, 1, '#7a5634'); // 끈
  p.rect(6, 3, 4, 1, '#c79a64');
  p.rect(7, 9, 2, 3, '#6fbf4a'); // 새싹 줄기
  p.set(6, 9, '#8fd066');
  p.set(9, 8, '#8fd066');
  p.rect(4, 13, 8, 1, '#7a5634');
});

// ── 화덕·작업대 (nodes.png 14·15번, 16×32) ──
node(14, (p) => {
  p.rect(2, 20, 12, 11, STONE_D);
  p.rect(2, 20, 12, 2, STONE);
  p.rect(5, 24, 6, 5, '#2b2233');
  p.rect(6, 26, 4, 3, '#f29a3a');
  p.rect(7, 25, 2, 1, '#ffd24a');
  p.rect(10, 14, 2, 6, STONE_D);
});
node(15, (p) => {
  p.rect(1, 21, 14, 3, WOOD);
  p.rect(1, 21, 14, 1, '#b8844f');
  p.rect(2, 24, 2, 7, WOOD_D);
  p.rect(12, 24, 2, 7, WOOD_D);
  p.rect(4, 18, 3, 3, STONE);
  p.rect(9, 19, 4, 2, COPPER);
});

// ── 우편함 (nodes.png 16번, 편지가 오면 17번: 깃발이 섬) ──
const mailboxArt = (p, flag) => {
  p.rect(7, 22, 2, 9, WOOD_D);
  p.rect(6, 30, 4, 1, WOOD_D);
  p.rect(3, 14, 10, 8, '#d9534f');
  p.rect(3, 14, 10, 1, '#f08a7a');
  p.rect(3, 21, 10, 1, '#9a2f2c');
  p.rect(4, 16, 6, 1, '#2b2233');
  if (flag) {
    p.rect(13, 9, 1, 7, '#6b5d73');
    p.rect(13, 9, 3, 3, '#ffd24a');
  } else {
    p.rect(13, 15, 3, 1, '#6b5d73');
  }
};
node(16, (p) => mailboxArt(p, false));
node(17, (p) => mailboxArt(p, true));

// ── 물안개 습지·바람골 동굴 채집 지점 (nodes.png 18~22) ──
// 18 갈대
node(18, (p) => {
  for (const [x, h] of [
    [3, 9],
    [6, 12],
    [9, 10],
    [12, 11],
  ]) {
    p.rect(x, 31 - h, 1, h, '#8aa84a');
    p.set(x + 1, 31 - h + 3, '#6a8a3a');
    p.rect(x, 31 - h - 3, 2, 3, '#8a5a34'); // 부들 이삭
    p.set(x, 31 - h - 3, '#a8784a');
  }
  p.rect(2, 30, 12, 1, '#5a7a3a');
});
// 19 연꽃 (물가: 잎 + 분홍 꽃)
node(19, (p) => {
  p.circle(6, 27, 4, '#3f8f4a');
  p.circle(11, 28, 3, '#4f9f5a');
  p.set(6, 27, '#2f6f3a');
  p.set(5, 25, '#6fbf6a');
  p.rect(8, 20, 1, 6, '#3f7f3a');
  p.circle(8.5, 19.5, 2.6, '#f4a6c8');
  p.rect(8, 17, 1, 2, '#ffd8e8');
  p.set(8, 19, '#ffe38a');
});
// 20 동굴버섯 (희게 빛나는 버섯 무리)
node(20, (p) => {
  for (const [x, y, r] of [
    [5, 26, 3],
    [10, 24, 3.5],
    [12, 28, 2],
  ]) {
    p.rect(x, y, 1, 31 - y, '#e8e4d8');
    p.circle(x + 0.5, y, r, '#9fd8f0');
    p.set(Math.round(x - r / 2), y - 1, '#e6fbff');
  }
  p.rect(3, 30, 11, 1, '#6a7488');
});
// 21 철 광맥, 22 수정 덩어리
const oreRock = (p, spot, spotL) => {
  p.rect(2, 22, 12, 9, '#7a828c');
  p.rect(4, 20, 8, 2, '#7a828c');
  p.rect(2, 30, 12, 1, '#565c66');
  p.rect(5, 22, 3, 1, '#a8b0ba');
  for (const [x, y] of [
    [4, 24],
    [9, 23],
    [7, 27],
    [11, 27],
  ]) {
    p.rect(x, y, 2, 2, spot);
    p.set(x, y, spotL);
  }
};
node(21, (p) => oreRock(p, '#c8ccd4', '#ffffff'));
node(22, (p) => {
  oreRock(p, '#8a6ab8', '#c8a8f0');
  for (const [x, h] of [
    [5, 6],
    [8, 9],
    [11, 5],
  ]) {
    p.rect(x, 22 - h, 2, h, '#b48ae8');
    p.rect(x, 22 - h, 1, h, '#e0c8ff');
    p.set(x + 1, 22 - h, '#8a6ab8');
  }
});

// 34 은 광맥, 35 달빛 광맥 (동굴 아래층)
node(34, (p) => oreRock(p, '#e4ecf4', '#ffffff'));
node(35, (p) => oreRock(p, '#6ad0e0', '#d8ffff'));

// ── 꾸미기·보관 상자 ──
// 그림: decor.png (16×16, 8열 × 6줄) 0~15 울타리 (이어진 방향: 위 1, 오른쪽 2, 아래 4, 왼쪽 8),
// 16 돌길, 17 화분, 18 보관 상자. 아이콘: items.png 37 울타리, 38 돌길, 39 화분, 40 상자
const decor = new Pixels(S * 8, S * 10);
const decorAt = (i, draw) => {
  const p = new Pixels(S, S);
  draw(p);
  decor.blit(p, (i % 8) * S, Math.floor(i / 8) * S);
};
const FENCE = '#c8925a';
const FENCE_L = '#e0b07a';
const FENCE_D = '#7a5232';
const fenceArt = (p, mask) => {
  // 가로 막대 (왼쪽·오른쪽으로 이어짐)
  const x0 = mask & 8 ? 0 : 6;
  const x1 = mask & 2 ? 16 : 10;
  if (mask & 10) {
    p.rect(x0, 6, x1 - x0, 2, FENCE);
    p.rect(x0, 10, x1 - x0, 2, FENCE);
    p.rect(x0, 8, x1 - x0, 1, FENCE_D);
    p.rect(x0, 12, x1 - x0, 1, FENCE_D);
  }
  // 세로 막대 (위·아래로 이어짐)
  if (mask & 1) p.rect(7, 0, 2, 6, FENCE);
  if (mask & 4) p.rect(7, 12, 2, 4, FENCE);
  // 기둥
  p.rect(6, 3, 4, 11, FENCE);
  p.rect(6, 3, 4, 1, FENCE_L);
  p.rect(9, 4, 1, 10, FENCE_D);
  p.rect(6, 14, 4, 1, '#00000033');
};
for (let m = 0; m < 16; m++) decorAt(m, (p) => fenceArt(p, m));
const pathArt = (p) => {
  for (const [x, y, w, h] of [
    [1, 1, 6, 5],
    [8, 2, 7, 5],
    [2, 8, 5, 6],
    [8, 9, 6, 6],
  ]) {
    p.rect(x, y, w, h, STONE);
    p.rect(x, y, w, 1, '#c4cbd2');
    p.rect(x, y + h - 1, w, 1, STONE_D);
  }
};
decorAt(16, pathArt);
const potArt = (p) => {
  p.rect(4, 9, 8, 6, '#c8644a');
  p.rect(3, 8, 10, 2, '#e07a5a');
  p.rect(5, 14, 6, 1, '#8a3a2a');
  p.rect(7, 4, 2, 5, '#4f8f4d');
  p.rect(4, 5, 3, 2, '#6aae5c');
  p.rect(9, 3, 3, 2, '#6aae5c');
  p.rect(6, 1, 4, 3, '#f4b6c8');
  p.rect(7, 2, 2, 1, '#ffe38a');
};
decorAt(17, potArt);
const chestArt = (p) => {
  p.rect(1, 5, 14, 10, WOOD);
  p.rect(1, 5, 14, 4, '#b8844f');
  p.rect(1, 9, 14, 1, WOOD_D);
  p.rect(1, 14, 14, 1, WOOD_D);
  p.rect(1, 5, 1, 10, WOOD_D);
  p.rect(14, 5, 1, 10, WOOD_D);
  p.rect(7, 8, 2, 3, '#ffd24a');
  p.rect(1, 15, 14, 1, '#00000033');
};
decorAt(18, chestArt);
itemIconAt(37, (p) => fenceArt(p, 10));
itemIconAt(38, pathArt);
itemIconAt(39, potArt);
itemIconAt(40, chestArt);
// 떠돌이 상인 한정 꾸미기: decor.png 19 등불, 20 나무 벤치, 21 허수아비 / items.png 42·43·44
const lanternArt = (p) => {
  p.rect(7, 6, 2, 9, '#4a4252');
  p.rect(5, 14, 6, 1, '#2b2233');
  p.rect(5, 1, 6, 6, '#4a4252');
  p.rect(6, 2, 4, 4, '#ffe38a');
  p.rect(7, 3, 2, 2, '#fff8d0');
  p.rect(4, 0, 8, 1, '#2b2233');
};
const benchArt = (p) => {
  p.rect(1, 4, 14, 2, WOOD);
  p.rect(1, 4, 14, 1, '#b8844f');
  p.rect(1, 8, 14, 3, WOOD);
  p.rect(1, 8, 14, 1, '#b8844f');
  p.rect(1, 11, 14, 1, WOOD_D);
  p.rect(2, 6, 1, 2, WOOD_D);
  p.rect(13, 6, 1, 2, WOOD_D);
  p.rect(2, 12, 2, 3, WOOD_D);
  p.rect(12, 12, 2, 3, WOOD_D);
};
const scarecrowArt = (p) => {
  p.rect(7, 6, 2, 9, WOOD_D);
  p.rect(2, 7, 12, 2, WOOD);
  p.rect(5, 6, 6, 5, '#5a8fd0');
  p.rect(5, 10, 6, 1, '#3a6aa8');
  p.rect(6, 2, 4, 4, '#f2d6a0');
  p.set(7, 3, '#2b2233');
  p.set(9, 3, '#2b2233');
  p.rect(4, 1, 8, 1, '#c89a4a');
  p.rect(6, 0, 4, 1, '#c89a4a');
  p.rect(1, 9, 2, 1, '#e8c86a');
  p.rect(13, 9, 2, 1, '#e8c86a');
};
decorAt(19, lanternArt);
decorAt(20, benchArt);
decorAt(21, scarecrowArt);
itemIconAt(42, lanternArt);
itemIconAt(43, benchArt);
itemIconAt(44, scarecrowArt);
// 섬 꾸미기 (잡화점, 밖에만): decor.png 22 화단, 23 어린 나무, 24 나무 표지판, 25 새 물그릇, 26 작은 우물
// 아이콘: items.png 128~132
const flowerBedArt = (p) => {
  p.rect(1, 8, 14, 7, '#8a5a3a');
  p.rect(1, 8, 14, 1, '#b07a4f');
  p.rect(1, 14, 14, 1, '#5a3a26');
  p.rect(2, 9, 12, 4, '#6a4a32');
  for (const [x, c] of [
    [3, '#f4b6c8'],
    [6, '#ffe38a'],
    [9, '#d95b4b'],
    [12, '#c8a8f0'],
  ]) {
    p.rect(x, 6, 1, 3, '#4f8f4d');
    p.rect(x - 1, 4, 3, 2, c);
    p.set(x, 4, '#fbf6ea');
  }
  p.rect(1, 15, 14, 1, '#00000033');
};
const youngTreeArt = (p) => {
  p.rect(7, 9, 2, 6, '#7a5236');
  p.rect(5, 14, 6, 1, '#00000033');
  p.circle(8, 6, 5, '#4f8f4d');
  p.circle(6, 7, 3, '#3b713c');
  p.circle(10, 4, 2.5, '#6aae5c');
  p.set(9, 3, '#93c47d');
};
const signpostArt = (p) => {
  p.rect(7, 6, 2, 9, WOOD_D);
  p.rect(2, 2, 12, 6, WOOD);
  p.rect(2, 2, 12, 1, '#cba076');
  p.rect(2, 7, 12, 1, WOOD_D);
  p.rect(4, 4, 6, 1, '#5a3a26');
  p.rect(4, 5, 4, 1, '#5a3a26');
  p.rect(5, 14, 6, 1, '#00000033');
};
const birdBathArt = (p) => {
  p.rect(6, 9, 4, 5, '#cfc7b8');
  p.rect(9, 9, 1, 5, '#aea594');
  p.rect(4, 14, 8, 1, '#aea594');
  p.rect(2, 5, 12, 4, '#cfc7b8');
  p.rect(2, 5, 12, 1, '#e2dccf');
  p.rect(3, 6, 10, 2, '#5aaad0');
  p.set(5, 6, '#8fd0e8');
  p.rect(10, 2, 3, 2, '#8a6a4a');
  p.set(13, 3, '#e8a040');
  p.set(11, 2, '#2b2233');
};
const wellArt = (p) => {
  p.rect(2, 8, 12, 7, '#aea594');
  p.rect(2, 8, 12, 1, '#e2dccf');
  for (const x of [4, 8, 12]) p.rect(x - 1, 9, 1, 6, '#8f877a');
  p.rect(4, 9, 8, 2, '#3a6a8a');
  p.rect(2, 2, 1, 7, WOOD_D);
  p.rect(13, 2, 1, 7, WOOD_D);
  p.rect(1, 1, 14, 2, '#cf6b5c');
  p.rect(1, 1, 14, 1, '#e07a5a');
  p.rect(7, 3, 2, 3, '#8a6a4a');
  p.rect(2, 15, 12, 1, '#00000033');
};
decorAt(22, flowerBedArt);
// 44~50 한 색 꽃 화단 (꽃 교배 — shared flowerBreed.ts FLOWER_COLORS 1~7 차례, decorView flowerBedFrame).
// 꽃 네 송이를 같은 색의 밝은·짙은 두 겹으로 번갈아, 가운데 꽃술 한 점
const flowerBedColorArt = (light, dark, eye) => (p) => {
  p.rect(1, 8, 14, 7, '#8a5a3a');
  p.rect(1, 8, 14, 1, '#b07a4f');
  p.rect(1, 14, 14, 1, '#5a3a26');
  p.rect(2, 9, 12, 4, '#6a4a32');
  for (const [i, x] of [3, 6, 9, 12].entries()) {
    // 키를 조금씩 달리 (가운데 둘은 한 칸 높게)
    const top = i === 1 || i === 2 ? 3 : 4;
    p.rect(x, top + 2, 1, 9 - top - 2 + 1, '#4f8f4d');
    p.set(x + (i % 2 ? -1 : 1), 7, '#6aae5c');
    p.rect(x - 1, top, 3, 2, i % 2 ? dark : light);
    p.set(x, top - 1, i % 2 ? dark : light);
    p.set(x, top, eye);
  }
  p.rect(1, 15, 14, 1, '#00000033');
};
for (const [i, [light, dark, eye]] of [
  ['#e8796a', '#d95b4b', '#ffe38a'], // 1 빨강
  ['#ffe38a', '#f2c64a', '#c8803a'], // 2 노랑
  ['#fbf6ea', '#e8e2d4', '#f2c64a'], // 3 하양
  ['#f4b6c8', '#e88aa6', '#fbf6ea'], // 4 분홍
  ['#f5b066', '#e8803a', '#fbf6ea'], // 5 주황
  ['#c8a8f0', '#a07ad8', '#fbf6ea'], // 6 보라
  ['#a8d8f4', '#6ab0e0', '#fbf6ea'], // 7 하늘
].entries())
  decorAt(44 + i, flowerBedColorArt(light, dark, eye));
decorAt(23, youngTreeArt);
decorAt(24, signpostArt);
decorAt(25, birdBathArt);
decorAt(26, wellArt);
itemIconAt(128, flowerBedArt);
itemIconAt(129, youngTreeArt);
itemIconAt(130, signpostArt);
itemIconAt(131, birdBathArt);
itemIconAt(132, wellArt);
// 집 안 가구 (잡화점) 가방 아이콘: items.png 88~95
// 침대·식탁·의자·러그·책장·소파·스탠드·괘종시계 (모두 한 칸)
const bedArt = (p) => {
  p.rect(2, 1, 12, 14, WOOD_D);
  p.rect(3, 2, 10, 12, '#fbf6ea');
  p.rect(4, 2, 8, 3, '#ffffff');
  p.rect(4, 4, 8, 1, '#e8dcc6');
  p.rect(3, 6, 10, 8, '#5a8fd0');
  p.rect(3, 6, 10, 1, '#8ab4e8');
  for (const y of [8, 11]) p.rect(3, y, 10, 1, '#3a6aa8');
  p.rect(2, 15, 12, 1, '#00000033');
};
const tableArt = (p) => {
  p.rect(1, 4, 14, 7, WOOD);
  p.rect(1, 4, 14, 1, '#b8844f');
  p.rect(1, 10, 14, 1, WOOD_D);
  p.rect(2, 11, 2, 4, WOOD_D);
  p.rect(12, 11, 2, 4, WOOD_D);
  // 꽃병
  p.rect(7, 2, 2, 4, '#a8dcea');
  p.set(7, 1, '#f4b6c8');
  p.set(8, 0, '#ffe38a');
};
const chairArt = (p) => {
  p.rect(4, 1, 8, 7, WOOD);
  p.rect(4, 1, 8, 1, '#b8844f');
  p.rect(6, 3, 4, 3, '#cf6b5c');
  p.rect(3, 8, 10, 3, WOOD);
  p.rect(3, 8, 10, 1, '#b8844f');
  p.rect(4, 11, 2, 4, WOOD_D);
  p.rect(10, 11, 2, 4, WOOD_D);
};
const rugArt = (p) => {
  p.rect(0, 2, 16, 12, '#a9514a');
  p.rect(1, 3, 14, 10, '#cf6b5c');
  p.rect(3, 5, 10, 6, '#ffe38a');
  p.rect(5, 7, 6, 2, '#cf6b5c');
  for (const x of [0, 3, 6, 9, 12, 15]) {
    p.set(x, 1, '#efe2c9');
    p.set(x, 14, '#efe2c9');
  }
};
const shelfArt = (p) => {
  p.rect(1, 0, 14, 16, WOOD_D);
  p.rect(2, 1, 12, 14, WOOD);
  for (const y of [5, 10]) p.rect(2, y, 12, 1, WOOD_D);
  const books = ['#cf6b5c', '#5a8fd0', '#8fd066', '#ffe38a', '#f4b6c8', '#a87c53'];
  for (const [row, y] of [
    [0, 1],
    [1, 6],
    [2, 11],
  ])
    for (let i = 0; i < 5; i++) {
      const h = 3 + ((i + row) % 2);
      p.rect(3 + i * 2, y + 4 - h, 2, h, books[(i + row * 2) % books.length]);
    }
};
const sofaArt = (p) => {
  p.rect(1, 3, 14, 6, '#6a9c58');
  p.rect(1, 3, 14, 1, '#93c47d');
  p.rect(0, 7, 3, 7, '#4f8f4d');
  p.rect(13, 7, 3, 7, '#4f8f4d');
  p.rect(3, 9, 10, 4, '#7fb069');
  p.rect(7, 9, 1, 4, '#6a9c58');
  p.rect(1, 14, 2, 2, WOOD_D);
  p.rect(13, 14, 2, 2, WOOD_D);
};
const floorLampArt = (p) => {
  p.rect(7, 6, 2, 8, '#4a4252');
  p.rect(4, 14, 8, 2, '#2b2233');
  p.rect(3, 1, 10, 6, '#f2d6a0');
  p.rect(3, 6, 10, 1, '#d9b06a');
  p.rect(5, 2, 6, 4, '#fff3c0');
};
const clockArt = (p) => {
  p.rect(4, 0, 8, 16, WOOD_D);
  p.rect(5, 1, 6, 14, WOOD);
  p.circle(8, 5, 3, '#fbf6ea');
  p.set(8, 3, '#2b2233');
  p.set(8, 4, '#2b2233');
  p.set(9, 5, '#2b2233');
  p.rect(6, 10, 4, 4, '#4a4252');
  p.rect(7, 10, 2, 3, '#ffd24a');
};
// 가방 아이콘 (한 칸 그림). 집 안에 놓인 큰 그림은 furniture.png (lib/furnitureArt.mjs)
[bedArt, tableArt, chairArt, rugArt, shelfArt, sofaArt, floorLampArt, clockArt].forEach(
  (art, i) => {
    itemIconAt(88 + i, art);
  },
);
// 41 가방 확장권: 노란 표 + 가방 그림
itemIconAt(41, (p) => {
  p.rect(1, 3, 14, 10, '#ffe38a');
  p.rect(1, 3, 14, 1, '#fff3c0');
  p.rect(1, 12, 14, 1, '#d9a83a');
  for (const y of [5, 7, 9]) p.set(1, y, '#d9a83a');
  for (const y of [5, 7, 9]) p.set(14, y, '#d9a83a');
  p.rect(5, 6, 6, 5, '#b0825a');
  p.rect(6, 5, 4, 1, '#86603f');
  p.rect(7, 8, 2, 1, '#ffd24a');
});

// ── 물안개 습지·바람골 동굴 아이콘 (items.png 48~62) ──
// 48 갈대 묶음
itemIconAt(48, (p) => {
  for (const x of [5, 7, 9, 11]) {
    p.rect(x, 4, 1, 10, '#8aa84a');
    p.rect(x - 1, 1, 2, 3, '#8a5a34');
  }
  p.rect(4, 9, 9, 2, '#d9a85a');
});
// 49 연근 (마디 + 구멍)
itemIconAt(49, (p) => {
  p.rect(2, 6, 5, 5, '#e8d0a8');
  p.rect(7, 5, 6, 6, '#f0dcb8');
  p.rect(7, 5, 1, 6, '#c8a878');
  p.rect(2, 10, 11, 1, '#c8a878');
  for (const [x, y] of [
    [9, 7],
    [11, 8],
    [10, 9],
  ])
    p.set(x, y, '#a8885a');
  p.set(3, 7, '#ffffff');
});
// 50 동굴버섯
itemIconAt(50, (p) => {
  p.rect(7, 8, 2, 6, '#e8e4d8');
  p.circle(8, 7, 5, '#9fd8f0');
  p.rect(3, 8, 10, 1, '#6fa8c8');
  p.set(5, 5, '#e6fbff');
  p.set(10, 6, '#e6fbff');
});
// 51 철광석
itemIconAt(51, (p) => {
  p.circle(8, 9, 5.5, '#7a828c');
  p.rect(4, 12, 9, 2, '#565c66');
  for (const [x, y] of [
    [5, 7],
    [9, 8],
    [7, 11],
  ]) {
    p.rect(x, y, 2, 2, '#c8ccd4');
    p.set(x, y, '#ffffff');
  }
});
// 52 수정
itemIconAt(52, (p) => {
  p.rect(6, 2, 4, 12, '#b48ae8');
  p.rect(5, 4, 1, 8, '#9a74d0');
  p.rect(10, 4, 1, 8, '#8a6ab8');
  p.rect(6, 2, 1, 12, '#e0c8ff');
  p.rect(7, 1, 2, 1, '#e0c8ff');
  p.rect(6, 14, 4, 1, '#6a4a98');
});
// 53~59 물고기: 메기, 미꾸라지, 가물치, 뱀장어, 눈먼물고기, 수정새우, 등불고기
itemIconAt(53, (p) => {
  fishArt(p, '#5a5a3a', '#b8a878', '#3a3a2a');
  p.set(2, 8, '#3a3a2a');
  p.set(1, 9, '#3a3a2a');
  p.set(2, 9, '#3a3a2a'); // 수염
});
itemIconAt(54, (p) => {
  p.rect(2, 7, 11, 3, '#a8885a');
  p.rect(2, 9, 11, 1, '#e0c890');
  p.rect(13, 6, 2, 5, '#8a6a3a');
  for (const x of [5, 8, 11]) p.set(x, 7, '#6a5030');
  p.set(3, 8, '#1b2430');
});
itemIconAt(55, (p) => {
  fishArt(p, '#3a5a3a', '#a8b890', '#2a3a2a');
  for (const [x, y] of [
    [6, 6],
    [9, 7],
    [7, 9],
  ])
    p.set(x, y, '#1f2f1f');
});
itemIconAt(56, (p) => {
  for (let x = 1; x < 15; x++) {
    const y = 8 + Math.round(Math.sin(x / 2) * 2);
    p.rect(x, y, 1, 2, '#3a4a5a');
    p.set(x, y + 2, '#8a9aa8');
  }
  p.set(2, 8, '#1b2430');
});
itemIconAt(57, (p) => fishArt(p, '#f0d8d8', '#fff4f0', '#d8b0b0'));
itemIconAt(58, (p) => {
  // 새우: 굽은 몸 + 꼬리 + 더듬이
  for (const [x, y] of [
    [4, 6],
    [5, 6],
    [6, 6],
    [7, 7],
    [8, 7],
    [9, 8],
    [10, 9],
    [10, 10],
  ])
    p.rect(x, y, 2, 3, '#8ad8e8');
  p.rect(4, 6, 3, 1, '#d8f8ff');
  p.rect(9, 12, 4, 2, '#5ab8d0');
  p.rect(1, 3, 3, 1, '#5ab8d0');
  p.rect(1, 5, 3, 1, '#5ab8d0');
  p.set(5, 7, '#1b2430');
});
itemIconAt(59, (p) => {
  fishArt(p, '#2a3a6a', '#5a6aa8', '#1a2a4a');
  p.rect(3, 2, 1, 4, '#5a6aa8');
  p.rect(2, 1, 3, 2, '#ffe38a'); // 머리 위 불빛
  p.set(2, 1, '#fff8c8');
});
// 60~62 요리: 연근조림, 메기매운탕, 동굴버섯꼬치
itemIconAt(60, (p) => {
  bowl(p, '#8a5a34');
  for (const x of [4, 8, 11]) {
    p.rect(x, 6, 2, 2, '#e8d0a8');
    p.set(x, 6, '#a8885a');
  }
});
itemIconAt(61, (p) => {
  bowl(p, '#d8503a');
  p.set(5, 7, '#f4e9d8');
  p.set(9, 7, '#3f8f4a');
  p.set(11, 8, '#f4e9d8');
});
itemIconAt(62, (p) => {
  for (let i = 0; i < 12; i++) p.set(2 + i, 13 - i, WOOD_D);
  for (const [x, y] of [
    [5, 9],
    [8, 6],
    [11, 3],
  ]) {
    p.circle(x, y, 2.2, '#9fd8f0');
    p.set(x - 1, y - 1, '#e6fbff');
  }
});

drawRareIcons(itemIconAt);
// ── 쉬운 계절 요리 80~87 (recipes.json, 요리 Lv1) ──
const glass = (p, juice, light) => {
  p.rect(5, 4, 6, 10, '#d8f0ff');
  p.rect(5, 6, 6, 8, juice);
  p.rect(6, 6, 1, 7, light);
  p.rect(5, 14, 6, 1, '#a8c8d8');
  p.rect(9, 2, 1, 4, '#f4e9d8'); // 빨대
};
const plate = (p) => {
  p.rect(1, 11, 14, 2, '#f4e9d8');
  p.rect(2, 13, 12, 1, '#c9b8a0');
};
// 80 시금치나물 (접시 위 초록 나물)
itemIconAt(80, (p) => {
  plate(p);
  p.rect(4, 8, 8, 3, '#3f8f3e');
  p.rect(5, 7, 6, 1, '#5fae4e');
  p.set(6, 9, '#8fd066');
  p.set(9, 8, '#8fd066');
  p.set(7, 7, '#f4e9d8'); // 깨
});
// 81 산딸기 주스 (빨간 주스 잔)
itemIconAt(81, (p) => {
  glass(p, '#c83a5a', '#e86a80');
  p.set(7, 4, '#c83a5a');
});
// 82 구운 옥수수 (노란 옥수수에 구운 자국)
itemIconAt(82, (p) => {
  for (let i = 0; i < 9; i++) p.rect(3 + i, 11 - i, 3, 2, '#f0c84a');
  for (let i = 0; i < 9; i += 2) p.set(4 + i, 11 - i, '#8a5a2a');
  p.rect(11, 2, 3, 2, '#7fbf5a');
  p.rect(2, 12, 2, 2, '#7fbf5a');
});
// 83 토마토 샐러드 (그릇에 빨강·초록)
itemIconAt(83, (p) => {
  bowl(p, '#5fae4e');
  p.rect(4, 6, 3, 2, '#e04a3a');
  p.rect(9, 6, 3, 2, '#e04a3a');
  p.set(7, 6, '#f4e9d8');
});
// 84 군고구마 (갈라진 껍질 속 노란 속살)
itemIconAt(84, (p) => {
  p.circle(8, 9, 5, '#7a3a4a');
  p.rect(4, 7, 8, 3, '#f0b84a');
  p.rect(5, 8, 6, 1, '#f8d878');
  p.set(5, 5, '#a85a6a');
});
// 85 당근 주스 (주황 주스 잔)
itemIconAt(85, (p) => {
  glass(p, '#f08a2a', '#f8b060');
  p.set(7, 4, '#3f8f3e');
});
// 86 뭇국 (맑은 국에 흰 무)
itemIconAt(86, (p) => {
  bowl(p, '#d8c8a0');
  for (const x of [4, 7, 10]) p.rect(x, 6, 2, 2, '#f8f4ec');
  p.set(6, 7, '#5fae4e');
});
// 87 조개탕 (그릇에 조개껍데기)
itemIconAt(87, (p) => {
  bowl(p, '#c8d8e0');
  p.rect(4, 5, 3, 3, '#e8c8b0');
  p.rect(9, 5, 3, 3, '#d8a890');
  p.set(5, 6, '#b89070');
  p.set(10, 6, '#a87860');
});

// ── 겨울·재료 요리, 미나리·동백꽃·빙어 (items.png 45~47, 112~119) ──
// 45 빙어 (가늘고 은빛, 배가 비침)
itemIconAt(45, (p) => {
  p.rect(2, 8, 11, 3, '#b8cce0');
  p.rect(3, 7, 9, 1, '#d8e6f2');
  p.rect(3, 11, 9, 1, '#8aa4c0');
  p.rect(12, 7, 2, 5, '#9ab4cc');
  p.rect(5, 9, 6, 1, '#eef4fa'); // 비치는 배
  p.set(3, 8, '#1b2430');
  p.set(7, 7, '#ffffff');
});
// 46 미나리 (연두 줄기 다발, 톱니 잎)
itemIconAt(46, (p) => {
  for (const x of [5, 7, 9, 11]) p.rect(x, 6, 1, 8, '#9ad07a');
  for (const [x, y] of [
    [4, 4],
    [6, 3],
    [8, 4],
    [10, 3],
    [12, 4],
  ]) {
    p.rect(x, y, 2, 2, '#5fae4e');
    p.set(x + 1, y - 1, '#78c05c');
  }
  p.rect(5, 11, 7, 1, '#d9a85a'); // 묶은 끈
});
// 47 동백꽃 (빨간 꽃잎 다섯, 노란 가운데, 짙은 잎 둘)
itemIconAt(47, (p) => {
  p.rect(2, 10, 4, 3, '#1f5a3a');
  p.rect(10, 10, 4, 3, '#1f5a3a');
  p.set(3, 10, '#3f8a5a');
  p.set(12, 10, '#3f8a5a');
  p.circle(8, 7, 4, '#d8324a');
  p.rect(7, 2, 2, 2, '#e84a5e');
  p.rect(4, 6, 1, 2, '#b8243a');
  p.rect(11, 6, 1, 2, '#b8243a');
  p.rect(7, 6, 2, 2, '#ffd24a');
});
// 112 배춧국 (베이지 국물에 연두 배춧잎)
itemIconAt(112, (p) => {
  bowl(p, '#e0d0a8');
  p.rect(4, 6, 3, 2, '#b8dc8a');
  p.rect(9, 6, 3, 2, '#d8f0b0');
  p.set(7, 7, '#e2f4c0');
});
// 113 잣죽 (하얀 죽에 잣 세 알)
itemIconAt(113, (p) => {
  bowl(p, '#f4eee0');
  for (const x of [5, 8, 11]) p.set(x, 7, '#c8a06a');
  p.set(7, 6, '#ffffff');
});
// 114 동백꽃차 (작은 찻잔에 분홍 차, 꽃잎 하나)
itemIconAt(114, (p) => {
  p.rect(4, 8, 8, 5, '#f4e9d8');
  p.rect(12, 9, 2, 3, '#f4e9d8');
  p.rect(5, 8, 6, 1, '#e07a8a');
  p.rect(3, 13, 10, 1, '#c9b8a0');
  p.rect(7, 7, 2, 1, '#d8324a');
  p.set(6, 5, '#ffffff99');
  p.set(9, 4, '#ffffff99');
});
// 115 채소전 (접시 위 노릇한 전, 초록 줄)
itemIconAt(115, (p) => {
  plate(p);
  p.rect(3, 8, 10, 3, '#e8b85a');
  p.rect(4, 7, 8, 1, '#f0c870');
  for (const x of [5, 8, 11]) p.rect(x, 8, 1, 2, '#5fae4e');
  p.set(4, 10, '#c8903a');
});
// 116 수박화채 (유리 그릇에 분홍 물, 빨간 수박 조각)
itemIconAt(116, (p) => {
  p.rect(2, 7, 12, 6, '#d8eef4');
  p.rect(3, 8, 10, 4, '#f4a0b0');
  p.rect(4, 9, 2, 2, '#e0443c');
  p.rect(8, 8, 2, 2, '#e0443c');
  p.rect(11, 10, 1, 1, '#c8324a');
  p.rect(3, 13, 10, 1, '#a8c8d8');
});
// 117 소라구이 (접시 위 나선 소라, 김)
itemIconAt(117, (p) => {
  plate(p);
  p.circle(7, 7, 4, '#d8b088');
  p.circle(7, 7, 2, '#b88a60');
  p.set(7, 7, '#f4e0c0');
  p.rect(11, 8, 2, 3, '#7a4a2a'); // 그을린 끝
  p.set(8, 1, '#ffffff99');
  p.set(9, 2, '#ffffff99');
});
// 118 생선조림 (얕은 냄비에 붉은 양념, 생선과 흰 무)
itemIconAt(118, (p) => {
  p.rect(1, 8, 14, 5, '#4a4252');
  p.rect(2, 8, 12, 3, '#a8442a');
  p.rect(3, 8, 7, 2, '#c8906a'); // 생선
  p.set(10, 8, '#c8906a');
  p.set(4, 8, '#1b2430');
  p.rect(11, 9, 2, 2, '#f8f4ec'); // 무
  p.rect(0, 9, 1, 2, '#4a4252');
  p.rect(15, 9, 1, 2, '#4a4252');
});
// 119 겨울 전골 (넓은 냄비에 브로콜리·배추·생선 꼬리)
itemIconAt(119, (p) => {
  p.rect(1, 8, 14, 5, '#6a5a4a');
  p.rect(2, 7, 12, 3, '#d8b878');
  p.rect(3, 6, 3, 2, '#4f8f3e'); // 브로콜리
  p.set(4, 5, '#78b85c');
  p.rect(7, 7, 3, 1, '#e2f4c0'); // 배추
  p.rect(11, 6, 2, 2, '#8aa4c0'); // 꼬리
  p.set(13, 5, '#8aa4c0');
  p.rect(0, 9, 1, 2, '#6a5a4a');
  p.rect(15, 9, 1, 2, '#6a5a4a');
});

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'tiles.png'), sheet.toPng());
writeFileSync(join(OUT, 'player.png'), player.toPng());
// 큰 소품·땅 장식 → scripts/lib/propArt.mjs (src/world/propView.ts·scatter.ts)
writeFileSync(join(OUT, 'props2.png'), bigProps.toPng());
writeFileSync(join(OUT, 'scatter.png'), buildScatter().toPng());
writeFileSync(join(OUT, 'nodes2.png'), buildNodes2().toPng());
writeFileSync(join(OUT, 'crops.png'), crops.toPng());
writeFileSync(join(OUT, 'crops_tall.png'), cropsTall.toPng());
writeFileSync(join(OUT, 'produce.png'), produce.toPng());
// 맵 꾸밈: 풀 가장자리·물가·그림자·물 반짝임 → scripts/lib/mapArt.mjs
writeFileSync(join(OUT, 'edges.png'), buildEdgeSheet().toPng());
// 화면 효과: 날씨 파티클, 밤 불빛
writeFileSync(join(OUT, 'fx.png'), buildFxSheet().toPng());
writeFileSync(join(OUT, 'glow.png'), buildGlow().toPng());
writeFileSync(join(OUT, 'lighthouse.png'), buildLighthouse().toPng());
// 주민 생일 잔치 (마을 광장): 돗자리·깃발 줄
writeFileSync(join(OUT, 'party_mat.png'), buildPartyMat().toPng());
writeFileSync(join(OUT, 'party_bunting.png'), buildPartyBunting().toPng());
// 가을 수확제 (마을 광장): 볏짚·바구니·호박
writeFileSync(join(OUT, 'harvest_deco.png'), buildHarvestDeco().toPng());
// 겨울 별빛 축제 (마을 광장 분수 위): 별빛 트리 4단계
writeFileSync(join(OUT, 'starlight_tree.png'), buildStarlightTree().toPng());
// 봄 꽃 축제 꽃수레·여름 바닷가 축제 모래성 (수확 바구니 자리): 4단계
writeFileSync(join(OUT, 'blossom_cart.png'), buildBlossomCart().toPng());
writeFileSync(join(OUT, 'sandcastle.png'), buildSandcastle().toPng());
// 함께 채집: 큰 나무·바위·수정 (희귀 채집물 아이콘은 items.png 63~68)
writeFileSync(join(OUT, 'giants.png'), buildGiants().toPng());
// 큰 나무 (맵의 나무 밑동 칸마다 세움): 모양 4 × 봄·여름·가을·눈 → scripts/lib/treeArt.mjs
writeFileSync(join(OUT, 'trees.png'), buildTrees().toPng());
// 움직이는 맵 장식: 굴뚝·나비·연기·키 큰 풀·물결·물방울 → scripts/lib/lifeArt.mjs
writeFileSync(join(OUT, 'life.png'), buildLife().toPng());
writeFileSync(join(OUT, 'critters.png'), buildCritters().toPng());
writeFileSync(join(OUT, 'ui.png'), ui.toPng());
// 창 테두리 (CSS border-image·HUD NineSlice) → scripts/lib/uiFrameArt.mjs
for (const [name, img] of Object.entries(buildUiFrames()))
  writeFileSync(join(OUT, `${name}.png`), img.toPng());
writeFileSync(join(OUT, 'emotes.png'), emotes.toPng());
writeFileSync(join(OUT, 'props.png'), props.toPng());
writeFileSync(join(OUT, 'items.png'), items.toPng());
// ── 황금섬 (nodes.png 24·25) ──
// 24 황금 반짝이: 땅 위 금빛 조각 무더기 + 반짝 십자
node(24, (p) => {
  for (const [x, y] of [
    [4, 28],
    [8, 29],
    [11, 27],
    [6, 26],
    [10, 30],
  ]) {
    p.rect(x, y, 2, 2, '#e0a82e');
    p.set(x, y, '#fff2a8');
  }
  p.rect(3, 30, 10, 1, '#b88420');
  // 반짝 (위로 솟은 십자)
  p.rect(8, 17, 1, 7, '#fff6c8');
  p.rect(5, 20, 7, 1, '#fff6c8');
  p.set(8, 20, '#ffffff');
  p.set(12, 23, '#ffe680');
  p.set(4, 23, '#ffe680');
});
// 25 황금 워프: 금빛 고리 문 (가운데 하늘빛 소용돌이)
node(25, (p) => {
  p.circle(8, 21, 6.5, '#c8901e');
  p.circle(8, 21, 5.5, '#ffd84a');
  p.circle(8, 21, 4.2, '#8fd8f4');
  p.circle(8, 21, 2.6, '#d8f4ff');
  p.set(8, 21, '#ffffff');
  p.set(6, 19, '#ffffff');
  p.rect(4, 28, 9, 3, '#c8901e');
  p.rect(5, 28, 7, 1, '#ffe680');
  p.set(2, 14, '#fff6c8');
  p.set(14, 16, '#fff6c8');
  p.set(13, 26, '#ffe680');
});

// 26 섬 비행장: 바람자루(주황·흰 줄무늬) 기둥 + 작은 착륙판
node(26, (p) => {
  p.rect(1, 28, 14, 3, '#9aa3ad');
  p.rect(1, 28, 14, 1, '#c8d0d8');
  p.rect(3, 29, 2, 1, '#f4ead8');
  p.rect(7, 29, 2, 1, '#f4ead8');
  p.rect(11, 29, 2, 1, '#f4ead8');
  p.rect(4, 12, 1, 16, '#6a5040');
  p.set(4, 11, '#3b2f2f');
  p.rect(5, 12, 3, 3, '#e8783a');
  p.rect(8, 12, 2, 3, '#f4ead8');
  p.rect(10, 13, 2, 2, '#e8783a');
  p.set(12, 13, '#f4ead8');
});

// 27 다 자란 열매나무 (섬 꾸미기 어린 나무가 자라면): 둥근 잎 + 빨간·주황 열매
node(27, (p) => {
  treeArt(p, '#4f8f4d', '#3b713c', WOOD);
  for (const [x, y, c] of [
    [4, 9, '#d95b4b'],
    [10, 6, '#e8783a'],
    [7, 13, '#d95b4b'],
    [12, 12, '#e8783a'],
    [5, 4, '#d95b4b'],
  ]) {
    p.rect(x, y, 2, 2, c);
    p.set(x, y, '#ffd8c8');
  }
});

// 28~30 다 자란 사과나무·복숭아나무·밤나무 (열매 색만 다름)
const fruitTree = (fruit, light) => (p) => {
  treeArt(p, '#4f8f4d', '#3b713c', WOOD);
  for (const [x, y] of [
    [4, 9],
    [10, 6],
    [7, 13],
    [12, 11],
    [5, 4],
    [9, 10],
  ]) {
    p.rect(x, y, 2, 2, fruit);
    p.set(x, y, light);
  }
};
node(28, fruitTree('#d23a3a', '#ff9a8a'));
node(29, fruitTree('#f4a07a', '#ffe0d0'));
node(30, fruitTree('#8a5a2a', '#c8935a'));
// 봄 꽃 (열매가 봄에 안 열리는 나무): 사과꽃(분홍·흰) 31, 밤꽃(연노랑 꽃술) 32
const blossomTree = (petal, heart, spots) => (p) => {
  treeArt(p, '#5a9a52', '#447a40', WOOD);
  for (const [x, y] of spots) {
    p.rect(x, y, 2, 2, petal);
    p.set(x + 1, y + 1, heart);
  }
};
const BLOSSOM_SPOTS = [
  [3, 8],
  [7, 5],
  [11, 7],
  [5, 12],
  [9, 10],
  [12, 12],
  [6, 3],
  [10, 3],
];
node(31, blossomTree('#ffd6e0', '#ffffff', BLOSSOM_SPOTS));
node(32, blossomTree('#f0e6a0', '#fff8d0', BLOSSOM_SPOTS));
// 겨울 눈 (열매가 겨울에 안 열리는 나무): 짙은 겨울 잎 위에 소복이 쌓인 눈 33
node(33, (p) => {
  treeArt(p, '#3f6f4c', '#2f573c', WOOD);
  const SNOW = '#f4f8ff';
  const SNOW_D = '#cfdcec';
  p.rect(6, 4, 4, 1, SNOW);
  p.rect(4, 5, 8, 2, SNOW);
  p.rect(3, 7, 3, 1, SNOW);
  p.rect(10, 7, 3, 1, SNOW);
  p.rect(5, 7, 6, 1, SNOW_D);
  p.rect(2, 12, 4, 1, SNOW);
  p.rect(10, 12, 4, 1, SNOW);
  p.rect(6, 10, 4, 1, SNOW);
  p.rect(2, 13, 3, 1, SNOW_D);
  p.rect(11, 13, 3, 1, SNOW_D);
  p.rect(3, 31, 10, 1, '#e8f0fa');
});

writeFileSync(join(OUT, 'nodes.png'), nodes.toPng());
// 열매나무 묘목 (decor.png 27~29, 아이콘 items.png 136~138): 어린 나무 + 열매 색 한 점
const saplingArt = (fruit) => (p) => {
  youngTreeArt(p);
  p.rect(5, 6, 2, 2, fruit);
  p.rect(10, 4, 2, 2, fruit);
};
decorAt(27, saplingArt('#d23a3a'));
decorAt(28, saplingArt('#f4a07a'));
decorAt(29, saplingArt('#8a5a2a'));
itemIconAt(136, saplingArt('#d23a3a'));
itemIconAt(137, saplingArt('#f4a07a'));
itemIconAt(138, saplingArt('#8a5a2a'));
// 열매 (items.png 133~135): 사과·복숭아·밤
itemIconAt(133, (p) => {
  p.circle(8, 9, 5, '#d23a3a');
  p.circle(6, 7, 2, '#ff8a7a');
  p.rect(8, 2, 1, 3, '#6a4428');
  p.rect(9, 2, 3, 2, '#4f8f4d');
});
itemIconAt(134, (p) => {
  p.circle(8, 9, 5, '#f4a07a');
  p.circle(6, 8, 2.5, '#ffd0b0');
  p.rect(8, 4, 1, 9, '#e07a5a');
  p.rect(9, 2, 3, 2, '#4f8f4d');
});
itemIconAt(135, (p) => {
  p.circle(8, 10, 5, '#8a5a2a');
  p.rect(4, 4, 8, 3, '#8a5a2a');
  p.rect(6, 2, 4, 2, '#5a3a1a');
  p.circle(6, 8, 1.5, '#c8935a');
});
// 새 요리 (items.png 139~141): 군밤·복숭아 주스·사과파이
itemIconAt(139, (p) => {
  p.rect(2, 10, 12, 4, '#9aa3ad');
  p.rect(2, 10, 12, 1, '#c8d0d8');
  for (const [x, y] of [
    [4, 7],
    [8, 6],
    [11, 8],
    [6, 9],
  ]) {
    p.circle(x, y, 2, '#8a5a2a');
    p.set(x, y - 1, '#e8c890');
  }
});
itemIconAt(140, (p) => {
  p.rect(5, 3, 6, 11, '#d8f0f8');
  p.rect(5, 6, 6, 8, '#f4a07a');
  p.rect(5, 6, 6, 1, '#ffd0b0');
  p.rect(9, 1, 1, 6, '#d95b4b');
});
itemIconAt(141, (p) => {
  p.rect(2, 8, 12, 5, '#d9a05a');
  p.rect(2, 7, 12, 1, '#f0c890');
  for (const x of [3, 6, 9, 12]) p.rect(x, 9, 1, 3, '#b8542a');
  p.rect(1, 13, 14, 1, '#9aa3ad');
});
// 열매 요리 (items.png 142~144): 사과잼·밤 감자조림·과일 화채
itemIconAt(142, (p) => {
  p.rect(4, 5, 8, 9, '#f0e6d8');
  p.rect(4, 7, 8, 7, '#c0302a');
  p.rect(5, 8, 2, 2, '#e8605a');
  p.rect(3, 3, 10, 2, '#e8c890');
  p.rect(3, 4, 10, 1, '#b8904a');
});
itemIconAt(143, (p) => {
  bowl(p, '#a8643a');
  p.circle(6, 7, 1.5, '#8a5a2a');
  p.circle(10, 7, 1.5, '#e8c070');
  p.set(8, 6, '#8a5a2a');
});
itemIconAt(144, (p) => {
  bowl(p, '#ffc0c8');
  p.circle(5, 7, 1.5, '#f4a07a');
  p.circle(9, 6, 1.5, '#d23a3a');
  p.circle(11, 8, 1, '#7a2a5a');
  p.set(7, 8, '#ffffff');
});

// 눈사람 (decor.png 30~32 꾸밈: 모자·목도리·양동이, 33 녹은 눈사람 / 아이콘 items.png 145 눈덩이, 146 눈사람)
const SNOW = '#f4f8ff';
const SNOW_D = '#c8d4e8';
const snowBody = (p) => {
  p.circle(8, 11.5, 4.6, SNOW);
  p.circle(8, 6, 3.4, SNOW);
  // 아래쪽 그늘
  p.rect(4, 14, 8, 1, SNOW_D);
  p.rect(11, 9, 1, 4, SNOW_D);
  p.rect(10, 5, 1, 3, SNOW_D);
  // 눈·당근 코·단추
  p.set(7, 5, '#2b2233');
  p.set(9, 5, '#2b2233');
  p.rect(8, 6, 2, 1, '#f08a3a');
  p.set(8, 10, '#2b2233');
  p.set(8, 12, '#2b2233');
  // 나뭇가지 팔
  p.rect(1, 8, 3, 1, WOOD_D);
  p.set(1, 7, WOOD_D);
  p.rect(12, 8, 3, 1, WOOD_D);
  p.set(14, 7, WOOD_D);
};
const snowmanHat = (p) => {
  snowBody(p);
  p.rect(5, 2, 6, 1, '#2b2233');
  p.rect(6, 0, 4, 2, '#2b2233');
  p.rect(6, 1, 4, 1, '#c0392b');
};
const snowmanScarf = (p) => {
  snowBody(p);
  p.rect(5, 8, 7, 2, '#d8574a');
  p.rect(9, 9, 2, 3, '#d8574a');
  p.set(10, 11, '#a83e34');
  p.rect(5, 8, 7, 1, '#ea7e70');
};
const snowmanBucket = (p) => {
  snowBody(p);
  p.rect(5, 1, 6, 2, '#8a96a8');
  p.rect(6, 0, 4, 1, '#a8b4c4');
  p.rect(5, 2, 6, 1, '#6a7688');
};
// 녹은 눈사람: 납작한 눈 웅덩이에 당근·나뭇가지·모자
const snowmanMelted = (p) => {
  p.rect(2, 12, 12, 3, SNOW);
  p.rect(3, 11, 9, 1, SNOW);
  p.rect(1, 13, 14, 1, SNOW);
  p.rect(2, 14, 12, 1, SNOW_D);
  p.rect(4, 15, 9, 1, '#9cc8e8');
  p.rect(6, 12, 2, 1, '#f08a3a');
  p.rect(9, 11, 4, 1, WOOD_D);
  p.rect(3, 10, 4, 1, '#2b2233');
  p.rect(4, 9, 2, 1, '#2b2233');
};
decorAt(30, snowmanHat);
decorAt(31, snowmanScarf);
decorAt(32, snowmanBucket);
decorAt(33, snowmanMelted);
itemIconAt(145, (p) => {
  p.circle(8, 9, 5, SNOW);
  p.rect(5, 12, 7, 1, SNOW_D);
  p.rect(11, 7, 1, 4, SNOW_D);
  p.set(6, 6, '#ffffff');
  p.set(5, 7, '#ffffff');
});
itemIconAt(146, snowmanScarf);
// 호박 허수아비 (decor.png 34, 아이콘 items.png 147): 가을 수확제 기념품
const harvestScarecrowArt = (p) => {
  p.rect(7, 6, 2, 10, WOOD_D);
  p.rect(2, 8, 12, 2, WOOD);
  // 체크무늬 셔츠
  p.rect(5, 7, 6, 6, '#c0392b');
  for (const [x, y] of [
    [5, 7],
    [7, 9],
    [9, 7],
    [5, 11],
    [9, 11],
  ])
    p.rect(x, y, 1, 1, '#f6e09a');
  p.rect(1, 10, 2, 1, '#e8c86a');
  p.rect(13, 10, 2, 1, '#e8c86a');
  // 호박 머리 (눈·입이 웃는 얼굴)
  p.circle(8, 3.5, 3.4, '#ec8a2e');
  p.rect(7, 0, 1, 7, '#c0641e');
  p.set(6, 3, '#2b2233');
  p.set(10, 3, '#2b2233');
  p.rect(6, 5, 5, 1, '#2b2233');
  p.set(8, 0, '#5a7a2e');
};
decorAt(34, harvestScarecrowArt);
itemIconAt(147, harvestScarecrowArt);
// 작은 별빛 트리 (decor.png 35, 아이콘 items.png 149): 겨울 별빛 축제 기념품 — 화분에 심은 작은 전나무 + 금빛 별
const starTreeArt = (p) => {
  p.rect(5, 13, 6, 3, C.wood);
  p.rect(5, 13, 6, 1, C.woodLight);
  p.rect(7, 11, 2, 2, C.trunk);
  for (const [y, w] of [
    [3, 1],
    [4, 2],
    [5, 2],
    [6, 3],
    [7, 3],
    [8, 4],
    [9, 5],
    [10, 6],
    [11, 6],
  ]) {
    p.rect(8 - w, y, w * 2, 1, '#2f6a46');
    p.rect(8, y, w, 1, '#24533a');
  }
  p.rect(5, 6, 3, 1, C.snow);
  p.rect(4, 9, 3, 1, C.snow);
  for (const [x, y, c] of [
    [6, 7, '#d9445a'],
    [9, 8, C.yellow],
    [5, 10, '#9fdcff'],
    [10, 10, '#d9445a'],
  ])
    p.set(x, y, c);
  // 금빛 별
  p.rect(7, 0, 2, 4, '#f2c14e');
  p.rect(6, 1, 4, 2, '#f2c14e');
  p.set(7, 1, '#fff2a8');
};
decorAt(35, starTreeArt);
itemIconAt(149, starTreeArt);

// 작은 꽃 아치 (decor.png 36, 아이콘 items.png 151): 봄 꽃 축제 기념품 — 하얀 나무 아치에 분홍·노랑 꽃 덩굴
const flowerArchArt = (p) => {
  // 기둥 둘 + 둥근 지붕
  p.rect(2, 6, 2, 10, '#f2ead8');
  p.rect(12, 6, 2, 10, '#f2ead8');
  p.rect(3, 6, 1, 10, '#d4c8b0');
  p.rect(13, 6, 1, 10, '#d4c8b0');
  for (let x = 2; x <= 13; x++) {
    const y = Math.round(5 - Math.sin(((x - 2) / 11) * Math.PI) * 4);
    p.rect(x, y, 1, 2, '#f2ead8');
  }
  // 덩굴 잎
  for (const [x, y] of [
    [2, 9],
    [4, 4],
    [7, 1],
    [10, 2],
    [12, 5],
    [13, 11],
    [1, 13],
  ])
    p.rect(x, y, 2, 1, '#4f8f4d');
  // 꽃
  for (const [x, y, c] of [
    [3, 7, '#f4a6c0'],
    [5, 3, '#ffd75a'],
    [8, 1, '#f4a6c0'],
    [11, 3, '#fbf6ea'],
    [13, 8, '#f4a6c0'],
    [2, 12, '#ffd75a'],
    [14, 14, '#b89ae0'],
  ]) {
    p.set(x, y, c);
    p.set(x + 1, y, c);
  }
  // 발밑 풀
  p.rect(1, 15, 4, 1, '#6aae5c');
  p.rect(11, 15, 4, 1, '#6aae5c');
};
decorAt(36, flowerArchArt);
itemIconAt(151, flowerArchArt);
// 조개 풍경 (decor.png 37, 아이콘 items.png 152): 여름 바닷가 축제 기념품 — 나무 기둥에 매단 조개·소라 줄
const shellChimeArt = (p) => {
  // 기둥과 위 가로대
  p.rect(2, 2, 2, 14, WOOD_D);
  p.rect(2, 2, 12, 2, WOOD);
  p.rect(2, 3, 12, 1, WOOD_D);
  p.rect(1, 15, 4, 1, WOOD_D);
  // 줄 셋에 조개 (가운데는 소라)
  for (const [x, len, c] of [
    [6, 5, '#f2d0b8'],
    [9, 8, '#f0a878'],
    [12, 6, '#f2d0b8'],
  ]) {
    p.rect(x, 4, 1, len, '#d8cfc0');
    p.rect(x - 1, 4 + len, 3, 2, c);
    p.set(x, 5 + len, '#c89a80');
  }
  p.set(9, 14, '#fbe0c8');
  // 바닷빛 유리 구슬
  p.set(6, 7, '#8fd0e8');
  p.set(12, 8, '#8fd0e8');
};
decorAt(37, shellChimeArt);
itemIconAt(152, shellChimeArt);

// 이번 주 꾸미기 (shared weeklyDecor.ts, 잡화점 주마다 하나): decor.png 38~41, 아이콘 items.png 153~156
// 풍향계: 나무 기둥 위 쇠 화살과 수탉 모양 바람개비
const weathervaneArt = (p) => {
  p.rect(7, 5, 2, 10, WOOD_D);
  p.rect(5, 14, 6, 2, STONE_D);
  p.rect(5, 14, 6, 1, STONE);
  // 동서남북 막대
  p.rect(3, 7, 10, 1, '#5a5f6a');
  p.set(2, 7, '#3e434d');
  p.set(13, 7, '#3e434d');
  // 화살 (위)
  p.rect(2, 3, 11, 1, '#3e434d');
  p.rect(12, 2, 1, 3, '#3e434d');
  p.rect(2, 2, 2, 3, '#c0392b');
  // 꼭대기 수탉
  p.rect(6, 0, 4, 3, '#d8a040');
  p.set(9, 0, '#c0392b');
  p.set(5, 1, '#d8a040');
  p.set(8, 1, '#2b2233');
};
decorAt(38, weathervaneArt);
itemIconAt(153, weathervaneArt);
// 돌 등롱: 받침·기둥·불 창·지붕이 층층인 돌 등
const stoneLanternArt = (p) => {
  p.rect(4, 13, 8, 3, STONE_D);
  p.rect(4, 13, 8, 1, STONE);
  p.rect(6, 9, 4, 4, STONE);
  p.rect(9, 9, 1, 4, STONE_D);
  p.rect(4, 6, 8, 3, STONE);
  p.rect(6, 7, 4, 2, '#ffd36a');
  p.set(7, 7, '#fff2a8');
  p.rect(11, 6, 1, 3, STONE_D);
  // 지붕
  p.rect(2, 4, 12, 2, STONE_D);
  p.rect(3, 3, 10, 1, STONE);
  p.rect(6, 1, 4, 2, STONE);
  p.set(7, 0, STONE_D);
  p.set(8, 0, STONE_D);
  // 이끼
  p.set(4, 12, '#6aae5c');
  p.set(11, 15, '#6aae5c');
};
decorAt(39, stoneLanternArt);
itemIconAt(154, stoneLanternArt);
// 해바라기 화분: 큰 질그릇 화분에 키 큰 해바라기 둘
const sunflowerPotArt = (p) => {
  p.rect(4, 11, 8, 5, '#c0643a');
  p.rect(3, 11, 10, 1, '#d8804e');
  p.rect(5, 15, 6, 1, '#8a4428');
  p.rect(10, 12, 1, 3, '#8a4428');
  // 줄기·잎
  p.rect(6, 5, 1, 6, '#4f8f4d');
  p.rect(10, 3, 1, 8, '#4f8f4d');
  p.rect(7, 8, 2, 1, '#6aae5c');
  p.rect(11, 7, 2, 1, '#6aae5c');
  // 꽃 둘 (노란 꽃잎 + 갈색 가운데)
  const sun = (cx, cy) => {
    p.rect(cx - 2, cy - 1, 5, 3, '#f2c14e');
    p.rect(cx - 1, cy - 2, 3, 5, '#f2c14e');
    p.rect(cx - 1, cy - 1, 3, 3, '#7a4a28');
    p.set(cx, cy, '#5a3418');
  };
  sun(5, 4);
  sun(11, 2);
};
decorAt(40, sunflowerPotArt);
itemIconAt(155, sunflowerPotArt);
// 새집: 기둥 위 빨간 지붕 나무 새집, 둥근 구멍과 횃대
const birdhouseArt = (p) => {
  p.rect(7, 10, 2, 6, WOOD_D);
  p.rect(5, 15, 6, 1, WOOD_D);
  p.rect(4, 5, 8, 6, WOOD);
  p.rect(4, 10, 8, 1, WOOD_D);
  p.rect(11, 5, 1, 6, WOOD_D);
  // 지붕
  for (let i = 0; i < 4; i++) p.rect(3 + i, 4 - i, 10 - i * 2, 1, '#c0392b');
  p.rect(2, 4, 12, 1, '#a83228');
  // 구멍·횃대
  p.rect(7, 6, 2, 2, '#2b2233');
  p.rect(6, 9, 4, 1, WOOD_D);
  // 작은 새
  p.rect(12, 7, 2, 2, '#5aa0d8');
  p.set(14, 7, '#f2c14e');
  p.set(12, 7, '#2b2233');
};
decorAt(41, birdhouseArt);
itemIconAt(156, birdhouseArt);

// 작은 망원경 (shared stars.ts STAR_REWARD, 별자리 여섯 개를 다 보면): decor.png 42, 아이콘 items.png 157
// 나무 세 발 받침 위에 오른쪽 위를 향한 놋쇠 통, 끝에 푸른 렌즈
const telescopeArt = (p) => {
  // 세 발
  for (let i = 0; i < 6; i++) {
    p.set(7 - Math.floor(i / 2), 10 + i, WOOD_D);
    p.set(8 + Math.floor(i / 2), 10 + i, WOOD_D);
  }
  p.rect(7, 10, 2, 6, WOOD);
  p.rect(6, 9, 4, 2, WOOD_D);
  // 통 (왼쪽 아래 → 오른쪽 위로 비스듬히)
  for (let i = 0; i < 8; i++) {
    const x = 3 + i;
    const y = 9 - i;
    p.rect(x, y, 2, 2, i < 3 ? '#a8742a' : '#d8a040');
    p.set(x, y, '#f2c870');
  }
  // 띠 둘
  p.set(6, 6, '#7a4a18');
  p.set(9, 3, '#7a4a18');
  // 앞 렌즈 (오른쪽 위)
  p.rect(11, 1, 3, 2, '#d8a040');
  p.set(13, 0, '#8fd0e8');
  p.set(14, 1, '#8fd0e8');
  // 눈 대는 쪽
  p.rect(2, 9, 2, 2, '#5a3a18');
  // 반짝이는 작은 별
  p.set(2, 2, '#fff2a8');
  p.set(1, 3, '#f2c870');
  p.set(3, 3, '#f2c870');
};
decorAt(42, telescopeArt);
itemIconAt(157, telescopeArt);

// 작은 찻상 (shared teaStall.ts TEA_STAMP_REWARD, 찻집 단골 수첩 네 계절 도장): decor.png 43, 아이콘 items.png 167
// 낮은 나무 찻상 위에 흰 주전자 하나와 계절 빛깔 찻잔 넷 (봄 분홍·여름 하늘·가을 대추·겨울 유자)
const teaTableArt = (p) => {
  // 다리 (짧게)
  p.rect(2, 12, 2, 3, WOOD_D);
  p.rect(12, 12, 2, 3, WOOD_D);
  // 상판 (앞면 어둡게, 윗면 밝게, 결 한 줄)
  p.rect(1, 9, 14, 3, WOOD);
  p.rect(1, 11, 14, 1, WOOD_D);
  p.rect(1, 9, 14, 1, '#b8834e');
  p.set(5, 10, '#86582f');
  p.set(10, 10, '#86582f');
  // 주전자 (가운데 뒤)
  p.rect(6, 4, 4, 4, '#f2ead8');
  p.rect(6, 7, 4, 1, '#cfc4ae');
  p.rect(7, 3, 2, 1, '#cfc4ae');
  p.set(10, 5, '#cfc4ae');
  p.set(11, 4, '#cfc4ae');
  p.set(5, 5, '#cfc4ae');
  p.set(7, 5, '#ffffff');
  // 김 한 줄기
  p.set(8, 1, '#e8eef2');
  p.set(9, 0, '#e8eef2');
  // 찻잔 넷 (앞줄, 계절 빛깔 — 윗면에 차 한 점)
  const cups = ['#e88aa8', '#7cc4e4', '#c0603a', '#f2c94c'];
  cups.forEach((col, i) => {
    const x = 1 + i * 4;
    p.rect(x, 8, 3, 2, col);
    p.set(x + 1, 8, '#7a4a28');
  });
};
decorAt(43, teaTableArt);
itemIconAt(167, teaTableArt);

// 좋아하는 꽃 답례 꽃병 (shared flowerBreed.ts FAV_VASES): decor.png 51~55, 아이콘 items.png 186~190
// 주민마다 다른 유약의 둥근 꽃병에 그 주민이 좋아하는 색 꽃 다섯 송이 (솔잎 이끼빛·물결 파도·보리 구운 흙·모락 장독·너울 해 질 녘)
const favVaseArt = (glaze, glazeD, glazeHi, band, petal, petalHi) => (p) => {
  // 줄기·잎
  for (const [x, y0] of [
    [5, 4],
    [8, 3],
    [11, 4],
  ])
    p.rect(x, y0, 1, 7 - y0 + 1, '#4f8a3c');
  p.set(4, 6, '#5aa04a');
  p.set(12, 6, '#5aa04a');
  p.set(6, 7, '#3e6f30');
  p.set(10, 7, '#3e6f30');
  // 꽃송이 (2×2, 한 점 밝게)
  for (const [x, y] of [
    [4, 2],
    [7, 1],
    [10, 2],
    [5, 4],
    [9, 4],
  ]) {
    p.rect(x, y, 2, 2, petal);
    p.set(x, y, petalHi);
  }
  p.set(8, 2, '#f2c84a');
  // 꽃병 목
  p.rect(6, 7, 4, 2, glaze);
  p.rect(6, 7, 4, 1, glazeHi);
  // 몸통 (둥글게)
  p.rect(5, 9, 6, 1, glaze);
  p.rect(4, 10, 8, 4, glaze);
  p.rect(5, 14, 6, 1, glazeD);
  p.rect(4, 10, 1, 4, glazeHi);
  p.rect(11, 10, 1, 4, glazeD);
  p.set(5, 10, glazeHi);
  // 무늬 띠
  p.rect(5, 12, 6, 1, band);
  // 그림자
  p.rect(4, 15, 8, 1, '#00000033');
};
for (const [i, args] of [
  ['#7a9a5a', '#5a7a40', '#9aba78', '#e8e2d4', '#fbf6ea', '#ffffff'], // 솔잎: 이끼빛 + 하얀 꽃
  ['#3e6ea8', '#2c5080', '#6a96cc', '#fbf6ea', '#8cc8f0', '#c4e4fa'], // 물결: 파도 + 하늘색 꽃
  ['#c0703a', '#96522a', '#dc9060', '#f2d8a8', '#f2c84a', '#fbe38a'], // 보리: 구운 흙 + 노란 꽃
  ['#8a5a3a', '#6a4028', '#a87850', '#e8c070', '#ec8a3a', '#f8b070'], // 모락: 장독 + 주황 꽃
  ['#5a4a7a', '#3e3058', '#7a6aa0', '#f2a860', '#9a6ad0', '#c4a0ea'], // 너울: 해 질 녘 + 보라 꽃
].entries()) {
  decorAt(51 + i, favVaseArt(...args));
  itemIconAt(186 + i, favVaseArt(...args));
}

// 주민 이야기 꾸밈 (shared residentTales.ts gift): decor.png 56~60, 아이콘 items.png 192~196
// 56 언덕등불꽃 압화 (솔잎): 작은 이젤 위 나무 액자, 크림 종이에 눌린 주황 꽃 한 송이
const pressedFlowerArt = (p) => {
  // 이젤 다리
  for (let i = 0; i < 5; i++) {
    p.set(4 - Math.floor(i / 3), 11 + i, WOOD_D);
    p.set(11 + Math.floor(i / 3), 11 + i, WOOD_D);
  }
  p.rect(7, 12, 2, 4, WOOD_D);
  // 액자 틀
  p.rect(3, 2, 10, 10, WOOD);
  p.rect(3, 2, 10, 1, '#b8834e');
  p.rect(3, 11, 10, 1, WOOD_D);
  // 종이
  p.rect(4, 3, 8, 8, '#f4ead2');
  p.rect(4, 10, 8, 1, '#e2d4b4');
  // 줄기·잎 (눌려서 납작)
  p.rect(8, 6, 1, 4, '#5a8a40');
  p.set(7, 8, '#6aa04a');
  p.set(9, 7, '#6aa04a');
  p.set(6, 8, '#6aa04a');
  // 꽃 (주황 다섯 잎 + 노란 가운데)
  for (const [x, y] of [
    [7, 4],
    [9, 4],
    [6, 5],
    [10, 5],
    [8, 3],
  ])
    p.set(x, y, '#f2924a');
  p.rect(7, 5, 3, 1, '#f6b070');
  p.set(8, 4, '#f2d04a');
  // 귀퉁이 작은 글씨 한 줄
  p.rect(5, 9, 2, 1, '#b8a888');
};
decorAt(56, pressedFlowerArt);
itemIconAt(192, pressedFlowerArt);

// 57 파도소리호 모형 (물결): 나무 받침 위 작은 돛배, 하얀 돛에 파도 무늬 한 줄
const boatModelArt = (p) => {
  // 받침
  p.rect(3, 13, 10, 2, WOOD_D);
  p.rect(3, 13, 10, 1, WOOD);
  p.rect(5, 11, 1, 2, WOOD_D);
  p.rect(10, 11, 1, 2, WOOD_D);
  // 배 몸통 (파란 칠, 아래로 좁게)
  p.rect(2, 9, 12, 2, '#3e6ea8');
  p.rect(3, 11, 10, 1, '#2c5080');
  p.rect(2, 9, 12, 1, '#6a96cc');
  p.set(1, 8, '#3e6ea8');
  p.set(14, 8, '#3e6ea8');
  // 돛대
  p.rect(8, 1, 1, 8, WOOD_D);
  // 돛 (하얀 삼각, 파도 무늬)
  for (let y = 2; y < 8; y++) p.rect(9, y, Math.min(5, y - 1), 1, '#fbf6ea');
  for (let y = 3; y < 8; y++) p.rect(8 - Math.min(4, y - 2), y, Math.min(4, y - 2), 1, '#f0e6d0');
  p.set(10, 6, '#6a96cc');
  p.set(11, 5, '#6a96cc');
  p.set(12, 6, '#6a96cc');
  // 깃발
  p.rect(8, 0, 2, 1, '#e86a5a');
  // 갈대 돛줄
  p.set(4, 8, '#c8b070');
  p.set(13, 8, '#c8b070');
};
decorAt(57, boatModelArt);
itemIconAt(193, boatModelArt);

// 58 섬 아침빵 바구니 (보리): 엮은 바구니에 둥근 빵 셋, 딸기 점과 해초 초록 한 점
const breadBasketArt = (p) => {
  // 빵 셋 (바구니 위로)
  for (const [x, y] of [
    [3, 6],
    [9, 6],
    [6, 4],
  ]) {
    p.rect(x, y, 5, 4, '#d8954a');
    p.rect(x, y, 5, 1, '#f0b870');
    p.set(x, y + 3, '#a8682e');
    p.set(x + 4, y + 3, '#a8682e');
    p.set(x + 1, y + 1, '#e84a5a');
    p.set(x + 3, y + 2, '#4f8a3c');
    p.set(x + 2, y, '#fff6d8');
  }
  // 바구니 (엮은 결)
  p.rect(2, 9, 12, 5, '#b8864a');
  p.rect(3, 14, 10, 1, '#8a5d2e');
  for (let x = 2; x < 14; x += 2) p.rect(x, 10, 1, 4, '#9a6a34');
  p.rect(2, 9, 12, 1, '#d8a860');
  p.rect(2, 11, 12, 1, '#c89a58');
  // 체크 천 귀퉁이
  p.set(2, 8, '#e86a5a');
  p.set(3, 8, '#fbf6ea');
  p.set(13, 8, '#e86a5a');
  // 그림자
  p.rect(3, 15, 10, 1, '#00000033');
};
decorAt(58, breadBasketArt);
itemIconAt(194, breadBasketArt);

// 59 식당 창가 등 (모락): 놋쇠 등잔에 따뜻한 불, 창틀 한 조각
const windowLampArt = (p) => {
  // 창틀 (뒤, 나무 + 남색 유리)
  p.rect(2, 1, 12, 9, WOOD);
  p.rect(3, 2, 10, 7, '#34446e');
  p.rect(7, 2, 1, 7, WOOD);
  p.rect(3, 5, 10, 1, WOOD);
  p.set(4, 3, '#5a6a98');
  p.set(9, 3, '#5a6a98');
  // 창턱
  p.rect(1, 10, 14, 2, '#b8834e');
  p.rect(1, 11, 14, 1, WOOD_D);
  // 등잔 (놋쇠 받침 + 유리 갓 + 불)
  p.rect(6, 12, 4, 3, '#c8902e');
  p.rect(6, 12, 4, 1, '#f2c870');
  p.rect(5, 15, 6, 1, '#8a5a1a');
  p.rect(6, 6, 4, 5, '#f8e8b0');
  p.rect(7, 7, 2, 3, '#ffb048');
  p.set(7, 7, '#fff2a8');
  p.rect(6, 5, 4, 1, '#c8902e');
  // 따뜻한 빛 (유리에 번진)
  p.set(5, 7, '#f2c87088');
  p.set(10, 7, '#f2c87088');
  p.set(4, 8, '#f2c87055');
  p.set(11, 8, '#f2c87055');
};
decorAt(59, windowLampArt);
itemIconAt(195, windowLampArt);

// 60 작은 등대 (너울): 빨강·하양 띠 탑, 꼭대기 노란 불빛, 돌 받침
const miniLighthouseArt = (p) => {
  // 돌 받침
  p.rect(3, 13, 10, 2, STONE);
  p.rect(3, 14, 10, 1, STONE_D);
  p.set(5, 13, '#b8c0c8');
  // 탑 (아래가 넓게)
  for (let y = 5; y < 13; y++) {
    const w = 4 + Math.floor((y - 5) / 3);
    const x = 8 - Math.floor(w / 2);
    const red = Math.floor((y - 5) / 2) % 2 === 0;
    p.rect(x, y, w, 1, red ? '#d84a3a' : '#fbf6ea');
    p.set(x, y, red ? '#a83028' : '#d8d0c0');
  }
  // 창 하나
  p.set(8, 9, '#34446e');
  // 불 방 (난간 + 유리 + 불)
  p.rect(5, 4, 6, 1, '#3a3a44');
  p.rect(6, 2, 4, 2, '#fff2a8');
  p.rect(7, 2, 2, 2, '#ffd048');
  p.rect(6, 1, 4, 1, '#3a3a44');
  p.set(8, 0, '#3a3a44');
  // 빛줄기 두 갈래
  p.set(4, 2, '#fff2a8');
  p.set(3, 2, '#fff2a866');
  p.set(11, 3, '#fff2a8');
  p.set(12, 3, '#fff2a866');
  // 그림자
  p.rect(3, 15, 10, 1, '#00000033');
};
decorAt(60, miniLighthouseArt);
itemIconAt(196, miniLighthouseArt);

// 61 이웃별 병 (shared residentStars.ts RESIDENT_STAR_REWARD, 주민 별자리 다섯을 다 보면): decor.png 61, 아이콘 items.png 197
// 옅은 하늘색 테의 둥근 유리병, 갈색 코르크, 안에 연노랑 별 다섯, 흰 반짝임
const neighborStarJarArt = (p) => {
  // 병 몸 (둥근 유리, 속은 밤빛)
  p.rect(4, 6, 8, 8, '#2a3a6a');
  p.rect(3, 7, 10, 6, '#2a3a6a');
  p.rect(5, 5, 6, 1, '#2a3a6a');
  // 테 (옅은 하늘색)
  p.rect(5, 4, 6, 1, '#a8d8f0');
  p.rect(4, 5, 1, 1, '#a8d8f0');
  p.rect(11, 5, 1, 1, '#a8d8f0');
  p.rect(3, 6, 1, 1, '#a8d8f0');
  p.rect(12, 6, 1, 1, '#a8d8f0');
  p.rect(2, 7, 1, 6, '#a8d8f0');
  p.rect(13, 7, 1, 6, '#a8d8f0');
  p.rect(3, 13, 1, 1, '#a8d8f0');
  p.rect(12, 13, 1, 1, '#a8d8f0');
  p.rect(4, 14, 8, 1, '#7ab0d0');
  // 목 + 코르크
  p.rect(6, 2, 4, 2, '#a8d8f0');
  p.rect(6, 1, 4, 2, '#a8743a');
  p.rect(6, 1, 4, 1, '#c89050');
  p.set(9, 2, '#7a5028');
  // 별 다섯 (연노랑, 가운데는 조금 크게)
  for (const [x, y] of [
    [5, 8],
    [10, 7],
    [7, 11],
    [11, 11],
    [4, 12],
  ])
    p.set(x, y, '#fff2a8');
  p.set(8, 9, '#ffe070');
  p.set(7, 9, '#fff2a855');
  p.set(9, 9, '#fff2a855');
  p.set(8, 8, '#fff2a855');
  p.set(8, 10, '#fff2a855');
  // 유리 반짝임 (흰)
  p.set(4, 7, '#ffffff');
  p.set(4, 8, '#ffffffaa');
  p.set(5, 6, '#ffffffaa');
  // 그림자
  p.rect(3, 15, 10, 1, '#00000033');
};
decorAt(61, neighborStarJarArt);
itemIconAt(197, neighborStarJarArt);

// 62 등불나무 묘목 (shared townStory2.ts TOWN2_GIFT, 마을 이야기 2부를 마치면): decor.png 62, 아이콘 items.png 198
// 토분에 다섯 가닥이 꼬여 한 줄기, 꼭대기 노란 봉오리(흰 점), 연두 잎 둘, 줄기에 노란 꽃 띠
const lanternSaplingArt = (p) => {
  // 토분
  p.rect(4, 11, 8, 4, '#c0683a');
  p.rect(3, 10, 10, 2, '#d8804a');
  p.rect(3, 10, 10, 1, '#e89a60');
  p.rect(5, 14, 6, 1, '#984e2a');
  p.set(5, 12, '#d8804a');
  // 흙
  p.rect(4, 10, 8, 1, '#5a3e28');
  // 꼬인 줄기 (두 빛깔 가닥이 엇갈림)
  for (let y = 3; y < 10; y++) {
    const x = 7 + (y % 2);
    p.set(x, y, '#7a5236');
    p.set(x === 7 ? 8 : 7, y, '#9a6a44');
  }
  p.set(6, 8, '#7a5236');
  p.set(9, 6, '#9a6a44');
  // 노란 꽃 띠
  p.rect(6, 7, 4, 1, '#f0c840');
  p.set(6, 7, '#f8e070');
  p.set(9, 7, '#d8a830');
  // 연두 잎 둘
  p.rect(4, 4, 3, 2, '#8fcf5a');
  p.set(4, 4, '#b8e880');
  p.set(6, 5, '#6aa840');
  p.rect(10, 5, 3, 2, '#8fcf5a');
  p.set(12, 5, '#b8e880');
  p.set(10, 6, '#6aa840');
  // 꼭대기 노란 봉오리 + 흰 점 + 빛
  p.rect(7, 0, 2, 3, '#f2b840');
  p.set(7, 1, '#fff6c8');
  p.set(8, 2, '#d8902a');
  p.set(6, 1, '#fff2a855');
  p.set(9, 1, '#fff2a855');
  // 그림자
  p.rect(4, 15, 8, 1, '#00000033');
};
decorAt(62, lanternSaplingArt);
itemIconAt(198, lanternSaplingArt);

// ── 주민 이야기 둘째 장 꾸밈 (shared residentTales2.ts gift): decor.png 63~67, 아이콘 items.png 199~203 ──
// 63 펼친 숲 수첩 (솔잎): 짧은 나무 받침 위 미색 수첩, 왼쪽 장 이끼, 오른쪽 장 눌린 흰 꽃잎과 글씨 줄
const forestNotebookArt = (p) => {
  // 받침
  p.rect(3, 12, 10, 2, WOOD);
  p.rect(3, 13, 10, 1, WOOD_D);
  p.rect(4, 14, 1, 1, WOOD_D);
  p.rect(11, 14, 1, 1, WOOD_D);
  // 고목 표지 (가장자리)
  p.rect(1, 5, 14, 8, '#7a5236');
  // 속지 두 장 (미색, 가운데 접힘)
  p.rect(2, 5, 6, 7, '#f4ecd0');
  p.rect(8, 5, 6, 7, '#fbf4dc');
  p.rect(7, 5, 2, 7, '#d8ccaa');
  p.set(2, 5, '#e0d4b0');
  p.set(13, 5, '#e0d4b0');
  // 왼쪽 장: 이끼 덩이
  p.rect(3, 8, 3, 2, '#6a9a3a');
  p.set(4, 7, '#8fc050');
  p.set(3, 9, '#4e7a2a');
  p.set(5, 8, '#a8d868');
  // 오른쪽 장: 눌린 흰 꽃잎 + 글씨 두 줄
  p.set(11, 6, '#ffffff');
  p.set(10, 7, '#ffffff');
  p.set(12, 7, '#f0e8f8');
  p.set(11, 7, '#f2c840');
  p.rect(9, 9, 4, 1, '#8a8070');
  p.rect(9, 10, 3, 1, '#8a8070');
  // 그림자
  p.rect(2, 15, 12, 1, '#00000033');
};
decorAt(63, forestNotebookArt);
itemIconAt(199, forestNotebookArt);

// 64 다시 묶이는 매듭 걸개 (물결): 가로 나무 막대에 남색 밧줄, 가운데 둥근 매듭, 두 가닥 끝에 흰 조개
const retieKnotArt = (p) => {
  // 벽 못 + 짧은 고리
  p.rect(7, 0, 2, 2, WOOD_D);
  p.set(7, 2, '#34508a');
  p.set(8, 2, '#34508a');
  // 둥근 밧줄 고리 (꼬인 무늬: 짙고 옅은 칸이 번갈아)
  const ring = [
    [6, 3],
    [7, 3],
    [8, 3],
    [9, 3],
    [10, 4],
    [11, 5],
    [11, 6],
    [11, 7],
    [11, 8],
    [10, 9],
    [5, 4],
    [4, 5],
    [4, 6],
    [4, 7],
    [4, 8],
    [5, 9],
  ];
  ring.forEach(([x, y], i) => p.set(x, y, i % 2 ? '#5a78b8' : '#34508a'));
  // 안쪽 두께
  for (const [x, y] of [
    [6, 4],
    [9, 4],
    [5, 5],
    [10, 5],
    [5, 8],
    [10, 8],
  ])
    p.set(x, y, '#22386a');
  // 아래에서 엇갈리는 매듭 (X)
  p.set(6, 10, '#34508a');
  p.set(9, 10, '#34508a');
  p.rect(7, 10, 2, 1, '#5a78b8');
  p.set(7, 11, '#34508a');
  p.set(8, 11, '#22386a');
  // 늘어진 두 가닥 + 흰 조개
  p.set(6, 12, '#34508a');
  p.set(9, 12, '#34508a');
  p.set(5, 13, '#34508a');
  p.set(10, 13, '#34508a');
  p.rect(4, 14, 2, 2, '#fbf6ea');
  p.set(4, 15, '#d8d0c0');
  p.rect(10, 14, 2, 2, '#fbf6ea');
  p.set(11, 15, '#d8d0c0');
};
decorAt(64, retieKnotArt);
itemIconAt(200, retieKnotArt);

// 65 매듭 빵 보따리 (보리): 노랑·흰 체크 천, 위를 남색 끈으로 묶어 귀 두 개, 틈으로 빵 둘(하나에 빨간 잼)
const breadBundleArt = (p) => {
  // 천 몸 (체크)
  for (let y = 7; y < 14; y++)
    for (let x = 3; x < 13; x++) {
      if ((y === 7 || y === 13) && (x === 3 || x === 12)) continue;
      p.set(x, y, (x + y) % 2 === 0 ? '#f2d060' : '#fbf6ea');
    }
  p.rect(3, 13, 10, 1, '#c8a040');
  // 천 귀 두 개
  p.rect(5, 3, 2, 3, '#f2d060');
  p.set(5, 3, '#fbf6ea');
  p.rect(9, 3, 2, 3, '#fbf6ea');
  p.set(10, 4, '#f2d060');
  // 남색 매듭 끈
  p.rect(6, 6, 4, 1, '#34508a');
  p.rect(7, 5, 2, 1, '#34508a');
  p.set(6, 7, '#22386a');
  p.set(9, 7, '#22386a');
  // 틈으로 보이는 빵 둘
  p.rect(4, 9, 3, 2, '#d89848');
  p.set(4, 9, '#f0b868');
  p.rect(9, 10, 3, 2, '#d89848');
  p.set(9, 10, '#f0b868');
  p.set(10, 10, '#d83848');
  // 그림자
  p.rect(3, 15, 10, 1, '#00000033');
};
decorAt(65, breadBundleArt);
itemIconAt(201, breadBundleArt);

// 66 불씨 화로 (모락): 다리 셋 둥근 구리 화로, 숯 위 주황·노랑 불씨, 위로 흰 김 한 줄, 옆에 솔방울
const emberBrazierArt = (p) => {
  const CU = '#c8743a';
  const CU_L = '#e89a5a';
  const CU_D = '#8a4a22';
  // 다리 셋
  p.set(4, 13, CU_D);
  p.set(4, 14, CU_D);
  p.set(8, 14, CU_D);
  p.set(11, 13, CU_D);
  p.set(11, 14, CU_D);
  // 몸 (둥근 그릇)
  p.rect(3, 9, 10, 3, CU);
  p.rect(4, 12, 8, 1, CU_D);
  p.rect(3, 8, 10, 1, CU_L);
  p.set(3, 11, CU_D);
  p.set(12, 11, CU_D);
  // 숯 + 불씨
  p.rect(4, 7, 8, 1, '#2a2222');
  p.set(5, 6, '#e85a28');
  p.set(7, 6, '#ffb040');
  p.set(8, 5, '#ffe070');
  p.set(10, 6, '#e85a28');
  p.set(9, 6, '#ffb040');
  // 김 한 줄 (구불)
  p.set(8, 3, '#ffffffaa');
  p.set(9, 2, '#ffffff88');
  p.set(8, 1, '#ffffff66');
  // 솔방울 (오른쪽에 기댐)
  p.rect(13, 11, 2, 3, '#8a5a30');
  p.set(13, 12, '#b07a40');
  p.set(14, 10, '#5a8a3a');
  // 그림자
  p.rect(3, 15, 11, 1, '#00000033');
};
decorAt(66, emberBrazierArt);
itemIconAt(202, emberBrazierArt);

// 67 불빛 편지 등 (너울): 진회색 철 테의 네모 각등, 노란 유리, 반쯤 열린 나무 덧문 둘, 받침에 길고 짧은 불빛 무늬
const signalLampArt = (p) => {
  const IR = '#4a4a54';
  // 손잡이 고리
  p.rect(7, 1, 2, 1, IR);
  p.set(6, 2, IR);
  p.set(9, 2, IR);
  // 지붕
  p.rect(4, 3, 8, 1, IR);
  p.rect(5, 2, 6, 1, '#5a5a66');
  // 몸 (철 테 + 노란 유리)
  p.rect(5, 4, 6, 7, IR);
  p.rect(6, 5, 4, 5, '#ffd860');
  p.rect(7, 6, 2, 3, '#fff2a8');
  // 반쯤 열린 덧문 둘 (양옆으로)
  p.rect(3, 5, 2, 5, WOOD);
  p.set(3, 5, WOOD_D);
  p.set(4, 9, WOOD_D);
  p.rect(11, 5, 2, 5, WOOD);
  p.set(12, 5, WOOD_D);
  p.set(11, 9, WOOD_D);
  // 새어 나오는 빛
  p.set(2, 7, '#fff2a866');
  p.set(13, 7, '#fff2a866');
  // 받침 + 불빛 말 무늬 (긴 줄·짧은 줄)
  p.rect(4, 11, 8, 2, '#6a6a76');
  p.rect(5, 12, 2, 1, '#fff2a8');
  p.set(8, 12, '#fff2a8');
  p.rect(10, 12, 1, 1, '#fff2a8');
  // 그림자
  p.rect(4, 14, 8, 1, '#00000033');
};
decorAt(67, signalLampArt);
itemIconAt(203, signalLampArt);

// 68~71 계절 등불 (shared townStory3.ts TOWN3_GIFT, 마을 이야기 3부를 마치면): 가는 나무 기둥 위 철 고리에 갈대 틀 등불.
// 등 안 빛·무늬가 게임 계절을 따름 (decorView) — 68 봄 연분홍 꽃잎, 69 여름 물빛 소라 줄, 70 가을 호박색 나뭇결, 71 겨울 눈빛 서리 점. 아이콘 items.png 204 (봄)
const SEASON_LAMP = [
  { body: '#f4a6c0', light: '#ffd8e4', dark: '#c8708e', mark: '#ffffff' },
  { body: '#7cc4e4', light: '#c8ecf8', dark: '#3e8ab0', mark: '#fbf6ea' },
  { body: '#f0a040', light: '#ffd890', dark: '#b8661e', mark: '#8a5028' },
  { body: '#e4ecf4', light: '#ffffff', dark: '#9ab0c8', mark: '#b8d0e8' },
];
const seasonLanternArt = (season) => (p) => {
  const c = SEASON_LAMP[season];
  // 기둥 + 받침
  p.rect(7, 9, 2, 6, WOOD);
  p.set(8, 9, WOOD_D);
  p.rect(5, 14, 6, 1, WOOD_D);
  // 철 고리 (기둥 꼭대기에서 앞으로 굽음)
  p.rect(7, 1, 2, 1, '#4a4a54');
  p.set(6, 2, '#4a4a54');
  // 갈대 틀 등 (갓·몸·바닥)
  p.rect(4, 2, 8, 1, '#b8a060');
  p.rect(5, 3, 6, 6, c.body);
  p.rect(4, 3, 1, 6, '#c8b070');
  p.rect(11, 3, 1, 6, '#c8b070');
  p.rect(4, 9, 8, 1, '#b8a060');
  // 가운데 빛
  p.rect(7, 4, 2, 3, c.light);
  // 계절 무늬
  if (season === 0) {
    p.set(6, 4, c.mark);
    p.set(9, 6, c.mark);
    p.set(6, 7, c.dark);
  } else if (season === 1) {
    for (let x = 5; x < 11; x++) p.set(x, x % 2 ? 7 : 8, c.dark);
  } else if (season === 2) {
    p.rect(5, 5, 1, 3, c.mark);
    p.rect(10, 4, 1, 3, c.mark);
  } else {
    p.set(6, 4, c.mark);
    p.set(9, 7, c.mark);
    p.set(10, 4, c.mark);
    p.set(5, 7, c.mark);
  }
  // 갈대 틀 살 (세로 줄)
  p.set(5, 3, '#c8b070');
  p.set(10, 8, '#c8b070');
  // 그림자
  p.rect(4, 15, 8, 1, '#00000033');
};
for (let s = 0; s < 4; s++) decorAt(68 + s, seasonLanternArt(s));
itemIconAt(204, seasonLanternArt(0));

// 72 잎등 줄 (shared leafLantern.ts LEAF_GARLAND, 잎등 네 번): 두 막대 사이 늘어진 줄에 네 계절 잎등 넷. 아이콘 items.png 205
const leafGarlandArt = (p) => {
  // 막대 둘
  p.rect(1, 3, 1, 12, WOOD);
  p.rect(14, 3, 1, 12, WOOD);
  p.set(1, 3, WOOD_D);
  p.set(14, 3, WOOD_D);
  // 늘어진 줄
  const sag = [4, 4, 5, 5, 6, 6, 6, 6, 6, 6, 5, 5, 4];
  sag.forEach((y, i) => p.set(2 + i, y, '#5a4030'));
  // 잎등 넷 (잎 모양, 안쪽 불)
  const lamps = [
    [4, '#f6b8cc'],
    [7, '#8fd0ea'],
    [10, '#f0a050'],
    [12, '#fff4d8'],
  ];
  for (const [x, c] of lamps) {
    const top = sag[x - 2] + 1;
    p.set(x, top, '#5a4030');
    p.set(x, top + 1, c);
    p.rect(x - 1, top + 2, 3, 2, c);
    p.set(x, top + 4, c);
    p.set(x, top + 2, '#fff6c0');
  }
  // 받침 그림자
  p.rect(0, 15, 3, 1, '#00000033');
  p.rect(13, 15, 3, 1, '#00000033');
};
decorAt(72, leafGarlandArt);
itemIconAt(205, leafGarlandArt);

// 73 소풍 바구니 (shared picnic.ts PICNIC_BASKET, 서로 다른 계절 소풍 넷 — 보리의 편지): 뚜껑 달린 등나무 바구니에
// 체크 천이 삐죽, 빵 하나. 아이콘 items.png 206
const picnicBasketArt = (p) => {
  const W = { dark: '#6a4426', base: '#b07c44', light: '#d6a86a' };
  // 손잡이
  p.rect(5, 2, 6, 1, W.dark);
  p.set(4, 3, W.dark);
  p.set(11, 3, W.dark);
  p.set(4, 4, W.dark);
  p.set(11, 4, W.dark);
  // 체크 천 (뚜껑 아래로 늘어짐)
  for (let x = 3; x <= 12; x++) p.set(x, 6, (x >> 1) % 2 ? '#d9584a' : '#f4ead2');
  p.set(2, 7, '#d9584a');
  p.set(13, 7, '#f4ead2');
  // 뚜껑
  p.rect(2, 5, 12, 1, W.light);
  // 몸통 (엮은 줄무늬)
  p.rect(2, 7, 12, 7, W.base);
  for (let y = 8; y < 14; y += 2) p.rect(2, y, 12, 1, W.dark);
  for (let x = 4; x < 14; x += 3) for (let y = 7; y < 14; y += 2) p.set(x, y, W.light);
  p.rect(2, 7, 1, 7, W.dark);
  p.rect(13, 7, 1, 7, W.dark);
  // 빵 (뚜껑 위로 삐죽)
  p.rect(9, 3, 3, 2, '#e8b464');
  p.set(10, 3, '#f6d39a');
  // 그림자
  p.rect(2, 14, 12, 1, '#00000044');
};
decorAt(73, picnicBasketArt);
itemIconAt(206, picnicBasketArt);

// 74 낚시 대회 트로피 (shared derby.ts DERBY_TROPHY, 낚시 대회 1등 — 물결의 편지): 나무 받침 위 금빛 잔,
// 잔 위에서 꼬리를 튕기는 작은 금 물고기. 아이콘 items.png 207
const derbyTrophyArt = (p) => {
  const G = { dark: '#9a6a1c', base: '#e0aa3a', light: '#ffe08a', shine: '#fff6d0' };
  // 받침 (나무 두 단)
  p.rect(3, 13, 10, 2, WOOD);
  p.rect(3, 13, 10, 1, '#b8834e');
  p.rect(5, 12, 6, 1, WOOD_D);
  // 기둥
  p.rect(7, 10, 2, 2, G.base);
  p.set(7, 10, G.light);
  // 잔 (아래로 좁아짐)
  p.rect(4, 6, 8, 2, G.base);
  p.rect(5, 8, 6, 1, G.base);
  p.rect(6, 9, 4, 1, G.dark);
  p.rect(4, 6, 8, 1, G.light);
  p.set(5, 7, G.shine);
  p.set(11, 7, G.dark);
  p.set(10, 8, G.dark);
  // 손잡이 둘
  p.set(3, 6, G.dark);
  p.set(2, 7, G.dark);
  p.set(3, 8, G.dark);
  p.set(12, 6, G.dark);
  p.set(13, 7, G.dark);
  p.set(12, 8, G.dark);
  // 잔 위 물고기 (꼬리를 위로)
  p.rect(6, 4, 4, 2, G.base);
  p.set(6, 4, G.light);
  p.set(7, 4, G.light);
  p.set(9, 4, '#5a4030');
  p.set(10, 5, G.base);
  p.set(5, 3, G.dark);
  p.set(4, 2, G.base);
  p.set(5, 2, G.light);
  p.set(4, 3, G.dark);
  // 반짝
  p.set(12, 2, G.shine);
  p.set(13, 3, G.light);
  p.set(11, 3, G.light);
  // 그림자
  p.rect(3, 15, 10, 1, '#00000044');
};
decorAt(74, derbyTrophyArt);
itemIconAt(207, derbyTrophyArt);

// 75 반려동물 집 (shared pet.ts PET_HOUSE_ITEM, 반려동물과 하트 10): 붉은 지붕 나무 집, 둥근 문 안의 푹신한 자리,
// 지붕 아래 발자국 하나. 아이콘 items.png 214
const petHouseArt = (p) => {
  const R = { dark: '#8a3a34', base: '#c0584a', light: '#e08468' };
  // 벽
  p.rect(2, 7, 12, 8, WOOD);
  p.rect(2, 7, 1, 8, '#b8834e');
  p.rect(13, 7, 1, 8, WOOD_D);
  p.rect(2, 10, 12, 1, WOOD_D);
  p.rect(2, 13, 12, 1, WOOD_D);
  // 지붕 (아래로 넓어짐)
  for (let i = 0; i < 6; i++) {
    p.rect(7 - i, 1 + i, 2 + i * 2, 1, R.base);
    p.set(7 - i, 1 + i, R.light);
    p.set(8 + i, 1 + i, R.dark);
  }
  p.rect(1, 7, 14, 1, R.dark);
  // 발자국
  p.set(7, 4, '#ffe8c8');
  p.set(8, 4, '#ffe8c8');
  p.set(6, 3, '#ffe8c8');
  p.set(9, 3, '#ffe8c8');
  // 둥근 문과 방석
  p.rect(6, 8, 4, 1, '#3a2620');
  p.rect(5, 9, 6, 6, '#3a2620');
  p.rect(5, 13, 6, 2, '#f0d8a8');
  p.rect(5, 14, 6, 1, '#d0a878');
  // 그림자
  p.rect(2, 15, 12, 1, '#00000044');
};
decorAt(75, petHouseArt);
itemIconAt(214, petHouseArt);

// 176 칠 붓 (목공방, 가구 칠하기 — shared furniturePaint.ts): 비스듬한 나무 자루 + 놋쇠 띠 + 하늘빛 칠이 묻은 털
itemIconAt(176, (p) => {
  // 자루 (오른쪽 아래 → 가운데)
  for (let i = 0; i < 6; i++) {
    p.set(13 - i, 14 - i, WOOD_D);
    p.set(12 - i, 14 - i, WOOD);
    p.set(13 - i, 13 - i, '#b8834e');
  }
  // 놋쇠 띠
  p.rect(6, 6, 3, 3, '#c9a44a');
  p.set(6, 6, '#e8cf7a');
  p.set(8, 8, '#8f7230');
  // 털 (왼쪽 위로 넓게)
  p.rect(3, 3, 4, 4, '#e8dcc4');
  p.rect(2, 2, 3, 3, '#e8dcc4');
  p.set(5, 3, '#cfc0a2');
  p.set(3, 5, '#cfc0a2');
  // 털끝에 묻은 칠
  p.rect(1, 1, 3, 2, '#7fb6e0');
  p.rect(1, 3, 2, 1, '#7fb6e0');
  p.set(1, 1, '#a9d2f0');
  p.set(2, 4, '#5a93c4');
  // 떨어지는 칠 한 방울
  p.set(1, 6, '#7fb6e0');
});

// 178 꽃다발 (섬 꽃 화단에서 꺾음 — shared flowerBreed.ts): 누런 종이 고깔에 싼 줄기 + 분홍 리본, 위로 꽃송이
// flowers: [x, y, 색, 밝은 점] — 178은 여러 색(예전 꽃다발), 179~185는 화단 한 색 (BOUQUET_IDS 순서)
const BOUQUET_SPOTS = [
  [4, 3],
  [7, 2],
  [10, 3],
  [5, 5],
  [9, 5],
  [7, 5],
];
const drawBouquet = (p, flowers) => {
  // 줄기 (고깔 아래로 조금)
  p.set(7, 14, '#4f8a3c');
  p.set(8, 14, '#3e6f30');
  // 종이 고깔 (아래로 좁아짐)
  for (let y = 7; y <= 13; y++) {
    const half = Math.max(1, Math.round((13 - y) * 0.6) + 1);
    p.rect(8 - half, y, half * 2, 1, '#d9bf8c');
    p.set(8 - half, y, '#b89a62');
    p.set(7 + half, y, '#ecd9ae');
  }
  // 리본
  p.rect(6, 10, 4, 1, '#e06a8c');
  p.set(5, 11, '#e06a8c');
  p.set(10, 11, '#c24f73');
  // 잎
  p.set(3, 7, '#5aa04a');
  p.set(12, 7, '#5aa04a');
  p.set(4, 6, '#4f8a3c');
  p.set(11, 6, '#4f8a3c');
  for (const [x, y, c, hi] of flowers) {
    p.rect(x, y, 2, 2, c);
    p.set(x, y, hi);
  }
  p.set(8, 3, '#c9a030');
};
// 예전 꽃다발: 여러 색 (빨강·노랑·하양·분홍·하늘)
itemIconAt(178, (p) =>
  drawBouquet(p, [
    [4, 3, '#d9534a', '#f08070'],
    [7, 2, '#f2c84a', '#fbe38a'],
    [10, 3, '#f0eee6', '#ffffff'],
    [5, 5, '#f09ab8', '#fbc4d6'],
    [9, 5, '#8cc8f0', '#c4e4fa'],
    [7, 5, '#d9534a', '#f08070'],
  ]),
);
// 색 꽃다발: 한 색 꽃송이, 뒤쪽(아래 줄) 송이는 한 단계 어둡게
for (const [i, [c, hi, dark]] of [
  ['#d9534a', '#f08070', '#b23a34'],
  ['#f2c84a', '#fbe38a', '#d0a42c'],
  ['#e8e6de', '#ffffff', '#c4c2ba'],
  ['#f09ab8', '#fbc4d6', '#d07898'],
  ['#ec8a3a', '#f8b070', '#c86c24'],
  ['#9a6ad0', '#c4a0ea', '#7a4cb0'],
  ['#8cc8f0', '#c4e4fa', '#5ea4d4'],
].entries())
  itemIconAt(179 + i, (p) =>
    drawBouquet(
      p,
      BOUQUET_SPOTS.map(([x, y], k) => [x, y, k >= 3 ? dark : c, k >= 3 ? c : hi]),
    ),
  );

// 새해 떡국 (items.png 150, shared newYear.ts): 남색 사기 그릇에 뽀얀 국물, 흰 떡·노란 지단·파·김
itemIconAt(150, (p) => {
  p.rect(2, 8, 12, 5, '#3e5a8c');
  p.rect(3, 13, 10, 1, '#2c4066');
  p.rect(3, 9, 1, 3, '#6a86b8');
  p.rect(2, 8, 12, 1, '#5a78ac');
  p.rect(3, 6, 10, 2, '#efe6d2');
  for (const [x, y] of [
    [4, 6],
    [8, 7],
    [11, 6],
  ]) {
    p.rect(x, y, 2, 1, '#ffffff');
    p.set(x + 1, y + 1 > 7 ? y : y + 1, '#d9d0bc');
  }
  p.rect(6, 6, 2, 1, '#f2c84a');
  p.set(10, 7, '#f2c84a');
  p.set(4, 7, '#5aa04a');
  p.set(10, 6, '#5aa04a');
  p.set(7, 7, '#2e3a2a');
  p.set(12, 7, '#2e3a2a');
});

// 섬 설비 (shared islandWorks.ts): 말린 것 231~237, 꿀 238·239, 건조대 240, 벌통 241
const bundleArt = (c, l, d) => (p) => {
  for (let i = 0; i < 5; i++) {
    p.rect(3 + i * 2, 5, 1, 8 - (i % 2), i % 2 ? c : d);
    p.set(3 + i * 2, 6, l);
  }
  p.rect(3, 4, 10, 2, '#d8b070');
  p.rect(7, 2, 2, 2, '#a87c44');
};
const stripArt = (c, l, d) => (p) => {
  for (let i = 0; i < 4; i++) {
    p.rect(3 + i, 4 + i * 2, 9, 2, c);
    p.rect(3 + i, 4 + i * 2, 9, 1, l);
    p.rect(11 + i, 5 + i * 2, 1, 1, d);
  }
};
const honeyArt = (c, l, d, flower) => (p) => {
  p.rect(4, 5, 8, 9, c);
  p.rect(5, 6, 2, 6, l);
  p.rect(4, 13, 8, 1, d);
  p.rect(11, 6, 1, 7, d);
  p.rect(4, 3, 8, 2, '#f4ead8');
  p.rect(5, 2, 6, 1, '#d8b070');
  if (flower) {
    p.rect(7, 8, 3, 3, '#f4a8c0');
    p.set(8, 9, '#ffe38a');
  }
};
itemIconAt(231, bundleArt('#5a7a4a', '#8aa870', '#3f5a36'));
itemIconAt(232, (p) => {
  p.rect(3, 7, 8, 6, '#fbf6ea');
  p.rect(11, 8, 2, 3, '#e0d6c4');
  p.rect(4, 7, 6, 1, '#d8a850');
  p.rect(5, 6, 2, 1, '#f4a8c0');
  p.set(8, 6, '#ffe38a');
  p.rect(4, 13, 6, 1, '#cfc4b0');
  p.set(6, 3, '#ffffff');
  p.set(7, 4, '#ffffff');
});
itemIconAt(233, (p) => {
  p.rect(2, 4, 11, 9, '#22382e');
  p.rect(2, 4, 11, 1, '#4a6a58');
  p.rect(4, 7, 3, 1, '#36544a');
  p.rect(8, 10, 3, 1, '#36544a');
  p.rect(13, 5, 1, 8, '#16261e');
});
itemIconAt(234, (p) => {
  for (const [x, y] of [
    [3, 4],
    [8, 3],
    [5, 9],
    [10, 8],
  ]) {
    p.rect(x, y, 4, 2, '#8a6242');
    p.rect(x, y, 4, 1, '#b88a5e');
    p.rect(x + 1, y + 2, 2, 2, '#e4d0ac');
  }
});
itemIconAt(235, stripArt('#e0963e', '#f6c06a', '#a8622a'));
itemIconAt(236, stripArt('#e8d8ac', '#fbf2d4', '#b8a070'));
itemIconAt(237, (p) => {
  p.rect(5, 2, 6, 5, '#b0584a');
  p.rect(6, 2, 3, 2, '#d88470');
  for (let i = 0; i < 4; i++)
    p.rect(4 + i * 2, 7, 1, 6 - (i % 2) * 2, i % 2 ? '#d88470' : '#b0584a');
  p.rect(11, 7, 1, 3, '#7e3a34');
});
itemIconAt(238, honeyArt('#e8a02e', '#ffd46a', '#b06a1c', false));
itemIconAt(239, honeyArt('#f0b848', '#ffe38a', '#b8742a', true));
const dryingRackArt = (p) => {
  p.rect(2, 3, 2, 12, WOOD);
  p.rect(12, 3, 2, 12, WOOD);
  p.rect(3, 3, 1, 12, WOOD_D);
  p.rect(13, 3, 1, 12, WOOD_D);
  p.rect(1, 3, 14, 1, WOOD_D);
  p.rect(1, 8, 14, 1, WOOD_D);
  for (const [x, y] of [
    [5, 4],
    [7, 4],
    [9, 4],
    [6, 9],
    [8, 9],
    [10, 9],
  ])
    p.rect(x, y, 1, 3, '#8aa870');
};
const beehiveArt = (p) => {
  p.rect(3, 5, 10, 8, '#e8c07a');
  p.rect(3, 5, 10, 1, '#f8dca0');
  p.rect(3, 9, 10, 1, '#b88a48');
  p.rect(12, 5, 1, 8, '#b88a48');
  p.rect(2, 3, 12, 2, WOOD);
  p.rect(2, 3, 12, 1, '#c8925a');
  p.rect(6, 11, 4, 1, '#3a2c20');
  p.rect(4, 13, 2, 2, WOOD_D);
  p.rect(10, 13, 2, 2, WOOD_D);
  p.set(14, 8, '#ffd24a');
  p.set(1, 10, '#ffd24a');
};
decorAt(76, dryingRackArt);
itemIconAt(240, dryingRackArt);
decorAt(77, beehiveArt);
itemIconAt(241, beehiveArt);
writeFileSync(join(OUT, 'decor.png'), decor.toPng());
// 집 안 가구 (여러 칸): 48 × 48 칸에 아래 가운데 맞춰 그림. 순서 = shared FURNITURE
const FURN_ORDER = FURNITURE;
// 그 뒤에 옆모습 (돌릴 수 있는 가구, FURNITURE 순서 그대로). decorView.ts의 furnitureFrame과 같음
const SIDE_ORDER = FURNITURE.filter(canTurn);
const furniture = new Pixels(48 * (FURN_ORDER.length + SIDE_ORDER.length), 48);
FURN_ORDER.forEach((kind, i) => {
  const def = BIG_FURNITURE[kind];
  const p = new Pixels(def.w, def.h);
  def.draw(p);
  furniture.blit(p, i * 48 + (48 - def.w) / 2, 48 - def.h);
});
SIDE_ORDER.forEach((kind, i) => {
  const def = SIDE_FURNITURE[kind];
  const p = new Pixels(def.w, def.h);
  if (def.rotate) {
    // 위에서 본 그림(러그): 원래 그림을 시계 방향으로 90° 돌림
    const src = BIG_FURNITURE[kind];
    const big = new Pixels(src.w, src.h);
    src.draw(big);
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const j = (y * src.w + x) * 4;
        p.data.set(big.data.subarray(j, j + 4), (x * def.w + (src.h - 1 - y)) * 4);
      }
  } else def.draw(p);
  furniture.blit(p, (FURN_ORDER.length + i) * 48 + (48 - def.w) / 2, 48 - def.h);
});
writeFileSync(join(OUT, 'furniture.png'), furniture.toPng());
// 늘어난 가구(9번째부터)의 가방 아이콘 = 큰 그림을 16 × 16 안에 맞춰 줄임. 칸은 shared items.ts의 아이콘 칸 (96번부터, 큰 어항 148)
// 앞의 가구 칸을 빌려 쓰는 새 가구는 건너뜀 (빌려준 그림 위에 겹쳐 그리지 않게)
const furnIconAt = new Set();
FURN_ORDER.slice(8).forEach((kind) => {
  const at = itemById(kind)?.icon.frame;
  if (at === undefined) throw new Error(`가구 아이콘 칸 없음: ${kind}`);
  if (furnIconAt.has(at)) return;
  furnIconAt.add(at);
  const def = BIG_FURNITURE[kind];
  const big = new Pixels(def.w, def.h);
  def.draw(big);
  const k = Math.max(def.w, def.h) / 16;
  const w = Math.round(def.w / k);
  const h = Math.round(def.h / k);
  const icon = new Pixels(16, 16);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = (Math.floor(y * k) * def.w + Math.floor(x * k)) * 4;
      if (big.data[j + 3] === 0) continue;
      icon.data.set(
        big.data.subarray(j, j + 4),
        ((y + 16 - h) * 16 + x + Math.floor((16 - w) / 2)) * 4,
      );
    }
  items.blit(icon, (at % 8) * S, Math.floor(at / 8) * S);
});
// 절임 항아리 (shared smelting.ts JAR_RECIPES, items.png 208~213): 옹기 두 개(배추김치·깍두기), 유리병 넷(딸기청·복숭아청·토마토 절임·사과청)
const onggiArt = (fill, bits) => (p) => {
  p.rect(4, 4, 8, 1, '#5a3a22');
  p.rect(3, 5, 10, 8, '#7a4a2a');
  p.rect(4, 13, 8, 1, '#5a3a22');
  p.rect(4, 5, 8, 1, fill);
  p.rect(3, 7, 10, 1, '#9a6a40');
  p.set(4, 8, '#a87a4a');
  for (const [x, y, c] of bits) p.set(x, y, c);
};
const glassJarArt = (fill, lid, bits) => (p) => {
  p.rect(5, 2, 6, 2, lid);
  p.rect(4, 4, 8, 10, '#dfe8ec');
  p.rect(5, 6, 6, 7, fill);
  p.set(5, 5, '#ffffff');
  for (const [x, y, c] of bits) p.set(x, y, c);
};
itemIconAt(
  208,
  onggiArt('#d23a2a', [
    [6, 4, '#3a8a3a'],
    [9, 4, '#e8604a'],
  ]),
);
itemIconAt(
  209,
  onggiArt('#e86040', [
    [6, 4, '#f4eee0'],
    [9, 4, '#f4eee0'],
    [7, 4, '#c83a2a'],
  ]),
);
itemIconAt(
  210,
  glassJarArt('#d8304a', '#e8c890', [
    [7, 8, '#ff7a8a'],
    [9, 10, '#a01a2a'],
  ]),
);
itemIconAt(
  211,
  glassJarArt('#f4a07a', '#e8c890', [
    [7, 8, '#ffd0b0'],
    [9, 10, '#d0704a'],
  ]),
);
itemIconAt(
  212,
  glassJarArt('#c84030', '#8aa060', [
    [6, 8, '#e86a50'],
    [9, 9, '#4a7a3a'],
    [8, 11, '#e86a50'],
  ]),
);
itemIconAt(
  213,
  glassJarArt('#e8b040', '#e8c890', [
    [7, 8, '#ffe08a'],
    [9, 10, '#b07020'],
  ]),
);
// 통발에 걸리는 것 (shared traps.ts, items.png 215~220)과 그 요리 (221~223)
const shrimpArt = (base, light, dark) => (p) => {
  for (const [x, y, w] of [
    [5, 4, 5],
    [4, 5, 8],
    [3, 6, 5],
    [9, 6, 4],
    [3, 7, 4],
    [10, 7, 3],
    [10, 8, 3],
    [9, 9, 4],
    [7, 10, 5],
    [5, 11, 5],
  ])
    p.rect(x, y, w, 1, base);
  p.rect(5, 5, 5, 1, light);
  p.set(4, 6, '#2a2430');
  for (const [x, y] of [
    [8, 6],
    [10, 8],
    [8, 10],
  ])
    p.set(x, y, dark);
  p.rect(3, 12, 3, 1, dark);
  p.rect(1, 4, 3, 1, dark);
  p.rect(1, 9, 2, 1, dark);
};
const crabArt = (base, light, dark) => (p) => {
  p.rect(4, 6, 8, 1, light);
  p.rect(3, 7, 10, 4, base);
  p.rect(4, 11, 8, 1, dark);
  p.set(6, 5, '#2a2430');
  p.set(9, 5, '#2a2430');
  for (const x of [1, 12]) {
    p.rect(x, 3, 3, 2, base);
    p.set(x + 1, 3, light);
  }
  p.rect(2, 5, 1, 2, dark);
  p.rect(13, 5, 1, 2, dark);
  for (const y of [9, 11, 13]) {
    p.rect(1, y, 2, 1, dark);
    p.rect(13, y, 2, 1, dark);
  }
};
const bowlArt = (fill, bits) => (p) => {
  p.rect(3, 5, 10, 2, fill);
  p.rect(2, 7, 12, 3, '#e8dcc8');
  p.rect(3, 10, 10, 2, '#cdbda4');
  p.rect(5, 12, 6, 1, '#a8967c');
  for (const [x, y, c] of bits) p.set(x, y, c);
};
itemIconAt(215, shrimpArt('#e89a78', '#f8c8a8', '#b85e4a'));
itemIconAt(216, crabArt('#4a78a0', '#8ab4d0', '#d06a48'));
itemIconAt(217, (p) => {
  p.rect(5, 2, 6, 1, '#e08a80');
  p.rect(4, 3, 8, 6, '#c8605e');
  p.rect(5, 3, 3, 2, '#eaa89a');
  p.set(6, 7, '#2a2430');
  p.set(9, 7, '#2a2430');
  for (const x of [2, 5, 8, 11]) {
    p.rect(x, 9, 2, 4, '#c8605e');
    p.set(x, 13, '#8e3f44');
  }
});
itemIconAt(218, (p) => {
  p.rect(6, 2, 4, 2, '#8a7a50');
  p.rect(5, 4, 6, 3, '#6e6040');
  p.rect(4, 7, 8, 5, '#8a7a50');
  p.rect(5, 7, 3, 2, '#b0a070');
  p.rect(8, 9, 4, 4, '#4a4030');
  p.rect(5, 13, 7, 1, '#4a4030');
});
itemIconAt(219, shrimpArt('#9ab8a0', '#cfe4cc', '#5f8270'));
itemIconAt(220, crabArt('#7a6a48', '#a89868', '#4e4230'));
itemIconAt(
  221,
  bowlArt('#d85a38', [
    [5, 5, '#f0a070'],
    [6, 4, '#e8704a'],
    [7, 4, '#e8704a'],
    [10, 5, '#5a8a4a'],
  ]),
);
itemIconAt(
  222,
  bowlArt('#b89858', [
    [5, 5, '#5a4a34'],
    [8, 6, '#5a4a34'],
    [10, 5, '#6a9a4a'],
  ]),
);
itemIconAt(223, (p) => {
  p.rect(7, 1, 1, 14, '#c8a070');
  for (const y of [3, 7, 11]) {
    p.rect(4, y, 7, 2, '#e8784a');
    p.rect(4, y, 5, 1, '#f8b088');
    p.set(11, y + 1, '#b04a30');
  }
});
// 동굴 아래층 (shared caveFloors.ts, items.png 224~230)
const oreArt = (spot, spotL) => (p) => {
  p.circle(8, 9, 5.5, '#6a7080');
  p.rect(4, 12, 9, 2, '#4a4e5c');
  for (const [x, y] of [
    [5, 7],
    [9, 8],
    [7, 11],
  ]) {
    p.rect(x, y, 2, 2, spot);
    p.set(x, y, spotL);
  }
};
itemIconAt(224, (p) => {
  for (let i = 0; i < 4; i++) {
    p.rect(3, 4 + i * 2, 10, 1, '#d8b070');
    p.rect(3, 5 + i * 2, 10, 1, '#a87c44');
  }
  p.rect(7, 3, 2, 10, '#7a5630');
  p.rect(11, 11, 1, 4, '#d8b070');
});
itemIconAt(225, oreArt('#e4ecf4', '#ffffff'));
itemIconAt(226, (p) => barArt(p, '#d4dce8', '#ffffff', '#8a94a8'));
itemIconAt(227, oreArt('#6ad0e0', '#d8ffff'));
itemIconAt(228, (p) => barArt(p, '#7ad0e4', '#dcffff', '#3f7ea0'));
writeFileSync(join(OUT, 'items.png'), items.toPng());
console.log(
  `tiles.png, player.png, props2.png, scatter.png, nodes2.png, crops.png (${crops.w}×${crops.h}), produce.png, edges.png, fx.png, glow.png, giants.png, critters.png, ui.png, emotes.png, props.png, items.png, nodes.png, decor.png, furniture.png → ${OUT}`,
);
