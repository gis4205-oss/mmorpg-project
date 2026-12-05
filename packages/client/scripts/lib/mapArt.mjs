// 맵 꾸밈 그림 (edges.png, 16×16 × 8열) — docs/ART_STYLE.md 4·6장
// 타일 위에 겹쳐 그리는 반투명 조각: 풀 가장자리, 물가, 그림자, 물 반짝임, 겨울 눈·얼음
// 칸 순서는 client/src/world/mapDressing.ts의 EDGE와 같아야 함
import { Pixels, rng } from './pixels.mjs';
import { C } from './palette.mjs';

const S = 16;

/** 90°씩 시계 방향으로 돌림 (위쪽 그림 → 오른쪽·아래·왼쪽) */
function rotate(src, turns) {
  let p = src;
  for (let t = 0; t < turns; t++) {
    const q = new Pixels(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        if (!p.data[i + 3]) continue;
        // (x, y) → (S-1-y, x)
        q.data.set(p.data.subarray(i, i + 4), (x * S + (S - 1 - y)) * 4);
      }
    p = q;
  }
  return p;
}

/** 길·광장·모래·밭 칸의 위쪽에 풀이 살짝 덮인 모양 (위쪽 칸이 풀일 때) */
function grassFringeTop() {
  const p = new Pixels(S, S);
  const rand = rng(41);
  for (let x = 0; x < S; x++) {
    // 풀 끝이 들쭉날쭉: 1~3칸
    const len = 1 + Math.floor(rand() * 2.6);
    for (let y = 0; y < len; y++) p.set(x, y, y === len - 1 ? C.grassDark : C.grass);
    // 풀 아래 그늘 한 줄 (길이 풀보다 낮아 보이게)
    p.set(x, len, '#00000022');
    if (rand() < 0.25) p.set(x, 0, C.grassLight);
  }
  return p;
}

/** 물 칸의 위쪽 물가 (위쪽 칸이 땅일 때): 젖은 그늘 + 끊긴 물거품 */
function shoreTop() {
  const p = new Pixels(S, S);
  const rand = rng(77);
  p.rect(0, 0, S, 1, '#2f6f96aa');
  p.rect(0, 1, S, 1, '#3f86b066');
  for (let x = 0; x < S; x++) if (rand() < 0.55) p.set(x, 2, '#d8f0f8cc');
  for (let x = 0; x < S; x++) if (rand() < 0.2) p.set(x, 3, '#d8f0f888');
  return p;
}

/** 나무 밑동·덤불·바위 아래 둥근 그림자 */
function blobShadow() {
  const p = new Pixels(S, S);
  for (let y = 11; y <= 15; y++)
    for (let x = 1; x < 15; x++) {
      const dx = (x + 0.5 - 8) / 7;
      const dy = (y + 0.5 - 13.5) / 2.6;
      if (dx * dx + dy * dy <= 1) p.set(x, y, C.shadow);
    }
  return p;
}

/** 건물 벽 바로 아래 칸의 그림자 (위쪽이 진하고 아래로 옅어짐) */
function wallShadow() {
  const p = new Pixels(S, S);
  p.rect(0, 0, S, 2, '#00000040');
  p.rect(0, 2, S, 2, '#00000026');
  p.rect(0, 4, S, 1, '#00000014');
  return p;
}

/** 물 반짝임: 작게 → 크게 */
function sparkle(big) {
  const p = new Pixels(S, S);
  const c = '#f2fbffee';
  p.set(8, 8, '#ffffff');
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    p.set(8 + dx, 8 + dy, c);
  if (big)
    for (const [dx, dy] of [
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ])
      p.set(8 + dx, 8 + dy, '#cfeef8aa');
  return p;
}

// ── 겨울: 눈·얼음 (지붕·처마·나무 위, 풀밭, 물 칸을 덮음) ──
// 눈은 흰색 3단계: 기본·그늘(푸른 기)·빛. 얼음은 연한 하늘색 + 흰 금·반짝임
const SNOW = C.snow;
const SNOW_SHADE = C.snowShade;
const SNOW_LIGHT = C.snowLight;
const ICE = C.ice;
const ICE_DARK = C.iceDark;
const ICE_LIGHT = C.iceLight;

/** 지붕 칸 위쪽을 덮은 눈 (아래 가장자리는 물결 모양, 그 아래는 투명) */
function snowRoof() {
  const p = new Pixels(S, S);
  const rand = rng(301);
  // 지붕이 거의 하얗게 덮이고, 아래쪽만 출렁이며 지붕(빨강)이 조금 보임. 옆 칸과 이어지게 부드럽게
  const holes = new Set(['4,5', '5,5', '11,8', '12,8', '7,10']);
  for (let x = 0; x < S; x++) {
    const depth = 11 + Math.round(1 + Math.sin((x / S) * Math.PI * 2) * 1.2 + rand() * 0.6);
    for (let y = 0; y < depth; y++) {
      if (holes.has(`${x},${y}`)) continue;
      p.set(x, y, y === depth - 1 ? SNOW_SHADE : y < 2 && rand() < 0.4 ? SNOW_LIGHT : SNOW);
    }
  }
  return p;
}

