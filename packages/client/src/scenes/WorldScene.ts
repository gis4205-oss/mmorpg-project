import Phaser from 'phaser';
import { Callbacks, type Room } from '@colyseus/sdk';
import {
  CLOSE_CODE,
  INTERACT_RANGE,
  MAP_LAYERS,
  MESSAGE,
  PROTOCOL_VERSION,
  TICK_MS,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  arrivalTile,
  decodeInput,
  encodeInput,
  inToolRange,
  mapInfo,
  pixelZoom,
  portalAt,
  stepMove,
  tileCenter,
  toGameTime,
  walkSpeedFor,
  type BuyMessage,
  type ClockMessage,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type Facing,
  type MapId,
  type MapInfo,
  type MoveInput,
  type MoveMessage,
  type NoticeMessage,
  type SellMessage,
  type SessionInfo,
  type UseToolMessage,
  type Vec,
} from '@mmo/shared';
import { DIRECTIONS, idleFrame, walkAnim } from './PreloadScene.ts';
import { joinMap, type MapConnection, type NetStatus } from '../network.ts';
import { logout, showMessage } from '../ui/auth.ts';
import { FarmView, type FarmTileState } from '../world/farmView.ts';
import { InventoryUI } from '../ui/inventory.ts';
import { TradePanel, type TradeMode } from '../ui/trade.ts';

export interface WorldData {
  map: MapId;
  /** 포털을 타고 온 맵. 도착 위치는 서버와 같은 규칙(arrivalTile)으로 계산 */
  from?: MapId;
  facing?: Facing;
}

/** 서버가 보내는 플레이어 상태 (packages/server/src/rooms/MapRoom.ts의 Player) */
interface PlayerState {
  name: string;
  look: number;
  x: number;
  y: number;
  facing: string;
  moving: boolean;
  seq: number;
  energy: number;
  water: number;
}

/** HUD가 읽는 내 상태 (registry 'me') */
export interface MeStatus {
  energy: number;
  water: number;
}

/** HUD가 읽는 오늘 날짜·날씨 (registry 'world') */
export interface WorldStatus {
  day: number;
  weather: string;
}

/** 스프라이트 중심은 발 위치보다 5.5px 위 (16px 그림의 발밑 상자 중심) */
const FEET_DY = 5.5;
/** 다른 플레이어는 이만큼 과거 시점을 보간해서 그림 (서버 2틱 분량) */
const INTERP_DELAY_MS = 100;
/** 예측 위치와 서버 위치 차이가 이보다 크면 보간 없이 바로 맞춤 */
const SNAP_DISTANCE = 32;

type KeyName = 'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd';

interface Snapshot {
  t: number;
  x: number;
  y: number;
}

interface Remote {
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  snaps: Snapshot[];
  facing: Facing;
  moving: boolean;
  look: number;
}

/** 이 화면에서 쓰는 상태 콜백만 (서버 스키마 클래스를 클라이언트에 두지 않으려고) */
interface StateCallbacks {
  onAdd(prop: 'players', cb: (p: PlayerState, id: string) => void): () => void;
  onAdd(prop: 'tiles', cb: (t: FarmTileState, key: string) => void): () => void;
  onRemove(prop: 'players', cb: (p: PlayerState, id: string) => void): () => void;
  onRemove(prop: 'tiles', cb: (t: FarmTileState, key: string) => void): () => void;
  onChange(instance: PlayerState | FarmTileState, cb: () => void): () => void;
  listen(prop: 'day' | 'weather', cb: () => void, immediate?: boolean): () => void;
}

const asFacing = (v: string): Facing =>
  (DIRECTIONS as readonly string[]).includes(v) ? (v as Facing) : 'down';

export class WorldScene extends Phaser.Scene {
  private mapId!: MapId;
  private info!: MapInfo;
  private keys!: Record<KeyName, Phaser.Input.Keyboard.Key>;

