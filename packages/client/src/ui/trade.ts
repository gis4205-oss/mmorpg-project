// 마을 상점 가게(사기·팔기 — 가게 주인마다 분류가 다름, shared shops.ts)·출하함(넣기)·떠돌이 상인(할인 사기) 창 (HTML).
// 실제 판정은 서버, 여기서는 요청만 보냄
import {
  josa,
  marketDayStart,
  marketMult,
  marketPctText,
  marketSale,
  sellPriceFor,
  type MarketMessage,
  merchantStock,
  weeklyDecor,
  cropById,
  type GameTime,
  type ItemDef,
  type MerchantSection,
  BAG_MAX,
  BAG_TICKET_LEVELS,
  BAG_TICKET_MAX,
  currentQuest,
  nextTicketLevel,
  questRemaining,
  totalLevel,
  FARM_EXPANSIONS,
  SKILL_NAMES,
  UPGRADES,
  countItem,
  levelOf,
  type SkillXp,
  PREMIUM_FARMING_LEVEL,
  itemById,
  lockedSeeds,
  shopStock,
  furnitureStock,
  outdoorDecorStock,
  weeklyDecorStock,
  dailyFurnitureStock,
  dailyFurnitureDay,
  dailyFurnitureSeason,
  setHelperPick,
  setHelperStock,
  rebuyStock,
  DAILY_REBUY_MULT,
  nextMarketChange,
  weeklyDecorDaysLeft,
  weeklyDecorNextChange,
  furnitureSeason,
  SEASON_NAMES,
  type Season,
  outfitStock,
  gradeOf,
  HOUSE_STYLES,
  styleRewardLabel,
  EXTERIOR_PARTS,
  styleIn,
  DEFAULT_EXTERIOR,
  PLATE_TEXT_MAX,
  ownsStyle,
  type HouseStyleDef,
  type HouseStyleMessage,
  ISLAND_MOVE_PRICE,
  HOUSE_LEVELS,
  houseGoalText,
  nextHouseLevel,
  toGameTime,
  buyerOf,
  sellerOf,
  shopKeeperById,
  keeperGreeting,
  storyOfKeeper,
  errandState,
  residentById,
  type ResidentBonds,
  type ResidentsMessage,
  type Weather,
  type ShopKeeper,
  type ShopKeeperId,
  type ShopSection,
} from '@mmo/shared';
import { itemIcon, type InventoryUI } from './inventory.ts';
import { attachItemTip } from './itemInfo.ts';
import { outfitIcon } from '../art/outfitIcons.ts';
import { drawFloor, drawWallBand } from '../art/houseArt.ts';
import { drawMailbox } from '../art/mailboxArt.ts';
import { drawNameplate } from '../art/nameplateArt.ts';
import type { PixelBuf } from '../art/character.ts';
import { tabBar, type Tab } from './tabs.ts';
import { registerPanel } from './panelStack.ts';
import { keyHint } from './touch.ts';

export type TradeMode = 'shop' | 'bin' | 'merchant';

/** 가게 창 분류 (가게 주인마다 shops.ts sections에 있는 것만) */
type ShopTab = 'all' | ShopSection;
const SECTION_LABEL: Record<ShopSection, string> = {
  seeds: '씨앗·농기구',
  farm: '농장 넓히기',
  fishing: '낚시 도구',
  tools: '도끼·곡괭이',
  upgrade: '업그레이드',
  furniture: '가구',
  grow: '집 늘리기',
  house: '집 고치기',
  outfit: '옷',
  bag: '가방',
  sell: '팔기',
};
const shopTabs = (k: ShopKeeper): Tab<ShopTab>[] => [
  { id: 'all', label: '전체' },
  ...k.sections.map((id) => ({ id, label: SECTION_LABEL[id] })),
];
/** 떠돌이 상인 분류 */
type MerchantTab = 'all' | MerchantSection;
const MERCHANT_TABS: readonly Tab<MerchantTab>[] = [
  { id: 'all', label: '전체' },
  { id: 'rare', label: '희귀 씨앗' },
  { id: 'decor', label: '한정 꾸미기' },
  { id: 'seed', label: '할인 씨앗' },
];

export interface TradeActions {
  /** price: 화면이 본 한 개 값 (서버 값과 다르면 사지 않음) */
  buy(itemId: string, quantity: number, merchant: boolean, price?: number): void;
  /** expect: 화면이 보여 준 골드 합 (06시가 지났거나 귀한 값을 다 받아 내려갔으면 서버가 팔지 않고 다시 물음) */
  sell(slot: number, quantity: number, expect: number): void;
  ship(slot: number, quantity: number, expect: number): void;
  /** 출하함 목록 index번째를 되찾기 */
  unship(index: number): void;
  upgrade(from: string): void;
  expand(): void;
  /** 가방 특수 의뢰에 이 아이템을 가진 만큼 내기 */
  bagQuest(itemId: string): void;
  /** 옷 사기 (옷장으로) */
  buyOutfit(itemId: string): void;
  /** 벽지·바닥 사기(안 가진 것) 또는 바꾸기(가진 것) */
  houseStyle(id: string): void;
  /** 섬 이사 창 열기 */
  islandMove(): void;
  /** 집 저금통: 넣기·꺼내기 (amount G) · 공사 시작 (houseLevel.ts) */
  houseFund(op: 'put' | 'take' | 'build', amount?: number): void;
  /** 문패에 글 새기기 (빈 글이면 지움) */
  plateText(text: string): void;
  /** 가게 주인 심부름 맡기·마치기 (keeperStories.ts) */
  errand(keeper: string, op: 'take' | 'finish'): void;
}