/** 처마 칸: 지붕 끝(10줄 위)을 따라 쌓인 눈 + 아래로 늘어진 고드름·물방울 */
function snowEave() {
  const p = new Pixels(S, S);
  const rand = rng(313);
  for (let x = 0; x < S; x++) {
    const top = 7 + (rand() < 0.4 ? 1 : 0);
    for (let y = top; y <= 10; y++) p.set(x, y, y === 10 ? SNOW_SHADE : SNOW);
    if (top === 7 && rand() < 0.4) p.set(x, 7, SNOW_LIGHT);
  }
  // 고드름: 길이가 조금씩 다름
  for (const [x, len] of [
    [2, 2],
    [6, 3],
    [9, 1],
    [13, 2],
  ]) {
    for (let i = 0; i < len; i++) p.set(x, 11 + i, i === len - 1 ? C.meltDrop : ICE_LIGHT);
  }
  return p;
}

/** 나무 윗부분 칸에 둥글게 얹힌 눈 (tiles TREE_TOP: 중심 (8, 10), 반지름 8) */
function snowTree() {
  const p = new Pixels(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - 8;
      const dy = y + 0.5 - 10;
      if (dx * dx + dy * dy > 7.6 * 7.6) continue;
      // 위쪽 둥근 모자: 가운데가 두껍고 양옆으로 갈수록 얇아짐
      const edge = 6 + Math.round(Math.cos((dx / 8) * Math.PI * 0.5) * 2) - (x % 3 === 0 ? 1 : 0);
      if (y > edge) continue;
      p.set(x, y, y === edge ? SNOW_SHADE : SNOW);
    }
  // 빛 받는 왼쪽 위
  p.set(5, 4, SNOW_LIGHT);
  p.set(6, 3, SNOW_LIGHT);
  p.set(7, 3, SNOW_LIGHT);
  // 잎 사이에 남은 눈 조금
  p.set(4, 10, SNOW);
  p.set(11, 9, SNOW);
  p.set(9, 12, SNOW_SHADE);
  return p;
}

/**
 * 풀밭을 덮은 눈 (대부분 흰색, 군데군데 풀이 보임). seed마다 모양이 다름
 * 테두리를 넘지 않는 무늬라 옆 칸과 겹쳐도 이음매가 도드라지지 않음
 */
function snowGround(seed, holes) {
  const p = new Pixels(S, S);
  const rand = rng(seed);
  p.rect(0, 0, S, S, SNOW);
  // 풀이 보이는 구멍: 작은 덩어리 몇 개 + 가장자리를 점점이
  for (let h = 0; h < holes; h++) {
    const cx = 1 + rand() * 14;
    const cy = 1 + rand() * 14;
    const r = 1 + rand() * 1.6;
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++)
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (!p.inside(x, y)) continue;
        if (d <= r) p.data.fill(0, (y * S + x) * 4, (y * S + x) * 4 + 4);
        // 구멍 둘레: 바둑판 점무늬로 눈이 옅어짐 + 그늘
        else if (d <= r + 1 && p.alpha(x, y)) p.set(x, y, (x + y) % 2 ? SNOW_SHADE : SNOW);
      }
  }
  // 흩어진 반짝임·그늘 점
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(rand() * S);
    const y = Math.floor(rand() * S);
    if (p.alpha(x, y)) p.set(x, y, i % 2 ? SNOW_LIGHT : SNOW_SHADE);
  }
  return p;
}

/** 꽁꽁 언 물 칸 (불투명): 연한 하늘색 + 흰 금 + 반짝임 */
function iceTile() {
  const p = new Pixels(S, S);
  const rand = rng(509);
  p.rect(0, 0, S, S, ICE);
  // 결: 옅은 빗금 몇 줄
  for (let i = 0; i < 5; i++) {
    const y = Math.floor(rand() * S);
    const x = Math.floor(rand() * 10);
    p.rect(x, y, 3 + Math.floor(rand() * 4), 1, i % 2 ? ICE_DARK : ICE_LIGHT);
  }
  // 흰 금: 꺾이는 선 두 개
  const cracks = [
    [
      [2, 3],
      [3, 4],
      [4, 4],
      [5, 5],
      [5, 6],
      [6, 7],
    ],
    [
      [10, 9],
      [11, 10],
      [12, 10],
      [13, 11],
      [11, 11],
      [10, 12],
    ],
  ];
  for (const path of cracks) for (const [x, y] of path) p.set(x, y, SNOW_LIGHT);
  // 반짝임
  p.set(12, 3, SNOW_LIGHT);
  p.set(11, 3, ICE_LIGHT);
  p.set(13, 3, ICE_LIGHT);
  p.set(12, 2, ICE_LIGHT);
  p.set(12, 4, ICE_LIGHT);
  p.set(4, 12, ICE_LIGHT);
  return p;
}

/**
 * edges.png 칸 순서 (16×16 칸, 8열):
 * 0~3 풀 가장자리 (위·오른쪽·아래·왼쪽 칸이 풀), 4~7 물가 (같은 순서),
 * 8 둥근 그림자, 9 벽 그림자, 10·11 물 반짝임 (작게·크게),
 * 겨울: 12 지붕 눈, 13 처마 눈·고드름, 14 나무 위 눈, 15~17 풀밭 눈 3가지, 18 얼음(물 칸 전체)
 */
