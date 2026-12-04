// town·farm 맵 초안을 Tiled JSON(.json)으로 생성. 실행: pnpm gen:maps
// 출력: packages/shared/maps/<id>.json (클라이언트·서버가 같은 파일 사용) — Tiled에서 바로 열어 수정 가능.
// ⚠ Tiled에서 손으로 고친 뒤에 이 스크립트를 다시 돌리면 덮어써지므로, 손으로 고치기 시작하면 더 이상 실행하지 말 것.
//
// 레이어 규칙 (docs/SPEC.md 3.1): ground / decor / collision / objects
// - collision 레이어는 ground·decor에서 자동 계산 (막히는 타일 = tiles.mjs의 BLOCKING_*)
// - objects: spawn(처음 위치), portal(target_map, target_x, target_y — 타일 좌표),
//   point(이름 붙은 지점), gather(채집 지점: kind = packages/shared/data/gathering.json의 종류)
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

  /** 둥글고 들쭉날쭉한 연못 (습지): 가운데 (cx, cy), 반지름 rx·ry. 둘레는 모래 */
  blobPond(cx, cy, rx, ry, seed) {
    let s = seed;
    const rand = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    // 방향마다 조금씩 다른 반지름 (8방향을 부드럽게 이어서)
    const wob = Array.from({ length: 8 }, () => 0.8 + rand() * 0.35);
    const r = (a) => {
      const t = ((a / (Math.PI * 2)) * 8 + 8) % 8;
      const i = Math.floor(t);
      const f = t - i;
      return wob[i] * (1 - f) + wob[(i + 1) % 8] * f;
    };
    for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++)
      for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
        if (x < 1 || y < 2 || x >= this.w - 1 || y >= this.h - 2) continue;
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const d = Math.hypot(dx, dy) / r(Math.atan2(dy, dx));
        if (d < 1) this.g(x, y, T.WATER);
        else if (d < 1.25 && this.ground[this.idx(x, y)] !== T.WATER) this.g(x, y, T.SAND);
      }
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

  /** 채집 지점 (지나갈 수 있음, 그림은 게임이 따로 그림). 이름은 맵 안에서 하나뿐 */
  gather(kind, tx, ty) {
    if (this.blockedAt(tx, ty)) throw new Error(`채집 지점이 막힌 칸 (${tx}, ${ty})`);
    this.gatherCount = (this.gatherCount ?? 0) + 1;
    this.objects.push({
      name: `g${this.gatherCount}`,
      type: 'gather',
      x: tx * S,
      y: ty * S,
      width: S,
      height: S,
      properties: [{ name: 'kind', type: 'string', value: kind }],
    });
  }

  /** 위·아래·왼쪽·오른쪽 중 하나가 이 바닥인지 */
  touches(x, y, gids) {
    return [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      return (
        nx >= 0 &&
        ny >= 0 &&
        nx < this.w &&
        ny < this.h &&
        gids.includes(this.ground[this.idx(nx, ny)])
      );
    });
  }

  blockedAt(x, y) {
    const i = this.idx(x, y);
    return BLOCKING_GROUND.has(this.ground[i]) || BLOCKING_DECOR.has(this.decor[i]);
  }

  /** area 안의 grounds 바닥 중 비어 있는 칸에 채집 지점 count개 (서로 붙지 않게). ok(x, y)로 더 거를 수 있음 */
  scatter(
    kind,
    count,
    seed,
    area,
    grounds = [T.GRASS, T.GRASS_FLOWERS, T.GRASS_TUFT],
    ok = () => true,
  ) {
    let sd = seed;
    const rand = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const [ax, ay, aw, ah] = area;
    const taken = (x, y) =>
      this.objects.some(
        (o) => Math.abs(o.x / S - x) <= 1 && Math.abs(o.y / S - y) <= 1 && o.type !== 'spawn',
      ) ||
      this.objects.some(
        (o) =>
          o.type === 'portal' &&
          x >= o.x / S - 2 &&
          x < (o.x + o.width) / S + 2 &&
          y >= o.y / S - 2 &&
          y < (o.y + o.height) / S + 2,
      );
    let placed = 0;
    for (let tries = 0; placed < count && tries < count * 200; tries++) {
      const x = ax + Math.floor(rand() * aw);
      const y = ay + Math.floor(rand() * ah);
      if (!grounds.includes(this.ground[this.idx(x, y)]) || this.decor[this.idx(x, y)] !== 0)
        continue;
      if (taken(x, y) || !ok(x, y)) continue;
      this.gather(kind, x, y);
      placed++;
    }
    if (placed < count) throw new Error(`${kind} ${placed}/${count}개만 놓임`);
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

  // 북·동·남쪽 길 끝은 숲·언덕·해변으로 (가장자리 나무·덤불을 열어 문을 냄)
  m.clearDecor(29, 0, 2, 2);
  m.fillGround(29, 0, 2, 2, T.PATH);
  m.clearDecor(29, 38, 2, 2);
  m.fillGround(29, 38, 2, 2, T.PATH);
  m.clearDecor(59, 19, 1, 2);
  m.d(28, 3, T.SIGN); // "↑ 바람숲"
  m.d(28, 36, T.SIGN); // "↓ 조개해변"
  m.d(57, 18, T.SIGN); // "→ 등대언덕"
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
  m.point('workbench', 34, 16); // 공용 작업대 (요리·제작)
  m.point('mailbox', 25, 16); // 우편함 (편지 보내기·받기)
  m.portal('to_farm', 0, 19, 1, 2, 'farm', 37, 15);
  m.portal('to_forest', 29, 0, 2, 1, 'forest', 24, 36);
  m.portal('to_beach', 29, 39, 2, 1, 'beach', 29, 3);
  m.portal('to_hill', 59, 19, 1, 2, 'hill', 2, 20);
  return m;
}