export class TradePanel {
  mode: TradeMode | null = null;
  /** 마을 상점에서 연 가게 (mode가 'shop'일 때) */
  keeper: ShopKeeper | null = null;
  /** 가게 주인 인사 한마디 (shops.ts keeperGreeting — 창 위 한 줄, 머리 위 말풍선) */
  greeting = '';
  /** 가게를 연 수 (열 때마다 다른 인사) */
  private opens = 0;
  private greetN = 0;
  private greetWeather: Weather | undefined;
  readonly root: HTMLElement;
  private season: Season = 'spring';
  /** 떠돌이 상인 목록용 (이번 주 한정 꾸미기) */
  private time: GameTime | null = null;
  /** 고른 분류 (창을 새로 열면 전체) */
  private tab: string = 'all';
  /** 주민 친밀도 (가게 주인 심부름 진행 — keeperStories.ts) */
  private residents: ResidentsMessage | null = null;

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(
    private inv: InventoryUI,
    private actions: TradeActions,
    /** 숙련도 XP (고급 씨앗은 농사 Lv2부터, 업그레이드 조건) */
    private skills: () => SkillXp | null = () => null,
    /** 옷장에 있는 옷 id */
    private wardrobe: () => readonly string[] = () => [],
    /** 집 고치기 상태 (아직 못 받았으면 null) */
    private house: () => HouseStyleMessage | null = () => null,
    /** 서버 시각 (이번 주 꾸미기는 기기 시계가 아니라 서버 시각으로 — 서버가 그 시각으로 팖) */
    private serverNow: () => number = () => Date.now(),
    /** 가구 도감 (다시 사기 — dailyFurniture.ts rebuyStock) */
    private furnitureBook: () => Readonly<Record<string, number>> | undefined = () => undefined,
    /** 게임 시계 시작 시각 (오늘의 가구는 그날 06시 게임 계절로 고름 — dailyFurniture.ts) */
    private worldEpoch: () => number | undefined = () => undefined,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    document.body.append(this.root);
  }

  open(mode: TradeMode, time: GameTime, keeper?: ShopKeeperId, weather?: Weather) {
    const season = time.season;
    const k = mode === 'shop' ? (shopKeeperById(keeper) ?? shopKeeperById('produce')!) : null;
    if (mode !== this.mode || k !== this.keeper) this.tab = 'all';
    this.greetWeather = weather;
    this.greetN = this.opens++;
    this.keeper = k;
    this.greeting = this.makeGreeting(time);
    this.time = time;
    this.mode = mode;
    this.season = season;
    this.root.hidden = false;
    this.render();
  }

  /** 주민 친밀도가 오면 (심부름을 맡거나 마쳤을 때) 열린 가게 창을 다시 그림 */
  setResidents(m: ResidentsMessage) {
    this.residents = m;
    if (this.mode === 'shop' && this.keeper) this.render();
  }

  /** 가게 주인 심부름 이야기 한 칸 (이 가게에 이야기가 있을 때) */
  private errandBox(): HTMLElement | null {
    const story = this.keeper ? storyOfKeeper(this.keeper.id) : undefined;
    if (!story || !this.residents) return null;
    const who = residentById(story.resident)?.name.split(' ').pop() ?? '';
    const st = errandState(story, this.residents.bonds as ResidentBonds, this.residents.day);
    const box = document.createElement('div');
    box.className = 'trade-errand';
    const head = `심부름 이야기 "${story.title}"`;
    const total = story.chapters.length;
    let text = '';
    let btn: HTMLButtonElement | null = null;
    switch (st.kind) {
      case 'offer':
        text = `${head} ${st.ch + 1}/${total} — “${story.chapters[st.ch]!.ask}”`;
        btn = button('맡을게요', () => this.actions.errand(story.keeper, 'take'));
        break;
      case 'deliver':
        text = `${head} ${st.ch + 1}/${total} — ${story.chapters[st.ch]!.carry} (${who}${josa(who, '을')} 찾아가 말을 걸어요)`;
        break;
      case 'return':
        text = `${head} ${st.ch + 1}/${total} — ${who}의 대답을 전해 줘요`;
        btn = button('전했어요', () => this.actions.errand(story.keeper, 'finish'));
        break;
      case 'tomorrow':
        text = `${head} ${st.ch}/${total} — “${story.chapters[st.ch - 1]?.thanks ?? ''}” 다음 이야기는 내일 아침 6시부터`;
        break;
      case 'locked':
        text = `${head} ${st.ch}/${total} — ${who}${josa(who, '와')} 조금 더 친해지면(♥${st.hearts}) 다음 부탁을 할게요`;
        break;
      case 'done':
        text = `${head} — 다 마친 이야기예요. 고마워요!`;
        break;
    }
    const p = document.createElement('span');
    p.textContent = text;
    box.append(p);
    if (btn) box.append(btn);
    return box;
  }

  close() {
    this.mode = null;
    this.keeper = null;
    this.root.hidden = true;
    this.clearWeekTimer();
  }

  /** 열어 둔 잡화점이 주가 바뀌는 순간 이번 주 꾸미기를 다시 그리게 */
  private weekTimer: ReturnType<typeof setTimeout> | null = null;
  private clearWeekTimer() {
    if (this.weekTimer) clearTimeout(this.weekTimer);
    this.weekTimer = null;
  }

  destroy() {
    this.offPanel();
    this.clearWeekTimer();
    this.root.remove();
  }