export function buildEdgeSheet() {
  const frames = [];
  const fringe = grassFringeTop();
  const shore = shoreTop();
  for (let t = 0; t < 4; t++) frames.push(rotate(fringe, t));
  for (let t = 0; t < 4; t++) frames.push(rotate(shore, t));
  frames.push(blobShadow(), wallShadow(), sparkle(false), sparkle(true));
  frames.push(snowRoof(), snowEave(), snowTree());
  frames.push(snowGround(601, 3), snowGround(617, 4), snowGround(631, 2));
  frames.push(iceTile());
  const cols = 8;
  const sheet = new Pixels(S * cols, S * Math.ceil(frames.length / cols));
  frames.forEach((f, i) => sheet.blit(f, (i % cols) * S, Math.floor(i / cols) * S));
  return sheet;
}

// ── 화면 효과 그림 (docs/ART_STYLE.md 7장) ──

/**
 * fx.png (8×8 칸, 8열): 날씨 파티클. 칸 순서는 client/src/world/ambience.ts의 FX와 같아야 함
 * 0 빗방울, 1 눈송이, 2 꽃잎(봄), 3 잎(여름), 4 낙엽(가을),
 * 5 반딧불(여름 밤, 더하기 혼합), 6 작은 눈발(겨울 바람). 7은 비어 있음
 */
export function buildFxSheet() {
  const F = 8;
  const sheet = new Pixels(F * 8, F);
  const at = (i, draw) => {
    const p = new Pixels(F, F);
    draw(p);
    sheet.blit(p, i * F, 0);
  };
  at(0, (p) => {
    // 비스듬한 빗줄기
    for (let i = 0; i < 4; i++)
      p.set(4 - Math.floor(i / 2), 1 + i, i === 0 ? '#e6f6ffdd' : '#a8d8f0bb');
  });
  at(1, (p) => {
    p.rect(3, 3, 2, 2, '#ffffff');
    for (const [x, y] of [
      [3, 2],
      [4, 5],
      [2, 4],
      [5, 3],
    ])
      p.set(x, y, '#e6f2ffcc');
  });
  at(2, (p) => {
    p.rect(2, 3, 3, 2, '#f8b4cc');
    p.set(5, 3, '#f8b4cc');
    p.set(2, 3, '#ffd8e6');
    p.set(4, 4, '#e090ac');
  });
  const leafArt = (base, light, dark) => (p) => {
    p.rect(2, 3, 4, 2, base);
    p.set(3, 2, base);
    p.set(5, 5, base);
    p.set(2, 3, light);
    p.set(5, 4, dark);
    p.set(1, 5, dark);
  };
  at(3, leafArt('#6aae5c', '#93c47d', '#3b713c'));
  at(4, leafArt('#e08a3a', '#f2b06a', '#a85a28'));
  at(5, (p) => {
    // 2×2 연두빛 노랑 점 + 옅은 테두리 (더하기 혼합이라 어두운 화면에서 빛나 보임)
    p.rect(3, 3, 2, 2, '#e8ff7a');
    p.set(3, 3, '#fbffc8');
    for (const [x, y] of [
      [3, 2],
      [4, 2],
      [2, 3],
      [2, 4],
      [5, 3],
      [5, 4],
      [3, 5],
      [4, 5],
    ])
      p.set(x, y, '#b8e04a55');
  });
  at(6, (p) => {
    // 바람에 날리는 작은 눈발: 1~2px
    p.rect(3, 3, 2, 1, '#ffffff');
    p.set(4, 4, '#e6f2ffcc');
  });
  return sheet;
}

/** glow.png (32×32): 밤 불빛. 도트 느낌으로 계단처럼 밝아지는 원 (더하기 혼합으로 그림) */
export function buildGlow() {
  const G = 32;
  const p = new Pixels(G, G);
  const rings = [
    [15.5, '#ffd27a18'],
    [12, '#ffd27a30'],
    [8.5, '#ffe0a050'],
    [5, '#fff0c878'],
  ];
  for (const [r, c] of rings)
    for (let y = 0; y < G; y++)
      for (let x = 0; x < G; x++)
        if ((x + 0.5 - 16) ** 2 + (y + 0.5 - 16) ** 2 <= r * r) p.set(x, y, c);
  return p;
}

/**
 * lighthouse.png (48×96): 등대언덕의 등대. 돌 받침 + 빨강·흰 줄무늬 탑 + 난간 + 등실(유리) + 빨간 지붕.
 * 맵에서는 탑이 선 3칸 폭이 보이지 않는 막힌 칸이고, 그 위에 이 그림을 세움 (client worldUi.ts). 불빛은 따로(glow·빛줄기)
 */