// ── 바람숲 forest (50 × 40): 나무·덤불·나뭇가지, 연못(낚시는 M8-2), 북쪽 개울의 끊어진 다리 → 깊은숲 ──
function forest() {
  const m = new MapBuilder(50, 40);
  m.sprinkle(T.GRASS_TUFT, 120, 21);
  m.sprinkle(T.GRASS_FLOWERS, 40, 23);
  m.border();
  // 남쪽 입구 → 가운데 → 북쪽 다리
  m.clearDecor(24, 38, 2, 2);
  m.fillGround(24, 8, 2, 32, T.PATH);
  // 개울 (6~7줄) 위 다리 (24~25열): 의뢰 2 "숲 다리 수리" 전에는 건너도 깊은숲으로 못 감
  m.fillGround(1, 6, 48, 2, T.WATER);
  m.fillGround(24, 6, 2, 2, T.PATH);
  m.fillGround(24, 2, 2, 4, T.PATH);
  m.clearDecor(24, 0, 2, 2);
  m.fillGround(24, 0, 2, 2, T.PATH);
  m.d(23, 8, T.SIGN); // "끊어진 다리"
  // 서쪽 → 물안개 습지
  m.fillGround(0, 19, 24, 2, T.PATH);
  m.clearDecor(0, 19, 1, 2);
  m.d(2, 18, T.SIGN); // "← 물안개 습지"
  m.pond(33, 22, 7, 5);
  // 장식용 큰 나무 (막힘)
  for (const [x, y] of [
    [5, 12],
    [9, 30],
    [14, 18],
    [40, 12],
    [44, 32],
    [18, 34],
    [31, 34],
    [6, 22],
  ])
    m.tree(x, y);
  m.scatter('tree', 16, 31, [2, 10, 46, 27]);
  m.scatter('bush', 10, 37, [2, 10, 46, 27]);
  m.scatter('twig', 8, 41, [2, 10, 46, 27]);
  m.spawn(24, 36);
  m.portal('to_town', 24, 39, 2, 1, 'town', 29, 3);
  m.portal('to_deep_forest', 24, 0, 2, 1, 'deep_forest', 20, 26);
  m.portal('to_marsh', 0, 19, 1, 2, 'marsh', 47, 17);
  return m;
}

// ── 깊은숲 deep_forest (40 × 30, 의뢰 2 해금): 고목·이끼꽃 ──
function deepForest() {
  const m = new MapBuilder(40, 30);
  m.sprinkle(T.GRASS_TUFT, 140, 51);
  m.border();
  m.clearDecor(20, 28, 2, 2);
  m.fillGround(20, 14, 2, 16, T.PATH);
  m.fillGround(12, 12, 18, 3, T.PATH); // 숲속 쉼터
  m.d(14, 11, T.BENCH);
  m.d(15, 11, T.BENCH);
  m.d(27, 11, T.LAMP);
  for (const [x, y] of [
    [4, 8],
    [8, 20],
    [33, 7],
    [35, 22],
    [26, 24],
    [12, 25],
  ])
    m.tree(x, y);
  m.scatter('old_tree', 5, 61, [2, 3, 36, 23]);
  m.scatter('moss', 6, 67, [2, 3, 36, 23]);
  m.scatter('tree', 6, 71, [2, 3, 36, 23]);
  m.spawn(20, 26);
  m.portal('to_forest', 20, 29, 2, 1, 'forest', 24, 3);
  return m;
}

