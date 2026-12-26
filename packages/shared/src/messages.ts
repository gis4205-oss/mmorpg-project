import type { TownStoryProgress } from './townStory.ts';
import type { TaleProgress } from './residentTales.ts';
import type { PalProgress } from './residentPal.ts';
import type { Weather } from './weather.ts';
import type { FestProgress } from './festStories.ts';
import type { LeafProgress } from './leafLantern.ts';
import type { PicnicProgress } from './picnic.ts';
import type { LetterNote, LetterCoverChoice } from './residentLetters.ts';
import type { PhotoAlbumEntry } from './photoFrame.ts';
import type { BoostKind } from './boosts.ts';
import type { MuseumRecord, MuseumShown } from './museum.ts';
import type { SecretId, SecretRecord } from './secrets.ts';
import type { FestLanternRecord } from './festLantern.ts';
import type { KingRecord } from './kingCrop.ts';
import type { TrapView } from './traps.ts';
import type { MapId } from './constants.ts';
import type { Slot } from './items.ts';
import type { GameTime, Season } from './gameClock.ts';
import type { ChatChannel, EmoteId, TradeOffer } from './social.ts';
import type { SkillXp } from './skills.ts';
import type { Perks } from './perks.ts';
import type { Pet, PetKind } from './pet.ts';
import type { DayLog } from './dayLog.ts';
import type { Barn } from './barn.ts';
import type { Coop } from './coop.ts';
import type { Greenhouse } from './greenhouse.ts';
import type { ActPose } from './toolPose.ts';
import type { InstrumentId } from './instruments.ts';
import type { BagState } from './bag.ts';
import type { FeedbackKind } from './feedback.ts';
import type { GuestbookEntry, GuestVisit } from './houseVisit.ts';
import type { SmeltJob } from './smelting.ts';

/**
 * 메시지 이름.
 * 서버가 입장 직후 바로 보내면 클라이언트가 핸들러를 등록하기 전에 도착해 버려질 수 있으므로,
 * 클라이언트가 준비된 뒤 hello를 보내고 서버가 welcome으로 답하는 방식을 씀.
 */