export function buildLighthouse() {
  const W = 48;
  const H = 96;
  const p = new Pixels(W, H);
  const C = {
    stone: '#a4a2aa',
    stoneLight: '#c4c2ca',
    stoneDark: '#7c7a84',
    white: '#ece8e0',
    whiteDark: '#c8c2b6',
    red: '#d8574a',
    redDark: '#a83e34',
    redLight: '#ea7e70',
    iron: '#3a3440',
    ironLight: '#5a5262',
    glass: '#fff1a8',
    glassDark: '#e8c870',
    door: '#6a4a32',
    doorDark: '#4a3222',
  };
  // 받침 (돌, 벽돌 줄눈)
  p.rect(4, 78, 40, 18, C.stone);
  p.rect(4, 78, 40, 2, C.stoneLight);
  p.rect(4, 94, 40, 2, C.stoneDark);
  for (let y = 82; y < 94; y += 4)
    for (let x = 4 + ((y / 4) % 2) * 4; x < 44; x += 8) p.rect(x, y, 1, 3, C.stoneDark);
  for (let y = 81; y < 94; y += 4) p.rect(4, y, 40, 1, C.stoneDark);
  // 문 (위가 둥근)
  p.rect(19, 84, 10, 12, C.door);
  p.rect(20, 83, 8, 1, C.door);
  p.rect(27, 84, 2, 12, C.doorDark);
  p.set(21, 90, '#e8c070');
  // 탑: 아래로 갈수록 넓게, 10px마다 빨강·흰 띠
  for (let y = 30; y < 78; y++) {
    const half = Math.round(14 + ((y - 30) / 48) * 4);
    const band = Math.floor((y - 30) / 10) % 2 === 0 ? 'red' : 'white';
    const base = band === 'red' ? C.red : C.white;
    const dark = band === 'red' ? C.redDark : C.whiteDark;
    const light = band === 'red' ? C.redLight : '#ffffff';
    p.rect(24 - half, y, half * 2, 1, base);
    p.rect(24 - half, y, 3, 1, light);
    p.rect(24 + half - 5, y, 5, 1, dark);
  }
  // 작은 창 둘
  p.rect(22, 44, 4, 6, C.iron);
  p.rect(23, 45, 2, 2, C.ironLight);
  p.rect(22, 64, 4, 6, C.iron);
  p.rect(23, 65, 2, 2, C.ironLight);
  // 난간 (등실 아래 둘레)
  p.rect(6, 26, 36, 4, C.iron);
  p.rect(6, 26, 36, 1, C.ironLight);
  for (let x = 8; x < 42; x += 3) p.rect(x, 22, 1, 4, C.iron);
  p.rect(6, 21, 36, 1, C.iron);
  // 등실: 유리 + 창살
  p.rect(14, 12, 20, 14, C.iron);
  p.rect(16, 13, 16, 12, C.glass);
  p.rect(16, 22, 16, 3, C.glassDark);
  for (const x of [20, 24, 28]) p.rect(x, 13, 1, 12, C.iron);
  p.set(17, 14, '#ffffff');
  p.set(18, 14, '#ffffff');
  // 지붕 (빨간 원뿔) + 꼭대기 공
  for (let y = 4; y < 12; y++) {
    const half = Math.round(3 + (y - 4) * 1.4);
    p.rect(24 - half, y, half * 2, 1, C.red);
    p.rect(24 + half - 3, y, 3, 1, C.redDark);
  }
  p.rect(12, 11, 24, 1, C.redDark);
  p.circle(24, 2.5, 1.6, C.iron);
  p.outline(0, 0, W, H, '#1b2430');
  return p;
}

/**
 * 주민 생일 잔치 (마을 광장, 오늘 생일인 주민이 있을 때만 — client world/partyView.ts).
 * 돗자리(48×32, 캐릭터 아래 땅에 깔림): 빨강·흰 체크 천 + 가운데 2단 케이크·촛불 + 선물 상자 둘 + 컵
 */
export function buildPartyMat() {
  const W = 48;
  const H = 32;
  const p = new Pixels(W, H);
  const C = {
    red: '#e06a5e',
    redDark: '#b84c44',
    cloth: '#fbf1e4',
    clothDark: '#e2d2c0',
    cream: '#fff8ec',
    creamDark: '#e8d6c4',
    pink: '#f29ab6',
    pinkDark: '#d07090',
    berry: '#d8384a',
    candle: '#8ec8f0',
    flame: '#ffd84a',
    gift1: '#7cc4a8',
    gift1Dark: '#56a088',
    gift2: '#b49ae0',
    gift2Dark: '#8e74c0',
    ribbon: '#ffe38a',
    cup: '#f4f4f4',
    juice: '#f5a84a',
  };
  // 체크 천 (4px 칸, 아래 가장자리 그늘)
  for (let y = 4; y < 30; y++)
    for (let x = 2; x < 46; x++) {
      const on = (Math.floor((x - 2) / 4) + Math.floor((y - 4) / 4)) % 2 === 0;
      p.set(x, y, on ? C.red : C.cloth);
    }
  p.rect(2, 28, 44, 2, C.redDark);
  for (let x = 2; x < 46; x += 4) p.rect(x, 28, 2, 2, C.clothDark);
  // 케이크 (2단) + 촛불 셋
  p.rect(16, 15, 16, 9, C.cream);
  p.rect(16, 22, 16, 2, C.creamDark);
  p.rect(16, 15, 16, 2, C.pink);
  for (let x = 17; x < 32; x += 3) p.set(x, 17, C.pinkDark);
  p.rect(19, 9, 10, 6, C.cream);
  p.rect(19, 9, 10, 2, C.pink);
  p.rect(26, 11, 3, 4, C.creamDark);
  for (const x of [20, 24, 28]) p.set(x, 16, C.berry);
  for (const x of [21, 24, 27]) {
    p.rect(x, 5, 1, 4, C.candle);
    p.set(x, 4, C.flame);
  }
  // 선물 상자 (왼쪽 초록, 오른쪽 보라) + 리본
  p.rect(5, 17, 8, 7, C.gift1);
  p.rect(5, 22, 8, 2, C.gift1Dark);
  p.rect(8, 17, 2, 7, C.ribbon);
  p.set(7, 16, C.ribbon);
  p.set(10, 16, C.ribbon);
  p.rect(36, 18, 7, 6, C.gift2);
  p.rect(36, 22, 7, 2, C.gift2Dark);
  p.rect(36, 20, 7, 1, C.ribbon);
  p.rect(39, 18, 1, 6, C.ribbon);
  // 주스 컵 둘
  for (const x of [8, 38]) {
    p.rect(x, 8, 4, 5, C.cup);
    p.rect(x, 8, 4, 2, C.juice);
  }
  p.outline(0, 0, W, H, '#1b2430');
  return p;
}

