// 맵 룸 상태 스키마 (Colyseus): 플레이어·농장 칸·꾸미기·함께 채집물. MapRoom.ts에서 나눔
import { schema, t } from '@colyseus/schema';

export const Player = schema(
  {
    name: t.string(),
    /** 외형 프리셋 번호 */
    look: t.uint8(),
    /** 입은 옷 (encodeOutfit 문자열, shared/src/outfit.ts) */
    outfit: t.string(),
    /** 발 위치 (px). float32로 보냄 (float64 9바이트 → 5바이트, 오차 0.001px 아래라 예측 보정에 걸리지 않음) */
    x: t.float32(),
    y: t.float32(),
    facing: t.string(),
    moving: t.boolean(),
    /** 얼음 위 미끄러지는 속도 (px/s, shared ice.ts). 땅 위에서는 0. 클라이언트가 예측 보정을 이 속도에서 다시 계산 */
    vx: t.float32(),
    vy: t.float32(),
    /** 서버가 마지막으로 처리한 이동 입력 번호 (클라이언트 예측 보정용) */
    seq: t.number(),
    energy: t.uint8(),
    /** 기력 최대치 (150, 마을 의뢰 "광장 꽃밭 가꾸기" 달성 후 160) */
    energyMax: t.uint8(),
    /** 물뿌리개에 남은 물 */
    water: t.uint8(),
    /** 이름 아래 칭호 (shared playerTitle.ts shownTitle, 없으면 빈 글) */
    title: t.string(),
    /** 모닥불 옆에 앉아 있음 (features/campfireSit.ts — 움직이면 일어남) */
    seated: t.boolean(),
    /** 걸음 덤 % (마실 것을 먹은 20분 — shared walkSpeedFor, 화면 예측도 이 값으로) */
    pace: t.uint8(),
    /** 남에게 보이는 몸짓: 'kite:연:높이' (kite.ts) · 'hide:물건' (hideSeek.ts) · 없으면 빈 글 */
    act: t.string(),
  },
  'Player',
);
export type Player = InstanceType<typeof Player>;

/** 화면에 보여 줄 농장 칸 (계산용 기록 FarmTileRecord에서 필요한 것만) */
export const FarmTile = schema(
  {
    x: t.uint8(),
    y: t.uint8(),
    /** 작물 id, 없으면 빈 문자열 */
    crop: t.string(),
    growth: t.uint8(),
    /** 오늘 물을 먹었는지 (직접 줬거나 비) */
    watered: t.boolean(),
    withered: t.boolean(),
    /** 스프링클러가 놓인 칸 */
    sprinkler: t.boolean(),
    /** 뿌린 비료 (shared FERT, 0 = 없음) — 흙이 짙어 보임 */
    fert: t.uint8(),
  },
  'FarmTile',
);
export type FarmTile = InstanceType<typeof FarmTile>;

/** 농장에 놓인 꾸미기 (상자 내용은 주인에게만 메시지로) */
export const Decor = schema(
  {
    x: t.uint8(),
    y: t.uint8(),
    /** fence | stone_path | flower_pot | chest */
    kind: t.string(),
    /** 돌린 방향 (shared DECOR_TURNS) */
    rot: t.uint8(),
    /** 상자 이름표 (손님에게도 보임) */
    label: t.string(),
    /** 어린 나무를 심은 게임 날짜 (-1 = 모름) */
    planted: t.int32(),
    /** 열매나무를 마지막으로 흔든 게임 날짜 (-1 = 없음): 바람 부는 날 떨어진 열매 그림 */
    shaken: t.int32(),
    /** 가구 칠 (shared furniturePaint.ts, 0 = 본래 색). 닭장·온실·외양간은 단계 (coop.ts — 손님에게도 보임) */
    paint: t.uint8(),
    /** 사진 액자: 걸린 사진이 받은 ♥ (shared photoFrame.ts photoKey — 가장 많은 액자에 리본) */
    hearts: t.uint16(),
  },
  'Decor',
);
export type Decor = InstanceType<typeof Decor>;

