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

/** 큰 그림(props2.png)으로 서는 장식 번호 → 발 디딘 칸 폭 (client src/world/propView.ts PROP_TILES와 같음) */
const TALL_PROPS = new Map([
  [T.LAMP, 1],
  [T.SIGN, 1],
  [T.BOARD, 1],
  [T.MAILBOX, 1],
  [T.FLOWER_POT, 1],
  [T.BUSH, 1],
  [T.BARREL, 1],
  [T.CRATES, 1],
  [T.STUMP, 1],
  [T.WELL, 2],
  [T.LOG_PILE, 2],
  [T.BOULDER, 2],
  [T.PLANTER, 2],
  [T.HAY, 2],
]);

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
      if (taken(x, y) || !ok(x, y) || this.behindProp(x, y)) continue;
      this.gather(kind, x, y);
      placed++;
    }
    if (placed < count) throw new Error(`${kind} ${placed}/${count}개만 놓임`);
  }

  /** 비워 둘 칸 (주민 일과 자리·축제 자리처럼 게임 코드가 좌표로 쓰는 곳). 큰 소품·나무를 두지 않음 */
  keepClear(list, margin = 1) {
    this.clear ??= new Set();
    for (const [x, y, w = 1, h = 1] of list)
      for (let j = y - margin; j < y + h + margin; j++)
        for (let i = x - margin; i < x + w + margin; i++) this.clear.add(`${i},${j}`);
  }

  /** 큰 소품·나무를 놓아도 되는 칸: 풀밭·모래·광장, 장식 없음, 오브젝트(지점·채집·포털)와 비워 둘 칸에서 떨어짐 */
  freeForProp(x, y) {
    if (x < 1 || y < 1 || x >= this.w - 1 || y >= this.h - 1) return false;
    const i = this.idx(x, y);
    const g = this.ground[i];
    if (![T.GRASS, T.GRASS_FLOWERS, T.GRASS_TUFT, T.SAND, T.PLAZA].includes(g)) return false;
    if (this.decor[i] !== 0 || this.clear?.has(`${x},${y}`)) return false;
    return !this.objects.some((o) =>
      o.type === 'portal'
        ? x >= o.x / S - 2 &&
          x < (o.x + o.width) / S + 2 &&
          y >= o.y / S - 2 &&
          y < (o.y + o.height) / S + 2
        : // 채집 지점은 그 칸만, 다른 지점(spawn·주인·작업대…)은 둘레 한 칸까지
          Math.abs(o.x / S - x) <= (o.type === 'gather' ? 0 : 1) &&
          Math.abs(o.y / S - y) <= (o.type === 'gather' ? 0 : 1),
    );
  }

  /** 처음 소품을 놓기 전에 spawn에서 걸어 갈 수 있던 칸 (다 놓은 뒤 막힌 곳이 없는지 checkReach로 확인) */
  /**
   * 숨은 빈터 (shared secrets.ts): 덤불·나무 울타리와, 지나갈 수 있는 한 칸(점 secret_gate — 그림은 화면이),
   * 살펴볼 것(점 secret — 막힌 칸), 안쪽 채집 지점
   */
  secret({ bushes, trees = [], gate, thing, gathers = [] }) {
    for (const [x, y] of [...bushes, gate, thing]) this.clearDecor(x, y);
    for (const [x, y] of bushes) this.d(x, y, T.BUSH);
    for (const [x, y] of trees) this.tree(x, y);
    this.d(thing[0], thing[1], T.HIDDEN_BLOCK);
    this.point('secret_gate', gate[0], gate[1]);
    this.point('secret', thing[0], thing[1]);
    for (const [kind, x, y] of gathers) {
      this.clearDecor(x, y);
      this.gather(kind, x, y);
    }
  }

  reachable() {
    const s = this.objects.find((o) => o.name === 'spawn');
    if (!s) return null;
    const seen = new Set();
    const queue = [[s.x / S, s.y / S]];
    seen.add(`${s.x / S},${s.y / S}`);
    while (queue.length) {
      const [x, y] = queue.pop();
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h || seen.has(`${nx},${ny}`)) continue;
        if (this.blockedAt(nx, ny)) continue;
        seen.add(`${nx},${ny}`);
        queue.push([nx, ny]);
      }
    }
    return seen;
  }

  /**
   * 큰 소품 (막힘 — 그림은 client src/world/propView.ts). (x, y)는 발 디딘 칸들의 왼쪽 위, w×h칸.
   * 번호는 왼쪽 아래 칸에, 나머지 칸은 보이지 않는 막힘. 자리가 안 되면 놓지 않고 false
   */
  prop(gid, x, y, w = 1, h = 1) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) if (!this.freeForProp(x + i, y + j)) return this.skip(gid, x, y);
    // 그림(32×48)이 발 디딘 칸 위로 두 칸 솟음: 그 뒤에 채집 지점이 있으면 가려서 안 됨
    if (this.gatherIn(x - 1, y + h - 3, w + 2, 2)) return this.skip(gid, x, y);
    this.before ??= this.reachable();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.d(x + i, y + j, T.HIDDEN_BLOCK);
    this.d(x, y + h - 1, gid);
    return true;
  }

  /** 모닥불 (막힘 한 칸 + 점 'campfire'): 돌 둘레·장작·불꽃은 화면이 그림 (client world/campfire.ts) */
  campfire(x, y) {
    if (!this.freeForProp(x, y) || this.gatherIn(x - 1, y - 2, 3, 3))
      return this.skip('campfire', x, y);
    this.before ??= this.reachable();
    this.d(x, y, T.HIDDEN_BLOCK);
    this.point('campfire', x, y);
    return true;
  }

  /** 꾸밈 나무 (막힘): 줄기와 바로 위 잎 칸이 둘 다 비어 있을 때만 */
  extraTree(x, y) {
    if (!this.freeForProp(x, y) || !this.freeForProp(x, y - 1))
      return this.skip(T.TREE_TRUNK, x, y);
    if (this.ground[this.idx(x, y)] === T.PLAZA) return this.skip(T.TREE_TRUNK, x, y);
    // 잎(48×64)이 줄기 위로 세 칸, 양옆 한 칸씩: 그 뒤 채집 지점을 가리지 않게
    if (this.gatherIn(x - 1, y - 3, 3, 3)) return this.skip(T.TREE_TRUNK, x, y);
    this.before ??= this.reachable();
    this.tree(x, y);
    return true;
  }

  /** 이 칸이 이미 놓인 큰 소품 그림(32×48, 발 디딘 칸 위로 두 칸·양옆 반 칸) 뒤인지 — 채집 지점이 가려지지 않게 */
  behindProp(x, y) {
    for (let py = y + 1; py <= y + 2; py++)
      for (let px = x - 2; px <= x + 1; px++) {
        if (px < 0 || py >= this.h) continue;
        const w = TALL_PROPS.get(this.decor[this.idx(px, py)]);
        if (w && x >= px - 1 && x <= px + w) return true;
      }
    return false;
  }

  /** 이 칸 범위(왼쪽 위 x, y, w×h)에 채집 지점이 있는지 */
  gatherIn(x, y, w, h) {
    return this.objects.some(
      (o) =>
        o.type === 'gather' && o.x / S >= x && o.x / S < x + w && o.y / S >= y && o.y / S < y + h,
    );
  }

  /** 채집 지점 하나를 옮김 (이름·종류 그대로) — 큰 그림 뒤에 숨은 자리를 비킬 때 */
  moveGather(name, tx, ty) {
    const o = this.objects.find((g) => g.type === 'gather' && g.name === name);
    if (!o || this.blockedAt(tx, ty))
      throw new Error(`채집 지점 ${name}을 (${tx}, ${ty})로 못 옮김`);
    o.x = tx * S;
    o.y = ty * S;
  }

  skip(gid, x, y) {
    (this.skipped ??= []).push(`${gid}@${x},${y}`);
    return false;
  }

  /** 소품·나무를 놓은 뒤에도 처음에 갈 수 있던 칸(막히지 않은 칸)은 전부 그대로 갈 수 있는지 */
  checkReach(id) {
    if (!this.before) return;
    const after = this.reachable();
    for (const k of this.before) {
      const [x, y] = k.split(',').map(Number);
      if (!this.blockedAt(x, y) && !after.has(k))
        throw new Error(`${id}: 소품 때문에 (${k})에 못 감`);
    }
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
  m.d(17, 10, T.DOOR_OPEN); // 마을 상점(가게 거리 건물 안 — shops)으로 들어가는 문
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
  m.d(34, 13, T.FLOWER_POT); // 우편함은 (25,16) 하나 (points.mailbox — 깃발 우편함을 게임이 그림)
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
  m.point('shop_door', 17, 10); // 마을 상점 문 (지도 표시 — 가게 주인들은 shops 맵 안)
  m.point('npc_board', 26, 13); // 게시판 옆에 선 게시판지기 (마을 의뢰)
  m.point('museum', 42, 12); // 마을회관 앞 전시실: 진열장 두 개 사이 길 (shared museum.ts)
  m.point('market', 42, 22); // 빈 장터 자리 (의뢰 1 달성 후 노점)
  m.point('npc_merchant', 42, 23); // 떠돌이 상인 (장터 해금 후 주말)
  m.point('workbench', 34, 16); // 공용 작업대 (요리·제작)
  m.point('mailbox', 25, 16); // 우편함 (편지 보내기·받기)
  m.portal('to_farm', 0, 19, 1, 2, 'farm', 37, 15);
  m.portal('to_forest', 29, 0, 2, 1, 'forest', 24, 36);
  m.portal('to_beach', 29, 39, 2, 1, 'beach', 29, 3);
  m.portal('to_hill', 59, 19, 1, 2, 'hill', 2, 20);
  m.portal('to_shops', 17, 10, 1, 1, 'shops', 16, 10);

  // ── 꽉 찬 마을 (큰 소품·나무 — 그림은 client src/world/propView.ts) ──
  // 주민 일과 자리(shared residentSchedule.ts)·수확제 바구니(harvest.ts HARVEST_SPOT)·별빛 나무(starlight.ts)·
  // 생일 잔치 돗자리(client partyView.ts PARTY_TILE 3×2)·장터(market ±1칸)는 비워 둠
  m.keepClear([
    [6, 21],
    [34, 17],
    [25, 17],
    [9, 26],
    [18, 13],
    [44, 26],
    [54, 30],
    [41, 24],
    [54, 35],
    [47, 26],
    [19, 13],
    [43, 21],
    [27, 14],
    [21, 12],
    [19, 12],
    [40, 22],
    [33, 17],
    [28, 19],
    [30, 13],
    [24, 14],
    [30, 36],
    [31, 30],
    [23, 13],
    [27, 19],
    [29, 16],
    [32, 18, 3, 2],
    [41, 22, 3, 2],
  ]);
  // 광장 첫 등불 나무 (shared lanternTree.ts LANTERN_TREE_SPOT 33,10 — 그림 3×4칸, 옆 길가 가로등은 그대로)
  m.keepClear([[32, 7, 3, 4]], 0);
  // 마을 전시실 유리 진열장 (물고기 4칸·옛것과 반짝이는 것 5칸 — 그림은 게임이 그림, 여기서는 막기만)
  for (const x of [38, 39, 40, 41, 43, 44, 45, 46, 47]) m.d(x, 13, T.HIDDEN_BLOCK);
  // 길가 가로등
  for (const [x, y] of [
    [6, 18],
    [15, 21],
    [46, 18],
    [54, 21],
    [28, 8],
    [31, 8],
    [28, 33],
    [31, 33],
  ])
    m.prop(T.LAMP, x, y);
  // 잡화점 앞 나무통·상자, 마을회관 앞 꽃밭 상자
  m.prop(T.BARREL, 13, 11);
  m.prop(T.CRATES, 14, 11);
  m.prop(T.BARREL, 15, 11);
  m.prop(T.PLANTER, 39, 11, 2, 1);
  m.prop(T.PLANTER, 44, 11, 2, 1);
  // 광장 꽃밭 상자 (벤치 위), 서쪽 풀밭의 우물
  m.prop(T.PLANTER, 23, 21, 2, 1);
  m.prop(T.PLANTER, 35, 21, 2, 1);
  // 벤치 양옆·광장 모퉁이 화분
  for (const [x, y] of [
    [23, 24],
    [26, 24],
    [33, 24],
    [36, 24],
    [23, 26],
    [36, 26],
  ])
    m.prop(T.FLOWER_POT, x, y);
  m.prop(T.WELL, 9, 14, 2, 2);
  m.prop(T.BUSH, 8, 16);
  m.prop(T.BUSH, 11, 16);
  // 서남쪽 작은 숲: 장작더미·그루터기, 동쪽 연못가 큰 바위
  m.prop(T.LOG_PILE, 9, 31, 2, 1);
  m.prop(T.STUMP, 12, 28);
  m.prop(T.STUMP, 6, 30);
  m.prop(T.BOULDER, 56, 29, 2, 1);
  m.prop(T.STUMP, 50, 23);
  for (const [x, y] of [
    [4, 5],
    [11, 5],
    [26, 9],
    [33, 9],
    [47, 9],
    [53, 5],
    [57, 13],
    [3, 24],
    [20, 32],
    [24, 35],
    [36, 35],
    [40, 31],
    [56, 25],
    [16, 25],
    [43, 34],
    [50, 36],
  ])
    m.extraTree(x, y);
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

  // 꽉 찬 숲: 그루터기·장작더미·큰 바위·덤불 (자리가 안 되면 빠짐)
  for (const [x, y] of [
    [10, 14],
    [36, 17],
    [20, 25],
    [7, 27],
    [43, 13],
    [29, 30],
  ])
    m.prop(T.STUMP, x, y);
  m.prop(T.LOG_PILE, 28, 12, 2, 1);
  m.prop(T.LOG_PILE, 12, 31, 2, 1);
  m.prop(T.BOULDER, 42, 24, 2, 1);
  m.prop(T.BOULDER, 4, 16, 2, 1);
  for (const [x, y] of [
    [17, 12],
    [38, 28],
    [21, 33],
    [46, 20],
  ])
    m.prop(T.BUSH, x, y);
  for (const [x, y] of [
    [11, 22],
    [37, 15],
    [27, 27],
    [3, 34],
    [46, 36],
  ])
    m.extraTree(x, y);
  // 숨은 빈터: 개울 건너 북동쪽 구석. 바깥쪽 나무·덤불은 울타리만 도드라지지 않게
  for (const [x, y] of [
    [33, 4],
    [38, 3],
  ])
    m.tree(x, y);
  m.d(36, 5, T.BUSH);
  m.d(39, 5, T.BUSH);
  m.secret({
    // 남쪽 줄: 눈 오는 날 언 개울을 건너 들어오지 않게
    bushes: [
      [42, 5],
      [43, 5],
      [44, 5],
      [45, 5],
      [46, 5],
      [47, 5],
      [48, 5],
    ],
    trees: [[42, 3]],
    gate: [42, 4],
    thing: [46, 3],
    gathers: [
      ['bush', 44, 2],
      ['twig', 47, 2],
    ],
  });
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

  for (const [x, y] of [
    [8, 14],
    [30, 18],
    [5, 22],
    [34, 25],
  ])
    m.prop(T.STUMP, x, y);
  m.prop(T.LOG_PILE, 16, 20, 2, 1);
  m.prop(T.BOULDER, 32, 10, 2, 1);
  m.prop(T.BOULDER, 3, 4, 2, 1);
  for (const [x, y] of [
    [24, 6],
    [15, 4],
    [36, 16],
  ])
    m.extraTree(x, y);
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
  m.point('trap', 35, 16); // 통발 자리 (shared traps.ts — 말뚝과 통발은 화면이 앞 물에 그림)
  m.d(27, 4, T.SIGN);
  m.d(12, 9, T.ROCK);
  m.d(50, 8, T.ROCK);
  m.scatter('shell', 10, 91, [2, 10, 56, 6], [T.SAND]);
  // 선착장 가로등(39,15) 바로 뒤 조개는 한 칸 옆 위로 (가로등 그림이 가리지 않게)
  m.moveGather('g10', 41, 13);
  m.scatter('seaweed', 7, 97, [2, 14, 56, 3], [T.SAND]);
  m.spawn(29, 3);
  m.portal('to_town', 29, 0, 2, 1, 'town', 29, 36);

  // 선착장 옆 나무통·상자, 모래밭 큰 바위, 풀밭 장작더미
  m.prop(T.CRATES, 38, 14);
  m.prop(T.BARREL, 39, 14);
  m.prop(T.BARREL, 44, 14);
  m.prop(T.CRATES, 44, 15);
  m.prop(T.BOULDER, 7, 12, 2, 1);
  m.prop(T.BOULDER, 53, 11, 2, 1);
  m.prop(T.BOULDER, 22, 8, 2, 1);
  m.prop(T.LOG_PILE, 14, 3, 2, 1);
  m.prop(T.STUMP, 46, 3);
  m.prop(T.BARREL, 31, 6);
  // 모래밭 모닥불 (밤에 불이 붙음)
  m.campfire(33, 8);
  // 숨은 빈터: 동쪽 끝 풀숲 안의 작은 모래밭
  m.fillGround(53, 2, 6, 3, T.SAND);
  m.d(48, 4, T.BUSH);
  m.d(50, 5, T.BUSH);
  m.secret({
    bushes: [
      [52, 2],
      [52, 3],
      [52, 4],
      [52, 5],
      [53, 5],
      [54, 5],
      [55, 5],
      [57, 5],
      [58, 5],
    ],
    gate: [56, 5],
    thing: [54, 2],
    gathers: [
      ['shell', 57, 2],
      ['shell', 55, 2],
    ],
  });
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

  // 등대지기 너울의 저녁 자리(20, 7)는 비워 둠. 건초 더미·장작더미·큰 바위·그루터기
  m.keepClear([[20, 7]]);
  // 서쪽 풀밭: 울타리 두른 건초 마당
  for (let x = 3; x <= 13; x++) if (x !== 8) m.prop(T.FENCE, x, 33);
  for (const [x, y] of [
    [4, 27],
    [8, 29],
    [11, 27],
    [5, 31],
    [10, 31],
  ])
    m.prop(T.HAY, x, y, 2, 1);
  m.prop(T.BARREL, 13, 29);
  m.prop(T.CRATES, 13, 30);
  m.prop(T.LOG_PILE, 23, 8, 2, 1);
  m.prop(T.BARREL, 17, 8);
  m.prop(T.CRATES, 23, 10);
  m.prop(T.BOULDER, 28, 14, 2, 1);
  m.prop(T.BOULDER, 12, 13, 2, 1);
  m.prop(T.BOULDER, 33, 25, 2, 1);
  for (const [x, y] of [
    [34, 22],
    [14, 33],
    [27, 35],
  ])
    m.prop(T.STUMP, x, y);
  for (const [x, y] of [
    [4, 14],
    [35, 6],
    [16, 36],
    [36, 36],
  ])
    m.extraTree(x, y);
  // 숨은 빈터: 북서쪽 맨 위
  m.d(9, 4, T.BUSH);
  m.d(8, 6, T.BUSH);
  m.secret({
    bushes: [
      [6, 4],
      [6, 5],
      [1, 5],
      [2, 5],
      [4, 5],
      [5, 5],
    ],
    trees: [[6, 3]],
    gate: [3, 5],
    thing: [2, 2],
    gathers: [['flower', 4, 2]],
  });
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
  m.point('trap', 29, 20); // 통발 자리 (남쪽 큰 연못 북쪽 물가)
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

  for (const [x, y] of [
    [7, 20],
    [40, 21],
    [26, 14],
    [45, 31],
    [18, 5],
  ])
    m.prop(T.STUMP, x, y);
  m.prop(T.LOG_PILE, 24, 21, 2, 1);
  m.prop(T.BOULDER, 41, 13, 2, 1);
  m.prop(T.BOULDER, 3, 3, 2, 1);
  for (const [x, y] of [
    [16, 15],
    [28, 4],
    [46, 23],
  ])
    m.extraTree(x, y);
  // 숨은 빈터: 북동쪽 구석
  m.d(41, 6, T.BUSH);
  // 배가 떠 있는 작은 웅덩이
  m.fillGround(46, 2, 3, 1, T.WATER);
  m.secret({
    bushes: [
      [43, 4],
      [43, 5],
      [44, 5],
      [45, 5],
      [47, 5],
      [48, 5],
    ],
    trees: [[43, 3]],
    gate: [46, 5],
    thing: [47, 2],
    gathers: [['flower', 45, 2]],
  });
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
  // 아래층으로 내려가는 구덩이 (밧줄을 걸어야 — shared caveFloors.ts). 채집 지점 뒤에 놓아 옛 자리를 그대로 둠
  m.portal('to_cave2', 32, 23, 2, 2, 'cave2', 6, 6);
  m.point('rope', 31, 24);
  m.d(30, 22, T.LAMP);
  m.spawn(2, 14);
  m.portal('to_hill', 0, 14, 1, 2, 'hill', 37, 19);
  roughWalls(m, 173, [[32, 26]]); // 아래층에서 올라온 사람이 서는 칸
  return m;
}