  /** 이번 계절 옷 (사면 옷장으로, docs/GAME_DATA.md 10장) */
  private renderOutfits(r: HTMLElement) {
    r.append(section('이번 계절 옷 (옷장 O에서 입기)'));
    const owned = this.wardrobe();
    for (const o of outfitStock(this.season)) {
      // 장식·가방은 이 옛 화면에서 입을 수도 볼 수도 없어 팔지 않음 (새 화면 = Godot)
      if (o.slot === 'acc' || o.slot === 'pack') continue;
      const have = owned.includes(o.id);
      const el = row(o.id, o.name, `${o.price.toLocaleString()}G`, [
        have
          ? button('가지고 있음', () => {}, true)
          : button('사기', () => this.actions.buyOutfit(o.id), this.inv.gold < o.price),
      ]);
      // 아이템 아이콘 자리에 옷 모양 그림
      el.querySelector('.item-icon')?.replaceWith(outfitIcon(o));
      r.append(el);
    }
  }

  /** 집 고치기: 벽지·바닥 (산 것은 언제든 무료로 바꿈) */
  private renderHouse(r: HTMLElement) {
    const h = this.house();
    r.append(section('집 고치기 (내 집 안 벽지·바닥, 산 것은 언제든 다시 바꿀 수 있어요)'));
    if (!h) return r.append(empty('불러오는 중이에요.'));
    for (const part of ['wall', 'floor'] as const) {
      for (const s of HOUSE_STYLES.filter((x) => x.part === part)) {
        const using = h[part] === s.id;
        const have = ownsStyle(h, s.id);
        // 가구 도감 한정 (furnitureSets.ts FURNITURE_BOOK_STYLES): 살 수 없고 모은 수로만 받음
        const price = s.reward
          ? `${styleRewardLabel(s)} 보상`
          : s.price
            ? `${s.price.toLocaleString()}G`
            : '처음부터';
        const el = row(s.id, s.name, price, [
          using
            ? button('쓰는 중', () => {}, true)
            : have
              ? button('바꾸기', () => this.actions.houseStyle(s.id))
              : s.reward
                ? button('아직', () => {}, true)
                : button('사기', () => this.actions.houseStyle(s.id), this.inv.gold < s.price),
        ]);
        el.querySelector('.item-icon')?.replaceWith(s.reward ? paintedStyleIcon(s) : styleIcon(s));
        r.append(el);
      }
    }
    // 바깥 꾸밈: 섬의 집 지붕·벽 색·우체통 (houseStyle.ts EXTERIOR_PARTS — 손님에게도 보임)
    r.append(
      section('바깥 꾸밈 (섬의 집 지붕·벽 색·우체통·문패, 산 것은 언제든 다시 바꿀 수 있어요)'),
    );
    for (const part of EXTERIOR_PARTS) {
      for (const s of HOUSE_STYLES.filter((x) => x.part === part)) {
        const using = styleIn(h, part) === s.id;
        const have = ownsStyle(h, s.id);
        const price = s.reward
          ? `${styleRewardLabel(s)} 보상`
          : s.price
            ? `${s.price.toLocaleString()}G`
            : '처음부터';
        const el = row(s.id, s.name, price, [
          using
            ? button('쓰는 중', () => {}, true)
            : have
              ? button('바꾸기', () => this.actions.houseStyle(s.id))
              : s.reward
                ? button('아직', () => {}, true)
                : button('사기', () => this.actions.houseStyle(s.id), this.inv.gold < s.price),
        ]);
        el.querySelector('.item-icon')?.replaceWith(exteriorIcon(s));
        r.append(el);
      }
      // 문패를 달았으면 글 새기기 (가까이 오면 이 글이 이름판에 — 없으면 "○○네 집")
      if (part === 'nameplate' && styleIn(h, 'nameplate') !== DEFAULT_EXTERIOR.nameplate)
        r.append(this.plateTextRow(h.plateText ?? ''));
    }
    // 섬 이사: 새 섬 후보 중에서 골라 내 농장 섬을 바꿈 (서버가 골드·농장 비었는지 확인)
    r.append(section('섬 이사 (내 농장 섬을 새 섬으로, 농장을 먼저 비워야 해요)'));
    r.append(
      row('island_move', '섬 이사', `${ISLAND_MOVE_PRICE.toLocaleString()}G`, [
        button('섬 고르기', () => this.actions.islandMove(), this.inv.gold < ISLAND_MOVE_PRICE),
      ]),
    );
  }

