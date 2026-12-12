// 월드 화면 공통: 상태 모양·상수·작은 도우미. WorldScene.ts에서 나눔
import Phaser from 'phaser';
import { type DecorKind, type Facing, type MapId } from '@mmo/shared';
import { DIRECTIONS } from './PreloadScene.ts';
import { type FarmTileState } from '../world/farmView.ts';
import { type DecorState } from '../world/decorView.ts';
import { type SpawnState } from '../world/spawnView.ts';

export interface WorldData {
  map: MapId;
  /** 포털을 타고 온 맵. 도착 위치는 서버와 같은 규칙(arrivalTile)으로 계산 */
  from?: MapId;
  facing?: Facing;
  /** farm: 주인 계정 id (없으면 내 농장). 친구 농장 방문 때 */
  owner?: string;
  /** farm: 그 농장의 섬 시드 (island.ts). 모르면 들어간 뒤 룸이 알려 준 섬으로 다시 그림 */
  island?: string;
  /** house: 그 집의 단계 (houseLevel.ts). 모르면 0으로 그리고 룸이 알려 준 단계로 다시 그림 */
  houseLevel?: number;
}

/** 서버가 보내는 플레이어 상태 (packages/server/src/rooms/MapRoom.ts의 Player) */
export interface PlayerState {
  name: string;
  look: number;
  /** 입은 옷 (encodeOutfit 문자열) */
  outfit: string;
  x: number;
  y: number;
  facing: string;
  moving: boolean;
  /** 얼음 위 미끄러지는 속도 (shared ice.ts) */
  vx?: number;
  vy?: number;
  seq: number;
  /** 모닥불 옆에 앉아 있음 (서버 features/campfireSit.ts) */
  seated?: boolean;
  energy: number;
  energyMax: number;
  water: number;
  /** 숙련도 Lv10 칭호 (없으면 빈 글) */
  title?: string;
}

/** 이름표: 이름, 칭호가 있으면 아래 줄에 */
export const nameText = (p: { name: string; title?: string }) =>
  p.title ? `${p.name}\n« ${p.title} »` : p.name;

/** HUD가 읽는 내 상태 (registry 'me') */
export interface MeStatus {
  energy: number;
  water: number;
}

/** HUD가 읽는 오늘 날짜·날씨 (registry 'world') */
export interface WorldStatus {
  day: number;
  weather: string;
  /** 오늘 하늘 일: 'rainbow' | 'fog' | '' (shared sky.ts) */
  sky: string;
}

/** 캐릭터 그림(16×32, art/character.ts) 중심은 발 위치보다 13.5px 위 (그림 발밑 = 발 위치 + 2.5px) */
export const FEET_DY = 13.5;
/** 이름표 아랫변: 그림 중심에서 이만큼 위 (머리·모자 바로 위) */
export const NAME_DY = 15;
/** 머리 위 (말풍선·이모트·낚시 느낌표): 그림 중심에서 이만큼 위 */
export const HEAD_DY = 23;
/** 말풍선이 떠 있는 시간 */
export const CAMERA_DEADZONE = { w: 24, h: 16 };
/** 도구 쿨다운이 이만큼 남았을 때 누르면 기억했다가 끝나는 순간 실행 */
export const ACT_BUFFER_MS = 150;
/** 낚시 결과를 보낸 뒤 판정을 이만큼 기다림 (안 오면 그만 — 걷기·사용이 막힌 채 남지 않게) */
export const FISH_RESULT_TIMEOUT_MS = 8000;
export const BUBBLE_MS = 5000;
export const EMOTE_MS = 2200;

/** 다른 플레이어는 이만큼 과거 시점을 보간해서 그림 (서버 2틱 분량) */
export const INTERP_DELAY_MS = 100;
/** 예측 위치와 서버 위치 차이가 이보다 크면 보간 없이 바로 맞춤 */
export const SNAP_DISTANCE = 32;

export type KeyName = 'up' | 'down' | 'left' | 'right';

export interface Snapshot {
  t: number;
  x: number;
  y: number;
}

export interface Remote {
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  snaps: Snapshot[];
  facing: Facing;
  moving: boolean;
  /** 모닥불 옆에 앉아 있음 */
  seated: boolean;
  /** 입은 옷 코드 (텍스처·애니메이션 이름) */
  skin: string;
}

/** 이 화면에서 쓰는 상태 콜백만 (서버 스키마 클래스를 클라이언트에 두지 않으려고) */
export interface StateCallbacks {
  onAdd(prop: 'players', cb: (p: PlayerState, id: string) => void): () => void;
  onAdd(prop: 'tiles', cb: (t: FarmTileState, key: string) => void): () => void;
  onAdd(prop: 'decor', cb: (d: DecorState, key: string) => void): () => void;
  onAdd(prop: 'spawns', cb: (s: SpawnState, id: string) => void): () => void;
  onRemove(prop: 'players', cb: (p: PlayerState, id: string) => void): () => void;
  onRemove(prop: 'tiles', cb: (t: FarmTileState, key: string) => void): () => void;
  onRemove(prop: 'decor', cb: (d: DecorState, key: string) => void): () => void;
  onRemove(prop: 'spawns', cb: (s: SpawnState, id: string) => void): () => void;
  onChange(
    instance: PlayerState | FarmTileState | SpawnState | DecorState,
    cb: () => void,
  ): () => void;
  listen(
    prop:
      | 'day'
      | 'weather'
      | 'sky'
      | 'lanterns'
      | 'seasonLanterns'
      | 'leafTonight'
      | 'ownerName'
      | 'wall'
      | 'floor'
      | 'island'
      | 'ownerAway'
      | 'goldenWarp'
      | 'goldenUntil'
      | 'islandStars'
      | 'islandPoints'
      | 'houseLevel'
      | 'houseBuilding'
      | 'houseRaised'
      | 'houseLook'
      | 'plateText',
    cb: () => void,
    immediate?: boolean,
  ): () => void;
}

export const asFacing = (v: string): Facing =>
  (DIRECTIONS as readonly string[]).includes(v) ? (v as Facing) : 'down';

/** 집 안 불빛 가구: [종류, 아래쪽 끝에서 불까지(px), 크기] */
export const FURNITURE_LIGHTS: readonly [DecorKind, number, number][] = [
  ['floor_lamp', 26, 1.2],
  ['wood_stove', 11, 1],
  ['shell_lamp', 18, 0.9],
  ['pumpkin_lamp', 7, 0.9],
  ['fireplace', 9, 1.6],
  ['paper_lantern', 14, 0.9],
  // 이야기 꾸밈 (residentTales2.ts·townStory3.ts)
  ['tale2_brazier', 7, 0.7],
  ['tale2_signal', 8, 0.8],
  ['season_lantern', 10, 0.9],
  ['leaf_garland', 9, 0.7],
];