/** 네모난 동굴 둘레에 바위를 덧대 벽을 들쭉날쭉하게. 지점·길·물·등불에서 한 칸은 비워 둠 */
function roughWalls(m, seed, arrivals) {
  const busy = new Set();
  const mark = (x, y, r) => {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) busy.add(`${x + i},${y + j}`);
  };
  for (const [x, y] of arrivals) mark(x, y, 1);
  for (const o of m.objects)
    for (let y = 0; y < o.height / 16; y++)
      for (let x = 0; x < o.width / 16; x++) mark(o.x / 16 + x, o.y / 16 + y, 1);
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const i = m.idx(x, y);
      if (m.ground[i] !== T.PLAZA) mark(x, y, 1);
      else if (m.decor[i] && m.decor[i] !== T.ROCK) mark(x, y, 1);
    }
  let s = seed;
  const rand = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  // 벽을 따라 부드럽게 바뀌는 깊이 0~3 (모서리는 더 깊게)
  const wave = (n) => {
    const k = Array.from({ length: Math.ceil(n / 4) + 2 }, () => rand() * 3.4 - 0.4);
    return (i) => {
      const t = i / 4;
      const a = Math.floor(t);
      const f = t - a;
      const corner = Math.max(0, 5 - Math.min(i, n - 1 - i));
      return Math.round(k[a] * (1 - f) + k[a + 1] * f + corner * 0.7);
    };
  };
  const lines = [
    [m.w, (i, d) => [i, 2 + d]],
    [m.w, (i, d) => [i, m.h - 3 - d]],
    [m.h, (i, d) => [1 + d, i]],
    [m.h, (i, d) => [m.w - 2 - d, i]],
  ];
  for (const [n, at] of lines) {
    const depth = wave(n);
    for (let i = 0; i < n; i++)
      for (let d = 0; d < depth(i); d++) {
        const [x, y] = at(i, d);
        // 막히는 데서 멈춰 벽과 이어진 바위만
        if (busy.has(`${x},${y}`)) break;
        m.d(x, y, T.ROCK);
      }
  }
}