export const MESSAGE = {
  /** 클라이언트 → 서버: 준비 완료, 접속 정보 요청 */
  hello: 'hello',
  /** 서버 → 클라이언트: hello에 대한 답 */
  welcome: 'welcome',
  /** 클라이언트 → 서버: 이동 입력 (MoveMessage). 위치는 보내지 않음 — 서버가 계산 */
  move: 'move',
  /** 클라이언트 → 서버: 도구 사용 (UseToolMessage) */
  useTool: 'useTool',
  /** 클라이언트 → 서버: 채팅창의 "/" 운영자 명령 (/지급 등, gm.ts). 권한은 서버가 확인, 결과는 gmReply */
  dev: 'dev',
  /** 서버 → 클라이언트: 화면 알림 (NoticeMessage) */
  notice: 'notice',
  /** 서버 → 클라이언트: 서버 시계가 바뀜 (개발 명령). ClockMessage */
  clock: 'clock',
  /** 클라이언트 → 서버: 인벤토리 칸 옮기기 (MoveItemMessage) */
  moveItem: 'moveItem',
  /** 클라이언트 → 서버: 잡화점에서 사기 (BuyMessage) */
  buy: 'buy',
  /** 클라이언트 → 서버: 잡화점에 팔기 (SellMessage) */
  sell: 'sell',
  /** 클라이언트 → 서버: 출하함에 넣기 (ShipMessage) */
  ship: 'ship',
  /** C→S: 이 사람 차단 (BlockMessage) — 귓속말·채팅·이모트·편지·방명록·거래·선물을 받지 않음 */
  block: 'block',
  /** C→S: 차단 풀기 (BlockMessage) */
  unblock: 'unblock',
  /** 양방향: C→S 차단 목록 요청(내용 없음), S→C BlocksMessage */
  blocks: 'blocks',
  /** C→S: 운영자에게 신고 (ReportMessage) */
  report: 'report',
  /** C→S: 출하함에 넣은 것 되찾기 (UnshipMessage, 아침 6시 전까지) */
  unship: 'unship',
  /** S→C: 아침 출하 정산에서 팔린 것 (ShipReportMessage). 06시, 접속하기 전·맵을 옮기는 사이 정산된 것은 hello 뒤 */
  shipReport: 'shipReport',
  /** C→S: 가방 칸 버리기 (DiscardMessage) */
  discard: 'discard',
  /** C→S: 가방 정리 (내용 없음, 툴바 칸은 그대로) */
  sortBag: 'sortBag',
  /** 서버 → 클라이언트: 내 인벤토리 전체. 클라이언트가 같은 이름으로 요청하면 다시 보냄. InventoryMessage */
  inventory: 'inventory',
  /** 서버 → 클라이언트: 바뀐 칸·골드만. InventoryUpdateMessage */
  inventoryUpdate: 'inventoryUpdate',

  // ── 소셜 (M6) ──
  /** 양방향: 채팅. C→S ChatSendMessage, S→C ChatMessage */
  chat: 'chat',
  /** 양방향: 이모트. C→S EmoteSendMessage, S→C EmoteMessage (근처 사람에게) */
  emote: 'emote',
  /** S→C: 근처 사람이 도구를 휘두름 (ActMessage) → 그 캐릭터의 도구 쓰는 동작 */
  act: 'act',

  // ── 함께 채집 (spawns.ts) ──
  /** C→S: 반짝이는 희귀 채집물 줍기·큰 나무 치기 (SpawnHitMessage) */
  spawnHit: 'spawnHit',
  /** S→C: 내가 이 희귀 채집물을 주웠음 (SpawnPickedMessage) → 내 화면에서 숨김 */
  spawnPicked: 'spawnPicked',

  // ── 캐릭터 옷 (docs/GAME_DATA.md 10장) ──
  /** 양방향: C→S 옷장 요청(내용 없음), S→C WardrobeMessage */
  wardrobe: 'wardrobe',
  /** C→S: 잡화점에서 옷 사기 (OutfitBuyMessage) */
  outfitBuy: 'outfitBuy',
  /** C→S: 옷장에서 골라 입기 (OutfitWearMessage) */
  outfitWear: 'outfitWear',
  /** 양방향: C→S 칭호 요청(내용 없음) 또는 고르기(TitlePickMessage), S→C 얻은 칭호·고른 것 (TitlesMessage, playerTitle.ts). 새 칭호를 얻을 때도 보냄 */
  titles: 'titles',
  /** 양방향: C→S 집 고치기 상태 요청(내용 없음) 또는 사기·바꾸기(HouseStyleBuyMessage), S→C HouseStyleMessage (houseStyle.ts) */
  houseStyle: 'houseStyle',
  /** C→S: 잡화점 "집 늘리기" 탭에서 저금통 넣기·꺼내기·공사 시작 (HouseFundMessage, houseLevel.ts). 결과는 S→C houseStyle */
  houseFund: 'houseFund',
  /** 양방향: C→S 오늘 시세 요청(내용 없음), S→C 오늘의 귀한 것·남은 웃돈 (MarketMessage, market.ts). 접속·06시·팔 때도 보냄 */
  market: 'market',
  /** C→S: 오늘의 귀한 것 가운데 하나 찜하기 (MarketFavMessage, market.ts) — 답은 market */
  marketFav: 'marketFav',
  /** 양방향: C→S 점검 예정 요청(내용 없음), S→C MaintenanceMessage (정하거나 취소하면 모두에게) */
  maintenance: 'maintenance',
  // ── 마을 축제 (festival.ts, docs/GAME_DATA.md 20장) ──
  /** 양방향: C→S 축제 요청(내용 없음), S→C FestivalMessage (시작·끝·출품마다) */
  festival: 'festival',
  /** C→S: 게시판에서 출품 (FestivalEnterMessage) */
  festivalEnter: 'festivalEnter',

  // ── 침대에서 자기 (sleep.ts, docs/GAME_DATA.md 22장) ──
  /** 양방향: C→S 침대에서 자기 (SleepMessage), S→C 잔 결과 (SleptMessage) */
  sleep: 'sleep',
  /** S→C: 든든한 아침을 먹음 (BreakfastMessage, breakfast.ts) */
  breakfast: 'breakfast',
  /** S→C: 오늘의 작은 운과 지금 음식 덤 (BoostsMessage, boosts.ts). 접속·06시·요리를 먹을 때 */
  boosts: 'boosts',

  // ── 집 구경 방명록 (houseVisit.ts, docs/GAME_DATA.md 23장) ──
  /** 양방향: C→S 방명록 요청(내용 없음), S→C GuestbookMessage (바뀔 때마다 집 안 모두에게) */
  guestbook: 'guestbook',
  /** C→S: ♥ 누르기/거두기 (GuestLikeMessage) */
  guestLike: 'guestLike',
  /** C→S: 한마디 남기기 (GuestNoteMessage, 빈 글 = 지우기) */
  guestNote: 'guestNote',
  /** C→S: 집 주인이 한 줄 지우기 (GuestEraseMessage) */
  guestErase: 'guestErase',
  /** C→S: 집 주인이 한 줄에 답글 달기 (GuestReplyMessage, 빈 글 = 답글 지우기) */
  guestReply: 'guestReply',
  /** 양방향: C→S 내가 남긴 방명록 글 요청(내용 없음), S→C GuestVisitsMessage */
  guestVisits: 'guestVisits',
  /** C→S: 내 집 가구 돌리기 (DecorTurnMessage, (x, y) = 가구가 차지한 칸 하나) */
  decorTurn: 'decorTurn',
  /** C→S: 내 집 사진 액자에 사진 걸기 (PhotoFrameMessage) */
  photoFrame: 'photoFrame',
  /** 양방향: 손님이 사진이 걸린 액자에 ♥ (PhotoLikeMessage — C→S 액자 칸, S→C 방 모두에게 칸·누른 사람) */
  photoLike: 'photoLike',
  /** C→S: 내 집 가구를 바라보는 쪽으로 한 칸 밀기 (DecorPushMessage) */
  decorPush: 'decorPush',

  // ── 주민과 친해지기 (residents.ts, docs/GAME_DATA.md 19장) ──
  /** 양방향: C→S 주민 친밀도 요청(내용 없음), S→C ResidentsMessage */
  residents: 'residents',
  /** S→C: 주민이 한 말 (말풍선) ResidentTalkMessage */
  residentTalk: 'residentTalk',
  /** C→S: 고르기 대화에서 대답 고르기 (ResidentChoiceMessage) */
  residentChoice: 'residentChoice',
  /** C→S: 평소 선물 — 든 물건 하나를 주민에게 (ResidentGiftMessage, 주민마다 게임 하루 한 번) */
  residentGift: 'residentGift',
  /** S→C: 말을 건 뒤 든 물건을 평소 선물로 줄 수 있음 — 화면이 "선물할까요?"를 물음 (ResidentGiftMessage) */
  residentGiftAsk: 'residentGiftAsk',
  /** S→C: 단짝 이웃 약속의 하루를 엶 (PalSceneMessage, residentPal.ts) — 고른 말은 residentChoice(heart 0) */
  palScene: 'palScene',
  /** S→C: 고른 뒤의 이야기 (PalSceneEndMessage) — 이때 이미 저장에 실림 */
  palSceneEnd: 'palSceneEnd',
  /** C→S: 문패에 글 새기기 (PlateTextMessage, houseStyle.ts — 마을 상점 목공방에서, 빈 글이면 지움) */
  plateText: 'plateText',
  /** C→S: 가게 주인 심부름 맡기·마치기 (ErrandMessage, keeperStories.ts) — 진행은 residents 메시지의 errands */
  errand: 'errand',

  // ── 주민 부탁 (requests.ts, docs/GAME_DATA.md 18장) ──
  /** 양방향: C→S 오늘의 부탁 요청(내용 없음), S→C RequestsMessage */
  requests: 'requests',
  /** C→S: 게시판에서 부탁 들어주기 (RequestTurnInMessage) */
  requestTurnIn: 'requestTurnIn',

  // ── 운영자 이벤트 (events.ts, docs/GAME_DATA.md 17장) ──
  /** 양방향: C→S 이벤트 요청(내용 없음), S→C 지금 진행 중인 이벤트 (요청·시작·끝날 때) EventMessage */
  event: 'event',

  // ── 친해지기 (critters.ts, docs/GAME_DATA.md 16장) ──
  /** 양방향: C→S 동물 친구 요청(내용 없음), S→C CrittersMessage (먹이를 줄 때마다) */
  critters: 'critters',

  // ── 반려동물 (pet.ts, docs/GAME_DATA.md 31장) ──
  /** 양방향: C→S 내 반려동물 요청(내용 없음), S→C PetMessage (만나거나 돌볼 때마다) */
  pet: 'pet',
  /** C→S: 바구니의 아이를 가족으로 맞기 (PetAdoptMessage) — 답은 pet */
  petAdopt: 'petAdopt',
  /** S→C: 방 모두에게: 누군가 쓰다듬거나 간식을 줌 → 머리 위 하트 (PetHappyMessage). 쓰다듬기·간식은 spawnHit */
  petHappy: 'petHappy',
  /** C→S: 내 반려동물에게 재주 시키기·연습 (PetTrickMessage) — 연습이면 답은 pet. S→C: 방 모두에게 재주를 보임 (PetTrickShow) */
  petTrick: 'petTrick',
  /** C→S: 목줄 고르기 (PetCollarMessage) — 답은 pet */
  petCollar: 'petCollar',
  /** C→S: 옷가게에서 반려동물 옷 사기 (PetClothesBuyMessage) — 답은 pet */
  petClothesBuy: 'petClothesBuy',
  /** C→S: 반려동물 옷 입히기·벗기기 (PetWearMessage) — 답은 pet */
  petWear: 'petWear',
  /** C→S: 털실로 짠 입을 것을 옷장(반려동물 옷장)에 넣기 (KnitWearMessage, knit.ts) — 답은 wardrobe 또는 pet */
  knitWear: 'knitWear',

  // ── 닭장 (coop.ts, docs/GAME_DATA.md 40장) ──
  /** 양방향: C→S 내 닭장 요청(내용 없음), S→C CoopMessage (바뀔 때마다) */
  coop: 'coop',
  /** C→S: 짓기·넓히기(level)·병아리·모이·알·보내기 (CoopActMessage) — 답은 coop. 쓰다듬기는 spawnHit, 하트는 petHappy */
  coopAct: 'coopAct',

  // ── 외양간 (barn.ts, docs/GAME_DATA.md 47장) ──
  /** 양방향: C→S 내 외양간 요청(내용 없음), S→C BarnMessage (바뀔 때마다) */
  barn: 'barn',
  /** C→S: 짓기·넓히기(level)·데려오기·여물·거두기·보내기 (BarnActMessage) — 답은 barn. 빗질은 spawnHit, 하트는 petHappy */
  barnAct: 'barnAct',
  // ── 유리 온실 (greenhouse.ts, docs/GAME_DATA.md 42장) ──
  /** 양방향: C→S 내 온실 요청(내용 없음), S→C GreenhouseMessage (바뀔 때마다) */
  greenhouse: 'greenhouse',
  /** C→S: 짓기·넓히기(level)·심기·과일나무 화분·물통·거두기·뽑기 (GreenhouseActMessage) — 답은 greenhouse */
  greenhouseAct: 'greenhouseAct',

  // ── 도감 (collection.ts, docs/GAME_DATA.md 15장) ──
  /** 양방향: C→S 도감 요청(내용 없음), S→C CollectionMessage (새로 기록될 때마다) */
  collection: 'collection',
  /** S→C: 「오늘 하루」 (DayLog) — 도감을 물을 때와, 오늘 한 일이 늘 때마다 (정보 판의 작은 그림) */
  dayLog: 'dayLog',
  /** C→S: 편지 모음첩의 한 통에 아끼는 편지 ★ 켜고 끄기 (LetterKeepMessage) — 답은 CollectionMessage */
  letterKeep: 'letterKeep',
  /** 양방향: C→S 친구 목록 요청(내용 없음), S→C FriendsMessage */
  friends: 'friends',
  /** C→S: 이름으로 친구 추가 (FriendAddMessage) */
  friendAdd: 'friendAdd',
  /** C→S: 친구 삭제 (FriendRemoveMessage) */
  friendRemove: 'friendRemove',
  /** C→S: 친구에게 밭일 맡기기·거두기 (FriendHelperMessage) — 답은 friends·notice */
  friendHelper: 'friendHelper',
  /** S→C: 섬 주인에게, 친구가 거둬 내 가방에 넣어 줌 (FarmHelpMessage). 바로 뒤에 inventoryUpdate */
  farmHelp: 'farmHelp',
  /** C→S: 같은 맵의 사람에게 거래 신청 (TradeRequestMessage) */
  tradeRequest: 'tradeRequest',
  /** S→C: 거래 신청이 왔음 (TradeInviteMessage) */
  tradeInvite: 'tradeInvite',
  /** C→S: 거래 신청에 답 (TradeAnswerMessage) */
  tradeAnswer: 'tradeAnswer',
  /** C→S: 내가 올린 내용 전체를 바꿈 (TradeOfferMessage). 바뀌면 양쪽 확인이 풀림 */
  tradeOffer: 'tradeOffer',
  /** C→S: 확인. 양쪽 다 확인하면 서버가 한 번에 교환 */
  tradeConfirm: 'tradeConfirm',
  /** C→S: 거래 취소 */
  tradeCancel: 'tradeCancel',
  /** S→C: 거래 창 내용 (TradeStateMessage) */
  tradeState: 'tradeState',
  /** S→C: 거래가 끝남 (TradeClosedMessage) */
  tradeClosed: 'tradeClosed',
  /** C→S: 같은 맵의 사람에게 선물 (GiftMessage) */
  gift: 'gift',

  // ── 마을 의뢰 (M7) ──
  /** 양방향: C→S 게시판 내용 요청(내용 없음), S→C ProjectsMessage (기여가 생기면 모두에게) */
  projects: 'projects',
  /** C→S: 게시판지기 앞에서 기여 (ContributeMessage) */
  contribute: 'contribute',
  /** 양방향: C→S 마을 전시 요청(내용 없음), S→C 처음 맡긴 사람들 (MuseumMessage, museum.ts — 바뀌면 마을 모두에게) */
  museum: 'museum',
  /** C→S: 마을회관 앞에서 가방의 물건 하나를 전시실에 맡김 (ExhibitMessage) */
  exhibit: 'exhibit',
  /** 양방향: C→S 내 통발 요청(내용 없음), S→C 자리마다 통발 수와 건질 수 있는 날 (TrapsMessage, traps.ts — 놓거나 건지면 다시) */
  traps: 'traps',
  /** C→S: 물가 통발 자리에 가진 미끼만큼 통발 놓기 (TrapMessage) */
  trapSet: 'trapSet',
  /** C→S: 놓아 둔 통발 건지기 (TrapMessage — 다음 날 06:00부터) */
  trapPull: 'trapPull',
  /** S→C: 건진 통발에 든 것 (TrapCatchMessage) */
  trapCatch: 'trapCatch',
  /** C→S: 동굴 구덩이에 밧줄 걸기 (RopeMessage, caveFloors.ts) */
  rope: 'rope',
  /** S→C: 밧줄을 걸었음 — 이제 그 층으로 내려갈 수 있음 (RopeHungMessage) */
  ropeHung: 'ropeHung',
  /** C→S: 숨은 길 안쪽에서 살펴보기 (SecretMessage, secrets.ts) — 처음이면 선물과 secretFound */
  secret: 'secret',
  /** S→C: 숨은 자리를 처음 찾음 (SecretFoundMessage) */
  secretFound: 'secretFound',

  // ── 채집·숙련도 (M8) ──
  /** C→S: 채집 지점에서 채집 (GatherMessage). 도끼·곡괭이는 여러 번 */
  gather: 'gather',
  /** S→C: 도구로 한 번 쳤음 (GatherHitMessage) */
  gatherHit: 'gatherHit',
  /** 양방향: C→S 요청(내용 없음), S→C 이 맵에서 오늘 이미 채집한 지점 (GatheredMessage) */
  gathered: 'gathered',
  /** 양방향: C→S 요청(내용 없음), S→C 내 숙련도 경험치·고른 특기 (SkillsMessage) */
  skills: 'skills',
  /** C→S: 숙련도 특기 고르기 (SkillPerkMessage, perks.ts) — 답은 skills */
  skillPerk: 'skillPerk',

  // ── 낚시·요리·제작·업그레이드 (M8-2) ──
  /** C→S: 낚싯대 던지기 (FishCastMessage) */
  fishCast: 'fishCast',
  /** S→C: 입질까지 기다릴 시간과 미니게임 시드 (FishStartMessage) */
  fishStart: 'fishStart',
  /** C→S: 미니게임에서 누르고 뗀 틱들 (FishResultMessage). 서버가 다시 돌려서 판정 */
  fishResult: 'fishResult',
  /** S→C: 낚시 결과 (FishEndMessage) */
  fishEnd: 'fishEnd',
  /** S→C: 이 맵에 지금 있는 곤충 가운데 내가 아직 안 잡은 것 (BugsMessage, bugs.ts) — 들어올 때와 시간대가 바뀔 때 */
  bugs: 'bugs',
  /** C→S: 잠자리채 휘두르기 (BugCatchMessage) */
  bugCatch: 'bugCatch',
  /** S→C: 잡았는지 (BugResultMessage) */
  bugResult: 'bugResult',
  /** S→C: 이 맵에 지금 있는 새 가운데 내게서 아직 안 날아간 것 (BirdsMessage, birds.ts) — 들어올 때와 시간대가 바뀔 때 */
  birds: 'birds',
  /** C→S: 쌍안경으로 지켜보기 시작 (BirdWatchMessage) */
  birdWatch: 'birdWatch',
  /** S→C: 보았는지·날아갔는지 (BirdResultMessage) */
  birdResult: 'birdResult',
  /** 양방향: 악기 한 음. C→S NoteSendMessage, S→C NoteMessage (근처 사람에게, instruments.ts) */
  note: 'note',
  /** C→S: 화덕·작업대에서 요리·제작 (CraftMessage) */
  craft: 'craft',
  /** C→S: 광장 작업대 화로(광석)·절임 항아리(작물·열매)에 넣기 (SmeltMessage — 설비는 recipeId로 앎) */
  smelt: 'smelt',
  /** C→S: 화로·항아리 상태 요청 / S→C: 들어 있는 것 (SmeltingMessage — 두 설비가 한 목록) */
  smelting: 'smelting',
  /** C→S: 음식 먹기 (EatMessage) */
  eat: 'eat',
  /** C→S: 모닥불 바로 옆에서 앉기 (내용 없음 — 움직이면 일어남, shared campfireSit.ts) */
  sitFire: 'sitFire',
  /** C→S: 비 오는 저녁 처마 찻집에서 차 한 잔 (DrinkTeaMessage, shared teaStall.ts) */
  drinkTea: 'drinkTea',
  /** C→S: 비 오는 저녁 처마 밑 빈 의자에 앉기 (내용 없음 — 가장 가까운 빈 의자로 옮겨 앉음, 움직이면 일어남) */
  sitEaves: 'sitEaves',
  /** C→S: 잡화점에서 도구 업그레이드 (UpgradeMessage) */
  upgrade: 'upgrade',
  /** C→S: 잡화점에서 농장 확장 (ExpandMessage) */
  expand: 'expand',
  /** C→S: 내 농장의 보관 상자 열기 (ChestOpenMessage) */
  chestOpen: 'chestOpen',
  /** C→S: 가방 칸 ↔ 상자 칸 옮기기 (ChestMoveMessage) */
  chestMove: 'chestMove',
  /** C→S: 상자 이름표 붙이기 (ChestLabelMessage, 빈 글 = 떼기) */
  chestLabel: 'chestLabel',
  /** S→C: 상자 내용 (ChestMessage) */
  chest: 'chest',
  /** C→S: 가방 확장권 쓰기 (BagTicketMessage) */
  bagTicket: 'bagTicket',
  /** C→S: 잡화점 주인 특수 의뢰에 아이템 내기 (BagQuestMessage) */
  bagQuest: 'bagQuest',
  /** 클라이언트 → 서버: 플레이테스트 의견 (FeedbackMessage). 서버가 notice로 답함 */
  feedback: 'feedback',
  /** C→S: 우편함 열기 (받은 편지를 모두 읽음으로). 서버가 mail로 답함 */
  mailOpen: 'mailOpen',
  /** C→S: 편지 보내기 (MailSendMessage) */
  mailSend: 'mailSend',
  /** C→S: 편지에 든 물건·골드 받기 (MailClaimMessage) */
  mailClaim: 'mailClaim',
  /** C→S: 편지 지우기 (MailDeleteMessage, 받을 것이 남았으면 거부) */
  mailDelete: 'mailDelete',
  /** C→S: 주민 편지에 고르는 말로 답장 (ResidentReplyMessage, 편지마다 한 번) */
  residentReply: 'residentReply',
  /** S→C: 받은 편지 목록 (MailMessage) */
  mail: 'mail',
  /** S→C: 안 읽은 편지 수 (MailboxMessage). 접속할 때와 새 편지가 왔을 때. C→S: (내용 없음) 다시 요청 */
  mailbox: 'mailbox',
  /** S→C: 운영자 명령 결과 여러 줄 (GmReplyMessage). 채팅창에 시스템 줄로 */
  gmReply: 'gmReply',
  /** S→C: 운영자가 다른 맵으로 옮김 (AdminMoveMessage). 클라이언트가 그 맵으로 이동 */
  adminMove: 'adminMove',
  /** 양방향: C→S 초대장 목록 요청(내용 없음), S→C InvitesMessage (invite.ts) */
  invites: 'invites',
  /** C→S: 이름으로 섬 초대장 보내기 (InviteSendMessage) */
  inviteSend: 'inviteSend',
  /** C→S: 보낸 초대장 취소 (InviteTargetMessage, 받은 사람) */
  inviteCancel: 'inviteCancel',
  /** C→S: 받은 초대장 쓰기 (InviteTargetMessage, 섬 주인) → S→C inviteGo */
  inviteUse: 'inviteUse',
  /** S→C: 초대장으로 갈 수 있음 (InviteGoMessage) → 비행기 연출 뒤 그 섬으로 */
  inviteGo: 'inviteGo',
  /** C→S: 섬 주인이 방문객 내보내기 (VisitorKickMessage) */
  visitorKick: 'visitorKick',
  /** C→S: 내 섬의 황금 워프를 밟음 / 황금섬 선착장에서 돌아가기 (GoldenMessage, golden.ts) */
  golden: 'golden',
  /** C→S: 잡화점에서 섬 이사 (IslandMoveMessage, island.ts). 결과는 notice + islandMoved */
  islandMove: 'islandMove',
  /** S→C: 섬 이사 끝 ({ island: 새 시드 }) */
  islandMoved: 'islandMoved',
  /** C→S: 오늘 내 섬 공개 켜기·끄기 (IslandOpenMessage, invite.ts) → S→C openIslands */
  islandOpen: 'islandOpen',
  /** 양방향: C→S 섬 구경 목록 요청(내용 없음), S→C OpenIslandsMessage */
  openIslands: 'openIslands',
  /** C→S: 공개한 섬으로 놀러 가기 (InviteTargetMessage, 섬 주인) → S→C inviteGo */
  islandVisit: 'islandVisit',
  /** 양방향: C→S 이번 주 예쁜 섬 요청(내용 없음), S→C PrettyIslandsMessage (prettyIsland.ts) */
  prettyIslands: 'prettyIslands',
  /** C→S: 내 사진 액자를 마을 게시판에서 모두에게 보이기 켜기·끄기 (PhotoPublicMessage) → S→C prettyIslands 다시 */
  photoPublic: 'photoPublic',
  /** C→S: 편지 모음첩 표지·스티커 고르기 (residentLetters.ts LetterCoverChoice) → S→C collection */
  letterCover: 'letterCover',
  /** S→C: 맵 모두에게 열매나무를 흔든 모습 (TreeShakenMessage) — 나무가 흔들리고 열매가 떨어짐 */
  treeShaken: 'treeShaken',
  /** S→C: 눈 오는 날 맨손으로 땅을 봐서 눈덩이를 하나 얻음 (SnowGatheredMessage) — 눈 가루 효과·"+1 눈덩이" */
  snowGathered: 'snowGathered',
  /** 양방향: C→S 가을 수확제 상태 요청(내용 없음) 또는 바구니에 내기 (HarvestOfferMessage), S→C HarvestMessage (harvest.ts) */
  harvest: 'harvest',
  /** 양방향: C→S 겨울 별빛 축제 상태 요청(내용 없음) 또는 트리에 걸기 (HarvestOfferMessage), S→C HarvestMessage (starlight.ts — 수확제와 같은 모양) */
  starlight: 'starlight',
  /** 양방향: 봄 꽃 축제 꽃수레 (springSummerFest.ts — 수확제와 같은 모양) */
  blossom: 'blossom',
  /** 양방향: 여름 바닷가 축제 모래성 (springSummerFest.ts — 수확제와 같은 모양) */
  seaside: 'seaside',
  /** 양방향: C→S 별 보기 (내용 없음, 겨울 맑은 밤 등대언덕 등대 옆), S→C 오늘 밤의 별자리 (StargazeMessage) — stars.ts */
  stargaze: 'stargaze',
  /** 양방향: C→S 잎등 띄우기 (내용 없음, 잎등 밤 광장 등불나무 2칸 안), S→C 마을 룸 모두에게 누가 띄웠는지 (LeafLanternMessage) — leafLantern.ts */
  leafLantern: 'leafLantern',
  /** 양방향: C→S 축제 등불 달기 (내용 없음, 계절 축제 때 광장 등불나무 2칸 안), S→C 마을 룸 모두에게 (FestLanternMessage) — festLantern.ts */
  festLantern: 'festLantern',
  /** C→S: 계절 소풍 도시락 나누기 (HarvestOfferMessage — 든 요리 칸, 소풍 날 11~15시 돗자리 2칸 안) — picnic.ts */
  picnic: 'picnic',
  /** 양방향: C→S 들고 있는 눈덩이 던지기 (SnowThrowMessage), S→C 근처 모두에게 날아간 눈덩이 (SnowThrownMessage) — snowball.ts */
  snowball: 'snowball',
  /** 양방향: C→S 낚시 대회 상황 요청 (내용 없음), S→C 대회 날 순위 (DerbyMessage — 접속한 모두에게, 기록이 바뀌거나 시작·끝날 때) — derby.ts */
  derby: 'derby',
  /** C→S: 연 띄우기·감기 (KiteMessage) — 높이는 Player.act로 모두에게 (kite.ts) */
  kite: 'kite',
  /** S→C: 바람 신호 (KiteGustMessage) — in 뒤에 바람이 닿음 */
  kiteGust: 'kiteGust',
  /** C→S: 줄 당기기 (KitePullMessage) */
  kitePull: 'kitePull',
  /** S→C: 당긴 결과 (KiteResultMessage) */
  kiteResult: 'kiteResult',
  /** 양방향: C→S 요리 대회 상황 요청 (내용 없음), S→C 대회 날 순위 (CookoffMessage — 접속한 모두에게) — cookoff.ts */
  cookoff: 'cookoff',
  /** C→S: 심사 상에 든 요리 내기 (CookoffEnterMessage) */
  cookoffEnter: 'cookoffEnter',
  /** 양방향: C→S 팻말에서 숨바꼭질 끼기·빠지기 (내용 없음), S→C 지금 판 (HideMessage — 마을에 있는 모두에게) — hideSeek.ts */
  hide: 'hide',
  /** C→S: 술래가 들춰 보기 (HideFindMessage) */
  hideFind: 'hideFind',
} as const;