/** 생일 잔치 깃발 줄 (48×40): 나무 막대 둘 사이로 늘어진 줄에 삼각 깃발 (캐릭터와 앞뒤로 겹침) */
export function buildPartyBunting() {
  const W = 48;
  const H = 40;
  const p = new Pixels(W, H);
  const wood = '#9a6a44';
  const woodDark = '#6e4a2e';
  const flags = ['#e06a5e', '#ffd84a', '#7cc4a8', '#8ec8f0', '#f29ab6', '#b49ae0'];
  // 막대 (위에 둥근 꼭지)
  for (const x of [2, 44]) {
    p.rect(x, 4, 2, 36, wood);
    p.rect(x + 1, 4, 1, 36, woodDark);
    p.rect(x - 1, 2, 4, 2, '#ffd84a');
  }
  // 늘어진 줄 (포물선, 가운데가 6px 처짐) + 줄 아래 삼각 깃발 (5px 폭, 1px 띄움)
  const sag = (x) => 5 + Math.round(6 * (1 - ((x - 23.5) / 20.5) ** 2));
  for (let x = 4; x < 44; x++) p.set(x, sag(x), '#5a4a3a');
  let k = 0;
  for (let x0 = 6; x0 + 5 <= 42; x0 += 6, k++) {
    const col = flags[k % flags.length];
    const top = sag(x0 + 2) + 1;
    for (let r = 0; r < 6; r++) {
      const half = Math.max(0, 2 - Math.floor(r / 2));
      p.rect(x0 + 2 - half, top + r, half * 2 + 1, 1, col);
    }
  }
  p.outline(0, 0, W, H, '#1b2430');
  return p;
}

/**
 * 가을 수확제 (마을 광장 분수 왼쪽, 가을 22~28일만 — client world/harvestView.ts) 48×32:
 * 왼쪽 볏짚 더미와 옥수숫대 묶음, 가운데 큰 수확 바구니(작물이 담김), 오른쪽 호박 셋
 */
export function buildHarvestDeco() {
  const W = 48;
  const H = 32;
  const p = new Pixels(W, H);
  const C = {
    hay: '#e8c86a',
    hayDark: '#c8a04a',
    hayLight: '#f6e09a',
    stalk: '#d8b860',
    leaf: '#8aa850',
    wicker: '#b8844a',
    wickerDark: '#8a5a2e',
    wickerLight: '#d8a868',
    pumpkin: '#ec8a2e',
    pumpkinDark: '#c0641e',
    pumpkinLight: '#f6aa58',
    stem: '#5a7a2e',
    carrot: '#f08a3a',
    potato: '#b8685a',
    corn: '#f0d040',
    violet: '#8a5ab8',
  };
  // 옥수숫대 묶음 (왼쪽 뒤)
  for (const x of [3, 5, 7, 9]) {
    p.rect(x, 2, 1, 18, C.stalk);
    p.set(x - 1, 5 + (x % 3), C.leaf);
    p.set(x + 1, 8 + (x % 2), C.leaf);
  }
  p.rect(2, 12, 9, 2, '#a83e34');
  // 볏짚 더미 (왼쪽 앞)
  p.rect(1, 18, 14, 11, C.hay);
  p.rect(1, 18, 14, 2, C.hayLight);
  p.rect(1, 27, 14, 2, C.hayDark);
  for (const x of [3, 7, 11]) p.rect(x, 20, 1, 7, C.hayDark);
  p.rect(1, 22, 14, 1, '#a07838');
  // 수확 바구니 (가운데): 둥근 몸통 + 손잡이 + 담긴 작물
  p.rect(16, 15, 16, 13, C.wicker);
  p.rect(15, 16, 18, 11, C.wicker);
  for (let y = 16; y < 27; y += 3) p.rect(15, y, 18, 1, C.wickerDark);
  for (let x = 17; x < 32; x += 4) p.rect(x, 15, 1, 13, C.wickerLight);
  p.rect(16, 27, 16, 1, C.wickerDark);
  // 손잡이
  p.rect(17, 4, 1, 11, C.wickerDark);
  p.rect(30, 4, 1, 11, C.wickerDark);
  p.rect(18, 3, 12, 1, C.wickerDark);
  // 담긴 작물 (호박·당근·고구마·옥수수·보랏빛 옥수수)
  p.circle(21, 13, 3, C.pumpkin);
  p.set(21, 10, C.stem);
  p.rect(25, 10, 2, 5, C.carrot);
  p.set(25, 9, C.leaf);
  p.set(26, 9, C.leaf);
  p.circle(29, 13, 2.2, C.potato);
  p.rect(18, 11, 2, 4, C.corn);
  p.rect(27, 9, 1, 5, C.violet);
  p.rect(16, 14, 16, 1, C.wickerLight);
  // 호박 셋 (오른쪽)
  const pumpkin = (cx, cy, r) => {
    p.circle(cx, cy, r, C.pumpkin);
    p.rect(cx - 1, cy - r, 1, r * 2, C.pumpkinDark);
    p.rect(cx + Math.round(r / 2), cy - r + 1, 1, r * 2 - 2, C.pumpkinDark);
    p.set(cx - Math.round(r / 2), cy - Math.round(r / 2), C.pumpkinLight);
    p.rect(cx, cy - r - 2, 1, 2, C.stem);
  };
  pumpkin(39, 23, 5);
  pumpkin(45, 26, 3);
  pumpkin(36, 28, 3);
  p.outline(0, 0, W, H, '#1b2430');
  return p;
}