/** 바위로 꽉 찬 맵에서 둥근 방(cx, cy, rx, ry)과 길(x0, y0, x1, y1, 폭)을 파냄. 벽은 살짝 울퉁불퉁 */
function carveCave(m, seed, rooms, halls) {
  m.fillGround(0, 0, m.w, m.h, T.PLAZA);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.d(x, y, T.ROCK);
  const inside = (x, y) => x >= 2 && y >= 3 && x < m.w - 2 && y < m.h - 2;
  const dig = (x, y) => inside(x, y) && m.d(x, y, 0);
  let s = seed;
  const rand = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const [cx, cy, rx, ry] of rooms) {
    const wob = Array.from({ length: 10 }, () => 0.86 + rand() * 0.28);
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const t = ((Math.atan2(dy, dx) / (Math.PI * 2)) * 10 + 10) % 10;
        const i = Math.floor(t);
        const r = wob[i] * (1 - (t - i)) + wob[(i + 1) % 10] * (t - i);
        if (Math.hypot(dx, dy) < r) dig(x, y);
      }
  }
  for (const [x0, y0, x1, y1, w] of halls) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n;
      const y = y0 + ((y1 - y0) * k) / n;
      for (let j = 0; j < w; j++)
        for (let i = 0; i < w; i++)
          dig(Math.floor(x + i - w / 2 + 0.5), Math.floor(y + j - w / 2 + 0.5));
    }
  }
  // 한 칸짜리 바위 돌기·홈은 펴 줌 (벽이 톱니처럼 보이지 않게)
  for (let pass = 0; pass < 2; pass++)
    for (let y = 3; y < m.h - 2; y++)
      for (let x = 2; x < m.w - 2; x++) {
        const wall = (a, b) => m.decor[m.idx(a, b)] === T.ROCK;
        const n = [wall(x - 1, y), wall(x + 1, y), wall(x, y - 1), wall(x, y + 1)].filter(
          Boolean,
        ).length;
        if (wall(x, y) && n <= 1) m.d(x, y, 0);
      }
}