/** C→S: 들고 있는 눈덩이(툴바 칸)를 바라보는 쪽으로. facing = 누른 순간 바라본 쪽 (돌자마자 던져도 서버가 아직 옛 방향일 수 있어서 — 위치는 서버 것) */
export interface SnowThrowMessage {
  slot: number;
  facing?: string;
}

/** S→C: 눈덩이가 (x, y)에서 (toX, toY)까지 날아감. hit = 맞은 사람 세션 */
export interface SnowThrownMessage {
  session: string;
  x: number;
  y: number;
  toX: number;
  toY: number;
  hit?: string;
}

/** C→S: 들고 있는 가을 작물을 수확 바구니에 (한 번에 HARVEST_BATCH개까지) */
export interface HarvestOfferMessage {
  slot: number;
}

/** S→C: 가을 수확제 바구니 (mine은 나에게만 보낼 때, 모두에게 보낼 때는 0) */
export interface HarvestMessage {
  active: boolean;
  total: number;
  goal: number;
  mine: number;
  daysLeft: number;
}

/** S→C: 마을 낚시 대회 (shared derby.ts) — day: 오늘이 대회 날, on: 지금 대회 중, entries: 오늘 기록 (점수 0~1000) */
export interface DerbyMessage {
  day: boolean;
  on: boolean;
  entries: { name: string; score: number; at: number }[];
}

