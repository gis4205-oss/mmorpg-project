// 맵 데이터 (Tiled JSON). 클라이언트는 그리기에, 서버는 충돌·스폰·포털 판정에 같은 파일을 씀
import town from '../../maps/town.json' with { type: 'json' };
import farm from '../../maps/farm.json' with { type: 'json' };
import forest from '../../maps/forest.json' with { type: 'json' };
import deepForest from '../../maps/deep_forest.json' with { type: 'json' };
import beach from '../../maps/beach.json' with { type: 'json' };
import hill from '../../maps/hill.json' with { type: 'json' };
import marsh from '../../maps/marsh.json' with { type: 'json' };
import cave from '../../maps/cave.json' with { type: 'json' };
import cave2 from '../../maps/cave2.json' with { type: 'json' };
import cave3 from '../../maps/cave3.json' with { type: 'json' };
import house from '../../maps/house.json' with { type: 'json' };
import shops from '../../maps/shops.json' with { type: 'json' };
import golden from '../../maps/golden.json' with { type: 'json' };
import type { MapId } from '../constants.ts';
import type { TiledObject } from './tiled.ts';

export interface TiledLayer {
  name: string;
  type: string;
  data?: number[];
  objects?: TiledObject[];
}

export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
}

export const MAP_DATA: Record<MapId, TiledMap> = {
  town: town as TiledMap,
  farm: farm as TiledMap,
  forest: forest as TiledMap,
  deep_forest: deepForest as TiledMap,
  beach: beach as TiledMap,
  hill: hill as TiledMap,
  marsh: marsh as TiledMap,
  cave: cave as TiledMap,
  cave2: cave2 as TiledMap,
  cave3: cave3 as TiledMap,
  house: house as TiledMap,
  shops: shops as TiledMap,
  golden: golden as TiledMap,
};

export function mapLayer(map: TiledMap, name: string): TiledLayer {
  const layer = map.layers.find((l) => l.name === name);
  if (!layer) throw new Error(`레이어 ${name}가 없음`);
  return layer;
}

export const mapObjects = (map: TiledMap): TiledObject[] => mapLayer(map, 'objects').objects ?? [];