  // 내 캐릭터 (예측)
  private sprite!: Phaser.GameObjects.Sprite;
  private label!: Phaser.GameObjects.Text;
  private prev: Vec = { x: 0, y: 0 };
  private curr: Vec = { x: 0, y: 0 };
  private facing: Facing = 'down';
  private moving = false;
  private look = 0;
  private energy = 150;
  private session!: SessionInfo;
  // 농장
  private farmView!: FarmView;
  private inv!: InventoryUI;
  private trade!: TradePanel;
  /** 상호작용 지점 (잡화점 주인·출하함)과 머리 위 "E" 안내 */
  private spots: {
    mode: TradeMode;
    tileX: number;
    tileY: number;
    hint: Phaser.GameObjects.Text;
  }[] = [];
  private target!: Phaser.GameObjects.Rectangle;
  private lastToolAt = 0;
  /** 마우스가 게임 화면 위에서 움직였으면 true → 마우스 아래 칸을 겨냥. 걷기 키를 누르면 false(바라보는 칸) */
  private aiming = false;
  private lastBits = 0;
  private seq = 0;
  private pending: MoveMessage[] = [];
  private acc = 0;
  /** 서버가 내 위치를 알려 주기 전(또는 연결 실패 전)에는 움직이지 않음 → 시작 위치가 어긋나지 않게 */
  private ready = false;
  private leaving = false;
  /** create가 불릴 때마다 증가. 이전 맵의 늦게 도착한 연결을 버리는 데 씀 */
  private generation = 0;

  // 네트워크
  private room: Room | null = null;
  private remotes = new Map<string, Remote>();

  constructor() {
    super('world');
  }