/** 연날리기 (kite.ts): slot = 연이 있는 툴바 칸, stop = 줄 감기 */
export interface KiteMessage {
  slot?: number;
  stop?: boolean;
}
export interface KiteGustMessage {
  n: number;
  /** 바람이 닿기까지 (ms) */
  in: number;
}
export interface KitePullMessage {
  n: number;
  /** 바람이 닿은 때와의 차이 (ms, 먼저 당기면 음수) */
  off: number;
}
export interface KiteResultMessage {
  n: number;
  /** 0 빗나감 · 1 괜찮음 · 2 딱 맞음, 당기지 않고 보냈으면 null */
  grade: 0 | 1 | 2 | null;
  h: number;
  /** 내 가장 높은 기록 */
  best?: boolean;
  /** 바로 뒤에 별연이 든 가방 갱신이 옴 */
  gift?: boolean;
}

/** S→C: 마을 요리 대회 (cookoff.ts) — DerbyMessage와 같은 모양, 주제·심사는 날짜로 앎 */
export type CookoffMessage = DerbyMessage;
export interface CookoffEnterMessage {
  slot: number;
}

/** S→C: 숨바꼭질 한 판 (hideSeek.ts). 사람은 session 번호 */
export interface HideMessage {
  phase: 'gather' | 'hide' | 'seek' | 'end';
  /** 이 단계가 끝나기까지 (ms) */
  ms: number;
  joined: string[];
  seekers: string[];
  /** 아직 안 들킨 사람 */
  hiders: string[];
  total: number;
  found: number;
  /** 놓인 물건 (고양이가 들었는지는 모름) */
  props: { i: number; x: number; y: number; kind: string }[];
}
export interface HideFindMessage {
  i?: number;
  session?: string;
}

/** S→C: 눈덩이를 뭉친 칸 */
export interface SnowGatheredMessage {
  x: number;
  y: number;
}

/** S→C: 열매나무 흔들기 효과. itemId가 없으면 잎만 흔들림 (오늘 이미 땄거나 쉬는 계절) */
export interface TreeShakenMessage {
  x: number;
  y: number;
  itemId?: string;
  quantity?: number;
}

/** 고른 칸의 아이템(도구·씨앗)으로 대상 칸에 행동. 다 자란 작물은 무엇을 들고 있든 수확 */
export interface UseToolMessage {
  /** 인벤토리 칸 번호 (툴바 0~9) */
  slot: number;
  /** 대상 타일 좌표 */
  x: number;
  y: number;
}

export interface MoveItemMessage {
  from: number;
  to: number;
}

/**
 * 돈이 오가는 요청에는 클라이언트가 만든 요청 번호(req)를 붙임.
 * 서버는 같은 번호를 두 번 처리하지 않음 → 같은 판매를 빠르게 여러 번 보내도 한 번만.
 */
export interface BuyMessage {
  req: string;
  itemId: string;
  quantity: number;
  /** 떠돌이 상인에게서 살 때 (장터 해금 후 주말, 할인) */
  shop?: 'merchant';
  /** 화면이 본 한 개 값: 서버 값과 다르면 사지 않음 (오늘의 가구가 06시에 바뀌는 순간 등) */
  price?: number;
}

