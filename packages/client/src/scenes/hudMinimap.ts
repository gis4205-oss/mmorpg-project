// 지도(미니맵): HUD 위에 뜨는 반투명 지도. N 키(패드 보기 버튼·휴대폰 ⋯ "지도")로 작게 → 크게 → 끔.
// - 작게: 오른쪽 위 구석에 지도 전체를 색 칸으로
// - 크게: 화면 가운데에 반투명한 큰 지도 (걷는 땅 가장자리를 선으로, 아래 게임이 비쳐 보임)
// 지도 그림은 맵·충돌(놓은 꾸미기)·크기가 바뀔 때만 canvas로 다시 그리고, 표시(나·사람·주민·출구·가게)는
// Graphics로 0.1초마다. depth -0.5~-0.3: 시간대 어둠·불빛(-2~-1)보다 위라서 밤에도 잘 보이고,
// HUD 글(0)·알림(10)보다 아래라서 크게 펼쳐도 글을 가리지 않음
import Phaser from 'phaser';
import {
  MAP_NAMES,
  TILE_SIZE,
  type CollisionGrid,
  type Facing,
  type NoticeMessage,
  type TiledMap,
} from '@mmo/shared';
import type { WorldScene } from './WorldScene.ts';
import { FEET_DY } from './worldTypes.ts';
import { minimapPrefs, MINIMAP_MODE_LABEL, type MinimapMode } from '../ui/minimapPrefs.ts';
import { mapKinds, paintCorner, paintOverlay, type CellKind } from '../world/minimapTiles.ts';
import { topPanel } from '../ui/panelStack.ts';
import { isTouchDevice } from '../ui/touch.ts';
import type { Insets } from '../ui/safeArea.ts';
import { WORLD_FONT } from '../world/worldText.ts';
import { people } from '../ui/people.ts';

const TEX = 'minimap';
/** 휴대폰 세로: 화면 아래에서 조이스틱 위 끝까지 (touch.css --touch-bottom 270px + 조이스틱 112px) */
const TOUCH_STICK_TOP = 270 + 112;
/** 표시를 다시 그리는 간격 (ms) */
const MARK_MS = 100;
/** 표시 그림 둘레 여유 (지도 가장자리의 내 화살표·하트가 잘리지 않게) */
const MARK_PAD = 20;
/** 지도가 필요 없는 곳 (집 안은 화면에 다 보임) */
const NO_MAP = ['house', 'shops'];

/** 가게처럼 들르는 곳 (동그라미) / 그 밖에 쓰는 곳 (네모) */
const SHOP_POINTS = ['shop_door'];
const SPOT_POINTS = [
  'npc_board',
  'mailbox',
  'workbench',
  'shipping_bin',
  'stove',
  'lighthouse',
  'dock_end',
  'golden_dock',
];

const C = {
  ink: 0x2b2233,
  me: 0xfff6c8,
  other: 0x8fd0ff,
  resident: 0xf4a6c8,
  shop: 0xffd84a,
  spot: 0xffe9b0,
  exit: 0x8fe3b0,
  friend: 0xffa45c,
};

export interface MinimapLayout {
  width: number;
  height: number;
  safe: Insets;
  zoom: number;
  /** HUD 글(왼쪽 위)의 아래 끝 — 휴대폰 가로 화면에서 지도를 그 아래에 둠 */
  hudBottom: number;
  /** HUD 글의 오른쪽 끝 — 좁은 창에서 지도가 글을 가리면 글 아래로 내림 */
  hudRight: number;
}

export class HudMinimap {
  private img: Phaser.GameObjects.Image;
  /**
   * 표시(출구·가게·주민·사람·나)는 Graphics로 그린 뒤 RenderTexture에 구워 보여 줌: Graphics를 그대로 화면에 두면
   * 매 프레임 동그라미·세모를 다시 나눠 그려 쓰레기가 많이 생김(마을에서 초당 2MB쯤). 표시는 MARK_MS마다만 바뀜
   */
  private marks: Phaser.GameObjects.Graphics;
  private markTex: Phaser.GameObjects.RenderTexture;
  /** 표시 투명도: 구울 때 도형마다 줌 (예전처럼 검은 테두리와 색 도형이 따로 비침) */
  private markAlpha = 1;
  private names: Phaser.GameObjects.Text[] = [];
  /** 크게 모드에서 친구 하트 옆 이름 (친구 이름 → 글) */
  private friendNames = new Map<string, Phaser.GameObjects.Text>();
  private tex: Phaser.Textures.CanvasTexture | null = null;
  private builtFor: { map: TiledMap; grid: CollisionGrid; mode: MinimapMode; t: number } | null =
    null;
  private kinds: CellKind[] = [];
  /** 칸 하나의 화면 px, 그림 왼쪽 위 (테두리 안쪽) */
  private t = 2;
  private ox = 0;
  private oy = 0;
  private acc = MARK_MS;
  private view: MinimapLayout | null = null;
  private offPrefs: () => void;

