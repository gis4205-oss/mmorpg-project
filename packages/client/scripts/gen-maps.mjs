// town·farm 맵 초안을 Tiled JSON(.json)으로 생성. 실행: pnpm gen:maps
// 출력: packages/shared/maps/<id>.json (클라이언트·서버가 같은 파일 사용) — Tiled에서 바로 열어 수정 가능.
// ⚠ Tiled에서 손으로 고친 뒤에 이 스크립트를 다시 돌리면 덮어써지므로, 손으로 고치기 시작하면 더 이상 실행하지 말 것.
//
// 레이어 규칙 (docs/SPEC.md 3.1): ground / decor / collision / objects
// - collision 레이어는 ground·decor에서 자동 계산 (막히는 타일 = tiles.mjs의 BLOCKING_*)
// - objects: spawn(처음 위치), portal(target_map, target_x, target_y — 타일 좌표)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOCKING_DECOR, BLOCKING_GROUND, T, TILESET } from './lib/tiles.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../shared/maps');
const S = TILESET.size;

class MapBuilder {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.ground = new Array(w * h).fill(T.GRASS);
    this.decor = new Array(w * h).fill(0);
    this.objects = [];
  }

  idx(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) throw new Error(`범위 밖 (${x}, ${y})`);
    return y * this.w + x;
  }

  g(x, y, gid) {
    this.ground[this.idx(x, y)] = gid;
  }

  d(x, y, gid) {
    this.decor[this.idx(x, y)] = gid;
  }

  clearDecor(x, y, w = 1, h = 1) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.d(x + i, y + j, 0);
  }

  fillGround(x, y, w, h, gid) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.g(x + i, y + j, gid);
  }

  /** 나무 1그루 = 위(잎) + 아래(줄기) 2칸. (x, y)는 줄기 위치 */
  tree(x, y) {
    this.d(x, y - 1, T.TREE_TOP);
    this.d(x, y, T.TREE_TRUNK);
  }

  /** 지붕 2줄 + 처마 1줄 + 벽 2줄 건물. doorX는 x 기준 상대 위치 */
  building(x, y, w, doorX, windows = []) {
    for (let i = 0; i < w; i++) {
      this.d(x + i, y, T.ROOF);
      this.d(x + i, y + 1, T.ROOF);
      this.d(x + i, y + 2, T.ROOF_EAVE);
      this.d(x + i, y + 3, windows.includes(i) ? T.WINDOW : T.WALL);
      this.d(x + i, y + 4, i === doorX ? T.DOOR : T.WALL);
    }
  }

  fountain(x, y) {
    this.d(x, y, T.FOUNTAIN_TL);
    this.d(x + 1, y, T.FOUNTAIN_TR);
    this.d(x, y + 1, T.FOUNTAIN_BL);
    this.d(x + 1, y + 1, T.FOUNTAIN_BR);
  }

  /** 가장자리: 위·아래는 나무 두 줄, 왼쪽·오른쪽은 덤불 */
  border() {
    for (let x = 0; x < this.w; x++) {
      this.tree(x, 1);
      this.tree(x, this.h - 1);
    }
    for (let y = 2; y < this.h - 2; y++) {
      this.d(0, y, T.BUSH);
      this.d(this.w - 1, y, T.BUSH);
    }
  }

  pond(x, y, w, h) {
    this.fillGround(x - 1, y - 1, w + 2, h + 2, T.SAND);
    this.fillGround(x, y, w, h, T.WATER);
  }

  sprinkle(gid, count, seed, area = [2, 3, this.w - 4, this.h - 6]) {
    let s = seed;
    const rand = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const [ax, ay, aw, ah] = area;
    for (let n = 0; n < count; n++) {
      const x = ax + Math.floor(rand() * aw);
      const y = ay + Math.floor(rand() * ah);
      if (this.ground[this.idx(x, y)] === T.GRASS) this.g(x, y, gid);
    }
  }

  /** 이름 붙은 지점 (NPC·출하함 등). 게임 코드가 이름으로 찾음 */
  point(name, tx, ty) {
    this.objects.push({
      name,
      type: 'point',
      x: tx * S,
      y: ty * S,
      width: S,
      height: S,
      properties: [],
    });
  }

  spawn(tx, ty) {
    this.objects.push({
      name: 'spawn',
      type: 'spawn',
      x: tx * S,
      y: ty * S,
      width: S,
      height: S,
      properties: [],
    });
  }

  /** (tx, ty)부터 w×h 타일 영역을 밟으면 target_map의 (target_x, target_y) 타일로 이동 */
  portal(name, tx, ty, w, h, targetMap, targetX, targetY) {
    this.objects.push({
      name,
      type: 'portal',
      x: tx * S,
      y: ty * S,
      width: w * S,
      height: h * S,
      properties: [
        { name: 'target_map', type: 'string', value: targetMap },
        { name: 'target_x', type: 'int', value: targetX },
        { name: 'target_y', type: 'int', value: targetY },
      ],
    });
  }

  collision() {
    return this.ground.map((g, i) =>
      BLOCKING_GROUND.has(g) || BLOCKING_DECOR.has(this.decor[i]) ? T.COLLIDE : 0,
    );
  }

  toTiled() {
    const tileLayer = (id, name, data, visible = true) => ({
      id,
      name,
      type: 'tilelayer',
      x: 0,
      y: 0,
      width: this.w,
      height: this.h,
      opacity: name === 'collision' ? 0.5 : 1,
      visible,
      data,
    });
    const objects = this.objects.map((o, i) => ({ id: i + 1, rotation: 0, visible: true, ...o }));
    return {
      type: 'map',
      version: '1.10',
      tiledversion: '1.11.0',
      orientation: 'orthogonal',
      renderorder: 'right-down',
      infinite: false,
      compressionlevel: -1,
      width: this.w,
      height: this.h,
      tilewidth: S,
      tileheight: S,
      nextlayerid: 5,
      nextobjectid: objects.length + 1,
      layers: [
        tileLayer(1, 'ground', this.ground),
        tileLayer(2, 'decor', this.decor),
        tileLayer(3, 'collision', this.collision()),
        {
          id: 4,
          name: 'objects',
          type: 'objectgroup',
          draworder: 'topdown',
          x: 0,
          y: 0,
          opacity: 1,
          visible: true,
          objects,
        },
      ],
      tilesets: [
        {
          firstgid: 1,
          name: TILESET.name,
          image: '../../client/public/assets/tiles.png',
          imagewidth: TILESET.columns * S,
          imageheight: TILESET.rows * S,
          columns: TILESET.columns,
          tilecount: TILESET.columns * TILESET.rows,
          tilewidth: S,
          tileheight: S,
          margin: 0,
          spacing: 0,
        },
      ],
    };
  }
}