export interface SellMessage {
  req: string;
  slot: number;
  quantity: number;
  /** 화면에서 본 이 개수의 골드 합 (market.ts). 서버 합이 이보다 낮으면(06시가 지남·귀한 값을 다 받음) 팔지 않고 다시 물음 */
  expect?: number;
}

export type ShipMessage = SellMessage;

export interface ShippingEntry {
  itemId: string;
  quantity: number;
  /** 넣은 때 값으로 정해진 골드 합 (오늘의 귀한 값 — 없으면 기준가) */
  value?: number;
}

/** 오늘의 귀한 것 하나 (market.ts) */
export interface MarketView {
  itemId: string;
  kind: 'crop' | 'fish' | 'forage';
  mult: number;
  /** 까닭을 들려주는 주민 */
  teller: string;
  line: string;
}

/** S→C 오늘 시세 */
export interface MarketMessage {
  /** 시세 날 (한국 시간 06시마다) */
  day: number;
  /** 다음에 바뀌는 시각 (서버 시계 ms) */
  changesAt: number;
  picks: MarketView[];
  /** 오늘 더 받을 수 있는 웃돈 */
  bonusLeft: number;
  bonusCap: number;
  /** 오늘 찜한 물건 (picks의 mult에 이미 더해져 있음). 아직이면 null */
  fav: string | null;
}

/** 오늘의 귀한 것 하나 찜하기 (C→S, MESSAGE.marketFav) — 답은 market */
export interface MarketFavMessage {
  itemId: string;
}

export interface BlockMessage {
  /** 캐릭터 이름 */
  name: string;
}

export interface BlocksMessage {
  blocked: { characterId: string; name: string }[];
}

export interface ReportMessage {
  name: string;
  /** 사유 (REPORT_REASON_MAX자까지) */
  reason: string;
}

export interface UnshipMessage {
  req: string;
  /** 출하함 목록의 몇 번째 */
  index: number;
}

/** 아침 출하 정산 카드 (safety.ts settleShipping) */
export interface ShipReportMessage {
  /** 받은 골드 합 */
  gold: number;
  /** 팔린 것 (같은 물건은 합침), value = 그 물건으로 받은 골드 */
  entries: { itemId: string; quantity: number; value: number }[];
  /** 접속하기 전·맵을 옮기는 사이 정산됨 → 골드는 이미 처음 받은 가방에 들어 있음 */
  late: boolean;
}

export interface DiscardMessage {
  req: string;
  slot: number;
  quantity: number;
}

export interface InventoryMessage {
  gold: number;
  slots: (Slot | null)[];
  /** 출하함에 넣어 둔 것 (다음 날 06:00 정산) */
  shipping: ShippingEntry[];
  /** 내 농장 확장 단계 */
  farmLevel: number;
  /** 가방 확장 진행 (칸 수·받은 확장권·특수 의뢰) */
  bag: BagState;
}

export interface InventoryUpdateMessage {
  gold?: number;
  /** 바뀐 칸만: [칸 번호, 내용] */
  slots?: [number, Slot | null][];
  shipping?: ShippingEntry[];
  farmLevel?: number;
  bag?: BagState;
}

export interface NoticeMessage {
  text: string;
  kind: 'info' | 'error' | 'harvest' | 'social' | 'town';
}

// ── 소셜 ────────────────────────────────────────────────

export interface ChatSendMessage {
  channel: ChatChannel;
  text: string;
  /** 귓속말 받을 캐릭터 이름 */
  to?: string;
}

export interface ChatMessage {
  channel: ChatChannel;
  /** 보낸 사람 이름 */
  from: string;
  text: string;
  /** 근처 채팅: 말풍선을 띄울 보낸 사람의 sessionId */
  session?: string;
  /** 귓속말: 받는 사람 이름 (내가 보낸 귓속말을 내 창에 보여 줄 때) */
  to?: string;
}

export interface EmoteSendMessage {
  id: EmoteId;
}

export interface EmoteMessage {
  session: string;
  id: EmoteId;
}

export interface ActMessage {
  session: string;
  /** 동작 모양 (shared toolPose — 든 아이템 id는 보내지 않음), 없으면 맨손 */
  pose?: ActPose;
}

export interface SpawnHitMessage {
  id: string;
  /** 큰 나무 등: 들고 있는 도구 칸 */
  slot: number;
  /** 할 말이 남은 주민을 몇 칸 밖에서 부르기 (하트 고르기 대화만 — 들고 있는 물건은 보지 않음) */
  call?: boolean;
}

export interface SpawnPickedMessage {
  id: string;
}

export interface WardrobeMessage {
  /** 옷장에 있는 옷 id (처음 옷 포함) */
  owned: string[];
  /** 지금 입은 옷 (encodeOutfit) */
  outfit: string;
}

/** 마을 축제 (예정·진행 중이 없으면 festival null), 순위 10위까지, 내 출품 */
export interface FestivalMessage {
  festival: {
    name: string;
    theme: 'crop' | 'fish' | 'any';
    startsAt: number;
    endsAt: number;
    active: boolean;
  } | null;
  top: { name: string; itemId: string; score: number }[];
  count: number;
  mine: { rank: number; itemId: string; score: number } | null;
}

export interface FestivalEnterMessage {
  req: string;
  slot: number;
}

/** 침대에서 자기: 침대가 놓인 왼쪽 위 칸 */
export interface SleepMessage {
  x: number;
  y: number;
}

/** 집 방명록: 주인 이름, 받은 ♥ 수, 보여 줄 줄들 */
export interface GuestbookMessage {
  ownerName: string;
  likes: number;
  /** 사진 액자에 받은 ♥ 모두 (손님마다는 entries의 photoLikes) */
  photoLikes?: number;
  entries: GuestbookEntry[];
  /** 이 집 액자에 걸린 사진 모음 (photoFrame.ts photoAlbum — ♥ 많은 차례) */
  photos?: PhotoAlbumEntry[];
}

export interface GuestLikeMessage {
  liked: boolean;
}

export interface GuestNoteMessage {
  text: string;
}

export interface GuestEraseMessage {
  characterId: string;
}

export interface GuestVisitsMessage {
  visits: GuestVisit[];
}

export interface GuestReplyMessage {
  /** 답글을 달 손님 캐릭터 */
  characterId: string;
  text: string;
}

/** 사진 액자에 거는 작은 사진 (photoFrame.ts encodePhoto). (x, y) = 액자가 차지한 칸 하나 */
/** 손님이 사진이 걸린 액자에 ♥ (C→S: 액자 칸, S→C: 방 모두에게 액자 칸과 누른 사람) */
/** 편지 모음첩: 이 날 받은 편지의 ★ 켜고 끄기 (residentLetters.ts toggleLetterKeep) */
export interface LetterKeepMessage {
  d: number;
}

export interface PhotoLikeMessage {
  x: number;
  y: number;
  name?: string;
}

export interface PhotoFrameMessage {
  x: number;
  y: number;
  photo: string;
}

export interface DecorTurnMessage {
  x: number;
  y: number;
}

export interface DecorPushMessage {
  /** 가구가 차지한 칸 하나 */
  x: number;
  y: number;
  /** 미는 쪽 (바라보는 방향) */
  dir: 'down' | 'left' | 'right' | 'up';
}

/** 잔 결과 (화면이 어두워졌다 밝아짐) */
export interface BreakfastMessage {
  /** 먹은 뒤 기력 */
  energy: number;
  /** 날씨에 맞는 요리였는지 (날씨 덤) */
  weatherMatch: boolean;
}

/** 마을 전시 (S→C, MESSAGE.museum): 아이템 id → 처음 맡긴 사람 */
export interface MuseumMessage {
  shown: Record<string, MuseumShown>;
}

/** 숨은 길 안쪽에서 살펴보기 (C→S, MESSAGE.secret) */
export interface SecretMessage {
  req: string;
}

/** 숨은 자리를 처음 찾음 (S→C, MESSAGE.secretFound) */
export interface SecretFoundMessage {
  id: SecretId;
}

/** 전시실에 맡기기 (C→S, MESSAGE.exhibit). itemId = 화면이 본 그 칸의 물건 (다르면 거절) */
export interface ExhibitMessage {
  req: string;
  slot: number;
  itemId: string;
}

/** 내 통발 (S→C, MESSAGE.traps). 무엇이 걸렸는지는 건질 때 trapCatch 로 */
export interface TrapsMessage {
  traps: TrapView;
}

/** 통발 놓기·건지기 (C→S, MESSAGE.trapSet·trapPull). 자리는 지금 있는 맵 */
export interface TrapMessage {
  req: string;
}

/** 건진 것 (S→C, MESSAGE.trapCatch) */
export interface TrapCatchMessage {
  got: { itemId: string; quantity: number }[];
}

/** 밧줄 걸기 (C→S, MESSAGE.rope). 구덩이는 지금 있는 맵의 것 */
export interface RopeMessage {
  req: string;
}

/** 밧줄을 걸었음 (S→C, MESSAGE.ropeHung): 내려갈 수 있게 된 층 */
export interface RopeHungMessage {
  map: string;
}

