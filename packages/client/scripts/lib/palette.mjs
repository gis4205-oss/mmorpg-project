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
  shadow: '#00000033',
  ink: '#2b2233',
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
