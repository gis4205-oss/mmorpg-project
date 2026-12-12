// 그림·UI 공통 팔레트 — docs/ART_STYLE.md 2장
// 새 그림은 먼저 여기 색을 씀. 없는 색이 꼭 필요하면 여기에 이름을 붙여 추가 (gen-art.mjs에 바로 쓰지 않음)

/** 월드 그림 (타일·건물·나무·밭). 같은 재질은 기본 → Dark(그늘) → Light(빛) 3단계 */
export const C = {
  grass: '#7fb069',
  grassDark: '#6a9c58',
  grassLight: '#93c47d',
  path: '#d9bd8f',
  pathDark: '#c6a676',
  pathLight: '#e6cfa6',
  stone: '#cfc7b8',
  stoneDark: '#aea594',
  stoneLight: '#e2dccf',
  water: '#5aaad0',
  waterDark: '#4a93bb',
  waterLight: '#8fd0e8',
  sand: '#eedca4',
  sandDark: '#dcc68b',
  // 아직 갈지 않은 밭: 밝고 평평한 흙 (간 칸과 한눈에 구분되게)
  soil: '#a87c53',
  soilDark: '#937046',
  soilPebble: '#c49a6c',
  wood: '#b0825a',
  woodDark: '#86603f',
  woodLight: '#cba076',
  wall: '#efe2c9',
  wallDark: '#d4c2a2',
  roof: '#cf6b5c',
  roofDark: '#a9514a',
  roofShade: '#7e3a35',
  leaf: '#4f8f4d',
  leafDark: '#3b713c',
  leafLight: '#6aae5c',
  trunk: '#7a5236',
  glass: '#a8dcea',
  red: '#d95b4b',
  white: '#fbf6ea',
  yellow: '#ffe38a',
  pink: '#f4b6c8',
  // 집 고치기 벽지·바닥 (shared houseStyle.ts)
  mintWall: '#d3eadb',
  mintWallDark: '#a9d1b5',
  skyWall: '#d4e5f3',
  skyWallDark: '#a9c6e0',
  roseWall: '#f3d8d2',
  roseWallDark: '#dba9a2',
  panel: '#c4976b',
  panelDark: '#9a734f',
  panelLight: '#d9b088',
  floorDark: '#6f4e36',
  floorDarkLine: '#523826',
  checkLight: '#f1ebdd',
  checkDark: '#c9b79c',
  carpet: '#8c6190',
  carpetDark: '#6f4a74',
  carpetLight: '#a985ad',
  // 겨울 눈·얼음 (mapArt.mjs 눈 덮인 지붕·나무·풀밭, 언 연못). 흰색 3단계 + 얼음 3단계
  snow: '#f4f8fc',
  snowShade: '#cfdbe8',
  snowLight: '#ffffff',
  ice: '#bfe0ee',
  iceDark: '#9fcbe0',
  iceLight: '#e4f4fa',
  /** 녹는 물방울·고드름 끝 (반투명) */
  meltDrop: '#d8f0f8cc',
  shadow: '#00000033',
  ink: '#2b2233',
};

/**
 * 땅 칠하기 (client src/world/groundPaint.ts — 바닥을 칸 그림 대신 픽셀마다 칠함, ART_STYLE 6장).
 * 땅은 넓어서 3단계로는 무늬가 밋밋해 5단계: 가운데 셋은 C와 같은 색, 양끝에 한 단계씩 (어두운 → 밝은).
 * groundPaint.ts의 GROUND_RGB와 같아야 함 (test/groundPaint.test.ts가 확인)
 */
export const GROUND = {
  grass: ['#4f8346', C.grassDark, C.grass, C.grassLight, '#acd690'],
  path: ['#b08d5f', C.pathDark, C.path, C.pathLight, '#f1e0bf'],
  stone: ['#8c8373', C.stoneDark, C.stone, C.stoneLight, '#efeae0'],
  sand: ['#c9b07a', C.sandDark, C.sand, '#f6e9c2'],
  /** 깊은 물 → 얕은 물 → 물거품 */
  water: ['#336f9c', '#3f85b3', C.waterDark, C.water, C.waterLight, '#c6ecf5', '#eef9fc'],
  /** 풀밭 꽃: 흰·노랑(꽃술)·분홍·연보라·빨강 */
  flower: [C.white, C.yellow, C.pink, '#b9a6e8', C.red],
};

/**
 * 큰 나무 (scripts/lib/treeArt.mjs → trees.png). 잎은 6단계(가장 어두움 → 빛), 가운데 셋은 C와 같은 색.
 * 집 타일(지붕 기와·벽 나무틀·창 화분)도 여기 색을 씀
 */
export const TREE = {
  leaf: ['#29502f', C.leafDark, C.leaf, C.leafLight, '#8cc46c', '#b6dd8e'],
  autumn: ['#6e3426', '#a24c2e', '#cc7436', '#e69c44', '#f2c25c', '#fae08c'],
  trunk: ['#4a3022', '#5f3f2b', C.trunk, '#9a6e48'],
  blossom: [C.pink, '#fde6ee', '#e08aa6'],
  berry: '#a83a32',
  berryLight: C.red,
  snow: [C.snowShade, C.snow, C.snowLight],
  ink: '#22361f',
  autumnInk: '#4a2219',
  /** 나무 그늘 (바깥 · 안쪽) */
  shadow: ['#00000024', '#00000038'],
  /** 기와 지붕 5단계 (가장 어두움 → 빛) */
  roof: ['#6a2f2c', C.roofShade, C.roofDark, C.roof, '#e48b74'],
  /** 회벽 나무틀·창틀 */
  beam: ['#5a3c28', C.woodDark, C.wood],
  /** 창 커튼 */
  curtain: '#f4d6dc',
};

/**
 * 게임 화면 위 HTML(UI) 색. src/ui/theme.css의 CSS 변수와 같아야 함 (test/theme.test.ts가 확인)
 * 종이 창(paper) + 잉크 테두리(ink)가 기본, 강조는 accent
 */
export const UI = {
  ink: '#2b2233',
  'ink-soft': '#3a3340',
  muted: '#5a5060',
  paper: '#f4e9d8',
  'paper-hi': '#fffaf0',
  'paper-lo': '#d4c2a2',
  night: '#1b2430',
  accent: '#ffe38a',
  'accent-lo': '#e8c45a',
  gold: '#ffd24a',
  good: '#8fd066',
  'good-dk': '#4f8f3e',
  bad: '#b3362b',
  sky: '#4f86b8',
};