/** 오늘의 작은 운·음식 덤 (boosts.ts) */
export interface BoostsMessage {
  /** 오늘의 작은 운 (느긋한 날은 null) */
  luck: { kind: BoostKind; name: string; effect: string } | null;
  /** 먹은 요리의 덤 (없으면 null). leftMs = 남은 시간 — 화면이 받은 때부터 셈 */
  meal: { kind: BoostKind; itemId: string; effect: string; leftMs: number } | null;
}

export interface SleptMessage {
  energy: number;
  /** 「오늘 하루」 카드 (dayLog.ts) */
  day: DayLog;
}

/** 내 주민 친밀도 (주민 id → 친밀도·마지막으로 말 건 날·받은 선물 수) */
export interface ResidentsMessage {
  bonds: Record<
    string,
    {
      points: number;
      talkDay: number;
      gifted: number;
      bday?: number;
      /** 주민끼리 심부름 맡은 날·전한 날 (residentRelay.ts) */
      relay?: number;
      /** 좋아하는 꽃 색을 알아냄 (flowerBreed.ts FAV_FLOWERS) */
      favKnown?: boolean;
      /** 좋아하는 꽃을 준 횟수·답례 꽃병을 받음 (flowerBreed.ts FAV_VASES) */
      favGifts?: number;
      vaseSent?: boolean;
      relayDone?: number;
      /** 가게 주인 심부름 진행 (keeperStories.ts) */
      errands?: Partial<Record<string, { ch: number; step?: 'deliver' | 'return'; day: number }>>;
      /** 주민 이야기 진행 (residentTales.ts) */
      tale?: TaleProgress;
      /** 주민 이야기 둘째 장 (residentTales2.ts) */
      tale2?: TaleProgress;
      /** 단짝 이웃 진행 (residentPal.ts) */
      pal?: PalProgress;
      /** 자기 별자리를 알려 준 날·본 뒤 반가운 말 (residentStars.ts) */
      starTold?: number;
      starSaid?: boolean;
      /** 등대 복구 뒤 한 번 하는 말을 했음 (lighthouseTalk.ts) */
      lightSaid?: boolean;
    }
  >;
  /** 오늘 날짜 (requestDay, 오늘 말을 걸었는지 보려고) */
  day: number;
}

export interface ResidentTalkMessage {
  /** spawn id (말풍선 위치) */
  id: string;
  text: string;
  /**
   * 하트 1~5 고르기 대화: 질문은 text, 대답 중 하나를 골라 residentChoice로.
   * heart 0 = 단짝 이웃의 준비·함께 걷기 (residentPal.ts) — 닫으면 다음에 말을 걸 때 다시
   */
  chat?: {
    residentId: string;
    heart: number;
    options: string[];
    /** heart 0 질문의 번호 — 대답에 그대로 */ q?: number;
  };
}

/** 약속의 하루: 그림 한 장(주민마다)과 이야기, 가운데에 고르는 말 하나 */
export interface PalSceneMessage {
  /** spawn id */
  id: string;
  residentId: string;
  /** 질문의 번호 — 대답(residentChoice)에 그대로 */
  q: number;
  place: string;
  lines: string[];
  question: string;
  options: string[];
  /** 준비에서 고른 것 (그림에 같이 — 풀·작물·요리 id, 글씨 색 번호) */
  pick: string;
  /** 지금 날씨 (창밖·하늘 그림) */
  weather: Weather;
}

export interface PalSceneEndMessage {
  residentId: string;
  lines: string[];
}

/** 문패 글 (houseStyle.ts cleanPlateText로 정리) */
export interface PlateTextMessage {
  req: string;
  text: string;
}

/** 가게 주인 심부름: take = 맡기, finish = 주민의 대답을 전하고 마치기 (그 가게 주인 곁에서) */
export interface ErrandMessage {
  req: string;
  keeper: string;
  op: 'take' | 'finish';
}

/** 평소 선물: id = 주민 spawn id, slot·itemId = 든 칸과 그 물건 (바뀌었으면 거절) */
export interface ResidentGiftMessage {
  id: string;
  slot: number;
  itemId: string;
}

export interface ResidentChoiceMessage {
  residentId: string;
  heart: number;
  /** options 번호 */
  choice: number;
  /** heart 0(단짝 이웃)이면 받은 질문의 번호: 뒤이어 다른 질문이 열렸으면 앞 질문의 대답은 버림 */
  q?: number;
}

/** 오늘의 부탁 (게임 날짜, 3개와 들어줬는지) */
export interface RequestsMessage {
  day: number;
  /** 다음 새 부탁이 오는 시각 (ms, 매일 오전 6시) */
  resetsAt: number;
  list: {
    itemId: string;
    quantity: number;
    reward: number;
    from: string;
    skill: string;
    done: boolean;
  }[];
  bonus: number;
}

export interface RequestTurnInMessage {
  req: string;
  index: number;
  /** 화면에 보이던 목록의 날짜 (오전 6시가 지나 목록이 바뀌었으면 서버가 거절하고 새 목록을 보냄) */
  day: number;
}

/** 진행 중인 운영자 이벤트 (없으면 빈 목록) */
export interface EventMessage {
  events: { name: string; luck: number; xp: number; endsAt: number }[];
}

/** 내 동물 친구들 (동물 id → 하트·마지막으로 먹이 준 날) */
export interface CrittersMessage {
  bonds: Record<string, { hearts: number; fedDay: number }>;
  /** 방금 먹이를 받은 동물 (spawn id) → 화면에 하트 */
  fed?: string;
}

/** 내 반려동물 (없으면 null) */
export interface PetMessage {
  pet: Pet | null;
  /** 방금 바구니를 들여다봄 → 만남 창을 열어도 됨 */
  meet?: true;
}

export interface PetAdoptMessage {
  req: string;
  kind: PetKind;
  coat: string;
  name: string;
}

export interface PetTrickMessage {
  trick: string;
}

export interface PetTrickShow {
  /** 반려동물의 spawn id */
  id: string;
  trick: string;
  /** 아직 배우는 중 (갸우뚱하고 끝남) */
  learning?: true;
}

export interface PetCollarMessage {
  collar: string;
}

export interface PetClothesBuyMessage {
  req: string;
  /** PET_CLOTHES id */
  id: string;
}

export interface KnitWearMessage {
  req: string;
  /** 가방 칸 */
  slot: number;
  /** 화면이 고른 물건 (그사이 칸이 바뀌었으면 쓰지 않음) */
  itemId: string;
}

export interface PetWearMessage {
  /** PET_CLOTHES id ('' = 벗기) */
  wear: string;
}

export interface PetHappyMessage {
  /** 반려동물의 spawn id */
  id: string;
}

/** 내 닭장 (아직 짓지 않았으면 null) */
export interface CoopMessage {
  coop: Coop | null;
}

export interface CoopActMessage {
  req: string;
  /** build·upgrade: 목수 앞에서 짓기·넓히기 / 나머지는 놓은 닭장 곁에서 */
  act: 'build' | 'upgrade' | 'chick' | 'feed' | 'collect' | 'send';
  /** chick: 이름·털빛 */
  name?: string;
  coat?: string;
  /** feed: 넣을 것 (닭 모이·작물) */
  itemId?: string;
  /** send: 닭 번호 */
  hen?: number;
  /** upgrade: 넓힐 단계 (화면이 본 다음 단계 — 두 번 눌러도 두 단계를 사지 않게) */
  level?: number;
}

/** 내 외양간 (아직 짓지 않았으면 null) */
export interface BarnMessage {
  barn: Barn | null;
}

export interface BarnActMessage {
  req: string;
  /** build·upgrade: 목수 앞에서 짓기·넓히기 / 나머지는 놓은 외양간 곁에서 */
  act: 'build' | 'upgrade' | 'bring' | 'feed' | 'collect' | 'send';
  /** bring: 데려올 동물(STOCK)·이름·털빛 */
  kind?: string;
  name?: string;
  coat?: string;
  /** feed: 넣을 것 (여물·작물) */
  itemId?: string;
  /** send: 동물 번호 */
  animal?: number;
  /** upgrade: 넓힐 단계 (화면이 본 다음 단계 — 두 번 눌러도 두 단계를 사지 않게) */
  level?: number;
}

/** 내 유리 온실 (아직 짓지 않았으면 null) */
export interface GreenhouseMessage {
  greenhouse: Greenhouse | null;
}

export interface GreenhouseActMessage {
  req: string;
  /** build·upgrade: 목수 앞에서 짓기·넓히기 / 나머지는 놓은 온실 곁에서 */
  act: 'build' | 'upgrade' | 'plant' | 'pot' | 'water' | 'harvest' | 'clear';
  /** plant: 심을 씨앗 / pot: 들일 과일나무 (GREENHOUSE_POTS id) */
  itemId?: string;
  /** plant: 심을 자리 하나 (없으면 빈 자리에 가진 만큼) / pot: 놓을 자리 (꼭) / clear: 뽑을 자리 */
  bed?: number;
  /** upgrade: 넓힐 단계 (화면이 본 다음 단계 — 두 번 눌러도 두 단계를 사지 않게) */
  level?: number;
  /** clear: 화면이 본 작물 (그사이 바뀌었으면 뽑지 않게) */
  crop?: string;
}