/**
 * 겨울 별빛 축제 별빛 트리 (starlight_tree.png 48×64 × 4칸, 마을 광장 분수 위 3×4칸).
 * 칸 = 모인 단계 (shared starlightStage): 0 눈 덮인 빈 전나무, 1 솔방울, 2 + 동백꽃, 3 + 꼬마전구 줄·꼭대기 금빛 별.
 * 별 가운데 (24, 5), 밤 반짝임 자리는 client festView TWINKLES와 맞춤
 */
export function buildStarlightTree() {
  const W = 48;
  const H = 64;
  const sheet = new Pixels(W * 4, H);
  const G = {
    fir: '#2f6a46',
    firDark: '#24533a',
    firLight: '#3f8456',
    trunk: C.trunk,
    box: C.wood,
    boxDark: C.woodDark,
    boxLight: C.woodLight,
    cone: '#8a5a2e',
    coneLight: '#b8844a',
    camellia: '#d9445a',
    camelliaLight: '#f27a8a',
    gold: '#f2c14e',
    goldLight: '#fff2a8',
    goldDark: '#c08a2a',
    wire: '#5a4a3a',
  };
  /** 가운데 24, y에서 가지 반폭 (층마다 아래가 넓게 퍼짐) */
  const TIERS = [
    [7, 20, 1, 9],
    [16, 33, 4, 14],
    [27, 46, 7, 19],
    [39, 55, 10, 22],
  ];
  const half = (y) => {
    for (const [t, b, w0, w1] of [...TIERS].reverse())
      if (y >= t && y <= b) return Math.round(w0 + ((w1 - w0) * (y - t)) / (b - t));
    return -1;
  };
  for (let stage = 0; stage < 4; stage++) {
    const p = new Pixels(W, H);
    // 나무 상자 화분 + 눈 더미
    p.rect(16, 56, 16, 7, G.box);
    p.rect(16, 56, 16, 1, G.boxLight);
    p.rect(16, 62, 16, 1, G.boxDark);
    for (const x of [20, 27]) p.rect(x, 57, 1, 5, G.boxDark);
    p.rect(22, 53, 4, 4, G.trunk);
    // 층층이 전나무
    for (let y = 7; y <= 55; y++) {
      const w = half(y);
      if (w < 0) continue;
      p.rect(24 - w, y, w * 2 + 1, 1, G.fir);
      // 오른쪽은 그늘, 왼쪽 가장자리 밝게
      p.rect(24 + Math.ceil(w / 2), y, Math.floor(w / 2) + 1, 1, G.firDark);
      p.set(24 - w + 1, y, G.firLight);
    }
    // 층 끝 들쭉날쭉 + 위에 쌓인 눈
    for (const [t, b, , w1] of TIERS) {
      // 가지 끝 들쭉날쭉 (아래층에 가려지지 않는 바깥쪽만)
      for (let x = 24 - w1; x <= 24 + w1; x += 3)
        if (half(b + 1) < Math.abs(x - 24)) p.set(x, b + 1, G.firDark);
      for (let y = t; y <= t + 2; y++) {
        const w = half(y);
        p.rect(24 - w, y, w * 2 + 1, 1, C.snow);
      }
      const w = half(b - 3);
      p.rect(24 - w, b - 3, 3, 1, C.snow);
      p.rect(24 + w - 4, b - 2, 4, 1, C.snowShade);
    }
    p.rect(24, 5, 1, 2, G.firDark);
    p.rect(14, 54, 20, 2, C.snow);
    p.rect(15, 55, 18, 1, C.snowShade);
    // 1: 솔방울
    if (stage >= 1)
      for (const [x, y] of [
        [21, 22],
        [28, 29],
        [17, 37],
        [30, 43],
        [14, 50],
        [24, 48],
      ]) {
        p.rect(x, y, 2, 3, G.cone);
        p.set(x, y, G.coneLight);
      }
    // 2: 동백꽃 (빨간 꽃잎 + 노란 가운데)
    if (stage >= 2)
      for (const [x, y] of [
        [26, 18],
        [19, 30],
        [27, 38],
        [20, 44],
        [33, 50],
        [10, 46],
      ]) {
        p.rect(x - 1, y, 3, 1, G.camellia);
        p.rect(x, y - 1, 1, 3, G.camellia);
        p.set(x - 1, y - 1, G.camelliaLight);
        p.set(x, y, C.yellow);
      }
    // 3: 꼬마전구 줄 + 금빛 별 (밤에는 festView가 같은 자리를 반짝임)
    if (stage >= 3) {
      for (const [x0, y0, x1, y1] of [
        [16, 21, 31, 26],
        [12, 32, 35, 39],
        [9, 44, 38, 50],
      ])
        for (let i = 0; i <= 20; i++) {
          const x = Math.round(x0 + ((x1 - x0) * i) / 20);
          const y = Math.round(y0 + ((y1 - y0) * i) / 20 + Math.sin((i / 20) * Math.PI) * 2);
          if (half(y) >= Math.abs(x - 24)) p.set(x, y, G.wire);
        }
      for (const [dx, dy, c] of [
        [-4, 14, '#ff8a7a'],
        [5, 19, C.yellow],
        [-8, 27, '#9fdcff'],
        [2, 31, '#ff8a7a'],
        [9, 36, C.yellow],
        [-11, 41, '#9fdcff'],
        [-2, 45, C.yellow],
        [11, 47, '#ff8a7a'],
      ])
        p.set(24 + dx, 5 + dy, c);
      // 별: 다섯 갈래 대신 작게 읽히는 십자 + 대각 (가운데 24, 5)
      p.rect(22, 3, 5, 5, G.gold);
      p.rect(24, 0, 1, 11, G.gold);
      p.rect(19, 5, 11, 1, G.gold);
      p.set(24, 5, G.goldLight);
      p.set(23, 4, G.goldLight);
      p.set(25, 7, G.goldDark);
      p.set(26, 6, G.goldDark);
    } else {
      // 아직 별이 없을 때: 꼭대기 눈 한 점
      p.rect(23, 4, 3, 2, C.snow);
    }
    p.outline(0, 0, W, H, '#1b2430');
    sheet.blit(p, stage * W, 0);
  }
  return sheet;
}