  create(data: WorldData) {
    this.mapId = data.map;
    const generation = ++this.generation;
    this.info = mapInfo(data.map);
    this.ready = false;
    this.leaving = false;
    this.acc = 0;
    this.seq = 0;
    this.lastBits = 0;
    this.pending = [];
    this.room = null;
    this.remotes = new Map();

    const map = this.make.tilemap({ key: data.map });
    const tiles = map.addTilesetImage('tiles', 'tiles');
    if (!tiles) throw new Error('tiles 타일셋을 찾을 수 없음');
    const layerNames = [...map.layers.map((l) => l.name), ...map.objects.map((o) => o.name)];
    for (const name of MAP_LAYERS) {
      if (!layerNames.includes(name)) throw new Error(`${data.map} 맵에 ${name} 레이어가 없음`);
    }
    map.createLayer('ground', tiles);
    map.createLayer('decor', tiles);
    // collision 레이어는 그리지 않음. 충돌 계산은 @mmo/shared의 stepMove가 함

    this.session = this.registry.get('session') as SessionInfo;
    this.look = this.session.character?.look ?? 0;
    // 임시 시작 위치. 로그인 직후에는 서버가 저장된 위치를 알려 주면 그리로 옮김
    const start = tileCenter(arrivalTile(data.map, data.from));
    this.prev = { ...start };
    this.curr = { ...start };
    this.facing = data.facing ?? 'down';
    this.moving = false;
    this.sprite = this.add.sprite(
      start.x,
      start.y - FEET_DY,
      'player',
      idleFrame(this.look, this.facing),
    );
    this.sprite.setVisible(false);
    this.label = this.nameLabel(this.session.character?.name ?? '', '#fff6c8').setVisible(false);

    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = this.input.keyboard!.addKeys({
      up: K.UP,
      down: K.DOWN,
      left: K.LEFT,
      right: K.RIGHT,
      w: K.W,
      a: K.A,
      s: K.S,
      d: K.D,
    }) as Record<KeyName, Phaser.Input.Keyboard.Key>;

    // 농장: 칸 그리기, 도구가 닿을 칸 테두리 (마우스 아래 칸 또는 바라보는 칸)
    this.farmView = new FarmView(this);
    this.createUi();
    this.target = this.add
      .rectangle(0, 0, TILE_SIZE, TILE_SIZE)
      .setStrokeStyle(1, 0xffffff, 0.8)
      .setDepth(0.4)
      .setVisible(false);
    const kb = this.input.keyboard!;
    // 1~0: 툴바 칸, I: 가방, E: 잡화점 주인·출하함
    const toolKeys = [
      'ONE',
      'TWO',
      'THREE',
      'FOUR',
      'FIVE',
      'SIX',
      'SEVEN',
      'EIGHT',
      'NINE',
      'ZERO',
    ];
    toolKeys.forEach((name, i) => {
      kb.on('keydown-' + name, () => {
        this.inv.select(i);
        this.registry.set('selectedSlot', i);
      });
    });
    kb.on('keydown-I', () => this.inv.toggleBag());
    kb.on('keydown-E', () => this.interact());
    // 스페이스 = 테두리로 보이는 칸, 클릭 = 누른 칸 (닿는 거리면 테두리 칸과 같음)
    kb.on('keydown-SPACE', () => {
      const t = this.targetTile();
      this.useTool(t.x, t.y);
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, () => (this.aiming = true));
    this.input.on(Phaser.Input.Events.GAME_OUT, () => (this.aiming = false));
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      if (!pointer.leftButtonDown()) return;
      this.aiming = true;
      const t = this.pointerTile(pointer);
      this.useTool(t.x, t.y);
    });
    // HUD의 개발 명령 입력창에서 보낸 명령
    const onDev = (command: string) => this.room?.send(MESSAGE.dev, { command });
    this.game.events.on('dev-command', onDev);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.game.events.off('dev-command', onDev),
    );

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.info.widthPx, this.info.heightPx);
    cam.startFollow(this.sprite, true);
    cam.setRoundPixels(true);
    this.applyZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
      void this.room?.leave();
      this.room = null;
    });
    cam.fadeIn(150);

    this.registry.set('map', data.map);
    this.setNet({ state: 'connecting', players: 0 });
    joinMap(this.session, data.map, data.from).then(
      (conn) => this.attach(conn, generation),
      (err: unknown) => {
        if (generation !== this.generation) return;
        // 토큰이 만료되었거나 계정이 없으면 다시 로그인
        if ((err as { code?: number }).code === 401) return logout();
        console.warn('서버 연결 실패 → 오프라인으로 걷기 (저장 안 됨)', err);
        this.setNet({ state: 'offline', players: 0 });
        this.showSelf();
      },
    );
  }

  override update(_time: number, delta: number) {
    if (this.ready && !this.leaving) {
      // 고정 간격(50ms)으로 계산 → 서버와 같은 결과. 화면은 두 틱 사이를 보간해서 60fps로 부드럽게
      this.acc += Math.min(delta, 250);
      while (this.acc >= TICK_MS && !this.leaving) {
        this.fixedTick();
        this.acc -= TICK_MS;
      }
    }
    const alpha = this.leaving ? 1 : this.acc / TICK_MS;
    const x = this.prev.x + (this.curr.x - this.prev.x) * alpha;
    const y = this.prev.y + (this.curr.y - this.prev.y) * alpha;
    this.place(this.sprite, this.label, x, y);
    this.animate(this.sprite, this.look, this.facing, this.moving);

    this.renderRemotes(performance.now() - INTERP_DELAY_MS);
    this.updateTarget();
    this.updateSpots();
  }

  private fixedTick() {
    const input = this.readInput();
    const bits = encodeInput(input);
    this.prev = { ...this.curr };
    // 키를 누르고 있을 때와, 손을 뗀 첫 틱(멈춤을 알리려고)만 계산·전송
    if (bits !== 0 || this.lastBits !== 0) {
      const r = stepMove(
        this.info.grid,
        this.curr,
        input,
        TICK_MS / 1000,
        walkSpeedFor(this.energy),
      );
      this.curr = { x: r.x, y: r.y };
      if (r.facing) this.facing = r.facing;
      if (bits !== 0) this.aiming = false;
      this.moving = r.moving;
      if (this.room) {
        const msg: MoveMessage = { seq: ++this.seq, input: bits };
        this.pending.push(msg);
        this.room.send(MESSAGE.move, msg);
      }
    }
    this.lastBits = bits;

    const portal = portalAt(this.info.portals, this.curr);
    if (portal) this.travel({ map: portal.targetMap, from: this.mapId, facing: this.facing });
  }

  private readInput(): MoveInput {
    const k = this.keys;
    return {
      up: k.up.isDown || k.w.isDown,
      down: k.down.isDown || k.s.isDown,
      left: k.left.isDown || k.a.isDown,
      right: k.right.isDown || k.d.isDown,
    };
  }

  // ── 서버 연결 ─────────────────────────────────────────

  private attach({ room, welcome }: MapConnection, generation: number) {
    // 연결되는 사이에 다른 맵으로 이동했으면 이 룸은 버림
    if (generation !== this.generation || this.leaving) {
      void room.leave();
      return;
    }
    if (welcome.protocolVersion !== PROTOCOL_VERSION) {
      void room.leave();
      this.setNet({ state: 'version', players: 0 });
      return;
    }
    this.room = room;
    this.registry.set('clock', {
      worldEpochMs: welcome.worldEpochMs,
      clockOffsetMs: welcome.serverTimeMs - Date.now(),
    });
    this.setNet({ state: 'online', db: welcome.db });

    const me = room.sessionId;
    const $ = Callbacks.get(room) as unknown as StateCallbacks;
    const state = room.state as { day: number; weather: string };
    $.onAdd('players', (p: PlayerState, id: string) => {
      if (id === me) {
        // 처음 받은 위치로 바로 옮김 (로그인하면 저장된 위치에서 시작)
        this.prev = { x: p.x, y: p.y };
        this.curr = { x: p.x, y: p.y };
        this.facing = asFacing(p.facing);
        this.look = p.look;
        this.updateMe(p);
        $.onChange(p, () => this.reconcile(p));
        this.showSelf();
      } else {
        this.addRemote(id, p);
        $.onChange(p, () => this.pushSnapshot(id, p));
      }
      this.setNet({ players: this.remotes.size + 1 });
    });
    $.onRemove('players', (_p: PlayerState, id: string) => {
      this.removeRemote(id);
      this.setNet({ players: this.remotes.size + 1 });
    });
    $.onAdd('tiles', (t: FarmTileState) => {
      this.farmView.set(t);
      $.onChange(t, () => this.farmView.set(t));
    });
    $.onRemove('tiles', (t: FarmTileState) => this.farmView.remove(t.x, t.y));
    const onWorld = () => {
      this.registry.set('world', { day: state.day, weather: state.weather } satisfies WorldStatus);
    };
    $.listen('day', onWorld, true);
    $.listen('weather', onWorld, true);
    room.onMessage(MESSAGE.notice, (n: NoticeMessage) => this.game.events.emit('notice', n));
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => this.inv.setFull(m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => this.inv.applyUpdate(m));
    // 핸들러를 등록한 뒤 인벤토리를 요청 (입장 직후 서버가 보낸 것은 놓쳤을 수 있음)
    room.send(MESSAGE.inventory);
    room.onMessage(MESSAGE.clock, (c: ClockMessage) => {
      this.registry.set('clock', {
        worldEpochMs: welcome.worldEpochMs,
        clockOffsetMs: c.serverTimeMs - Date.now(),
      });
    });
    room.onLeave((code: number) => {
      if (this.room !== room) return;
      this.room = null;
      this.pending = [];
      for (const id of [...this.remotes.keys()]) this.removeRemote(id);
      this.setNet({ state: 'lost', players: 0 });
      const message =
        code === CLOSE_CODE.duplicateLogin
          ? '다른 곳에서 같은 계정으로 접속해서 이 화면의 연결을 끊었습니다.'
          : '서버와 연결이 끊겼습니다. 마지막 위치는 저장되어 있어요.';
      void showMessage(message, '다시 접속').then(() => location.reload());
    });
  }

  /** 인벤토리·상점 창(HTML)과 잡화점 주인·출하함 */
  private createUi() {
    this.inv = new InventoryUI((from, to) => this.room?.send(MESSAGE.moveItem, { from, to }));
    this.inv.select((this.registry.get('selectedSlot') as number | undefined) ?? 0);
    const req = () => crypto.randomUUID();
    this.trade = new TradePanel(this.inv, {
      buy: (itemId, quantity) =>
        this.room?.send(MESSAGE.buy, { req: req(), itemId, quantity } satisfies BuyMessage),
      sell: (slot, quantity) =>
        this.room?.send(MESSAGE.sell, { req: req(), slot, quantity } satisfies SellMessage),
      ship: (slot, quantity) =>
        this.room?.send(MESSAGE.ship, { req: req(), slot, quantity } satisfies SellMessage),
    });
    this.inv.onChange = () => this.trade.refresh();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.inv.destroy();
      this.trade.destroy();
    });

    this.spots = [];
    const shop = this.info.points.npc_shop;
    if (shop) {
      const c = tileCenter(shop);
      this.add.sprite(c.x, c.y - FEET_DY, 'player', idleFrame(3, 'down')).setDepth(c.y);
      this.nameLabel('잡화점 주인', '#ffe38a')
        .setPosition(c.x, c.y - FEET_DY - 9)
        .setDepth(100000);
      this.spots.push({ mode: 'shop', ...shop, hint: this.hint(c.x, c.y - FEET_DY - 17) });
    }
    const bin = this.info.points.shipping_bin;
    if (bin) {
      const c = tileCenter(bin);
      this.spots.push({ mode: 'bin', ...bin, hint: this.hint(c.x, c.y - 10) });
    }
  }

  private hint(x: number, y: number) {
    return this.nameLabel('E', '#ffffff').setPosition(x, y).setDepth(100001).setVisible(false);
  }

  /** 지금 서 있는 곳에서 닿는 상호작용 지점 */
  private nearSpot() {
    const me = this.myTile();
    return this.spots.find(
      (p) => Math.max(Math.abs(p.tileX - me.x), Math.abs(p.tileY - me.y)) <= INTERACT_RANGE,
    );
  }

  private interact() {
    if (this.trade.mode) return this.trade.close();
    const spot = this.nearSpot();
    if (spot && this.room) this.trade.open(spot.mode, this.gameTime().season);
  }

  /** "E" 안내 표시, 멀어지면 상점 창 닫기 */
  private updateSpots() {
    const near = this.ready ? this.nearSpot() : undefined;
    for (const p of this.spots) p.hint.setVisible(p === near && !this.trade.mode);
    if (this.trade.mode && near?.mode !== this.trade.mode) this.trade.close();
  }

  private updateMe(p: PlayerState) {
    this.energy = p.energy;
    this.inv.setMe(p.energy, p.water);
    const prev = this.registry.get('me') as MeStatus | undefined;
    if (prev?.energy !== p.energy || prev?.water !== p.water) {
      this.registry.set('me', { energy: p.energy, water: p.water } satisfies MeStatus);
    }
  }

  private gameTime() {
    const clock = this.registry.get('clock') as
      { worldEpochMs: number; clockOffsetMs: number } | undefined;
    return toGameTime(Date.now() + (clock?.clockOffsetMs ?? 0), clock?.worldEpochMs ?? Date.now());
  }

  /** 내 발이 있는 칸 */
  private myTile() {
    return { x: Math.floor(this.curr.x / TILE_SIZE), y: Math.floor(this.curr.y / TILE_SIZE) };
  }

  /** 바라보는 방향 바로 앞 칸 */
  private facingTile() {
    const t = this.myTile();
    const d = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[this.facing];
    return { x: t.x + d[0]!, y: t.y + d[1]! };
  }

  /** 마우스 포인터 아래 칸 (카메라가 움직여도 맞게 매번 계산) */
  private pointerTile(pointer = this.input.activePointer) {
    const w = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return { x: Math.floor(w.x / TILE_SIZE), y: Math.floor(w.y / TILE_SIZE) };
  }

  /** 도구가 닿을 칸: 마우스로 겨냥 중이고 닿는 거리면 마우스 아래 칸, 아니면 바라보는 칸 */
  private targetTile() {
    if (this.aiming) {
      const p = this.pointerTile();
      const me = this.myTile();
      if (inToolRange(me.x, me.y, p.x, p.y)) return p;
    }
    return this.facingTile();
  }

  /** 농장에서 도구가 닿을 칸을 테두리로 표시 */
  private updateTarget() {
    const show = this.mapId === 'farm' && this.ready && !this.leaving;
    this.target.setVisible(show);
    if (!show) return;
    const t = this.targetTile();
    this.target.setPosition(t.x * TILE_SIZE + TILE_SIZE / 2, t.y * TILE_SIZE + TILE_SIZE / 2);
  }

  /** 도구 사용 요청. 결과(칸·기력)는 서버 상태로 돌아옴 */
  private useTool(x: number, y: number) {
    if (!this.room || this.leaving || this.mapId !== 'farm') return;
    const now = performance.now();
    if (now - this.lastToolAt < TOOL_COOLDOWN_MS) return;
    const me = this.myTile();
    if (!inToolRange(me.x, me.y, x, y)) {
      const notice: NoticeMessage = { text: '너무 멀어요. 2칸 안으로 다가가세요.', kind: 'error' };
      this.game.events.emit('notice', notice);
      return;
    }
    this.lastToolAt = now;
    const msg: UseToolMessage = { slot: this.inv.selected, x, y };
    this.room.send(MESSAGE.useTool, msg);
    // 도구를 쓰는 쪽을 바라보게
    const dx = x - me.x;
    const dy = y - me.y;
    if (dx !== 0 || dy !== 0) {
      this.facing =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    }
  }

  private showSelf() {
    this.sprite.setVisible(true);
    this.label.setVisible(true);
    this.ready = true;
  }

  /**
   * 서버 위치를 받으면: 서버가 아직 처리하지 않은 내 입력을 그 위에 다시 적용 → 예측 위치.
   * 예측이 맞았다면 차이 0. 틀렸으면(서버가 막았거나 입력을 버림) 서버 쪽으로 맞춤.
   */
  private reconcile(p: PlayerState) {
    this.updateMe(p);
    this.pending = this.pending.filter((m) => m.seq > p.seq);
    let pos: Vec = { x: p.x, y: p.y };
    for (const m of this.pending)
      pos = stepMove(
        this.info.grid,
        pos,
        decodeInput(m.input),
        TICK_MS / 1000,
        walkSpeedFor(this.energy),
      );
    const err = Math.hypot(pos.x - this.curr.x, pos.y - this.curr.y);
    if (err < 0.01) return;
    if (err > SNAP_DISTANCE) this.prev = { ...pos };
    this.curr = pos;
  }

  private addRemote(id: string, p: PlayerState) {
    const sprite = this.add.sprite(
      p.x,
      p.y - FEET_DY,
      'player',
      idleFrame(p.look, asFacing(p.facing)),
    );
    const label = this.nameLabel(p.name, '#ffffff');
    this.remotes.set(id, {
      sprite,
      label,
      snaps: [{ t: performance.now(), x: p.x, y: p.y }],
      facing: asFacing(p.facing),
      moving: p.moving,
      look: p.look,
    });
  }

  private pushSnapshot(id: string, p: PlayerState) {
    const r = this.remotes.get(id);
    if (!r) return;
    r.snaps.push({ t: performance.now(), x: p.x, y: p.y });
    if (r.snaps.length > 30) r.snaps.splice(0, r.snaps.length - 30);
    r.facing = asFacing(p.facing);
    r.moving = p.moving;
    r.label.setText(p.name);
  }

  private removeRemote(id: string) {
    const r = this.remotes.get(id);
    if (!r) return;
    r.sprite.destroy();
    r.label.destroy();
    this.remotes.delete(id);
  }

  /** renderTime 시점의 위치를 앞뒤 스냅샷 사이 보간으로 구함 (순간이동 방지) */
  private renderRemotes(renderTime: number) {
    for (const r of this.remotes.values()) {
      const s = r.snaps;
      let x = s[s.length - 1]!.x;
      let y = s[s.length - 1]!.y;
      for (let i = s.length - 1; i > 0; i--) {
        const a = s[i - 1]!;
        const b = s[i]!;
        if (a.t <= renderTime && renderTime <= b.t) {
          const k = b.t === a.t ? 1 : (renderTime - a.t) / (b.t - a.t);
          x = a.x + (b.x - a.x) * k;
          y = a.y + (b.y - a.y) * k;
          break;
        }
        if (i === 1 && renderTime < a.t) {
          x = a.x;
          y = a.y;
        }
      }
      // 오래된 스냅샷 정리 (보간에 필요한 2개는 남김)
      while (s.length > 2 && s[1]!.t < renderTime) s.shift();
      this.place(r.sprite, r.label, x, y);
      this.animate(r.sprite, r.look, r.facing, r.moving);
    }
  }

  // ── 그리기 도우미 ─────────────────────────────────────

  private place(
    sprite: Phaser.GameObjects.Sprite,
    label: Phaser.GameObjects.Text,
    x: number,
    y: number,
  ) {
    sprite.setPosition(x, y - FEET_DY).setDepth(y);
    label.setPosition(Math.round(x), Math.round(y - FEET_DY - 9)).setDepth(100000 + y);
  }

  private animate(
    sprite: Phaser.GameObjects.Sprite,
    look: number,
    facing: Facing,
    moving: boolean,
  ) {
    if (moving) sprite.anims.play(walkAnim(look, facing), true);
    else {
      sprite.anims.stop();
      sprite.setFrame(idleFrame(look, facing));
    }
  }

  private nameLabel(text: string, color: string) {
    const zoom = this.cameras.main.zoom;
    return this.add
      .text(0, 0, text, {
        fontFamily: 'sans-serif',
        fontSize: '6px',
        color,
        stroke: '#1b2430',
        strokeThickness: 2,
        resolution: Math.max(zoom, 2) * 2,
      })
      .setOrigin(0.5, 1);
  }

  private travel(next: WorldData) {
    if (this.leaving) return;
    this.leaving = true;
    this.moving = false;
    this.prev = { ...this.curr };
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(next));
    cam.fadeOut(150);
  }

  private setNet(patch: Partial<NetStatus>) {
    const prev = (this.registry.get('net') as NetStatus | undefined) ?? {
      state: 'connecting',
      players: 0,
      db: null,
    };
    this.registry.set('net', { ...prev, ...patch });
  }

  private applyZoom() {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(pixelZoom(width, height, VIEW_WIDTH, VIEW_HEIGHT));
  }
}