  /** 문패 글 새기기 한 줄: 입력 칸 + 새기기 (빈 글이면 지우기) */
  private plateTextRow(current: string): HTMLElement {
    const box = document.createElement('div');
    box.className = 'trade-plate';
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = PLATE_TEXT_MAX;
    input.value = current;
    input.placeholder = `문패 글 (${PLATE_TEXT_MAX}자까지)`;
    // 글을 쓰는 동안 게임 키(이동·E)가 먹지 않게
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      // 한글 조합을 끝내는 Enter는 건너뜀 (덜 쓴 글이 새겨지지 않게 — chat.ts와 같음)
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') this.actions.plateText(input.value);
    });
    box.append(
      Object.assign(document.createElement('span'), { textContent: '문패 글' }),
      input,
      button('새기기', () => this.actions.plateText(input.value)),
    );
    return box;
  }

  /** 집 늘리기: 집 저금통에 모아 다음 단계 공사 (houseLevel.ts, docs/HOUSE_ECONOMY.md 3장) */
  private renderGrow(r: HTMLElement) {
    const h = this.house();
    r.append(
      section('집 늘리기 (집 저금통에 모아 집을 넓혀요 · 이자·기한 없음, 공사 전엔 언제든 꺼내요)'),
    );
    if (!h) return r.append(empty('불러오는 중이에요.'));
    const today = this.time?.absoluteDay ?? 0;
    const cur = HOUSE_LEVELS[h.level] ?? HOUSE_LEVELS[0]!;
    r.append(empty(`지금 집: ${cur.name} (방 가로 ${cur.width - 2}칸)`));
    if (h.build) {
      const name = HOUSE_LEVELS[h.build.level]?.name ?? '새 집';
      r.append(empty(`🔨 ${name} 공사 중이에요. 내일 아침 06:00이면 다 지어져요!`));
      return;
    }
    const next = nextHouseLevel(h, today);
    if (!next) return r.append(empty('집을 끝까지 넓혔어요. 다음 공사는 곧 열려요!'));
    const fund = h.fund;
    const left = Math.max(0, next.gold - fund);
    const itemsOk = next.items.every((i) => countItem(this.inv.slots, i.itemId) >= i.quantity);
    r.append(
      row('wood', `${next.level}단계 · ${next.name}`, costText(next.gold, next.items), [
        button('공사 시작', () => this.actions.houseFund('build'), left > 0 || !itemsOk),
      ]),
    );
    r.append(empty(next.blurb));
    // 저금통 막대: 차오르는 만큼 (빼기 숫자 없이 "얼마나 찼나"로)
    const bar = document.createElement('div');
    bar.className = 'house-fund';
    const fill = document.createElement('div');
    fill.className = 'house-fund-fill';
    fill.style.width = `${Math.min(100, Math.round((fund / next.gold) * 100))}%`;
    const label = document.createElement('span');
    label.textContent = `집 저금통 ${fund.toLocaleString()} / ${next.gold.toLocaleString()}G`;
    bar.append(fill, label);
    r.append(bar);
    const gold = this.inv.gold;
    const acts = document.createElement('div');
    acts.className = 'house-fund-actions';
    acts.append(
      button('100G 넣기', () => this.actions.houseFund('put', 100), left === 0 || gold <= 0),
      button('1,000G 넣기', () => this.actions.houseFund('put', 1000), left === 0 || gold <= 0),
      button(
        Math.min(left, gold) > 0
          ? `${Math.min(left, gold).toLocaleString()}G 넣기 (채울 만큼)`
          : '채울 만큼 넣기',
        () => this.actions.houseFund('put', Math.min(left, gold)),
        left === 0 || gold <= 0,
      ),
      button('모두 꺼내기', () => this.actions.houseFund('take', fund), fund === 0),
    );
    r.append(acts);
    for (const i of next.items) {
      const have = countItem(this.inv.slots, i.itemId);
      r.append(
        row(
          i.itemId,
          `재료: ${itemById(i.itemId)?.name ?? i.itemId} ${i.quantity}개`,
          have >= i.quantity ? `가방에 ${have}개 ✓` : `가방에 ${have}개`,
          [],
        ),
      );
    }
    r.append(
      empty(
        left === 0
          ? itemsOk
            ? '저금통이 다 찼어요! "공사 시작"을 누르면 내일 아침 06:00에 다 지어져요.'
            : '저금통이 다 찼어요! 재료를 모으면 공사를 시작할 수 있어요.'
          : '팔아서 번 골드를 조금씩 넣어 두세요. 다 차면 공사를 시작해요.',
      ),
    );
  }

  /** 도구 업그레이드·농장 확장 (잡화점) */
  private renderUpgrades(r: HTMLElement) {
    const xp = this.skills();
    const ups = UPGRADES.filter((u) => countItem(this.inv.slots, u.from) > 0);
    r.append(section('도구 업그레이드 (가방의 도구가 바뀜)'));
    if (ups.length === 0) r.append(empty('업그레이드할 도구가 가방에 없어요.'));
    for (const u of ups) {
      const locked = !!u.skill && levelOf(xp?.[u.skill] ?? 0) < (u.level ?? 1);
      const enough =
        this.inv.gold >= u.gold &&
        u.items.every((i) => countItem(this.inv.slots, i.itemId) >= i.quantity);
      // 가방에 이미 같은 도구의 더 좋은 것(이번 결과 또는 그 다음 단계)이 있으면 알려 줌 (골드만 쓰지 않게)
      const better: string[] = [];
      for (let to: string | undefined = u.to; to; to = UPGRADES.find((x) => x.from === to)?.to)
        if (countItem(this.inv.slots, to) > 0) better.push(itemById(to)?.name ?? to);
      const cost = costText(u.gold, u.items);
      r.append(
        row(
          u.to,
          `${itemById(u.from)?.name} → ${itemById(u.to)?.name}${better.length ? ` (이미 ${better.at(-1)}${josa(better.at(-1)!, '이')} 있어요)` : ''}`,
          // 잠겨 있어도 얼마가 드는지는 미리 보이게
          locked ? `${SKILL_NAMES[u.skill!]} Lv${u.level}부터 · ${cost}` : cost,
          [button('업그레이드', () => this.actions.upgrade(u.from), locked || !enough)],
        ),
      );
    }
  }

  /** 내 농장 넓히기 (씨앗 가게) */
  private renderFarm(r: HTMLElement) {
    const next = FARM_EXPANSIONS.find((e) => e.level === this.inv.farmLevel + 1);
    r.append(section('내 농장 넓히기'));
    if (!next) r.append(empty('농장을 끝까지 넓혔어요.'));
    else {
      const enough =
        this.inv.gold >= next.gold &&
        next.items.every((i) => countItem(this.inv.slots, i.itemId) >= i.quantity);
      const where = next.level === 1 ? '집 아래 서쪽 풀밭' : '집 동쪽 풀밭';
      r.append(
        row('copper_hoe', `${next.level}차 확장: ${where}`, costText(next.gold, next.items), [
          button('넓히기', () => this.actions.expand(), !enough),
        ]),
      );
    }
  }

  /** 사기 한 줄: 1개 (+ 묶음으로 쌓이는 것은 5개) */
  private buyRow(item: ItemDef, price: number, label: string, merchant: boolean) {
    return row(item.id, item.name, label, [
      button('1개', () => this.actions.buy(item.id, 1, merchant, price), this.inv.gold < price),
      // 도구는 한 개씩
      ...(item.stack > 1
        ? [
            button(
              '5개',
              () => this.actions.buy(item.id, 5, merchant, price),
              this.inv.gold < price * 5,
            ),
          ]
        : []),
    ]);
  }

  /** 떠돌이 상인: 희귀 씨앗 · 이번 주 한정 꾸미기 · 이번 계절 씨앗 할인 (merchant.ts) */
  private renderMerchant(r: HTMLElement, time: GameTime) {
    const offers = merchantStock(time, this.skills()?.farming ?? 0);
    const titles: Record<MerchantSection, string> = {
      rare: '희귀 씨앗 (가게에 없음)',
      decor: '이번 주 한정 꾸미기 (주마다 바뀜)',
      seed: '이번 계절 씨앗 (20% 할인)',
    };
    for (const sec of ['rare', 'decor', 'seed'] as const) {
      if (this.tab !== 'all' && this.tab !== sec) continue;
      const list = offers.filter((o) => o.section === sec);
      if (list.length === 0) continue;
      r.append(section(titles[sec]));
      for (const o of list) {
        const crop = cropById(o.item.crop);
        const label =
          o.original !== undefined
            ? `${o.price}G (원래 ${o.original}G)`
            : sec === 'rare' && crop
              ? `${o.price}G · ${crop.growDays}일${crop.regrowDays ? `, ${crop.regrowDays}일마다 다시` : ''}`
              : `${o.price}G`;
        r.append(this.buyRow(o.item, o.price, label, true));
      }
    }
    const next = weeklyDecor(time.absoluteDay + 7)
      .map((d) => itemById(d.itemId)?.name ?? d.itemId)
      .join(', ');
    r.append(empty(`다음 주말 한정 꾸미기: ${next}`));
  }

  /** 가방 확장: 확장권 안내 + 옷가게 주인의 특수 의뢰 */
  private renderBag(r: HTMLElement) {
    const xp = this.skills();
    const bag = this.inv.bag;
    const total = xp ? totalLevel(xp) : 0;
    r.append(section(`가방 넓히기 (지금 ${bag.size}/${BAG_MAX}칸 · 숙련도 합계 ${total})`));
    if (bag.size < BAG_TICKET_MAX) {
      const next = nextTicketLevel(bag.tickets);
      r.append(
        empty(
          `숙련도 합계 ${BAG_TICKET_LEVELS.join('·')}이 되면 가방 확장권을 받아요 (툴바에서 고르고 스페이스 → +2칸).` +
            (next ? ` 다음 확장권: 합계 ${next}` : ' 받은 확장권을 써 주세요.'),
        ),
      );
      return;
    }
    const cur = currentQuest(bag, xp ?? { farming: 0, foraging: 0, fishing: 0, cooking: 0 });
    if (!cur.quest) {
      r.append(empty(cur.locked));
      return;
    }
    const q = cur.quest;
    const head = empty(`특수 의뢰 「${q.name}」 — ${q.story} (끝내면 +2칸)`);
    r.append(head);
    if (cur.locked) {
      r.append(empty(cur.locked));
      return;
    }
    for (const g of q.goals) {
      const left = questRemaining(q, bag, g.itemId);
      const have = countItem(this.inv.slots, g.itemId);
      r.append(
        row(
          g.itemId,
          `${itemById(g.itemId)?.name ?? g.itemId} ${g.quantity - left}/${g.quantity}`,
          left === 0 ? '다 냈어요' : `가방에 ${have}개`,
          [button('내기', () => this.actions.bagQuest(g.itemId), left === 0 || have === 0)],
        ),
      );
    }
  }

  /** 오늘의 귀한 것 (서버 MESSAGE.market) */
  private market: MarketMessage | null = null;
  setMarket(m: MarketMessage) {
    this.market = m;
    // 웃돈을 다 받았거나 06시에 바뀌었으면 "더 쳐 줄게요" 인사도 다시
    if (this.mode === 'shop' && this.time) this.greeting = this.makeGreeting(this.time);
    this.refresh();
  }

  /** 가게 주인 인사 (shops.ts keeperGreeting): 오늘의 귀한 것 중 이 가게가 사 주는 것은 웃돈이 남았을 때만 */
  private makeGreeting(time: GameTime): string {
    const k = this.keeper;
    if (!k) return '';
    const bonusNames =
      this.market && this.market.bonusLeft > 0
        ? this.market.picks
            .filter((p) => buyerOf(p.itemId) === k.id)
            .map((p) => itemById(p.itemId)?.name ?? p.itemId)
        : [];
    return keeperGreeting(k.id, {
      season: time.season,
      hour: time.hour,
      weather: this.greetWeather,
      bonusNames,
      n: this.greetN,
    });
  }

  /** 인벤토리가 바뀌면 다시 그림 */
  refresh() {
    if (this.mode) this.render();
  }

  private render() {
    // 열어 둔 사이 게임 계절이 바뀌었으면 지금 계절로 (서버도 사는 순간의 계절로 팖)
    const epoch = this.worldEpoch();
    if (epoch !== undefined) {
      this.time = toGameTime(this.serverNow(), epoch);
      this.season = this.time.season;
    }
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent =
      this.mode === 'shop'
        ? (this.keeper?.shop ?? '가게')
        : this.mode === 'merchant'
          ? '떠돌이 상인'
          : '출하함';
    const gold = document.createElement('span');
    gold.textContent = `${this.inv.gold.toLocaleString()}G`;
    const x = button(keyHint('닫기', 'E'), () => this.close());
    head.append(title, gold, x);
    r.append(head);
    if (this.mode === 'shop' && this.keeper && this.greeting) {
      const g = document.createElement('div');
      g.className = 'trade-greet';
      g.textContent = `${this.keeper.name}: “${this.greeting}”`;
      r.append(g);
    }
    if (this.mode === 'shop') {
      const errand = this.errandBox();
      if (errand) r.append(errand);
    }

    const pickTab = (id: string) => {
      this.tab = id;
      this.render();
    };
    if (this.mode === 'merchant' && this.time) {
      r.append(tabBar(MERCHANT_TABS, this.tab as MerchantTab, pickTab));
      return this.renderMerchant(r, this.time);
    }
    const keeper = this.mode === 'shop' ? this.keeper : null;
    // 이 가게가 가진 분류만 (전체 탭이면 가게의 분류 전부)
    const show = (t: ShopTab) =>
      this.mode !== 'shop' ||
      (!!keeper &&
        keeper.sections.includes(t as ShopSection) &&
        (this.tab === 'all' || this.tab === t));
    if (keeper) {
      // 사 주기만 하는 가게는 분류 띠 없이
      if (keeper.sections.length > 1)
        r.append(tabBar(shopTabs(keeper), this.tab as ShopTab, pickTab));
      // 가게 물건 중 이 가게가 파는 것 (씨앗·농기구 / 낚싯대 / 도끼·곡괭이 — shops.ts sellerOf)
      const stock = shopStock(this.season, this.skills()?.farming ?? 0).filter(
        // 잠자리채·악기는 새 화면(Godot)에서만 쓸 수 있어 여기서는 팔지 않음
        (i) => sellerOf(i) === keeper.id && !i.net && !i.binoculars && !i.instrument && !i.kite,
      );
      if (show('seeds')) {
        r.append(section('이번 계절 씨앗 · 농기구'));
        for (const item of stock)
          r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
        for (const item of lockedSeeds(this.season, this.skills()?.farming ?? 0)) {
          r.append(row(item.id, item.name, `농사 Lv${PREMIUM_FARMING_LEVEL}부터`, []));
        }
      }
      if (show('farm')) this.renderFarm(r);
      if (show('fishing') || show('tools')) {
        r.append(section(show('fishing') ? '낚시 도구' : '도끼 · 곡괭이 (채집 도구)'));
        for (const item of stock)
          r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
      }
      // 목공방 칠 붓 (furniturePaint.ts — 가구 탭 위에)
      const brushes = stock.filter((i) => i.brush);
      if (show('furniture') && brushes.length) {
        r.append(section('칠 붓 (들고 내 집 가구를 바라보고 쓰면 색이 바뀌어요)'));
        for (const item of brushes)
          r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
      }
      if (show('furniture')) {
        r.append(section('가구 (내 집 안에 놓기 · 농장 집 문으로 들어가요)'));
        const stock = furnitureStock(this.season);
        for (const item of stock.filter((i) => !furnitureSeason(i.id)))
          r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
        r.append(section(`${SEASON_NAMES[this.season]} 가구 (이번 계절에만)`));
        for (const item of stock.filter((i) => furnitureSeason(i.id)))
          r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
        // 오늘의 가구 (dailyFurniture.ts): 시세판과 같은 때(06시) 바뀜, 가구 도감에 있는 것은 +20%로 언제든.
        // 날짜는 서버가 보낸 시세 날보다 이르지 않게 (서버가 06시를 넘겼는데 화면 시계가 조금 늦어도 새 목록)
        const today = Math.max(this.serverNow(), this.market ? marketDayStart(this.market.day) : 0);
        const epoch = this.worldEpoch() ?? today;
        // 06시 뒤 게임 계절이 바뀌어 지금 계절 가구와 겹치면 위 계절 줄에서 그 값으로 팖 (서버도 그 값이 먼저)
        const live = new Set(stock.map((i) => i.id));
        r.append(section(`오늘의 가구 (아침 6시에 바뀌어요 · ${dailyTimeLeft(today)} 남음)`));
        for (const item of dailyFurnitureStock(today, epoch).filter((i) => !live.has(i.id)))
          r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
        // 세트 맞추기 도움: 모으기 시작한 세트에 빠진 가구 하나 (나에게만, 매일 바뀜)
        const helper = setHelperPick(
          this.furnitureBook(),
          dailyFurnitureDay(today),
          dailyFurnitureSeason(today, epoch),
        );
        const help = setHelperStock(this.furnitureBook(), today, epoch).filter(
          (i) => !live.has(i.id),
        );
        if (helper && help.length) {
          r.append(
            section(`세트 맞추기 도움 (${helper.setName}에 빠진 가구 · 나에게만, 매일 바뀜)`),
          );
          for (const item of help)
            r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
        }
        const rebuy = rebuyStock(this.furnitureBook(), today, epoch).filter((i) => !live.has(i.id));
        if (rebuy.length) {
          r.append(
            section(
              `가구 도감에서 다시 사기 (오늘의 가구 값 +${Math.round((DAILY_REBUY_MULT - 1) * 100)}%)`,
            ),
          );
          for (const item of rebuy)
            r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
        }
        r.append(
          empty(
            '작업대에서 협탁·화분 선반·무쇠 난로·어항·그루터기 의자·버섯 등·빵 화덕·별 지도·꽃 받침대·종이 등·축음기·흔들 목마·별 모빌을 만들 수 있어요. 오늘의 가구로 산 가구는 가구 도감에 남아서 나중에 다시 살 수 있어요.',
          ),
        );
        r.append(section('섬 꾸미기 (내 농장 밖에 놓기 · 섬 별점이 올라요)'));
        for (const item of outdoorDecorStock())
          r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
        const now = this.serverNow();
        r.append(section(`이번 주 꾸미기 (${weeklyDecorDaysLeft(now)}일 뒤 바뀌어요)`));
        this.clearWeekTimer();
        // 다음 주로 넘어가는 순간 다시 그림 (setTimeout 한도 약 24.8일보다 짧음 — 한 주는 7일)
        this.weekTimer = setTimeout(() => this.refresh(), weeklyDecorNextChange(now) - now + 500);
        for (const item of weeklyDecorStock(now))
          r.append(this.buyRow(item, item.buyPrice ?? 0, `${item.buyPrice ?? 0}G`, false));
      }
      if (show('grow')) this.renderGrow(r);
      if (show('house')) this.renderHouse(r);
      if (show('outfit')) this.renderOutfits(r);
      if (show('upgrade')) this.renderUpgrades(r);
      if (show('bag')) this.renderBag(r);
    }
    if (!show('sell')) return;

    r.append(
      section(
        keeper
          ? `팔기 (바로 골드 · ${keeper.shop}에서 사 주는 것: ${keeper.buysText})`
          : '넣기 (내일 아침 06:00에 골드)',
      ),
    );
    // 판다 → 집: 다음 집까지 얼마 남았는지 한 줄 (houseLevel.ts houseGoalText)
    const house = this.house();
    const goal = house && houseGoalText(house, this.inv.gold, this.time?.absoluteDay ?? 0);
    if (goal) {
      const g = document.createElement('div');
      g.className = 'trade-goal';
      g.textContent = goal;
      r.append(g);
    }
    // 가게에서는 그 가게가 사 주는 물건만 (출하함은 다)
    const sellable = this.inv.slots
      .map((s, i) => ({ s, i, def: itemById(s?.itemId) }))
      .filter((x) => x.s && x.def?.sellPrice && (!keeper || buyerOf(x.def) === keeper.id));
    // 오늘의 귀한 것 (market.ts): 한 줄 안내 + 그 물건 줄에 초록 "+40%"
    const market = this.market;
    // 가게에서는 그 가게가 사 주는 귀한 것만 알림
    const picks = (market?.picks ?? []).filter((p) => !keeper || buyerOf(p.itemId) === keeper.id);
    if (market && picks.length) {
      const g = document.createElement('div');
      g.className = 'trade-market';
      const names = picks
        .map((p) => `${itemById(p.itemId)?.name ?? p.itemId} ${marketPctText(p.mult)}`)
        .join(' · ');
      g.textContent =
        market.bonusLeft > 0
          ? `✦ 오늘의 귀한 것: ${names} (오늘 남은 귀한 값 ${market.bonusLeft.toLocaleString()}G)`
          : `✦ 오늘의 귀한 것: ${names} (오늘 받을 귀한 값을 다 받았어요 — 내일 아침 6시에 다시)`;
      r.append(g);
    }
    if (sellable.length === 0)
      r.append(
        empty(keeper ? `${keeper.shop}에 팔 물건이 가방에 없어요.` : '팔 수 있는 물건이 없어요.'),
      );
    const xp = this.skills();
    for (const { s, i, def } of sellable) {
      const act = keeper ? this.actions.sell : this.actions.ship;
      const base = xp ? sellPriceFor(s!.itemId, def!.sellPrice!, xp) : def!.sellPrice!;
      const mult = marketMult(picks, s!.itemId);
      const left = market?.bonusLeft ?? 0;
      const one = marketSale(base, 1, mult, left);
      const all = marketSale(base, s!.quantity, mult, left);
      // 개당 값은 실제로 받는 값 (오늘 귀한 값을 다 받았으면 기준가)
      const el = row(s!.itemId, `${def!.name} ×${s!.quantity}`, `개당 ${one.total}G`, [
        button('1개', () => act(i, 1, one.total)),
        button(`전부 (${all.total.toLocaleString()}G)`, () => act(i, s!.quantity, all.total)),
      ]);
      if (mult > 1) {
        const badge = document.createElement('span');
        badge.className = 'trade-rare';
        badge.textContent = marketPctText(mult);
        badge.title = left > 0 ? '오늘의 귀한 것' : '오늘 귀한 값을 다 받아 기준가로 팔려요';
        if (left <= 0) badge.dataset.spent = '1';
        el.querySelector('.trade-price')?.append(badge);
      }
      r.append(el);
    }

    if (this.mode === 'bin') {
      r.append(section('출하함 안'));
      if (this.inv.shipping.length === 0) r.append(empty('비어 있어요.'));
      let total = 0;
      this.inv.shipping.forEach((e, index) => {
        const def = itemById(e.itemId);
        // 넣은 때 값으로 고정 (귀한 값 포함, 예전 기록은 기준가)
        const value = e.value ?? (def?.sellPrice ?? 0) * e.quantity;
        total += value;
        r.append(
          row(
            e.itemId,
            `${def?.name ?? e.itemId} ×${e.quantity}`,
            `${value.toLocaleString()}G`,
            // 아침 6시 전에는 다시 꺼낼 수 있음
            [button('꺼내기', () => this.actions.unship(index))],
          ),
        );
      });
      if (total > 0) r.append(empty(`내일 아침 받을 골드: ${total.toLocaleString()}G`));
    }
  }
}

