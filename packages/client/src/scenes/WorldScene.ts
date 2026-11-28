import Phaser from 'phaser';
import { Callbacks, type Room } from '@colyseus/sdk';
import {
  CLOSE_CODE,
  MAP_LAYERS,
  MESSAGE,
  PROTOCOL_VERSION,
  TICK_MS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  arrivalTile,
  decodeInput,
  encodeInput,
  mapInfo,
  pixelZoom,
  portalAt,
  stepMove,
  tileCenter,
  type Facing,
  type MapId,
  type MapInfo,
  type MoveInput,
  type MoveMessage,
  type SessionInfo,
  type Vec,
} from '@mmo/shared';
import { DIRECTIONS, idleFrame, walkAnim } from './PreloadScene.ts';
import { joinMap, type MapConnection, type NetStatus } from '../network.ts';
import { logout, showMessage } from '../ui/auth.ts';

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
interface PlayerCallbacks {
  onAdd(prop: 'players', cb: (p: PlayerState, id: string) => void): () => void;
  onRemove(prop: 'players', cb: (p: PlayerState, id: string) => void): () => void;
  onChange(instance: PlayerState, cb: () => void): () => void;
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
  private session!: SessionInfo;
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
  }

  private fixedTick() {
    const input = this.readInput();
    const bits = encodeInput(input);
    this.prev = { ...this.curr };
    // 키를 누르고 있을 때와, 손을 뗀 첫 틱(멈춤을 알리려고)만 계산·전송
    if (bits !== 0 || this.lastBits !== 0) {
      const r = stepMove(this.info.grid, this.curr, input, TICK_MS / 1000);
      this.curr = { x: r.x, y: r.y };
      if (r.facing) this.facing = r.facing;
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
    const $ = Callbacks.get(room) as unknown as PlayerCallbacks;
    $.onAdd('players', (p: PlayerState, id: string) => {
      if (id === me) {
        // 처음 받은 위치로 바로 옮김 (로그인하면 저장된 위치에서 시작)
        this.prev = { x: p.x, y: p.y };
        this.curr = { x: p.x, y: p.y };
        this.facing = asFacing(p.facing);
        this.look = p.look;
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
    this.pending = this.pending.filter((m) => m.seq > p.seq);
    let pos: Vec = { x: p.x, y: p.y };
    for (const m of this.pending)
      pos = stepMove(this.info.grid, pos, decodeInput(m.input), TICK_MS / 1000);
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