/** 광맥이 벽·등·다른 광맥과 겹쳐 보이지 않는 칸 (앞과 양옆이 비어 있고, 위아래 두 칸 안에 다른 것이 없음) */
const caveOpen = (m) => (x, y) => {
  if (m.blockedAt(x, y + 1) || m.blockedAt(x, y)) return false;
  if (m.blockedAt(x - 1, y) || m.blockedAt(x + 1, y)) return false;
  for (let j = y - 2; j <= y + 2; j++)
    for (let i = x - 1; i <= x + 1; i++) if (m.decor[m.idx(i, j)] === T.LAMP) return false;
  return !m.objects.some(
    (o) => o.type === 'gather' && Math.abs(o.x / S - x) <= 1 && Math.abs(o.y / S - y) <= 2,
  );
};

// ── 수정 굴 cave2 (38 × 28, 동굴 2층): 은 광맥과 수정, 방 넷이 굽은 길로 이어짐 ──
function cave2() {
  const m = new MapBuilder(38, 28);
  carveCave(
    m,
    211,
    [
      [7, 8, 5.5, 4.5],
      [20, 8, 7, 4.8],
      [31, 13, 5.2, 7],
      [13, 20, 8, 5],
    ],
    [
      [7, 8, 20, 8, 3],
      [20, 8, 31, 13, 3],
      [31, 15, 13, 20, 3],
      [7, 9, 11, 20, 3],
    ],
  );
  for (const [x, y] of [
    [3, 8],
    [15, 5],
    [27, 12],
    [20, 22],
    [33, 16],
  ])
    if (!m.blockedAt(x, y)) m.d(x, y, T.LAMP);
  // 위로 올라가는 밧줄 (벽 앞), 아래로 내려가는 구덩이
  m.portal('to_cave', 6, 4, 1, 1, 'cave', 32, 26);
  m.portal('to_cave3', 31, 8, 2, 2, 'cave3', 5, 8);
  m.point('rope', 30, 9);
  m.spawn(5, 7);
  const floor = [T.PLAZA];
  const area = [2, 3, 34, 22];
  const ok = caveOpen(m);
  m.scatter('silver', 7, 223, area, floor, ok);
  m.scatter('iron', 4, 227, area, floor, ok);
  m.scatter('crystal', 4, 229, area, floor, ok);
  m.scatter('cave_mushroom', 4, 233, area, floor, ok);
  m.scatter('rock', 3, 239, area, floor, ok);
  return m;
}