/**
 * 봄 꽃 축제 꽃수레 (blossom_cart.png 48×32 × 4칸, 마을 광장 분수 왼쪽 3×2칸 — 수확 바구니 자리).
 * 칸 = 모인 단계 (shared festStage): 0 흙만 담긴 빈 수레, 1 새싹·꽃 몇 송이, 2 꽃·딸기 가득, 3 넘치는 꽃 + 리본 줄
 */
export function buildBlossomCart() {
  const W = 48;
  const H = 32;
  const sheet = new Pixels(W * 4, H);
  const K = {
    box: C.wood,
    boxDark: C.woodDark,
    boxLight: C.woodLight,
    wheel: '#6a4428',
    hub: '#c8925a',
    soil: '#7a5236',
    sprout: '#6aae5c',
    leaf: '#4f8f4d',
    pink: '#f4a6c0',
    pinkDark: '#d9789a',
    white: '#fbf6ea',
    yellow: '#ffd75a',
    lilac: '#b89ae0',
    berry: '#e0485a',
    ribbon: '#e86a8a',
  };
  // 꽃 한 송이: 가운데 노랑 + 꽃잎 네 장
  const flower = (p, x, y, petal) => {
    p.set(x - 1, y, petal);
    p.set(x + 1, y, petal);
    p.set(x, y - 1, petal);
    p.set(x, y + 1, petal);
    p.set(x, y, K.yellow);
  };
  for (let stage = 0; stage < 4; stage++) {
    const p = new Pixels(W, H);
    // 손잡이 (오른쪽으로 비스듬히)
    for (let i = 0; i < 8; i++) p.set(39 + i, 17 - Math.floor(i / 2), K.boxDark);
    p.rect(45, 12, 2, 2, K.boxDark);
    // 수레 상자
    p.rect(6, 14, 34, 11, K.box);
    p.rect(6, 14, 34, 1, K.boxLight);
    p.rect(6, 24, 34, 1, K.boxDark);
    for (const x of [14, 23, 32]) p.rect(x, 15, 1, 9, K.boxDark);
    p.rect(6, 19, 34, 1, K.boxDark);
    // 흙
    p.rect(7, 12, 32, 2, K.soil);
    // 바퀴 둘
    for (const cx of [13, 33]) {
      p.circle(cx, 26, 4.6, K.wheel);
      p.circle(cx, 26, 2.6, K.box);
      p.rect(cx - 4, 26, 9, 1, K.wheel);
      p.rect(cx, 22, 1, 9, K.wheel);
      p.set(cx, 26, K.hub);
    }
    if (stage === 0)
      for (const x of [10, 18, 27, 35]) {
        p.set(x, 11, K.sprout);
        p.set(x + 1, 10, K.sprout);
      }
    // 1: 잎과 꽃 몇 송이
    if (stage >= 1) {
      for (let x = 8; x < 39; x += 3) p.rect(x, 9 + (x % 2), 2, 3, K.leaf);
      for (const [x, y, c] of [
        [11, 8, K.pink],
        [22, 9, K.white],
        [33, 8, K.pink],
      ])
        flower(p, x, y, c);
    }
    // 2: 꽃 가득 + 딸기
    if (stage >= 2) {
      for (let x = 8; x < 39; x += 2) p.rect(x, 6 + ((x * 7) % 3), 2, 4, K.sprout);
      for (const [x, y, c] of [
        [9, 5, K.lilac],
        [15, 6, K.pink],
        [18, 4, K.white],
        [26, 5, K.lilac],
        [29, 7, K.pink],
        [37, 5, K.white],
      ])
        flower(p, x, y, c);
      for (const [x, y] of [
        [13, 10],
        [25, 10],
        [36, 10],
      ]) {
        p.rect(x, y, 2, 2, K.berry);
        p.set(x, y - 1, K.leaf);
      }
    }
    // 3: 넘치는 꽃 + 수레 앞 리본 줄
    if (stage >= 3) {
      for (const [x, y, c] of [
        [12, 2, K.pink],
        [21, 1, K.pinkDark],
        [24, 3, K.pink],
        [32, 2, K.lilac],
        [5, 11, K.pink],
        [41, 10, K.white],
      ])
        flower(p, x, y, c);
      for (let x = 7; x < 40; x++)
        p.set(x, 16 + Math.round(Math.sin((x - 7) / 3.3) * 1.5), K.ribbon);
      p.rect(22, 15, 3, 3, K.ribbon);
      p.set(23, 16, K.pinkDark);
    }
    p.outline(0, 0, W, H, '#1b2430');
    sheet.blit(p, stage * W, 0);
  }
  return sheet;
}