// ── 마을 광장 town (60 × 40) ───────────────────────────
function town() {
  const m = new MapBuilder(60, 40);
  m.sprinkle(T.GRASS_FLOWERS, 70, 7);
  m.sprinkle(T.GRASS_TUFT, 60, 11);
  m.border();

  // 광장 (돌바닥)과 네 방향 길
  m.fillGround(22, 13, 16, 14, T.PLAZA);
  m.fillGround(0, 19, 22, 2, T.PATH); // 서쪽 → 농장
  m.fillGround(29, 2, 2, 11, T.PATH); // 북쪽 → 바람숲 (M8)
  m.fillGround(38, 19, 22, 2, T.PATH); // 동쪽 → 등대언덕 (M8)
  m.fillGround(29, 27, 2, 11, T.PATH); // 남쪽 → 조개해변 (M8)
  m.clearDecor(0, 19, 1, 2); // 서쪽 문 열기

  // 아직 없는 지역으로 가는 길은 표지판 + 울타리로 막아 둠 (가장자리 나무는 그대로)
  for (const [x, y] of [
    [29, 2],
    [30, 2],
    [29, 37],
    [30, 37],
  ])
    m.d(x, y, T.FENCE);
  m.d(28, 3, T.SIGN);
  m.d(28, 36, T.SIGN);
  m.d(59, 19, T.FENCE);
  m.d(59, 20, T.FENCE);
  m.d(57, 18, T.SIGN);
  m.d(2, 17, T.SIGN); // "← 내 농장"

  // 잡화점(서북)과 마을회관(동북)
  m.building(14, 6, 7, 3, [1, 5]);
  m.fillGround(17, 11, 1, 8, T.PATH);
  m.building(39, 6, 7, 3, [1, 5]);
  m.fillGround(42, 11, 1, 8, T.PATH);
  m.d(13, 10, T.FLOWER_POT);
  m.d(21, 10, T.FLOWER_POT);
  m.d(38, 10, T.FLOWER_POT);
  m.d(46, 10, T.FLOWER_POT);

  // 광장 소품
  m.fountain(29, 18);
  m.d(25, 13, T.BOARD); // 마을 의뢰 게시판
  m.d(34, 13, T.MAILBOX);
  m.d(24, 24, T.BENCH);
  m.d(25, 24, T.BENCH);
  m.d(34, 24, T.BENCH);
  m.d(35, 24, T.BENCH);
  for (const [x, y] of [
    [22, 13],
    [37, 13],
    [22, 26],
    [37, 26],
  ])
    m.d(x, y, T.LAMP);
  // 광장 둘레 덤불 (길 쪽은 비움)
  for (let x = 22; x <= 37; x++) {
    if (x === 29 || x === 30) continue;
    if (x !== 22 && x !== 37) m.d(x, 12, T.BUSH);
    if (x !== 22 && x !== 37) m.d(x, 27, T.BUSH);
  }

  // 동남쪽 연못, 서남쪽 작은 숲
  m.pond(45, 27, 9, 6);
  m.d(44, 26, T.ROCK);
  m.d(55, 33, T.ROCK);
  for (const [x, y] of [
    [5, 27],
    [8, 29],
    [4, 32],
    [11, 33],
    [7, 35],
    [14, 30],
    [17, 35],
    [51, 13],
    [55, 9],
    [49, 16],
    [8, 9],
    [5, 13],
    [24, 6],
    [35, 5],
  ])
    m.tree(x, y);
  m.d(10, 26, T.ROCK);

  m.spawn(29, 22);
  m.point('npc_shop', 18, 11); // 잡화점 문 옆에 선 주인
  m.point('npc_board', 26, 13); // 게시판 옆에 선 게시판지기 (마을 의뢰)
  m.point('market', 42, 22); // 빈 장터 자리 (의뢰 1 달성 후 노점)
  m.point('npc_merchant', 42, 23); // 떠돌이 상인 (장터 해금 후 주말)
  m.portal('to_farm', 0, 19, 1, 2, 'farm', 37, 15);
  return m;
}