// ── 조개해변 beach (60 × 25): 모래, 바다, 선착장, 조개·해초 ──
function beach() {
  const m = new MapBuilder(60, 25);
  m.fillGround(0, 0, 60, 25, T.SAND);
  m.fillGround(0, 0, 60, 4, T.GRASS);
  m.sprinkle(T.GRASS_TUFT, 20, 81, [1, 1, 58, 2]);
  m.fillGround(0, 17, 60, 8, T.WATER);
  // 가장자리: 위는 나무, 옆은 덤불
  for (let x = 0; x < 60; x++) if (x !== 29 && x !== 30) m.tree(x, 1);
  for (let y = 2; y < 17; y++) {
    m.d(0, y, T.BUSH);
    m.d(59, y, T.BUSH);
  }
  m.fillGround(29, 0, 2, 5, T.PATH);
  // 선착장 (물 위 길)
  m.fillGround(40, 15, 3, 8, T.PATH);
  m.d(39, 15, T.LAMP);
  m.d(43, 15, T.LAMP);
  m.point('dock_end', 41, 22); // 선착장 끝 (달빛가오리)
  m.d(27, 4, T.SIGN);
  m.d(12, 9, T.ROCK);
  m.d(50, 8, T.ROCK);
  m.scatter('shell', 10, 91, [2, 10, 56, 6], [T.SAND]);
  m.scatter('seaweed', 7, 97, [2, 14, 56, 3], [T.SAND]);
  m.spawn(29, 3);
  m.portal('to_town', 29, 0, 2, 1, 'town', 29, 36);
  return m;
}

// ── 등대언덕 hill (40 × 40): 바위·구리 광맥·들꽃, 언덕 위 등대 ──
function hill() {
  const m = new MapBuilder(40, 40);
  m.sprinkle(T.GRASS_FLOWERS, 90, 101);
  m.sprinkle(T.GRASS_TUFT, 60, 103);
  m.border();
  m.clearDecor(0, 19, 1, 2);
  m.fillGround(0, 19, 20, 2, T.PATH);
  m.fillGround(19, 6, 2, 15, T.PATH);
  // 동쪽 → 바람골 동굴
  m.fillGround(20, 19, 20, 2, T.PATH);
  m.clearDecor(39, 19, 1, 2);
  m.d(37, 18, T.SIGN); // "→ 바람골 동굴"
  // 등대 (북쪽 끝, 의뢰 4 "등대 복구"): 탑 그림(lighthouse.png 48×96)은 화면이 세움
  // 탑이 서는 3칸 폭 전체(맨 위 가장자리까지)를 보이지 않는 막힌 칸으로 (탑 뒤로 걸어 들어가지 않게)
  for (let x = 19; x <= 21; x++) for (let y = 0; y <= 5; y++) m.d(x, y, T.HIDDEN_BLOCK);
  m.d(16, 6, T.SIGN);
  m.point('lighthouse', 20, 5); // 등대 문 칸 (탑 그림의 아래 가운데, 불빛은 그림 위쪽 등실)
  m.point('lighthouse_door', 20, 6); // 문 앞 (등대지기 너울의 저녁·밤 자리)
  for (const [x, y] of [
    [30, 10],
    [8, 32],
    [33, 30],
    [5, 8],
  ])
    m.tree(x, y);
  m.scatter('rock', 10, 111, [2, 8, 36, 29]);
  m.scatter('copper', 6, 113, [22, 8, 15, 29]);
  m.scatter('flower', 10, 117, [2, 8, 36, 29], [T.GRASS, T.GRASS_FLOWERS, T.GRASS_TUFT]);
  m.spawn(2, 20);
  m.portal('to_town', 0, 19, 1, 2, 'town', 57, 19);
  m.portal('to_cave', 39, 19, 1, 2, 'cave', 2, 14);
  return m;
}