/**
 * 여름 바닷가 축제 모래성 (sandcastle.png 48×32 × 4칸, 마을 광장 분수 왼쪽 3×2칸 — 수확 바구니 자리).
 * 칸 = 모인 단계 (shared festStage): 0 모래 더미 + 양동이·삽, 1 성벽, 2 + 탑 둘·조개, 3 + 가운데 큰 탑·해초 깃발·소라
 */
export function buildSandcastle() {
  const W = 48;
  const H = 32;
  const sheet = new Pixels(W * 4, H);
  const S = {
    sand: C.sand,
    sandDark: C.sandDark,
    sandLight: '#f8ecc4',
    wet: '#c8ad72',
    bucket: '#4aa0d8',
    bucketDark: '#2e78b0',
    shovel: '#e8584a',
    clam: '#f2d0b8',
    clamDark: '#c89a80',
    conch: '#f0a878',
    conchLight: '#fbe0c8',
    weed: '#3a8a5a',
    weedLight: '#5ab07a',
  };
  /** 탑: 가운데 cx, 위 top, 폭 w (아래는 y 25까지) + 톱니 꼭대기 */
  const tower = (p, cx, top, w) => {
    const x = cx - Math.floor(w / 2);
    p.rect(x, top, w, 25 - top, S.sand);
    p.rect(x, top, 1, 25 - top, S.sandLight);
    p.rect(x + w - 1, top, 1, 25 - top, S.sandDark);
    for (let i = 0; i < w; i += 2) p.rect(x + i, top - 2, 1, 2, S.sand);
    p.rect(cx - 1, top + 3, 2, 3, S.wet);
  };
  const clam = (p, x, y) => {
    p.rect(x, y, 3, 2, S.clam);
    p.set(x + 1, y + 1, S.clamDark);
  };
  for (let stage = 0; stage < 4; stage++) {
    const p = new Pixels(W, H);
    // 모래 바닥 (넓적한 둔덕)
    p.rect(2, 25, 44, 5, S.sand);
    p.rect(4, 24, 40, 1, S.sand);
    p.rect(2, 29, 44, 1, S.sandDark);
    for (const [x, y] of [
      [6, 27],
      [19, 28],
      [33, 27],
      [41, 28],
    ])
      p.set(x, y, S.sandDark);
    if (stage === 0) {
      // 모래 더미
      p.circle(20, 23, 6, S.sand);
      p.rect(15, 18, 6, 1, S.sandLight);
    }
    // 1: 성벽 (가로로 낮은 벽 + 톱니)
    if (stage >= 1) {
      p.rect(6, 19, 26, 6, S.sand);
      p.rect(6, 19, 26, 1, S.sandLight);
      for (let x = 6; x < 32; x += 3) p.rect(x, 17, 2, 2, S.sand);
      p.rect(17, 21, 4, 4, S.wet);
      p.rect(18, 20, 2, 1, S.wet);
    }
    // 2: 양 끝 탑 + 조개
    if (stage >= 2) {
      tower(p, 7, 12, 6);
      tower(p, 30, 12, 6);
      clam(p, 11, 22);
      clam(p, 23, 22);
      clam(p, 5, 26);
    }
    // 3: 가운데 큰 탑 + 해초 깃발 + 소라
    if (stage >= 3) {
      tower(p, 19, 6, 8);
      p.rect(19, 0, 1, 5, S.weed);
      p.rect(20, 0, 4, 1, S.weedLight);
      p.rect(20, 1, 3, 1, S.weed);
      p.rect(20, 2, 2, 1, S.weedLight);
      for (const cx of [7, 30]) {
        p.rect(cx, 7, 1, 4, S.weed);
        p.set(cx + 1, 7, S.weedLight);
      }
      p.circle(26, 27, 2, S.conch);
      p.set(25, 26, S.conchLight);
      p.set(28, 27, S.conch);
      clam(p, 14, 15);
      clam(p, 34, 26);
    }
    // 양동이·삽 (모든 단계, 오른쪽 앞 — 성 위에 그림)
    p.rect(37, 21, 7, 7, S.bucket);
    p.rect(37, 21, 7, 1, S.bucketDark);
    p.rect(36, 20, 9, 1, S.bucketDark);
    p.rect(38, 23, 1, 4, '#8ac8f0');
    for (let i = 0; i < 6; i++) p.set(31 + i, 18 + i, S.shovel);
    p.rect(30, 16, 3, 3, S.shovel);
    p.outline(0, 0, W, H, '#1b2430');
    sheet.blit(p, stage * W, 0);
  }
  return sheet;
}