/** 내 도감 (아이템 id → 처음 얻은 시각 ms, 받은 보상 수) */
export interface CollectionMessage {
  found: Record<string, number>;
  rewarded: number;
  /** 방금 새로 기록된 것 (화면에서 표시) */
  added?: string[];
  /** 물고기 id → 가장 큰 기록 (cm) */
  sizes?: Record<string, number>;
  /** 가구 도감: 가구 id → 처음 가진 시각 (ms, furnitureSets.ts) */
  furniture?: Record<string, number>;
  /** 별자리 id → 처음 본 시각 (ms) */
  stars?: Record<string, number>;
  /** 찻집 단골 수첩: 도장 찍은 계절 (teaStall.ts) */
  teas?: Season[];
  /** 네 도장으로 작은 찻상을 받았는지 */
  teaRewarded?: boolean;
  /** 꽃 교배로 처음 피운 색 번호 → 시각 (flowerBreed.ts) */
  blooms?: Record<string, number>;
  /** 처음 칠해 본 가구 색 번호 → 시각 (furniturePaint.ts) */
  paints?: Record<string, number>;
  /** 편지 모음첩 (residentLetters.ts LetterNote) */
  letters?: LetterNote[];
  /** 모음첩 스티커 (얻은 주민 id) */
  stickers?: string[];
  /** 모음첩 표지·붙인 스티커 */
  cover?: LetterCoverChoice;
  /** 마을 이야기 진행 (townStory.ts) */
  town?: TownStoryProgress;
  /** 마을 이야기 2부 진행 (townStory2.ts) */
  town2?: TownStoryProgress;
  /** 마을 이야기 3부 진행 (townStory3.ts) */
  town3?: TownStoryProgress;
  /** 마을 이야기 4부 진행 (townStory4.ts) */
  town4?: TownStoryProgress;
  /** 마을 이야기 5부 진행 (townStory5.ts) */
  town5?: TownStoryProgress;
  fest?: FestProgress;
  leaf?: LeafProgress;
  picnic?: PicnicProgress;
  /** 내가 마을 전시실에 맡긴 것 (museum.ts) */
  museum?: MuseumRecord;
  /** 새 도감: 새 id → 처음 본 시각 (ms, birds.ts) */
  birds?: Record<string, number>;
  /** 연날리기 기록 (kite.ts), gift = 별연을 받았음 */
  kite?: { best: number; gift?: boolean };
  /** 요리 대회: 가장 최근에 나간 날 가장 좋은 접시 (cookoff.ts) */
  cookoff?: { day: number; score: number; dish: string };
  /** 숨바꼭질 기록 (hideSeek.ts) */
  hide?: { games: number; found: number; escaped: number };
  /** 거둔 왕 작물: 작물 id → 거둔 수 (kingCrop.ts) */
  kings?: KingRecord;
  /** 처음 거둔 반짝 작물: 원래 작물 id → 시각 (ms) */
  shiny?: Record<string, number>;
  /** 갈 수 있는 가장 깊은 동굴 층 (caveFloors.ts, 없으면 1층) */
  caveDepth?: number;
  /** 찾은 숨은 길 (secrets.ts) */
  secrets?: SecretRecord;
  /** 숨은 길 뒷이야기 진행 (secretTale.ts) */
  secretTale?: TownStoryProgress;
  /** 축제 등불을 단 해 (festLantern.ts) */
  festLantern?: FestLanternRecord;
  /** 이 도감이 표지 고르기의 답이면 그 요청 번호 (LetterCoverMessage.q) */
  coverSeq?: number;
}

/** 별 보기 결과 (S→C, MESSAGE.stargaze — C→S는 내용 없음): 오늘 밤의 별자리, 처음 봤는지 */
/** 축제 등불을 닮 (S→C, MESSAGE.festLantern — 마을 룸 모두에게): 누가·어느 계절 */
export interface FestLanternMessage {
  sessionId: string;
  season: Season;
}

/** 잎등을 띄움 (S→C, MESSAGE.leafLantern — 마을 룸 모두에게): 띄운 사람·자리(px)·계절·그날 밤 마을 수 */
export interface LeafLanternMessage {
  sessionId: string;
  x: number;
  y: number;
  season: Season;
  tonight: number;
}

export interface StargazeMessage {
  id: string;
  isNew: boolean;
  /** 본 별자리 수 (주민 별자리면 본 주민 별자리 수) */
  count: number;
  /** 주민 별자리면 알려 준 주민 id (residentStars.ts) */
  resident?: string;
}

/** 점검 예정 (없으면 at null). 화면 위에 카운트다운 */
export interface MaintenanceMessage {
  at: number | null;
  text: string;
}

/** 집 고치기: 가진 벽지·바닥(처음 것 빼고)과 지금 쓰는 것 */
export interface HouseStyleMessage {
  owned: string[];
  wall: string;
  floor: string;
  /** 집 단계 (houseLevel.ts, 오늘 기준 — 끝난 공사 포함) */
  level: number;
  /** 집 저금통에 모은 골드 */
  fund: number;
  /** 공사 중이면 완성되는 단계·게임 날짜 */
  build?: { level: number; readyDay: number };
  /** 바깥 꾸밈 (houseStyle.ts — 처음 것이면 그 id) */
  roof: string;
  siding: string;
  mailbox: string;
  nameplate: string;
  /** 문패에 새긴 글 (없으면 빈 글) */
  plateText: string;
}

/** 집 저금통: put 넣기 · take 꺼내기 (amount G) · build 공사 시작 */
export interface HouseFundMessage {
  req: string;
  op: 'put' | 'take' | 'build';
  amount?: number;
}

/** 잡화점에서 벽지·바닥 사기(안 가진 것) 또는 바꾸기(가진 것) */
export interface HouseStyleBuyMessage {
  req: string;
  id: string;
}

export interface OutfitBuyMessage {
  req: string;
  itemId: string;
}

export interface OutfitWearMessage {
  /** encodeOutfit 문자열 */
  outfit: string;
}

/** 이름 아래에 보일 칭호 고르기 (playerTitle.ts titlePickProblem) */
export interface TitlePickMessage {
  /** 얻은 칭호, '' = 고르지 않음(맨 앞 칭호), TITLE_NONE = 안 보임 */
  pick: string;
}

export interface TitlesMessage {
  /** 얻은 칭호 (앞의 것이 먼저 보임) */
  titles: string[];
  /** 고른 것 (TitlePickMessage.pick과 같은 값) */
  pick: string;
  /** 게임에 있는 칭호 수 */
  total: number;
}

export interface FriendInfo {
  characterId: string;
  /** 농장 방문 때 쓰는 주인 계정 id */
  accountId: string;
  name: string;
  online: boolean;
  /** 접속 중이면 있는 곳 ("마을 광장", "OO의 농장") */
  where?: string;
  /** 내가 친구로 추가했음 */
  added: boolean;
  /** 상대가 나를 친구로 추가했음 → 상대 농장에 놀러 갈 수 있음 */
  addedMe: boolean;
  /** 내가 이 친구에게 밭일을 맡김 (farmHelp.ts) */
  helper: boolean;
  /** 이 친구가 나에게 밭일을 맡김 */
  helps: boolean;
  /** 상대 농장 섬 시드 (island.ts, 놀러 갈 때 지도를 미리 그림) */
  island?: string;
}

export interface FriendsMessage {
  friends: FriendInfo[];
}

export interface FriendAddMessage {
  name: string;
}

export interface FriendRemoveMessage {
  characterId: string;
}

export interface FriendHelperMessage {
  characterId: string;
  on: boolean;
}

export interface FarmHelpMessage {
  /** 도와준 친구 이름 */
  name: string;
  itemId: string;
  quantity: number;
}

export interface TradeRequestMessage {
  /** 거래할 상대의 sessionId (같은 맵) */
  target: string;
}

export interface TradeInviteMessage {
  from: string;
  name: string;
}

export interface TradeAnswerMessage {
  from: string;
  accept: boolean;
}

export type TradeOfferMessage = TradeOffer;

export interface TradeStateMessage {
  partner: string;
  mine: TradeOffer;
  theirs: TradeOffer;
  myConfirm: boolean;
  theirConfirm: boolean;
}

export interface TradeClosedMessage {
  /** true면 교환 완료, false면 취소 */
  done: boolean;
  reason: string;
}

export interface GiftMessage {
  req: string;
  /** 받을 사람 sessionId (같은 맵) */
  target: string;
  slot: number;
  quantity: number;
}

export interface ClockMessage {
  serverTimeMs: number;
}

/** 채팅창에 입력한 "/" 명령 그대로 */
export interface DevCommandMessage {
  command: string;
}

/**
 * Colyseus 룸 이름 = 맵 id. town은 모두가 같은 룸, farm은 owner마다 따로 (개인 농장).
 * 이름·외형은 서버가 DB의 캐릭터 정보로 정함.
 */
export interface JoinOptions {
  /** 어느 맵에서 포털을 타고 왔는지. 없으면 저장된 위치에서 시작. 도착 위치는 서버가 계산 */
  from?: MapId;
  /** farm 룸의 주인 계정 id. 내 농장이거나, 주인이 나를 친구로 추가했으면 들어갈 수 있음 */
  owner?: string;
}