// ── 물안개 습지 marsh (50 × 36, 바람숲 서쪽): 갈대·연꽃·연못 여럿, 물 위 나무길. 습지 물고기 ──
function marsh() {
  const m = new MapBuilder(50, 36);
  m.sprinkle(T.GRASS_TUFT, 160, 131);
  m.sprinkle(T.GRASS_FLOWERS, 30, 133);
  m.border();
  // 둥근 연못 다섯 (모래 둘레)
  m.blobPond(11, 9, 6.5, 4.5, 171);
  m.blobPond(31, 8, 5, 3.5, 173);
  m.blobPond(10, 27, 7, 4.5, 175);
  m.blobPond(33, 26, 9, 5, 177);
  m.blobPond(43, 9, 3, 2.5, 179);
  // 길: 동쪽 입구 → 서쪽, 북쪽 갈래, 남쪽 큰 연못을 가로지르는 나무길(물 위)
  m.clearDecor(49, 17, 1, 2);
  m.fillGround(3, 17, 47, 2, T.PATH);
  m.fillGround(20, 4, 2, 13, T.PATH);
  m.fillGround(32, 19, 2, 13, T.PATH);
  m.d(46, 16, T.SIGN); // "→ 바람숲"
  m.d(31, 31, T.LAMP);
  m.d(34, 31, T.LAMP);
  m.d(22, 4, T.BENCH);
  for (const [x, y] of [
    [3, 13],
    [24, 13],
    [38, 14],
    [45, 27],
    [19, 31],
    [40, 4],
  ])
    m.tree(x, y);
  const water = [T.WATER];
  const shore = [T.SAND, T.WATER];
  // 연꽃: 물가 모래 (물에 닿은 칸), 갈대: 물가 풀밭
  m.scatter('lotus', 8, 137, [2, 3, 46, 29], [T.SAND], (x, y) => m.touches(x, y, water));
  m.scatter('reed', 12, 139, [2, 3, 46, 29], undefined, (x, y) => m.touches(x, y, shore));
  m.scatter('bush', 4, 141, [2, 3, 46, 29]);
  m.scatter('flower', 4, 143, [2, 3, 46, 29]);
  m.spawn(47, 17);
  m.portal('to_forest', 49, 17, 1, 2, 'forest', 2, 19);
  return m;
}

// ── 바람골 동굴 cave (40 × 30, 등대언덕 동쪽): 돌바닥, 철 광맥·수정·동굴버섯, 땅속 호수. 늘 어두움 ──
function cave() {
  const m = new MapBuilder(40, 30);
  m.fillGround(0, 0, 40, 30, T.PLAZA);
  // 가장자리 바위벽 (위·아래 두 줄, 옆 한 줄), 입구는 서쪽
  for (let x = 0; x < 40; x++) for (const y of [0, 1, 28, 29]) m.d(x, y, T.ROCK);
  for (let y = 2; y < 28; y++) {
    m.d(0, y, T.ROCK);
    m.d(39, y, T.ROCK);
  }
  m.clearDecor(0, 14, 1, 2);
  m.fillGround(0, 14, 22, 2, T.PATH);
  // 안쪽 바위 무더기 (길·호수는 비움)
  let sd = 151;
  const rand = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let n = 0; n < 40; n++) {
    const x = 2 + Math.floor(rand() * 36);
    const y = 3 + Math.floor(rand() * 24);
    if (y >= 13 && y <= 16) continue;
    if (x >= 22 && x <= 34 && y >= 6 && y <= 16) continue;
    m.d(x, y, T.ROCK);
  }
  m.pond(24, 8, 9, 7); // 땅속 호수
  for (const [x, y] of [
    [6, 12],
    [14, 17],
    [21, 12],
    [30, 18],
    [35, 6],
  ])
    m.d(x, y, T.LAMP);
  m.d(3, 13, T.SIGN); // "← 등대언덕"
  const floor = [T.PLAZA];
  m.scatter('iron', 8, 157, [2, 3, 36, 24], floor);
  m.scatter('crystal', 4, 161, [2, 3, 36, 24], floor);
  m.scatter('cave_mushroom', 6, 163, [2, 3, 36, 24], floor);
  m.scatter('rock', 4, 167, [2, 3, 36, 24], floor);
  m.spawn(2, 14);
  m.portal('to_hill', 0, 14, 1, 2, 'hill', 37, 19);
  return m;
}