// ── 별돌 굴 cave3 (34 × 26, 동굴 3층): 달빛 광맥, 가운데 땅속 못 ──
function cave3() {
  const m = new MapBuilder(34, 26);
  carveCave(
    m,
    307,
    [
      [7, 9, 5.5, 5],
      [20, 13, 11, 9],
      [27, 7, 5, 3.5],
    ],
    [[7, 9, 20, 13, 4]],
  );
  m.blobPond(20, 13, 5, 3.2, 311);
  for (const [x, y] of [
    [3, 9],
    [12, 9],
    [28, 17],
    [15, 19],
  ])
    if (!m.blockedAt(x, y)) m.d(x, y, T.LAMP);
  m.portal('to_cave2', 5, 5, 1, 1, 'cave2', 31, 11);
  m.spawn(5, 8);
  const floor = [T.PLAZA];
  const area = [2, 3, 30, 20];
  const ok = caveOpen(m);
  m.scatter('moonstone', 6, 313, area, floor, ok);
  m.scatter('silver', 4, 317, area, floor, ok);
  m.scatter('crystal', 5, 331, area, floor, ok);
  m.scatter('cave_mushroom', 4, 337, area, floor, ok);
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

// ── 집 안 house (34 × 34): 가구를 놓고 꾸미는 곳 ─────────
// 가장 넓은 단계로 만들고, 단계마다 왼쪽 위부터 잘라 씀 (shared houseLevel.ts houseMapFor — 처음 집은 18칸,
// 넓은 거실은 26칸, 작은 방은 34칸, 다락은 아래 11줄까지, 지하는 그 아래 11줄까지). 처음 방(0~17칸)의 좌표·문·방명록은 그대로 → 이미 놓인 가구는 제자리.
// 작은 방: 25열이 칸막이 벽(넓은 거실 때는 오른쪽 끝 테두리였던 줄)이고 6~7줄에 문틀(지나가는 칸)
// 다락: 12~22줄 (집 안 아래쪽 따로 떨어진 구역). 작은 방 31~32열 계단 꼭대기(3줄)를 밟으면 다락으로, 다락 바닥 문(21줄)을
// 밟으면 작은 방으로 (houseLevel.ts houseStairWarp — 같은 맵 안에서 옮김, 카메라는 구역마다 houseAreaAt)
// 지하: 23~33줄. 거실 바닥 문(23~24열 10줄)을 밟으면 지하로, 지하 사다리(16~17열 26줄)를 밟으면 거실로
function house() {
  const W = 34;
  /** 거실·작은 방 줄 수 (그 아래는 다락) */
  const MAIN_H = 12;
  /** 다락이 끝나는 줄 (그 아래는 지하) */
  const ATTIC_END = 23;
  const H = 34;
  /** 칸막이 열·문틀 줄 */
  const WALL_X = 25;
  const DOOR_Y = [6, 7];
  const m = new MapBuilder(W, H);
  m.fillGround(0, 0, W, H, T.FLOOR);
  // 위: 천장 1줄 + 벽 2줄 (창문: 처음 방 둘 + 넓은 거실 하나), 옆·아래: 테두리
  for (let x = 0; x < W; x++) {
    m.d(x, 0, T.IN_TOP);
    m.d(x, 1, x === 4 || x === 13 || x === 21 || x === 29 ? T.IN_WINDOW : T.IN_WALL);
    m.d(x, 2, T.IN_WALL);
    m.d(x, 11, T.IN_TOP);
  }
  for (let y = 0; y < MAIN_H; y++) {
    m.d(0, y, T.IN_TOP);
    m.d(W - 1, y, T.IN_TOP);
    // 작은 방 칸막이 (문틀만 비움)
    if (!DOOR_Y.includes(y)) m.d(WALL_X, y, T.IN_TOP);
  }
  m.point('small_room_door', WALL_X, DOOR_Y[0]);
  // 아래 가운데 문 (밟으면 농장으로)
  m.clearDecor(9, 11);
  m.g(9, 11, T.DOORMAT);
  // 문 옆 방명록 받침대: 손님이 ♥·한마디를 남기는 곳 (E)
  m.d(11, 10, T.GUESTBOOK);
  m.point('guestbook', 11, 10);
  m.spawn(9, 9);
  m.portal('to_farm', 9, 11, 1, 1, 'farm', 9, 8);

  // 다락 (12~22줄): 바깥은 모두 천장, 안쪽 9~24열 — 13줄 천장 아래 경사 벽 2줄(13~14), 바닥 15~21줄
  const AX = 9;
  const AW = 16;
  for (let y = MAIN_H; y < ATTIC_END; y++)
    for (let x = 0; x < W; x++) {
      const inside = x >= AX && x < AX + AW && y >= 13 && y <= 21;
      if (!inside) m.d(x, y, T.IN_TOP);
      else if (y <= 14) m.d(x, y, T.IN_WALL);
    }
  // 지하 (23~33줄): 바깥은 모두 천장, 안쪽 9~24열 — 돌벽 2줄(24~25), 바닥 26~32줄 (돌 그림은 화면이 덮음)
  for (let y = ATTIC_END; y < H; y++)
    for (let x = 0; x < W; x++) {
      const inside = x >= AX && x < AX + AW && y >= 24 && y <= 32;
      if (!inside) m.d(x, y, T.IN_TOP);
      else if (y <= 25) m.d(x, y, T.IN_WALL);
    }
  // 계단(작은 방 31~32열)·다락 바닥 문(16~17열 21줄) 자리는 houseLevel.ts ATTIC_*가 정함 (맵 점으로 두면 다락 전에도
  // 가구를 못 놓게 되어서 점은 두지 않음 — 다락 단계에서만 비워 둠). 지하 바닥 문·사다리도 CELLAR_*가 정함
  return m;
}

// ── 마을 상점 shops (34 × 13): 마을 잡화점 건물 안, 가게 여섯이 위쪽 벽을 따라 한 줄로 (shared shops.ts).
// 가게마다 주인(맵 점 npc_<id>)이 3줄에 서고, 앞 4줄은 계산대(보이지 않는 막힘 — 그림은 client world/shopView.ts).
// 주인 사이는 5칸 이상 (가까이 판정 INTERACT_RANGE 2 — 한 자리에서 두 주인이 닿지 않게). 아래 가운데 문(16~17열 12줄)으로 마을에
// 그 밖의 막힌 꾸밈(나무통·상자·화분·의자)은 deco_<종류> 점으로 두고 그림은 화면이 그림
function shops() {
  const W = 34;
  const H = 13;
  const m = new MapBuilder(W, H);
  m.fillGround(0, 0, W, H, T.FLOOR);
  for (let x = 0; x < W; x++) {
    m.d(x, 0, T.IN_TOP);
    m.d(x, 1, x === 16 || x === 17 ? T.IN_WINDOW : T.IN_WALL);
    m.d(x, 2, T.IN_WALL);
    m.d(x, H - 1, T.IN_TOP);
  }
  for (let y = 0; y < H; y++) {
    m.d(0, y, T.IN_TOP);
    m.d(W - 1, y, T.IN_TOP);
  }
  // 문 (밟으면 마을로)
  for (const x of [16, 17]) {
    m.clearDecor(x, H - 1);
    m.g(x, H - 1, T.DOORMAT);
  }
  m.spawn(16, 10);
  m.portal('to_town', 16, H - 1, 2, 1, 'town', 17, 12);
  // 가게 주인과 계산대 (주인 줄·계산대 줄 3칸씩 막음)
  for (const [id, x] of [
    ['produce', 3],
    ['fish', 8],
    ['smith', 13],
    ['carpenter', 20],
    ['tailor', 25],
    ['grocer', 30],
  ]) {
    m.point(`npc_${id}`, x, 3);
    for (let dx = -1; dx <= 1; dx++) {
      m.d(x + dx, 3, T.HIDDEN_BLOCK);
      m.d(x + dx, 4, T.HIDDEN_BLOCK);
    }
  }
  // 막힌 꾸밈 (구석·벽가)
  for (const [kind, x, y] of [
    ['barrel', 1, 10],
    ['barrel', 1, 11],
    ['crates', 2, 11],
    ['plant', 32, 11],
    ['crates', 32, 10],
    ['plant', 15, 3],
    ['plant', 18, 3],
    ['bench', 10, 9],
    ['bench', 23, 9],
  ]) {
    m.point(`deco_${kind}`, x, y);
    m.d(x, y, T.HIDDEN_BLOCK);
  }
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
  cave2,
  cave3,
  house,
  shops,
  golden,
})) {
  const m = build();
  m.checkReach(id);
  if (m.skipped?.length) console.log(`  ${id}: 자리가 안 돼 뺀 소품 ${m.skipped.join(' ')}`);
  writeFileSync(join(OUT, `${id}.json`), JSON.stringify(m.toTiled()));
  console.log(`${id}.json (${m.w}×${m.h}) → ${OUT}`);
}