/** 함께 채집물 (shared/src/spawns.ts): 반짝이는 희귀 채집물 또는 큰 나무·바위·수정 */
export const Spawn = schema(
  {
    /** rare | giant | dig | critter | resident | pet | hen */
    kind: t.string(),
    /** rare: 아이템 id, giant: GiantDef id, pet: 'basket' 또는 '종류:무늬' (shared pet.ts petLook), hen: '털빛:병아리 0·닭 1:이름' (coop.ts henLook), livestock: '종류:털빛:어린 0·다 자란 1:이름' (barn.ts stockLook) */
    item: t.string(),
    x: t.uint8(),
    y: t.uint8(),
    /** giant: 남은 체력·최대 체력, pet: 자세(PET_POSE)·하트, hen: 0·하트 */
    hp: t.uint16(),
    maxHp: t.uint16(),
  },
  'Spawn',
);
export type Spawn = InstanceType<typeof Spawn>;

export const MapState = schema(
  {
    players: t.map(Player),
    /** 오늘 게임 날짜 (absoluteDay) */
    day: t.uint32(),
    weather: t.string(),
    /** 오늘 하늘 일: 'rainbow' | 'fog' | '' (shared sky.ts — 그림·말만) */
    sky: t.string(),
    /** 농장 칸 (town은 비어 있음). 키 "x,y" */
    tiles: t.map(FarmTile),
    /** 농장 주인 캐릭터 이름 (town은 빈 문자열). 손님 화면에 "OO의 농장" */
    ownerName: t.string(),
    /** 농장 확장 단계 (새로 갈 수 있는 땅) */
    farmLevel: t.uint8(),
    /** 농장 섬 시드 (farm만, island.ts). 화면이 이 섬 지도를 그림 */
    island: t.string(),
    /** 주인 섬·집에서 섬 주인이 접속하지 않았음 → 방문객은 구경만 (invite.ts) */
    ownerAway: t.boolean(),
    /** 내 섬의 황금 워프 "x,y,끝시각" (없으면 빈 문자열, golden.ts) */
    goldenWarp: t.string(),
    /** 내 농장 룸: 섬 별점 (1~5)·점수 (islandRating.ts) */
    islandStars: t.uint8(),
    islandPoints: t.uint16(),
    /** 황금섬 룸: 머물 수 있는 끝 시각 (ms) */
    goldenUntil: t.float64(),
    /** 집 안 벽지·바닥 (house만, houseStyle.ts의 id. 빈 문자열이면 처음 것) */
    wall: t.string(),
    floor: t.string(),
    /** 주인 집 단계 (farm·house, houseLevel.ts — 오늘 기준). 집 안은 이 너비로 그림, 섬은 집 겉모습 */
    houseLevel: t.uint8(),
    /** 주인 집 공사 중 (farm·house, 섬의 집에 비계) */
    houseBuilding: t.boolean(),
    /** 섬의 집 바깥 꾸밈 "지붕,벽,우체통,문패" (farm·house, houseStyle.ts exteriorLook) */
    houseLook: t.string(),
    /** 문패 글 (없으면 "○○네 집", houseStyle.ts cleanPlateText) */
    plateText: t.string(),
    /** 상량한 게임 날짜 + 1 (0이면 아직 — 작은 방 대들보 글씨, houseLevel.ts houseRaisedDay) */
    houseRaised: t.int32(),
    /** 광장 첫 등불 나무: 마을 이야기를 마친 사람 수 (town만, shared lanternTree.ts) */
    lanterns: t.uint16(),
    /** 광장 나무 계절 등불: 마을 이야기 3부를 마친 사람 수 (town만) */
    seasonLanterns: t.uint16(),
    /** 오늘이 잎등 밤 (town만, leafLantern.ts isLeafNight — 시각은 화면이 봄) */
    leafNight: t.boolean(),
    /** 그날 밤 마을이 띄운 잎등 수 (town만, 날이 바뀌면 0) */
    leafTonight: t.uint16(),
    /** 오늘이 계절 소풍 날 (town만, picnic.ts isPicnicDay — 시각은 화면이 봄) */
    picnicDay: t.boolean(),
    /** 그날 마을이 돗자리에 펼친 도시락 수 (town만, 날이 바뀌면 0 — 돗자리 그림 단계) */
    picnicSpread: t.uint16(),
    /** 꾸미기·보관 상자 (town은 비어 있음). 키 "x,y" */
    decor: t.map(Decor),
    /** 함께 채집물 (채집 맵만). 키 = id */
    spawns: t.map(Spawn),
    /** 반려동물 이름 (farm·house에 보일 때만, shared pet.ts) */
    petName: t.string(),
  },
  'MapState',
);
export type MapState = InstanceType<typeof MapState>;