  constructor(private hud: Phaser.Scene) {
    this.img = hud.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setDepth(-0.5).setVisible(false);
    this.marks = hud.make.graphics({}, false);
    this.markTex = hud.add
      .renderTexture(0, 0, 1, 1)
      .setOrigin(0, 0)
      .setDepth(-0.4)
      .setVisible(false);
    this.offPrefs = minimapPrefs.onChange((announce) => {
      this.builtFor = null;
      this.acc = MARK_MS;
      if (announce) this.announce();
    });
    window.addEventListener('keydown', this.onKey);
    hud.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.code !== 'KeyN' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, textarea, select, [contenteditable]')) return;
    minimapPrefs.cycle();
  };

  private destroy() {
    window.removeEventListener('keydown', this.onKey);
    this.offPrefs();
    this.clearNames();
    this.img.destroy();
    this.marks.destroy();
    this.markTex.destroy();
    if (this.hud.textures.exists(TEX)) this.hud.textures.remove(TEX);
    this.tex = null;
  }

  /** 바꾼 모드를 알림 (집 안이면 지도가 없다고) */
  private announce() {
    const world = this.world();
    const mode = minimapPrefs.mode;
    const text =
      mode !== 'off' && world && NO_MAP.includes(world.mapId)
        ? `지도: ${MINIMAP_MODE_LABEL[mode]} — 집 안에서는 지도를 띄우지 않아요.`
        : mode === 'off'
          ? '지도를 껐어요.'
          : `지도: ${MINIMAP_MODE_LABEL[mode]}`;
    this.hud.game.events.emit('notice', { text, kind: 'info' } satisfies NoticeMessage);
  }

  private world(): WorldScene | null {
    const w = this.hud.scene.get('world') as WorldScene | undefined;
    return w?.sys.isActive() && w.mapData && w.grid ? w : null;
  }

  /** 화면 크기가 바뀌면 다시 그림 (HUD 글 높이만 바뀌면 자리만) */
  layout(v: MinimapLayout) {
    const o = this.view;
    if (!o || o.width !== v.width || o.height !== v.height || o.zoom !== v.zoom)
      this.builtFor = null;
    this.view = v;
  }

  update(delta: number) {
    const world = this.world();
    const mode = minimapPrefs.mode;
    const v = this.view;
    // 크게(반투명)는 창이 열려 있으면 숨김 (창 글을 가리지 않게, 설정 창은 빼고)
    const show =
      !!world &&
      !!v &&
      mode !== 'off' &&
      !NO_MAP.includes(world.mapId) &&
      !(mode === 'overlay' && coversMap(topPanel()));
    if (!show) {
      if (this.img.visible) {
        this.img.setVisible(false);
        this.marks.clear();
        this.markTex.setVisible(false);
        // 다시 보일 때 첫 프레임에 지금 자리로 다시 굽게 (숨기기 전 표시가 남지 않게)
        this.acc = MARK_MS;
        this.clearNames();
      }
      return;
    }
    const t = this.tileSize(world.mapData, mode, v);
    const b = this.builtFor;
    if (!b || b.map !== world.mapData || b.grid !== world.grid || b.mode !== mode || b.t !== t)
      this.rebuild(world, mode, t);
    this.place(mode, v);
    const a = minimapPrefs.opacity;
    // 작게는 칸 색이 진하게 보이게 조금 더 불투명
    const alpha = mode === 'corner' ? Math.min(1, a + 0.25) : a;
    this.img.setVisible(true).setAlpha(alpha);
    this.markTex.setVisible(true);
    this.markAlpha = Math.min(1, alpha + 0.2);
    for (const n of this.names) n.setAlpha(Math.min(1, alpha + 0.2));
    for (const n of this.friendNames.values()) n.setAlpha(Math.min(1, alpha + 0.2));
    if ((this.acc += delta) < MARK_MS) return;
    this.acc = 0;
    this.drawMarks(world, mode);
  }