/** 벽지·바닥 그림 한 칸 (tiles.png, 8열 × 7행) */
function styleIcon(s: HouseStyleDef): HTMLElement {
  const el = document.createElement('div');
  el.className = 'item-icon';
  const frame = s.tiles[0]! - 1;
  const size = 32;
  el.style.backgroundImage = 'url(assets/tiles.png)';
  el.style.backgroundSize = `${8 * size}px ${7 * size}px`;
  el.style.backgroundPosition = `-${(frame % 8) * size}px -${Math.floor(frame / 8) * size}px`;
  return el;
}

/** 가구 도감 한정 벽지·바닥 아이콘: 타일을 빌려 쓰므로 집 안 그림(houseArt)을 작게 그려 보임 */
const paintedIcons = new Map<string, string>();
function paintedStyleIcon(s: HouseStyleDef): HTMLElement {
  const el = document.createElement('div');
  el.className = 'item-icon';
  let url = paintedIcons.get(s.id);
  if (!url) {
    const buf =
      s.part === 'wall' ? drawWallBand(s.id, 2, [0, 1], []) : drawFloor(s.id, 2, 2, () => true);
    const c = document.createElement('canvas');
    c.width = buf.w;
    c.height = buf.h;
    c.getContext('2d')?.putImageData(
      new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h),
      0,
      0,
    );
    url = c.toDataURL();
    paintedIcons.set(s.id, url);
  }
  el.style.backgroundImage = `url(${url})`;
  el.style.backgroundSize = '100% 100%';
  el.style.imageRendering = 'pixelated';
  return el;
}