// ── 내 농장 farm (40 × 30) ─────────────────────────────
function farm() {
  const m = new MapBuilder(40, 30);
  m.sprinkle(T.GRASS_FLOWERS, 30, 3, [2, 3, 36, 24]);
  m.sprinkle(T.GRASS_TUFT, 40, 5, [2, 3, 36, 24]);
  m.border();

  // 집 (내부 없음, 문만) + 출하함·보관 상자
  m.building(6, 3, 7, 3, [1, 5]);
  m.d(14, 7, T.BIN);
  m.d(15, 7, T.CHEST);
  m.d(5, 7, T.FLOWER_POT);

  // 길: 집 문 → 아래 → 동쪽 출구
  m.fillGround(9, 8, 1, 6, T.PATH);
  m.fillGround(9, 14, 31, 2, T.PATH);
  m.clearDecor(39, 14, 1, 2); // 동쪽 문 열기

  // 경작지 (울타리 안 흙). 위쪽 가운데 입구
  m.fillGround(14, 18, 14, 8, T.SOIL);
  for (let x = 13; x <= 28; x++) {
    m.d(x, 17, T.FENCE);
    m.d(x, 26, T.FENCE);
  }
  for (let y = 17; y <= 26; y++) {
    m.d(13, y, T.FENCE);
    m.d(28, y, T.FENCE);
  }
  m.clearDecor(20, 17, 2, 1);
  m.fillGround(20, 16, 2, 2, T.PATH);

  m.pond(32, 21, 4, 3);
  m.d(31, 19, T.ROCK);
  for (const [x, y] of [
    [3, 22],
    [6, 25],
    [3, 13],
    [34, 6],
    [30, 9],
    [37, 11],
  ])
    m.tree(x, y);

  m.spawn(9, 9);
  m.point('shipping_bin', 14, 7); // 출하함 (decor의 BIN)
  m.portal('to_town', 39, 14, 1, 2, 'town', 2, 19);
  return m;
}

mkdirSync(OUT, { recursive: true });
for (const [id, build] of Object.entries({ town, farm })) {
  const m = build();
  writeFileSync(join(OUT, `${id}.json`), JSON.stringify(m.toTiled()));
  console.log(`${id}.json (${m.w}×${m.h}) → ${OUT}`);
}