  /**
   * 칸 하나를 몇 px로 (정수라 선명):
   * 작게는 폭 150px쯤(2~8px, 화면 폭의 35%를 넘지 않게), 크게는 화면의 80%쯤에 들어가게 (3~10px)
   */
  private tileSize(map: TiledMap, mode: MinimapMode, v: MinimapLayout): number {
    if (mode === 'corner') {
      // 게임 배율이 크면(큰 화면) 지도도 같이 크게: 2배 화면 150px, 4배 300px
      const want = Math.round((75 * Math.max(2, v.zoom)) / map.width);
      const room = Math.floor((v.width * 0.35) / map.width);
      return Math.max(2, Math.min(8, want, room));
    }
    const fit = Math.floor(Math.min((v.width * 0.82) / map.width, (v.height * 0.72) / map.height));
    return Math.max(3, Math.min(10, fit));
  }

  private rebuild(world: WorldScene, mode: MinimapMode, t: number) {
    const map = world.mapData;
    this.t = t;
    this.kinds = mapKinds(map, world.grid);
    const border = mode === 'corner' ? 2 : 0;
    const w = map.width * t + border;
    const h = map.height * t + border;
    if (!this.tex) {
      if (this.hud.textures.exists(TEX)) this.hud.textures.remove(TEX);
      this.tex = this.hud.textures.createCanvas(TEX, w, h);
    } else this.tex.setSize(w, h);
    const tex = this.tex;
    if (!tex) return;
    if (mode === 'corner') paintCorner(tex.context, map, this.kinds, t);
    else paintOverlay(tex.context, map, world.grid, this.kinds, t);
    tex.refresh();
    this.img.setTexture(TEX);
    this.builtFor = { map, grid: world.grid, mode, t };
    this.makeNames(world, mode);
    this.acc = MARK_MS;
  }

  /** 자리: 작게는 오른쪽 위(단추를 피해서), 크게는 화면 가운데 */
  private place(mode: MinimapMode, v: MinimapLayout) {
    const w = this.img.width;
    const h = this.img.height;
    let x: number;
    let y: number;
    if (mode === 'overlay') {
      x = Math.round((v.width - w) / 2);
      y = Math.round((v.height - h) / 2);
    } else if (isTouchDevice()) {
      if (v.height <= 520) {
        // 휴대폰 가로: 오른쪽은 단추 줄·조작 버튼 → 왼쪽 위 글 아래
        x = Math.round(12 + v.safe.left);
        y = Math.round(v.hudBottom + 8);
      } else {
        // 휴대폰 세로: 왼쪽 아래 조이스틱 바로 위 (오른쪽 위 단추 줄 아래 화면 1/3쯤에 떠서
        // 주민·사람 이름표를 가리던 것). 자리가 모자라면 예전처럼 단추 줄(약 230px) 아래 오른쪽
        x = Math.round(12 + v.safe.left);
        y = Math.round(v.height - v.safe.bottom - TOUCH_STICK_TOP - 8 - h);
        if (y < Math.max(v.hudBottom, 240 + v.safe.top) + 8) {
          x = Math.round(v.width - 12 - v.safe.right - w);
          y = Math.round(240 + v.safe.top);
        }
      }
    } else {
      // PC: 오른쪽 위 (좁은 창은 위쪽 단추 줄 아래)
      x = Math.round(v.width - 12 - v.safe.right - w);
      y = Math.round((v.width <= 760 ? 48 : 8) + v.safe.top);
    }
    // 오른쪽 위 지도가 왼쪽 위 HUD 글과 겹치면 글 아래로
    if (mode === 'corner' && x < v.hudRight + 8 && y < v.hudBottom + 8)
      y = Math.round(v.hudBottom + 8);
    if (x !== this.img.x || y !== this.img.y) {
      const dx = x - this.img.x;
      const dy = y - this.img.y;
      this.img.setPosition(x, y);
      for (const n of this.names) n.setPosition(n.x + dx, n.y + dy);
      this.acc = MARK_MS;
    }
    const border = mode === 'corner' ? 1 : 0;
    this.ox = x + border;
    this.oy = y + border;
  }

  /** 작은 지도가 화면 아래 반쪽(휴대폰 세로: 조이스틱 위)에 떠 있으면 그 위 끝 y, 아니면 null — 알림이 피해 가게 */
  lowTop(screenHeight: number): number | null {
    if (!this.img.visible || minimapPrefs.mode !== 'corner') return null;
    return this.img.y > screenHeight / 2 ? this.img.y : null;
  }

  /** 월드 px → 지도 위 화면 px */
  private at(px: number, py: number): [number, number] {
    const k = this.t / TILE_SIZE;
    return [this.ox + Math.round(px * k), this.oy + Math.round(py * k)];
  }