/** 바깥 꾸밈 아이콘: 지붕·벽은 색 띠, 우체통·문패는 그 그림 부분을 잘라 크게 */
function exteriorIcon(s: HouseStyleDef): HTMLElement {
  const c = s.colors;
  if (s.part === 'mailbox' || s.part === 'nameplate') {
    const img = s.part === 'mailbox' ? drawMailbox(s.id) : drawNameplate(s.id);
    if (img) return croppedIcon(img);
  }
  const el = document.createElement('div');
  el.className = 'item-icon exterior-icon';
  if (s.part === 'roof' && c)
    el.style.background = `linear-gradient(${c[4]} 0 25%, ${c[3]} 25% 50%, ${c[2]} 50% 75%, ${c[1]} 75%)`;
  else if (s.part === 'siding' && c)
    el.style.background = `linear-gradient(${c[0]} 0 70%, ${c[1]} 70%)`;
  else el.style.background = 'transparent';
  return el;
}

/** 집 덧그림 한 장에서 그려진 부분만 정사각형으로 잘라 아이콘으로 (우체통·문패) */
function croppedIcon(buf: PixelBuf): HTMLElement {
  let x0 = buf.w;
  let y0 = buf.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < buf.h; y++)
    for (let x = 0; x < buf.w; x++)
      if (buf.alpha(x, y) > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const size = Math.max(x1 - x0, y1 - y0) + 3;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  const full = new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h);
  ctx.putImageData(
    full,
    Math.floor((size - (x1 - x0 + 1)) / 2) - x0,
    Math.floor((size - (y1 - y0 + 1)) / 2) - y0,
    x0,
    y0,
    x1 - x0 + 1,
    y1 - y0 + 1,
  );
  const el = document.createElement('img');
  el.className = 'item-icon exterior-icon';
  el.src = cv.toDataURL();
  el.style.imageRendering = 'pixelated';
  return el;
}