// ── 내 농장 farm (40 × 30) ─────────────────────────────
function farm() {
  const m = new MapBuilder(40, 30);
  m.sprinkle(T.GRASS_FLOWERS, 30, 3, [2, 3, 36, 24]);
  m.sprinkle(T.GRASS_TUFT, 40, 5, [2, 3, 36, 24]);
  m.border();

  // 집 (문으로 들어가면 집 안 house) + 출하함·보관 상자
  m.building(6, 3, 7, 3, [1, 5]);
  m.d(9, 7, T.DOOR_OPEN);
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
  // 서쪽 풀밭(1차 확장 3~11, 17~26)·북동쪽 풀밭(2차 확장 22~36, 3~11)에는 나무를 두지 않음
  for (const [x, y] of [
    [3, 13],
    [37, 11],
  ])
    m.tree(x, y);

  m.spawn(9, 9);
  m.point('shipping_bin', 14, 7); // 출하함 (decor의 BIN)
  m.point('stove', 11, 9); // 집 앞 화덕 (요리)
  m.portal('to_town', 39, 14, 1, 2, 'town', 2, 19);
  m.portal('to_house', 9, 7, 1, 1, 'house', 9, 9);
  return m;
}

// ── 집 안 house (18 × 12): 가구를 놓고 꾸미는 곳 ─────────
function house() {
  const m = new MapBuilder(18, 12);
  m.fillGround(0, 0, 18, 12, T.FLOOR);
  // 위: 천장 1줄 + 벽 2줄 (창문 둘), 옆·아래: 테두리
  for (let x = 0; x < 18; x++) {
    m.d(x, 0, T.IN_TOP);
    m.d(x, 1, x === 4 || x === 13 ? T.IN_WINDOW : T.IN_WALL);
    m.d(x, 2, T.IN_WALL);
    m.d(x, 11, T.IN_TOP);
  }
  for (let y = 0; y < 12; y++) {
    m.d(0, y, T.IN_TOP);
    m.d(17, y, T.IN_TOP);
  }
  // 아래 가운데 문 (밟으면 농장으로)
  m.clearDecor(9, 11);
  m.g(9, 11, T.DOORMAT);
  // 문 옆 방명록 받침대: 손님이 ♥·한마디를 남기는 곳 (E)
  m.d(11, 10, T.GUESTBOOK);
  m.point('guestbook', 11, 10);
  m.spawn(9, 9);
  m.portal('to_farm', 9, 11, 1, 1, 'farm', 9, 8);
  return m;
}

// ── 황금섬 golden (28 × 20): 내 섬에 아주 드물게 열리는 워프로 혼자 가는 작은 섬 (golden.ts).
// 포털 없음 — 10분이 지나거나 선착장(golden_dock)에서 E를 누르면 내 섬으로 돌아감. 금빛은 화면이 덧칠함
function golden() {
  const m = new MapBuilder(28, 20);
  m.fillGround(0, 0, 28, 20, T.WATER);
  // 둥근 섬: 바깥 모래, 안쪽 풀밭
  const cx = 14;
  const cy = 9.5;
  for (let y = 1; y < 19; y++)
    for (let x = 1; x < 27; x++) {
      const d = Math.hypot((x + 0.5 - cx) / 12, (y + 0.5 - cy) / 8);
      if (d < 0.78) m.g(x, y, T.GRASS);
      else if (d < 1) m.g(x, y, T.SAND);
    }
  // 선착장: 아래 가운데 모래 길 (여기서 E로 돌아감)
  m.fillGround(13, 16, 2, 2, T.SAND);
  m.sprinkle(T.GRASS_FLOWERS, 60, 21, [3, 3, 22, 13]);
  m.blobPond(19, 7, 2.2, 1.6, 23);
  for (const [x, y] of [
    [6, 6],
    [9, 4],
    [21, 12],
    [7, 12],
  ])
    m.tree(x, y);
  m.spawn(14, 15);
  m.point('golden_dock', 14, 16);
  m.scatter('golden_sparkle', 14, 29, [3, 3, 22, 12], [T.GRASS, T.GRASS_FLOWERS, T.SAND]);
  return m;
}

mkdirSync(OUT, { recursive: true });
for (const [id, build] of Object.entries({
  town,
  farm,
  forest,
  deep_forest: deepForest,
  beach,
  hill,
  marsh,
  cave,
  house,
  golden,
})) {
  const m = build();
  writeFileSync(join(OUT, `${id}.json`), JSON.stringify(m.toTiled()));
  console.log(`${id}.json (${m.w}×${m.h}) → ${OUT}`);
}