  private drawMarks(world: WorldScene, mode: MinimapMode) {
    const g = this.marks.clear();
    const t = this.t;
    const tile = (p: { tileX: number; tileY: number }) =>
      this.at((p.tileX + 0.5) * TILE_SIZE, (p.tileY + 0.5) * TILE_SIZE);
    // 출구 (민트색 칸): 포털 자리 그대로
    for (const p of world.info.portals) {
      const [x, y] = this.at(p.x, p.y);
      const [x2, y2] = this.at(p.x + p.width, p.y + p.height);
      g.fillStyle(C.ink, 1).fillRect(
        x - 1,
        y - 1,
        Math.max(2, x2 - x) + 2,
        Math.max(2, y2 - y) + 2,
      );
      g.fillStyle(C.exit, 1).fillRect(x, y, Math.max(2, x2 - x), Math.max(2, y2 - y));
    }
    const r = Math.max(2, Math.round(t * 0.7));
    // 가게 (노란 동그라미)
    const shops = SHOP_POINTS.map((k) => world.info.points[k]);
    if (world.merchantHere()) shops.push(world.info.points.npc_merchant);
    for (const p of shops) {
      if (!p) continue;
      const [x, y] = tile(p);
      g.fillStyle(C.ink, 1).fillCircle(x, y, r + 1);
      g.fillStyle(C.shop, 1).fillCircle(x, y, r);
    }
    // 쓰는 곳 (작은 네모): 게시판·우편함·작업대·출하함 …
    const s = Math.max(2, Math.round(t * 0.9));
    for (const k of SPOT_POINTS) {
      const p = world.info.points[k];
      if (!p) continue;
      const [x, y] = tile(p);
      g.fillStyle(C.ink, 1).fillRect(x - s / 2 - 1, y - s / 2 - 1, s + 2, s + 2);
      g.fillStyle(C.spot, 1).fillRect(x - s / 2, y - s / 2, s, s);
    }
    // 주민 (분홍 마름모)
    const d = Math.max(3, Math.round(t * 0.9));
    for (const p of world.spawnView.residents()) {
      const [x, y] = this.at(p.x, p.y);
      g.fillStyle(C.ink, 1).fillTriangle(x, y - d - 1, x + d + 1, y, x - d - 1, y);
      g.fillTriangle(x, y + d + 1, x + d + 1, y, x - d - 1, y);
      g.fillStyle(C.resident, 1).fillTriangle(x, y - d, x + d, y, x - d, y);
      g.fillTriangle(x, y + d, x + d, y, x - d, y);
    }
    // 다른 사람 (하늘색 네모), 친구 (주황 하트, 크게 모드는 이름도), 차단한 사람은 빼고
    const o = Math.max(2, Math.round(t * 0.8));
    const h = Math.max(3, Math.round(t * 0.9));
    const shown = new Set<string>();
    for (const rem of world.remotes.values()) {
      const name = rem.sprite.getData('name') as string;
      if (!rem.sprite.visible || people.blocked.has(name)) continue;
      const [x, y] = this.at(rem.sprite.x, rem.sprite.y + FEET_DY);
      if (!people.friends.has(name)) {
        g.fillStyle(C.ink, 1).fillRect(x - o / 2 - 1, y - o / 2 - 1, o + 2, o + 2);
        g.fillStyle(C.other, 1).fillRect(x - o / 2, y - o / 2, o, o);
        continue;
      }
      heart(g, x, y, h + 1, C.ink);
      heart(g, x, y, h, C.friend);
      if (mode === 'overlay') {
        shown.add(name);
        this.friendLabel(name).setPosition(x + h + 3, y);
      }
    }
    for (const [name, label] of this.friendNames)
      if (!shown.has(name)) {
        label.destroy();
        this.friendNames.delete(name);
      }
    // 나 (크림색 화살표, 보는 쪽으로). 맨 위에
    const [mx, my] = this.at(world.curr.x, world.curr.y);
    const m = Math.max(4, Math.round(t * (mode === 'overlay' ? 1.3 : 1.8)));
    const tri = arrow(mx, my, m, world.facing);
    const out = arrow(mx, my, m + 2, world.facing);
    g.fillStyle(C.ink, 1).fillTriangle(...out);
    g.fillStyle(C.me, 1).fillTriangle(...tri);
    this.bakeMarks();
  }