/** 입장할 때는 Colyseus auth 토큰(JWT)도 함께 보냄: client.auth.token = session.token */

export interface MoveMessage {
  /** 클라이언트가 1씩 올리는 입력 번호. 서버는 처리한 마지막 번호를 player.seq로 돌려줌 */
  seq: number;
  /** 눌린 방향키 비트 (encodeInput 참고) */
  input: number;
}

export interface WelcomeMessage {
  protocolVersion: number;
  sessionId: string;
  serverTimeMs: number;
  /** 월드 시작 시각. 클라이언트가 게임 시계를 스스로 계산할 때 사용 */
  worldEpochMs: number;
  gameTime: GameTime;
  db: 'ok' | 'unavailable';
}

// ── 마을 의뢰 ───────────────────────────────────────────

export interface ProjectGoalView {
  label: string;
  itemId?: string;
  kind?: string;
  amount: number;
  current: number;
  /** 이 재료를 지금 게임에서 구할 수 있는지 (나무·돌 등은 M8부터) */
  available: boolean;
}

export interface ProjectView {
  id: string;
  name: string;
  description: string;
  unlockText: string;
  goals: ProjectGoalView[];
  completed: boolean;
}

export interface ProjectsMessage {
  projects: ProjectView[];
  /** 진행 중인 의뢰 id (모두 끝났으면 없음) */
  activeId?: string;
  /** 켜진 해금 (market, bridge, …) */
  unlocks: string[];
  /** 진행 중인 의뢰에 내가 낸 양 (목표 순서대로) */
  mine: number[];
  /** 진행 중인 의뢰 기여 순위 (많이 낸 순, 최대 5명) */
  ranking: { name: string; amount: number }[];
  /** 고정 의뢰를 다 끝낸 뒤 이번 주 목표가 끝날 때까지 남은 날 (오늘 포함) */
  weekDaysLeft?: number;
}

export interface ContributeMessage {
  req: string;
  slot: number;
  quantity: number;
}

// ── 채집·숙련도 ─────────────────────────────────────────

export interface GatherMessage {
  /** 채집 지점 이름 (맵 objects의 gather) */
  pointId: string;
  /** 고른 툴바 칸 (도끼·곡괭이가 필요한 지점) */
  slot: number;
}

export interface GatherHitMessage {
  pointId: string;
  hits: number;
  need: number;
}

export interface GatheredMessage {
  /** true면 이 맵의 전체 목록(새로 받음), 아니면 추가된 것만 */
  reset: boolean;
  pointIds: string[];
}

export interface SkillsMessage {
  xp: SkillXp;
  /** 고른 특기 { "farming5": "bumper" } (perks.ts) */
  perks: Perks;
}

export interface SkillPerkMessage {
  perk: string;
}

// ── 낚시·요리·제작·업그레이드 ───────────────────────────

export interface FishCastMessage {
  /** 낚싯대가 있는 툴바 칸 */
  slot: number;
  /** 던질 물 칸 */
  x: number;
  y: number;
}

export interface FishStartMessage {
  castId: string;
  /** 입질까지 (ms). 그 뒤에 미니게임 시작 */
  biteMs: number;
  seed: number;
  speed: number;
  bar: number;
  /** 미끼를 썼는지 */
  bait: boolean;
}

export interface FishResultMessage {
  castId: string;
  /** 누르기 시작·떼기가 일어난 틱 번호 (오름차순) */
  toggles: number[];
}

export interface FishEndMessage {
  caught: boolean;
  itemId?: string;
  /** 잡은 크기 (cm, fishing.ts fishSize) */
  size?: number;
  /** 그 물고기의 가장 큰 기록을 넘음 (처음 잡은 것은 아님) */
  record?: boolean;
}

export interface BugsMessage {
  /** 시간대 번호 (bugCatch의 at으로 돌려줌) */
  slot: number;
  list: { i: number; id: string; x: number; y: number }[];
}

export interface BugCatchMessage {
  /** 잠자리채가 있는 툴바 칸 */
  slot: number;
  /** 시간대 번호와 곤충 번호 (BugsMessage) */
  at: number;
  i: number;
}

export interface BirdsMessage {
  /** 시간대 번호 (birdWatch의 at으로 돌려줌) */
  slot: number;
  list: { i: number; id: string; x: number; y: number }[];
}

export interface BirdWatchMessage {
  /** 쌍안경이 있는 툴바 칸 */
  slot: number;
  /** 시간대 번호와 새 번호 (BirdsMessage) */
  at: number;
  i: number;
}

export interface BirdResultMessage {
  i: number;
  /** 끝까지 지켜봄 */
  seen: boolean;
  /** 이제 없음 (다 보여 주고 떠났거나, 놀라 날아감) */
  gone: boolean;
  /** seen이면: 새 id와 처음 본 것인지 */
  id?: string;
  isNew?: boolean;
  /** 바로 뒤에 선물이 든 가방 갱신이 옴 */
  gift?: boolean;
}

export interface NoteSendMessage {
  /** 악기가 있는 툴바 칸 */
  slot: number;
  /** 음 번호 0~7 */
  n: number;
}

export interface NoteMessage {
  session: string;
  inst: InstrumentId;
  n: number;
}

export interface BugResultMessage {
  i: number;
  caught: boolean;
  /** 이제 없음 (잡았거나 날아가 버림) */
  gone: boolean;
  itemId?: string;
}

export interface CraftMessage {
  req: string;
  recipeId: string;
  quantity: number;
}

export interface SmeltMessage {
  req: string;
  /** smelting.ts SMELT_RECIPES id (= 나오는 주괴·절임) */
  recipeId: string;
  quantity: number;
}

export interface SmeltingMessage {
  jobs: SmeltJob[];
}

export interface EatMessage {
  slot: number;
}

/** 처마 찻집에서 차 한 잔 (req: 같은 요청을 두 번 처리하지 않게) */
export interface DrinkTeaMessage {
  req: string;
  /** 단골 수첩 찻상 받기 (차는 사지 않음 — 이미 받았으면 아무것도 바뀌지 않음) */
  claim?: boolean;
}

export interface UpgradeMessage {
  req: string;
  /** 업그레이드할 도구 id (watering_can 등) */
  from: string;
}

export interface ExpandMessage {
  req: string;
}

export interface ChestOpenMessage {
  x: number;
  y: number;
}

/** 칸 하나를 통째로 옮김. put = 가방 slot → 상자, take = 상자 slot → 가방 */
export interface ChestMoveMessage {
  x: number;
  y: number;
  dir: 'put' | 'take';
  slot: number;
}

/** 상자 내용 (열 때, 옮길 때마다 전부). closed면 창을 닫음 (상자가 없어짐 등) */
export interface ChestMessage {
  x: number;
  y: number;
  items: (Slot | null)[];
  /** 이름표 (없으면 빈 글) */
  label: string;
  closed?: boolean;
}

export interface ChestLabelMessage {
  x: number;
  y: number;
  text: string;
}

export interface BagTicketMessage {
  slot: number;
}

/** 이 아이템을 가진 만큼(남은 만큼까지) 냄 */
export interface BagQuestMessage {
  req: string;
  itemId: string;
}

/** 플레이테스트 의견. 위치·게임 시각·버전은 서버가 붙임 */
export interface FeedbackMessage {
  req: string;
  kind: FeedbackKind;
  text: string;
  /** 브라우저·화면 크기·fps (버그 재현용, 200자까지) */
  client?: string;
}

/** 받은 편지 하나 */
export interface MailInfo {
  id: number;
  from: string;
  text: string;
  itemId?: string;
  quantity: number;
  gold: number;
  /** 보낸 시각 (ms) */
  sentAt: number;
  /** 물건·골드를 받았음 */
  claimed: boolean;
  /** 주민 편지에 답장할 수 있음 (REPLY_CHOICES 중 하나) */
  reply?: boolean;
}

/** 주민 편지에 답장 (shared residentLetters.ts REPLY_CHOICES 번호) */
export interface ResidentReplyMessage {
  id: number;
  pick: number;
}

/** 편지 보내기. 물건은 가방 slot에서 quantity개, 골드는 gold (둘 다 없어도 됨) */
export interface MailSendMessage {
  req: string;
  to: string;
  text: string;
  slot?: number;
  quantity?: number;
  gold?: number;
}

export interface MailClaimMessage {
  req: string;
  id: number;
}

export interface MailDeleteMessage {
  id: number;
}

/** 받은 편지 (최근 것부터). sent: 내가 보낸 편지가 저장됨 (쓰던 편지 비우기) */
export interface MailMessage {
  letters?: MailInfo[];
  sent?: boolean;
}

export interface MailboxMessage {
  unread: number;
}

export interface GmReplyMessage {
  lines: string[];
  /** 실패·권한 없음이면 error */
  kind?: 'info' | 'error';
}

/** 운영자 소환·구출: 이 맵으로 옮겨 감 (도착 위치는 서버가 정함) */
export interface AdminMoveMessage {
  map: MapId;
  /** farm이면 주인 계정 id */
  owner?: string;
}