const costText = (gold: number, items: { itemId: string; quantity: number }[]) =>
  [
    `${gold.toLocaleString()}G`,
    ...items.map((i) => `${itemById(i.itemId)?.name ?? i.itemId} ${i.quantity}`),
  ].join(' + ');

function button(text: string, onClick: () => void, disabled = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function section(text: string) {
  const h = document.createElement('div');
  h.className = 'trade-section';
  h.textContent = text;
  return h;
}

function empty(text: string) {
  const p = document.createElement('div');
  p.className = 'trade-empty';
  p.textContent = text;
  return p;
}

function row(itemId: string, name: string, price: string, buttons: HTMLElement[]) {
  const el = document.createElement('div');
  el.className = 'trade-row';
  const label = document.createElement('span');
  label.className = 'trade-name';
  label.textContent = name;
  const grade = gradeOf(itemId);
  if (grade !== 'common') label.dataset.grade = grade;
  attachItemTip(el, () => (itemById(itemId) ? { itemId } : null));
  const p = document.createElement('span');
  p.className = 'trade-price';
  p.textContent = price;
  const acts = document.createElement('span');
  acts.className = 'trade-actions';
  acts.append(...buttons);
  el.append(itemIcon(itemId), label, p, acts);
  return el;
}

/** 오늘의 가구가 바뀌기까지 ("3시간 20분") */
function dailyTimeLeft(now: number): string {
  const min = Math.max(1, Math.ceil((nextMarketChange(now) - now) / 60_000));
  return min >= 60 ? `${Math.floor(min / 60)}시간 ${min % 60}분` : `${min}분`;
}