  /** 지도 그림(+둘레 여유) 크기의 RenderTexture에 표시를 구움 */
  private bakeMarks() {
    const x = this.img.x - MARK_PAD;
    const y = this.img.y - MARK_PAD;
    // Phaser는 RenderTexture 크기를 짝수로 올림 → 같은 값으로 비교해야 매번 새로 만들지 않음
    const even = (n: number) => Math.max(2, Math.ceil(n / 2) * 2);
    const w = even(this.img.width + MARK_PAD * 2);
    const h = even(this.img.height + MARK_PAD * 2);
    let rt = this.markTex;
    if (rt.width !== w || rt.height !== h) {
      // resize()한 RenderTexture는 Phaser 3.90에서 그린 것이 보이지 않음 (재 봄) → 크기가 바뀌면 새로 만듦
      const { visible } = rt;
      rt.destroy();
      rt = this.markTex = this.hud.add
        .renderTexture(0, 0, w, h)
        .setOrigin(0, 0)
        .setDepth(-0.4)
        .setVisible(visible);
    }
    rt.setPosition(x, y);
    rt.clear();
    this.marks.setAlpha(this.markAlpha);
    rt.draw(this.marks, -x, -y);
  }

  /** 크게 모드: 출구마다 갈 곳 이름 (작게는 칸이 작아서 이름 없음) */
  private makeNames(world: WorldScene, mode: MinimapMode) {
    this.clearNames();
    if (mode !== 'overlay') return;
    const seen = new Set<string>();
    for (const p of world.info.portals) {
      if (seen.has(p.targetMap)) continue;
      seen.add(p.targetMap);
      // 이미지 왼쪽 위 기준 (place가 옮김)
      const k = this.t / TILE_SIZE;
      const cx = (p.x + p.width / 2) * k;
      const cy = (p.y + p.height / 2) * k;
      const mw = world.mapData.width * this.t;
      const mh = world.mapData.height * this.t;
      // 가장자리 출구는 이름을 안쪽으로
      const ox = cx < mw * 0.15 ? 0 : cx > mw * 0.85 ? 1 : 0.5;
      const oy = cy < mh * 0.15 ? 0 : cy > mh * 0.85 ? 1 : 0.5;
      const label = this.hud.add
        .text(
          this.img.x + cx + (0.5 - ox) * 8,
          this.img.y + cy + (0.5 - oy) * 8,
          MAP_NAMES[p.targetMap],
          {
            fontFamily: WORLD_FONT,
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#8fe3b0',
            stroke: '#1b2430',
            strokeThickness: 3,
          },
        )
        .setOrigin(ox, oy)
        .setDepth(-0.3);
      this.names.push(label);
    }
  }

  private clearNames() {
    for (const n of this.names) n.destroy();
    this.names = [];
    for (const n of this.friendNames.values()) n.destroy();
    this.friendNames.clear();
  }

  /** 친구 이름 글 (없으면 만듦) */
  private friendLabel(name: string) {
    let label = this.friendNames.get(name);
    if (!label) {
      label = this.hud.add
        .text(0, 0, name, {
          fontFamily: WORLD_FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#ffc89a',
          stroke: '#1b2430',
          strokeThickness: 3,
        })
        .setOrigin(0, 0.5)
        .setDepth(-0.3);
      this.friendNames.set(name, label);
    }
    return label;
  }
}

/** 크게 모드를 가릴 창인지 (설정 창은 진하기를 바꾸며 바로 보게 둠) */
function coversMap(panel: HTMLElement | null): boolean {
  return !!panel && !panel.classList.contains('sound-panel');
}

/** (x, y)를 가운데로 보는 쪽을 가리키는 삼각형 */
function arrow(
  x: number,
  y: number,
  m: number,
  facing: Facing,
): [number, number, number, number, number, number] {
  switch (facing) {
    case 'up':
      return [x, y - m, x + m, y + m * 0.8, x - m, y + m * 0.8];
    case 'down':
      return [x, y + m, x + m, y - m * 0.8, x - m, y - m * 0.8];
    case 'left':
      return [x - m, y, x + m * 0.8, y - m, x + m * 0.8, y + m];
    default:
      return [x + m, y, x - m * 0.8, y - m, x - m * 0.8, y + m];
  }
}

/** 하트 (친구): 위에 동그라미 둘 + 아래 세모. h = 가로 반지름 */
function heart(g: Phaser.GameObjects.Graphics, x: number, y: number, h: number, color: number) {
  const r = h / 2;
  g.fillStyle(color, 1)
    .fillCircle(x - r, y - r * 0.4, r)
    .fillCircle(x + r, y - r * 0.4, r)
    .fillTriangle(x - h, y - r * 0.1, x + h, y - r * 0.1, x, y + h);
}
