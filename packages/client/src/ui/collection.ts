// 도감 창 (B): 처음 얻은 물고기·채집물·작물·요리를 기록. 못 얻은 것은 그림자 + 얻는 곳 힌트
// 기록·보상은 서버가 정함 (shared/src/collection.ts). 여기서는 받은 내용을 보여 주기만
import {
  COLLECTIBLES,
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  LETTER_ALBUM_MAX,
  LETTER_KEEP_MAX,
  LETTER_TITLE,
  LETTER_WRITERS,
  LETTER_COVERS,
  RESIDENT_TALES,
  RESIDENT_TALES2,
  TALE2_TITLE,
  TALE_FIRST_HEART,
  TALE_TITLE,
  taleNeedsText,
  TOWN_CHAPTERS,
  TOWN2_CHAPTERS,
  PICNIC_BASKET_AT,
  PICNIC_FAVS,
  PICNIC_FAV_POINTS,
  PICNIC_TITLE,
  picnicTitleDone,
  PICNIC_DAY,
  PICNIC_FROM,
  PICNIC_TO,
  LEAF_GARLAND_AT,
  LEAF_STYLE_AT,
  LEAF_TITLE,
  LEAF_TITLE_AT,
  FEST_ERRANDS,
  FEST_HELPER_TITLE,
  FEST_IDS,
  TOWN3_CHAPTERS,
  TOWN3_GIFT,
  TOWN3_STORY_NAME,
  TOWN3_TITLE,
  TOWN4_CHAPTERS,
  TOWN4_GIFT,
  TOWN4_STORY_NAME,
  TOWN4_TITLE,
  TOWN5_CHAPTERS,
  TOWN5_GIFT,
  TOWN5_STORY_NAME,
  TOWN5_TITLE,
  TOWN2_GIFT,
  TOWN2_STORY_NAME,
  TOWN2_TITLE,
  type TownChapter,
  type TownStoryProgress,
  TOWN_STORY_NAME,
  TOWN_TITLE,
  LETTER_STICKERS,
  LETTER_STICKER_MAX,
  type LetterCoverChoice,
  type LetterCoverMessage,
  allLettersFrom,
  LETTER_HEARTS,
  SEASONS,
  SEASON_NAMES,
  letterNoteText,
  COLLECTION_MILESTONES,
  KEEPER_STORIES,
  RELAY_MIN_HEARTS,
  RELAY_POINTS,
  josa,
  relayOfDay,
  relayState,
  STORY_MIN_HEARTS,
  STORY_TITLE,
  errandState,
  shopKeeperById,
  storyChapters,
  residentById,
  CRITTERS,
  MAP_NAMES,
  MAX_HEARTS,
  heartsText,
  itemById,
  type CritterBonds,
  type Outfit,
  type ResidentsMessage,
  type ResidentBonds,
  type Season,
  RESIDENTS,
  birthdayLabel,
  isBirthday,
  FAV_FLOWERS,
  likesLabel,
  RESIDENT_MAX_HEARTS,
  POINTS_PER_HEART,
  giftDue,
  residentHearts,
  COLLECTION_TABS,
  GRADE_LABEL,
  collectionTab,
  gradeOf,
  itemSources,
  fishById,
  sizeLabel,
  type CollectionMessage,
  type CollectionTab,
  CONSTELLATIONS,
  STAR_REWARD,
  RESIDENT_CONSTELLATIONS,
  RESIDENT_STAR_HEARTS,
  RESIDENT_STAR_REWARD,
  pendingResidentStar,
  residentStarCount,
  FURNITURE_CATALOG,
  FURNITURE_SETS,
  setOfKind,
  setProgress,
  FURNITURE_BOOK_STYLES,
  FURNITURE_TITLE,
  allSetsRecorded,
  furnitureCount,
  houseStyleById,
  BASE_FLOWERS,
  FLOWER_COLORS,
  FAV_VASE_GIFTS,
  FURNITURE_PAINTS,
  PAINT_TITLE,
} from '@mmo/shared';
import { drawSky } from './stargaze.ts';
import { itemIcon } from './inventory.ts';
import { tabBar } from './tabs.ts';
import { isTouchDevice, keyHint } from './touch.ts';
import { outfitPreview } from './wardrobe.ts';
import './collection.css';
import { registerPanel } from './panelStack.ts';

/** 꽃 화단 색 견본 (gen-art.mjs flowerBedColorArt의 밝은 색) */
const FLOWER_HEX = [
  '',
  '#e8796a',
  '#ffe38a',
  '#fbf6ea',
  '#f4b6c8',
  '#f5b066',
  '#c8a8f0',
  '#a8d8f4',
];

type Tab =
  | 'all'
  | CollectionTab
  | 'furniture'
  | 'critters'
  | 'residents'
  | 'stories'
  | 'letters'
  | 'stars'
  | 'flowers';

export class CollectionPanel {
  private root: HTMLElement;
  /** 이야기 탭에서 펼쳐 둔 묶음 (창을 다시 그려도 그대로 — 처음엔 다 접힘) */
  private openFolds = new Set<string>();
  private state: CollectionMessage | null = null;
  private tab: Tab = 'all';
  private picked: string | null = null;
  /** 편지 탭 거르기: '' 모두, '★' 아끼는 편지, 그 밖은 주민 id */
  private letterFilter = '';
  /** 이번 접속에서 새로 기록된 것 (NEW 표시) */
  private fresh = new Set<string>();
  /** 동물 친구 (critters.ts) */
  private bonds: CritterBonds = {};
  /** 주민 친밀도 (residents.ts) */
  private residents: ResidentsMessage | null = null;

  /** today: 지금 게임 날짜 (오늘 먹이를 줬는지 표시) */
  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(
    private today: () => number = () => -1,
    /** 열 때마다 (주민 친밀도를 새로 받음 — 오전 6시가 지나 오늘의 부탁·다음 장이 바뀌었을 수 있음) */
    private onOpen: () => void = () => {},
    /** 편지 모음첩: 이 날 편지의 ★ 켜고 끄기 (서버가 새 도감으로 답함) */
    private onKeep: (day: number) => void = () => {},
    /** 편지 모음첩 표지·스티커 고르기 (서버가 새 도감으로 답함) */
    private onCover: (choice: LetterCoverMessage) => void = () => {},
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel collection-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    document.body.append(this.root);
  }

  get open() {
    return !this.root.hidden;
  }

  /** 찻집 단골 수첩: 도장 찍은 계절 (teaPanel.ts) */
  get teaStamps(): readonly Season[] {
    return this.state?.teas ?? [];
  }

  /** 네 도장으로 작은 찻상을 받았는지 */
  get teaRewarded(): boolean {
    return this.state?.teaRewarded === true;
  }

  /** 가구 도감 (잡화점 다시 사기 — dailyFurniture.ts) */
  get furniture(): Readonly<Record<string, number>> | undefined {
    return this.state?.furniture;
  }

  /** 보낸 표지 고르기 중 아직 답이 안 온 수와 마지막 선택 (그 사이 온 도감이 마지막 선택을 덮지 않게) */
  private coverPending: { choice: LetterCoverChoice; seq: number } | null = null;
  private coverSeq = 0;

  set(state: CollectionMessage) {
    // 마지막으로 보낸 표지 고르기의 답이 올 때까지는 화면의 선택을 지킴 (★ 답 등 다른 도감이 먼저 와도)
    if (this.coverPending) {
      if (state.coverSeq === this.coverPending.seq) this.coverPending = null;
      else state = { ...state, cover: this.coverPending.choice };
    }
    this.state = state;
    for (const id of state.added ?? []) this.fresh.add(id);
    if (this.open) this.render();
  }

  /** 주민이 알려 준 못 본 별자리가 있는지 (등대 별 보기 안내를 겨울이 아니어도 띄움) */
  /** 마지막으로 잎등을 띄운 게임 날짜 (leafLantern.ts — 하루 한 번 안내) */
  leafDay() {
    return this.state?.leaf?.day;
  }

  /** 계절 소풍에서 마지막으로 도시락을 나눈 게임 날짜 (picnic.ts) */
  picnicDay() {
    return this.state?.picnic?.day;
  }

  residentStarPending() {
    return !!pendingResidentStar(this.residents?.bonds, this.state?.stars);
  }

  setResidents(m: ResidentsMessage) {
    this.residents = m;
    if (this.open && (this.tab === 'residents' || this.tab === 'stories')) this.render();
  }

  setBonds(bonds: CritterBonds) {
    this.bonds = bonds;
    if (this.open && this.tab === 'critters') this.render();
  }

  toggle(open = this.root.hidden) {
    this.root.hidden = !open;
    if (open) {
      this.onOpen();
      this.render();
    }
  }

  close() {
    this.toggle(false);
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const s = this.state;
    const found = s?.found ?? {};
    const count = Object.keys(found).length;
    const total = COLLECTIBLES.length;

    const head = el('div', 'trade-head');
    head.append(el('strong', '', '도감'), el('span', '', `${count} / ${total}`));
    head.append(btn(keyHint('닫기', 'B'), () => this.close()));
    r.append(head);
    if (!s) {
      r.append(el('div', 'trade-empty', '도감을 불러오는 중이에요…'));
      return;
    }

    // 진행 막대 + 다음 보상
    const bar = el('div', 'collection-bar');
    const fill = el('div', 'collection-bar-fill');
    fill.style.width = `${Math.round((count / total) * 100)}%`;
    bar.append(fill);
    r.append(bar);
    const next = COLLECTION_MILESTONES[s.rewarded];
    r.append(
      el(
        'div',
        'collection-next',
        next
          ? `다음 보상: ${next.count}종을 모으면 ${next.gold.toLocaleString('ko-KR')}G (${Math.max(0, next.count - count)}종 남음)`
          : '도감 보상을 모두 받았어요!',
      ),
    );

    r.append(
      tabBar(
        [
          { id: 'all' as Tab, label: '전체' },
          ...COLLECTION_TABS,
          { id: 'furniture' as Tab, label: '가구' },
          { id: 'critters' as Tab, label: '동물 친구' },
          { id: 'residents' as Tab, label: '주민' },
          { id: 'stories' as Tab, label: '이야기' },
          { id: 'letters' as Tab, label: '편지' },
          { id: 'stars' as Tab, label: '별자리' },
          { id: 'flowers' as Tab, label: '꽃' },
        ],
        this.tab,
        (id) => {
          this.tab = id;
          this.render();
        },
      ),
    );
    if (this.tab === 'critters') return this.renderCritters();
    if (this.tab === 'residents') return this.renderResidents();
    if (this.tab === 'stories') return this.renderStories();
    if (this.tab === 'letters') return this.renderLetters();
    if (this.tab === 'stars') return this.renderStars();
    if (this.tab === 'flowers') return this.renderFlowers();
    if (this.tab === 'furniture') return this.renderFurniture();

    const list = COLLECTIBLES.filter((i) => this.tab === 'all' || collectionTab(i) === this.tab);
    const inTab = list.filter((i) => i.id in found).length;
    if (this.tab !== 'all')
      r.append(el('div', 'collection-next', `이 분류 ${inTab} / ${list.length}`));

    const grid = el('div', 'collection-grid');
    for (const item of list) {
      const has = item.id in found;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'inv-slot collection-cell';
      if (!has) cell.classList.add('unfound');
      if (this.picked === item.id) cell.classList.add('selected');
      const grade = gradeOf(item.id);
      if (has && grade !== 'common') cell.dataset.grade = grade;
      cell.title = has ? item.name : '???';
      cell.setAttribute('aria-label', has ? item.name : '아직 못 얻은 것');
      cell.append(itemIcon(item.id));
      if (this.fresh.has(item.id)) cell.append(el('span', 'collection-new', 'NEW'));
      cell.addEventListener('click', () => {
        this.picked = this.picked === item.id ? null : item.id;
        this.fresh.delete(item.id);
        this.render();
      });
      grid.append(cell);
    }
    r.append(grid);

    // 고른 칸의 설명
    const item = this.picked ? COLLECTIBLES.find((i) => i.id === this.picked) : undefined;
    if (!item) {
      r.append(el('div', 'trade-empty', '칸을 누르면 자세히 볼 수 있어요.'));
      return;
    }
    const has = item.id in found;
    const info = el('div', 'collection-info');
    const name = el('div', 'trade-name collection-name', has ? item.name : '???');
    const grade = gradeOf(item.id);
    if (has) {
      if (grade !== 'common') name.dataset.grade = grade;
      name.append(el('small', '', ` ${GRADE_LABEL[grade]}`));
    }
    info.append(name);
    if (has) {
      const at = new Date(found[item.id]!);
      info.append(
        el(
          'div',
          'collection-meta',
          `처음 얻은 날 ${at.toLocaleDateString('ko-KR')}${item.sellPrice ? ` · 판매가 ${item.sellPrice.toLocaleString('ko-KR')}G` : ''}`,
        ),
      );
      // 물고기: 가장 큰 기록 (그 범위 중)
      const best = this.state?.sizes?.[item.id];
      const f = fishById(item.id);
      if (f)
        info.append(
          el(
            'div',
            'collection-meta',
            best
              ? `가장 큰 기록 ${sizeLabel(best)} (${f.size[0]}~${f.size[1]}cm)`
              : `크기 ${f.size[0]}~${f.size[1]}cm — 다음에 잡으면 기록돼요`,
          ),
        );
    }
    const sources = itemSources(item.id);
    info.append(el('div', 'trade-section', has ? '얻는 곳' : '힌트: 얻는 곳'));
    if (sources.length) {
      const ul = el('ul', 'collection-sources');
      for (const line of sources) ul.append(el('li', '', line));
      info.append(ul);
    } else info.append(el('div', 'trade-empty', '알려진 곳이 없어요.'));
    r.append(info);
  }

  /** 가구 도감 (furnitureSets.ts): 세트마다 모은 가구, 그 밖의 가구. 보상 없이 기록만 */
  private renderFurniture() {
    const r = this.root;
    const book = this.state?.furniture ?? {};
    const n = furnitureCount(book);
    r.append(
      el(
        'div',
        'collection-next',
        `한 번이라도 가진 가구를 기록해요 ${n}/${FURNITURE_CATALOG.length}. 세트 가구를 한 방에 다 놓으면 그 방에 효과가 생기고 집 온기가 올라요.`,
      ),
    );
    // 모은 수 보상 (furnitureSets.ts — 한정 벽지·바닥, 세트 가구를 모두 모으면 칭호)
    const rewards = FURNITURE_BOOK_STYLES.map((b) => {
      const name = houseStyleById(b.style)?.name ?? b.style;
      return `${n >= b.count ? '✓' : '○'} ${b.count}종 ${name}`;
    });
    const setsDone = FURNITURE_SETS.filter((s) => setProgress(s, book) >= s.pieces.length).length;
    rewards.push(
      `${allSetsRecorded(book) ? '✓' : '○'} 세트 ${setsDone}/${FURNITURE_SETS.length} 모두 → 칭호 "${FURNITURE_TITLE}"`,
    );
    r.append(el('div', 'collection-next', `모은 수 보상: ${rewards.join(' / ')}`));
    // 칠해 본 색 (furniturePaint.ts — 목공방 칠 붓)
    const paints = this.state?.paints ?? {};
    const colors = FURNITURE_PAINTS.slice(1).map(
      (name, i) => `${paints[String(i + 1)] !== undefined ? '✓' : '○'} ${name}`,
    );
    r.append(
      el(
        'div',
        'collection-next',
        `칠해 본 색 ${Object.keys(paints).length}/${FURNITURE_PAINTS.length - 1}: ${colors.join(' · ')} — 모두 칠해 보면 한정 벽지 "칠 견본 벽지"·칭호 "${PAINT_TITLE}"`,
      ),
    );
    const cell = (id: string) => {
      const item = itemById(id);
      const has = id in book;
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'inv-slot collection-cell';
      if (!has) c.classList.add('unfound');
      if (this.picked === id) c.classList.add('selected');
      c.title = has ? (item?.name ?? id) : '???';
      c.setAttribute('aria-label', has ? (item?.name ?? id) : '아직 못 가진 가구');
      c.append(itemIcon(id));
      if (this.fresh.has(id)) c.append(el('span', 'collection-new', 'NEW'));
      c.addEventListener('click', () => {
        this.picked = this.picked === id ? null : id;
        this.fresh.delete(id);
        this.render();
      });
      return c;
    };
    for (const set of FURNITURE_SETS) {
      const got = setProgress(set, book);
      r.append(
        el(
          'div',
          'trade-section',
          `${set.name} ${got}/${set.pieces.length}${got >= set.pieces.length ? ` — 한 방에 두면 ${set.effectName}` : ''}`,
        ),
      );
      const grid = el('div', 'collection-grid');
      for (const id of set.pieces) grid.append(cell(id));
      r.append(grid);
    }
    const rest = FURNITURE_CATALOG.filter(
      (id) => !FURNITURE_SETS.some((s) => s.pieces.includes(id)),
    );
    r.append(el('div', 'trade-section', '그 밖의 가구'));
    const grid = el('div', 'collection-grid');
    for (const id of rest) grid.append(cell(id));
    r.append(grid);

    const id = this.picked && FURNITURE_CATALOG.includes(this.picked as never) ? this.picked : null;
    if (!id) {
      r.append(el('div', 'trade-empty', '칸을 누르면 자세히 볼 수 있어요.'));
      return;
    }
    const item = itemById(id);
    const has = id in book;
    const info = el('div', 'collection-info');
    info.append(el('div', 'trade-name collection-name', has ? (item?.name ?? id) : '???'));
    const set = setOfKind(id);
    const meta: string[] = [];
    if (has) meta.push(`처음 가진 날 ${new Date(book[id]!).toLocaleDateString('ko-KR')}`);
    if (set) meta.push(`${set.name} 세트`);
    if (meta.length) info.append(el('div', 'collection-meta', meta.join(' · ')));
    const sources = itemSources(id);
    info.append(el('div', 'trade-section', has ? '얻는 곳' : '힌트: 얻는 곳'));
    if (sources.length) {
      const ul = el('ul', 'collection-sources');
      for (const line of sources) ul.append(el('li', '', line));
      info.append(ul);
    } else info.append(el('div', 'trade-empty', '알려진 곳이 없어요.'));
    r.append(info);
  }

  /** 주민: 친밀도 하트(5), 다음 하트까지, 오늘 말을 걸었는지, 다음 선물 */
  /** 별자리 (stars.ts): 본 것은 밤하늘 그림·이야기·처음 본 날, 못 본 것은 흐린 하늘 */
  private renderStars() {
    const r = this.root;
    const seen = this.state?.stars ?? {};
    const n = CONSTELLATIONS.filter((c) => seen[c.id] !== undefined).length;
    r.append(
      el(
        'div',
        'collection-next',
        `겨울 맑은 밤(20시~6시) 등대언덕 등대 옆에서 ${isTouchDevice() ? '사용 버튼' : 'Space'}으로 별을 봐요. 별자리는 밤마다 바뀌어요. ${n}/${CONSTELLATIONS.length}${n >= CONSTELLATIONS.length ? ' — 다 봤어요!' : ` · 다 보면 ${itemById(STAR_REWARD)?.name ?? ''}`}`,
      ),
    );
    const grid = el('div', 'star-grid');
    for (const con of CONSTELLATIONS) {
      const at = seen[con.id];
      const card = el('div', 'star-card');
      const canvas = document.createElement('canvas');
      canvas.className = 'stargaze-sky';
      drawSky(canvas, at !== undefined ? con : undefined, con.id);
      card.append(canvas, el('div', 'collection-name', at !== undefined ? con.name : '???'));
      card.append(
        el(
          'div',
          'collection-meta',
          at !== undefined
            ? `${con.story} (${new Date(at).toLocaleDateString('ko-KR')})`
            : '아직 못 본 별자리',
        ),
      );
      grid.append(card);
    }
    r.append(grid);
    this.renderResidentStars(seen);
  }

  /** 이웃 별자리 (residentStars.ts): 하트 4 주민이 알려 주는 별자리 다섯 — 알려 받으면 어느 계절이든 맑은 밤에 봄 */
  private renderResidentStars(seen: Record<string, number>) {
    const r = this.root;
    const bonds = this.residents?.bonds ?? {};
    const n = residentStarCount(seen);
    const total = RESIDENT_CONSTELLATIONS.length;
    r.append(
      el(
        'div',
        'collection-next',
        `이웃 별자리 ${n}/${total} — 하트 ${RESIDENT_STAR_HEARTS} 주민이 말을 걸 때 자기 별자리를 알려 줘요. 알려 받은 별자리는 계절과 상관없이 맑은 밤 등대 옆에서 봐요.${n >= total ? ' 다 찾았어요!' : ` 다 보면 ${itemById(RESIDENT_STAR_REWARD)?.name ?? ''}`}`,
      ),
    );
    const grid = el('div', 'star-grid');
    for (const con of RESIDENT_CONSTELLATIONS) {
      const at = seen[con.id];
      const who = residentById(con.resident)?.name ?? '주민';
      const told = bonds[con.resident]?.starTold !== undefined;
      const card = el('div', 'star-card');
      const canvas = document.createElement('canvas');
      canvas.className = 'stargaze-sky';
      drawSky(canvas, at !== undefined ? con : undefined, con.id);
      card.append(
        canvas,
        el('div', 'collection-name', at !== undefined || told ? con.name : '???'),
        el(
          'div',
          'collection-meta',
          at !== undefined
            ? `${con.story} — ${who} (${new Date(at).toLocaleDateString('ko-KR')})`
            : told
              ? `${who}${josa(who, '이')} 알려 준 별자리 — 맑은 밤 등대 옆에서 봐요`
              : `${who}의 별자리 (하트 ${RESIDENT_STAR_HEARTS})`,
        ),
      );
      grid.append(card);
    }
    r.append(grid);
  }

  /** 꽃 교배 (flowerBreed.ts): 화단 색마다 피워 봤는지, 어떻게 피는지 */
  private renderFlowers() {
    const r = this.root;
    const blooms = this.state?.blooms ?? {};
    const bred = FLOWER_COLORS.length - 1 - BASE_FLOWERS.length;
    const n = Object.keys(blooms).length;
    r.append(
      el(
        'div',
        'collection-next',
        `섬의 꽃 화단에 물뿌리개로 물을 주면(화단마다 하루 한 번) 바로 옆 화단과 어울려 새 색이 피기도 해요. 화단 앞에서 E로 색을 골라요. 새 색 ${n}/${bred}`,
      ),
    );
    const grid = el('div', 'flower-grid');
    FLOWER_COLORS.forEach((c, i) => {
      if (i === 0) return;
      const known = i <= BASE_FLOWERS.length || blooms[String(i)] !== undefined;
      const card = el('div', 'flower-card');
      const dot = el('div', 'flower-dot');
      dot.style.background = known ? FLOWER_HEX[i]! : '#5a5048';
      card.append(dot, el('div', 'collection-name', known ? c.name : '???'));
      const at = blooms[String(i)];
      card.append(
        el(
          'div',
          'collection-meta',
          at !== undefined ? `${c.note} (${new Date(at).toLocaleDateString('ko-KR')})` : c.note,
        ),
      );
      grid.append(card);
    });
    r.append(grid);
  }

  /** 가게 주인 심부름 이야기 (keeperStories.ts): 이야기마다 마친 장 수·지금 할 일, 마친 장은 다시 읽기 */
  /** 편지 모음첩: 받은 주민 편지 (새것부터, 해·계절마다 묶음, 눌러 펼쳐 읽기) */
  /** 표지·스티커 고르기: 화면에 먼저 반영 (응답 전에 또 눌러도 앞 선택을 이어 씀), 틀리면 서버가 도감을 다시 보냄 */
  private pickCover(choice: LetterCoverChoice) {
    if (this.state) this.state = { ...this.state, cover: choice };
    const seq = ++this.coverSeq;
    this.coverPending = { choice, seq };
    this.onCover({ ...choice, q: seq });
    this.render();
  }

  /** 모음첩 표지: 미리보기(표지 무늬 + 붙인 스티커), 표지 고르기(모은 편지 수), 스티커 붙이기·떼기 (LETTER_STICKER_MAX까지) */
  private renderCover(count: number) {
    const st = this.state;
    const cur: LetterCoverChoice = st?.cover ?? { c: 0, s: [] };
    const owned = st?.stickers ?? [];
    const box = el('div', 'letter-cover');
    const preview = el('div', `letter-cover-preview cover-${cur.c}`);
    preview.append(el('span', 'letter-cover-title', '편지 모음첩'));
    const marks = el('span', 'letter-cover-stickers');
    for (const id of cur.s) {
      const k = LETTER_STICKERS[id];
      if (k) marks.append(el('span', `letter-sticker sticker-${id}`, k.glyph));
    }
    preview.append(marks);
    const side = el('div', 'letter-cover-side');
    const covers = el('div', 'letter-filter');
    LETTER_COVERS.forEach((cv, i) => {
      const open = count >= cv.need;
      const b = el(
        'button',
        'letter-chip',
        open ? cv.name : `${cv.name} · ${cv.need}통`,
      ) as HTMLButtonElement;
      b.type = 'button';
      b.disabled = !open;
      if (cur.c === i) b.classList.add('on');
      b.onclick = () => this.pickCover({ c: i, s: [...cur.s] });
      covers.append(b);
    });
    const stickers = el('div', 'letter-filter');
    for (const [id, k] of Object.entries(LETTER_STICKERS)) {
      const has = owned.includes(id);
      const on = cur.s.includes(id);
      const b = el(
        'button',
        `letter-chip sticker-chip sticker-${id}`,
        has ? k.glyph : '?',
      ) as HTMLButtonElement;
      b.type = 'button';
      b.title = has ? k.name : `${residentById(id)?.name ?? id}의 편지에 ★를 달면 생겨요`;
      b.disabled = !has || (!on && cur.s.length >= LETTER_STICKER_MAX);
      if (on) b.classList.add('on');
      b.onclick = () =>
        this.pickCover({ c: cur.c, s: on ? cur.s.filter((x) => x !== id) : [...cur.s, id] });
      stickers.append(b);
    }
    const total = Object.keys(LETTER_STICKERS).length;
    side.append(
      el('div', 'collection-meta', '표지 (편지를 모으면 무늬가 늘어요)'),
      covers,
      el(
        'div',
        'collection-meta',
        `스티커 ${owned.length}/${total} — 주민 편지에 ★를 처음 달면 생겨요, ${LETTER_STICKER_MAX}개까지 붙임${owned.length >= total ? '' : ' · 모두 모으면 한정 벽지 "편지지 벽지"'}`,
      ),
      stickers,
    );
    box.append(preview, side);
    this.root.append(box);
  }

  private renderLetters() {
    const r = this.root;
    const all = [...(this.state?.letters ?? [])].reverse();
    const kept = all.filter((n) => n.k).length;
    const from = new Set(all.map((n) => n.r));
    const writers = LETTER_WRITERS.filter((id) => from.has(id));
    const title = allLettersFrom(all)
      ? ` — 칭호 "${LETTER_TITLE}"`
      : ` · 주민 ${LETTER_WRITERS.length}명 모두에게 받으면 칭호 "${LETTER_TITLE}" (${writers.length}/${LETTER_WRITERS.length})`;
    r.append(
      el(
        'div',
        'collection-next',
        `주민에게 받은 편지 ${all.length}통 — 우편함에서 지워도 여기 남아요 (최근 ${LETTER_ALBUM_MAX}통까지, ★ 아끼는 편지 ${kept}/${LETTER_KEEP_MAX}는 늘 남음). 하트 ${LETTER_HEARTS} 이상인 주민이 사흘에 한 번 보내요.${title}`,
      ),
    );
    this.renderCover(all.length);
    if (!all.length) {
      r.append(
        el('div', 'collection-meta', '아직 모은 편지가 없어요. 이제부터 받는 편지가 여기 모여요.'),
      );
      return;
    }
    // 거르기: 모두 · ★ · 주민마다
    if (this.letterFilter && this.letterFilter !== '★' && !from.has(this.letterFilter))
      this.letterFilter = '';
    const chips = el('div', 'letter-filter');
    const chip = (key: string, label: string) => {
      const b = el('button', 'letter-chip', label) as HTMLButtonElement;
      b.type = 'button';
      if (this.letterFilter === key) b.classList.add('on');
      b.onclick = () => {
        this.letterFilter = key;
        this.render();
      };
      chips.append(b);
    };
    chip('', '모두');
    if (kept) chip('★', `★ ${kept}`);
    for (const id of writers) chip(id, residentById(id)?.name.split(' ').pop() ?? id);
    r.append(chips);
    const notes = all.filter((n) =>
      !this.letterFilter ? true : this.letterFilter === '★' ? n.k : n.r === this.letterFilter,
    );
    let group = '';
    for (const n of notes) {
      const year = Math.floor(n.d / DAYS_PER_YEAR) + 1;
      const ofYear = n.d % DAYS_PER_YEAR;
      const season = SEASONS[Math.floor(ofYear / DAYS_PER_SEASON)]!;
      const g = `${year}년차 ${SEASON_NAMES[season]}`;
      if (g !== group) {
        group = g;
        r.append(el('div', 'collection-name letter-group', g));
      }
      const box = document.createElement('details');
      box.className = 'letter-note';
      const head = document.createElement('summary');
      const star = el(
        'button',
        n.k ? 'letter-star on' : 'letter-star',
        n.k ? '★' : '☆',
      ) as HTMLButtonElement;
      star.type = 'button';
      star.title = n.k ? '아끼는 편지에서 빼기' : '아끼는 편지로 남기기';
      star.setAttribute('aria-label', star.title);
      star.onclick = (e) => {
        // 편지를 펼치지 않고 ★만
        e.preventDefault();
        e.stopPropagation();
        this.onKeep(n.d);
      };
      head.append(
        star,
        document.createTextNode(
          ` ${SEASON_NAMES[season]} ${(ofYear % DAYS_PER_SEASON) + 1}일 · ${residentById(n.r)?.name ?? '주민'}${n.g ? ' · 작은 선물' : ''}`,
        ),
      );
      box.append(head, el('div', 'collection-meta letter-text', letterNoteText(n) ?? ''));
      r.append(box);
    }
  }

  /** 마을 이야기 「첫 등불의 씨앗」(townStory.ts)·2부 「등불나무 아래에서」(townStory2.ts): 마친 장은 다시 읽기, 다음 장은 할 일 */
  private renderTownStory() {
    const p = this.state?.town;
    const done = (p?.ch ?? 0) >= TOWN_CHAPTERS.length;
    this.renderTownPart(
      TOWN_CHAPTERS,
      p,
      `마을 이야기 「${TOWN_STORY_NAME}」`,
      done
        ? ` · 칭호 "${TOWN_TITLE}"·한정 벽지 "첫 등불 벽지"`
        : ` · 다 마치면 칭호 "${TOWN_TITLE}"·한정 벽지`,
    );
    if (!done) return;
    const p2 = this.state?.town2;
    const done2 = (p2?.ch ?? 0) >= TOWN2_CHAPTERS.length;
    const gift = itemById(TOWN2_GIFT)?.name ?? '';
    this.renderTownPart(
      TOWN2_CHAPTERS,
      p2,
      `마을 이야기 2부 「${TOWN2_STORY_NAME}」`,
      done2
        ? ` · 칭호 "${TOWN2_TITLE}"·한정 벽지 "등불나무 벽지"·${gift}`
        : ` · 다 마치면 칭호 "${TOWN2_TITLE}"·한정 벽지·${gift}`,
      p ? p.day : undefined,
    );
    if (!done2) return;
    const p3 = this.state?.town3;
    const done3 = (p3?.ch ?? 0) >= TOWN3_CHAPTERS.length;
    const gift3 = itemById(TOWN3_GIFT)?.name ?? '';
    this.renderTownPart(
      TOWN3_CHAPTERS,
      p3,
      `마을 이야기 3부 「${TOWN3_STORY_NAME}」`,
      done3
        ? ` · 칭호 "${TOWN3_TITLE}"·한정 바닥 "네 계절 마루"·${gift3}`
        : ` · 다 마치면 칭호 "${TOWN3_TITLE}"·한정 바닥·${gift3}`,
      p2 ? p2.day : undefined,
    );
    if (!done3) return;
    const p4 = this.state?.town4;
    const done4 = (p4?.ch ?? 0) >= TOWN4_CHAPTERS.length;
    this.renderTownPart(
      TOWN4_CHAPTERS,
      p4,
      `마을 이야기 4부 「${TOWN4_STORY_NAME}」`,
      ` · ${done4 ? '' : '다 마치면 '}칭호 "${TOWN4_TITLE}"·${itemById(TOWN4_GIFT)?.name ?? ''}`,
      p3 ? p3.day : undefined,
    );
    if (!done4) return;
    const p5 = this.state?.town5;
    const done5 = (p5?.ch ?? 0) >= TOWN5_CHAPTERS.length;
    this.renderTownPart(
      TOWN5_CHAPTERS,
      p5,
      `마을 이야기 5부 「${TOWN5_STORY_NAME}」`,
      ` · ${done5 ? '' : '다 마치면 '}칭호 "${TOWN5_TITLE}"·${itemById(TOWN5_GIFT)?.name ?? ''}`,
      p4 ? p4.day : undefined,
    );
  }

  /** 마을 이야기 한 부 (startDay: 2부는 1부를 마친 다음 날부터) */
  private renderTownPart(
    chapters: readonly TownChapter[],
    p: TownStoryProgress | undefined,
    head: string,
    reward: string,
    startDay?: number,
  ) {
    const r = this.root;
    const ch = p?.ch ?? 0;
    const total = chapters.length;
    r.append(el('div', 'collection-next', `${head} ${ch}/${total}장 — 하루 한 장${reward}`));
    const row = el('div', 'critter-row');
    const text = el('div', 'critter-text');
    for (let i = 0; i < Math.min(ch, total); i++) {
      const c = chapters[i]!;
      const who = c.who ? (residentById(c.who)?.name.split(' ').pop() ?? '') : '';
      const said = c.line
        ? `${who}: “${c.line}”`
        : c.lines
          ? Object.values(c.lines)
              .map((l) => `“${l}”`)
              .join(' ')
          : c.notice;
      text.append(el('div', 'story-line', `${i + 1}장 「${c.title}」 · ${said}`));
    }
    const next = chapters[ch];
    if (next) {
      const met = next.each && p?.met?.length ? ` (${p.met.length}/${next.each.length})` : '';
      const since = p ? (ch > 0 ? p.day : undefined) : startDay;
      const tomorrow = since !== undefined && !!this.residents && since >= this.residents.day;
      text.append(
        el(
          'div',
          'collection-meta',
          `다음 ${ch + 1}장: ${tomorrow ? '내일 아침 6시부터' : next.todo + met}`,
        ),
      );
    }
    row.append(text);
    r.append(row);
  }

  /** 주민 이야기 (residentTales.ts): 들은 조각, 부탁, 마친 이야기 */
  private renderTales() {
    const r = this.root;
    const bonds = this.residents?.bonds as ResidentBonds | undefined;
    const done = Object.keys(RESIDENT_TALES).filter((id) => bonds?.[id]?.tale?.f === 2).length;
    const total = Object.keys(RESIDENT_TALES).length;
    r.append(
      el(
        'div',
        'collection-next',
        `주민 이야기: 하트 ${TALE_FIRST_HEART}부터 하트가 오를 때마다 이야기 한 조각 (그 하트의 대화를 마친 뒤, 하루에 하나), 다 들으면 작은 부탁. 마친 이야기 ${done}/${total}${done >= total ? ` — 칭호 "${TALE_TITLE}"` : ` · 다 마치면 칭호 "${TALE_TITLE}"`}`,
      ),
    );
    for (const [id, tale] of Object.entries(RESIDENT_TALES)) {
      const resident = residentById(id);
      const p = bonds?.[id]?.tale;
      const n = p?.n ?? 0;
      const row = el('div', 'critter-row');
      const text = el('div', 'critter-text');
      text.append(el('div', 'collection-name', n > 0 ? tale.title : '???'));
      text.append(
        el('div', 'collection-meta', `${resident?.name ?? ''} · 조각 ${n}/${tale.pieces.length}`),
      );
      for (let i = 0; i < n; i++) text.append(el('div', 'story-line', `“${tale.pieces[i]}”`));
      const needs = taleNeedsText(tale.needs, (x) => itemById(x)?.name ?? x);
      const gift = itemById(tale.gift)?.name ?? '';
      const now =
        p?.f === 2
          ? `다 마쳤어요 · ${tale.summary}${p.g ? ` · 받은 꾸밈: ${gift}` : ` · ${resident?.name ?? ''}에게 말을 걸면 ${gift}`}`
          : p?.f === 1
            ? `부탁: ${needs} — 가지고 말을 걸면 건네요`
            : n >= tale.pieces.length
              ? '다음에 말을 걸면 부탁이 있대요'
              : `다음 조각은 ♥${TALE_FIRST_HEART + n}부터`;
      text.append(el('div', 'collection-meta', now));
      if (resident) row.append(residentIcon(resident.outfit));
      row.append(text);
      r.append(row);
    }
  }

  /** 주민 이야기 둘째 장 (residentTales2.ts): 첫 장을 마친 주민만, 들은 조각·다음 조건·부탁 */
  private renderTales2() {
    const r = this.root;
    const bonds = this.residents?.bonds as ResidentBonds | undefined;
    const open = Object.keys(RESIDENT_TALES2).filter((id) => bonds?.[id]?.tale?.f === 2);
    if (!open.length) return;
    const done = open.filter((id) => bonds?.[id]?.tale2?.f === 2).length;
    const total = Object.keys(RESIDENT_TALES2).length;
    r.append(
      el(
        'div',
        'collection-next',
        `둘째 이야기 「바다 건너 섬」: 첫 이야기를 마친 다음 날부터 조각 셋(날씨·때·계절 같은 조건, 하루에 하나)과 부탁. 마친 이야기 ${done}/${total}${done >= total ? ` — 칭호 "${TALE2_TITLE}"` : ` · 다 마치면 칭호 "${TALE2_TITLE}"`}`,
      ),
    );
    for (const id of open) {
      const tale = RESIDENT_TALES2[id]!;
      const resident = residentById(id);
      const p = bonds?.[id]?.tale2;
      const n = p?.n ?? 0;
      const row = el('div', 'critter-row');
      const text = el('div', 'critter-text');
      text.append(el('div', 'collection-name', n > 0 ? tale.title : '???'));
      text.append(
        el('div', 'collection-meta', `${resident?.name ?? ''} · 조각 ${n}/${tale.pieces.length}`),
      );
      for (let i = 0; i < n; i++) text.append(el('div', 'story-line', `“${tale.pieces[i]!.line}”`));
      const needs = taleNeedsText(tale.needs, (x) => itemById(x)?.name ?? x);
      const gift = itemById(tale.gift)?.name ?? '';
      const now =
        p?.f === 2
          ? `다 마쳤어요 · ${tale.summary}${p.g ? ` · 받은 꾸밈: ${gift}` : ` · ${resident?.name ?? ''}에게 말을 걸면 ${gift}`}`
          : p?.f === 1
            ? `부탁: ${needs} — 가지고 말을 걸면 건네요`
            : n >= tale.pieces.length
              ? '다음에 말을 걸면 부탁이 있대요'
              : `다음 조각: ${tale.pieces[n]!.todo}`;
      text.append(el('div', 'collection-meta', now));
      if (resident) row.append(residentIcon(resident.outfit));
      row.append(text);
      r.append(row);
    }
  }

  /** 축제 부탁 (festStories.ts): 네 계절 축제마다 한 주민 — 한 번이라도 들어줬는지 */
  private renderFestErrands() {
    const r = this.root;
    const p = this.state?.fest;
    const done = FEST_IDS.filter((id) => p?.done?.includes(id)).length;
    r.append(
      el(
        'div',
        'collection-next',
        `축제 부탁: 계절 축제(22~28일)마다 한 주민이 부탁해요 (하루 한 번, 그해 처음이면 답례). 들어준 축제 ${done}/${FEST_IDS.length}${done >= FEST_IDS.length ? ` — 칭호 "${FEST_HELPER_TITLE}"` : ` · 다 들어주면 칭호 "${FEST_HELPER_TITLE}"`}`,
      ),
    );
    const names: Record<string, string> = {
      blossom: '봄 꽃 축제',
      seaside: '여름 바닷가 축제',
      harvest: '가을 수확제',
      starlight: '겨울 별빛 축제',
    };
    for (const id of FEST_IDS) {
      const e = FEST_ERRANDS[id];
      const resident = residentById(e.who);
      const ok = !!p?.done?.includes(id);
      const row = el('div', 'critter-row');
      const text = el('div', 'critter-text');
      text.append(el('div', 'collection-name', `${names[id]} · ${resident?.name ?? ''}`));
      const wants = e.wants
        .map(
          (w) => `${itemById(w.itemId)?.name ?? w.itemId}${w.quantity > 1 ? ` ${w.quantity}` : ''}`,
        )
        .join(', ');
      text.append(
        el(
          'div',
          'collection-meta',
          ok
            ? `들어줬어요 · ${wants}`
            : `아직 · 축제 날 ${resident?.name ?? ''}에게 말을 걸어 봐요`,
        ),
      );
      if (resident) row.append(residentIcon(resident.outfit));
      row.append(text);
      r.append(row);
    }
  }

  /** 잎등 (leafLantern.ts): 띄운 수·처음 날·다음 보상 */
  private renderLeaf() {
    const p = this.state?.leaf;
    const n = p?.n ?? 0;
    const next =
      n < LEAF_GARLAND_AT
        ? `${LEAF_GARLAND_AT}번이면 잎등 줄`
        : n < LEAF_STYLE_AT
          ? `${LEAF_STYLE_AT}번이면 잎등 벽지`
          : n < LEAF_TITLE_AT
            ? `${LEAF_TITLE_AT}번이면 칭호 "${LEAF_TITLE}"`
            : `칭호 "${LEAF_TITLE}"`;
    const ofYear = (p?.first ?? 0) % DAYS_PER_YEAR;
    const first = p
      ? ` · 처음 띄운 날 ${Math.floor(p.first / DAYS_PER_YEAR) + 1}년차 ${SEASON_NAMES[SEASONS[Math.floor(ofYear / DAYS_PER_SEASON)]!]} ${(ofYear % DAYS_PER_SEASON) + 1}일`
      : '';
    this.root.append(
      el(
        'div',
        'collection-next',
        `잎등: 계절의 7·14·21·28일 맑은 밤 21시부터 광장 등불나무 앞에서 Space (하루 한 번, 비·눈이면 다음 날). 띄운 잎등 ${n}${first} · ${next}`,
      ),
    );
  }

  /** 계절 소풍 (picnic.ts): 나눈 수·나눠 본 계절, 넷이면 소풍 바구니 */
  private renderPicnic() {
    const p = this.state?.picnic;
    const seasons = p?.seasons ?? [];
    const been = seasons.length ? seasons.map((s) => SEASON_NAMES[s]).join('·') : '아직 없음';
    const next = p?.basket
      ? '소풍 바구니를 받았어요'
      : `서로 다른 계절 ${PICNIC_BASKET_AT}번이면 보리의 소풍 바구니 (${seasons.length}/${PICNIC_BASKET_AT})`;
    // 좋아하는 도시락: 펼쳐 준 주민은 이름과 요리, 아직이면 ??? (주민이 소풍 대사로 귀띔)
    const favIds = Object.keys(PICNIC_FAVS);
    const got = p?.favs ?? [];
    const favs = favIds
      .map((id) => {
        const who = residentById(id)?.name.split(' ').pop() ?? id;
        return got.includes(id) ? `${who} ${itemById(PICNIC_FAVS[id]!)?.name ?? ''}` : `${who} ???`;
      })
      .join(' · ');
    const title = picnicTitleDone(p)
      ? ` — 칭호 "${PICNIC_TITLE}"`
      : ` · 다 펼치면 칭호 "${PICNIC_TITLE}"`;
    this.root.append(
      el(
        'div',
        'collection-next',
        `계절 소풍: 계절의 ${PICNIC_DAY}일 ${PICNIC_FROM}~${PICNIC_TO}시 연못 북쪽 돗자리에서 요리를 들고 Space (소풍마다 한 번, 비·눈이면 다음 날). 도시락 나눈 수 ${p?.n ?? 0} · 나눠 본 계절 ${been} · ${next}`,
      ),
      el(
        'div',
        'collection-next',
        `좋아하는 도시락 ${got.length}/${favIds.length} (둘레에 앉은 주민이 좋아하는 요리면 친밀도 +${PICNIC_FAV_POINTS} 더): ${favs}${title}`,
      ),
    );
  }

  /** 이야기 탭: 묶음마다 접었다 펴는 칸 — 제목 줄에 진행만, 펼치면 지금처럼 다 (이야기가 늘어 탭이 너무 길어짐) */
  private renderStories() {
    const st = this.state;
    const bonds = this.residents?.bonds as ResidentBonds | undefined;
    const parts: [readonly TownChapter[], TownStoryProgress | undefined][] = [
      [TOWN_CHAPTERS, st?.town],
      [TOWN2_CHAPTERS, st?.town2],
      [TOWN3_CHAPTERS, st?.town3],
      [TOWN4_CHAPTERS, st?.town4],
      [TOWN5_CHAPTERS, st?.town5],
    ];
    const town: string[] = [];
    for (const [i, [chs, p]] of parts.entries()) {
      town.push(`${i + 1}부 ${Math.min(p?.ch ?? 0, chs.length)}/${chs.length}`);
      if ((p?.ch ?? 0) < chs.length) break;
    }
    const tales = Object.keys(RESIDENT_TALES);
    const tales2 = Object.keys(RESIDENT_TALES2);
    const keeperDone = KEEPER_STORIES.filter(
      (s) => storyChapters(s, bonds) >= s.chapters.length,
    ).length;
    this.storyFold('town', `마을 이야기 · ${town.join(' · ')}`, () => this.renderTownStory());
    this.storyFold(
      'tales',
      `주민 이야기 · ${tales.filter((id) => bonds?.[id]?.tale?.f === 2).length}/${tales.length}`,
      () => this.renderTales(),
    );
    this.storyFold(
      'tales2',
      `바다 건너 섬 · ${tales2.filter((id) => bonds?.[id]?.tale2?.f === 2).length}/${tales2.length}`,
      () => this.renderTales2(),
    );
    this.storyFold('errands', `가게 심부름 · ${keeperDone}/${KEEPER_STORIES.length}`, () =>
      this.renderKeeperStories(),
    );
    this.storyFold(
      'fest',
      `축제 부탁 · ${FEST_IDS.filter((id) => st?.fest?.done?.includes(id)).length}/${FEST_IDS.length}`,
      () => this.renderFestErrands(),
    );
    this.storyFold('leaf', `잎등 · ${st?.leaf?.n ?? 0}번`, () => this.renderLeaf());
    this.storyFold(
      'picnic',
      `계절 소풍 · ${st?.picnic?.n ?? 0}번 · 좋아하는 도시락 ${st?.picnic?.favs?.length ?? 0}/${Object.keys(PICNIC_FAVS).length}`,
      () => this.renderPicnic(),
    );
  }

  /** 접었다 펴는 칸 하나: build가 this.root 대신 칸 안에 그림 (그린 것이 없으면 칸도 없음) */
  private storyFold(key: string, title: string, build: () => void) {
    const box = document.createElement('details');
    box.className = 'story-fold';
    box.open = this.openFolds.has(key);
    box.addEventListener('toggle', () => {
      if (box.open) this.openFolds.add(key);
      else this.openFolds.delete(key);
    });
    const head = document.createElement('summary');
    head.textContent = title;
    // 키보드: 제목에 초점이 있으면 Enter·Space로 펴고 접음 (전역 단축키·채팅 Enter로 가지 않게)
    head.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      e.stopPropagation();
      box.open = !box.open;
    });
    const body = el('div', 'story-fold-body');
    const root = this.root;
    this.root = body;
    try {
      build();
    } finally {
      this.root = root;
    }
    if (!body.childElementCount) return;
    box.append(head, body);
    root.append(box);
  }

  /** 가게 주인 심부름 이야기 (keeperStories.ts) */
  private renderKeeperStories() {
    const r = this.root;
    const bonds = this.residents?.bonds as ResidentBonds | undefined;
    const done = KEEPER_STORIES.filter((s) => storyChapters(s, bonds) >= s.chapters.length).length;
    r.append(
      el(
        'div',
        'collection-next',
        `마을 상점 가게 주인의 심부름을 맡아 주민에게 소식을 전해요. 하루 한 장, 둘째 장은 그 주민 ♥${STORY_MIN_HEARTS[1]}, 셋째 장은 ♥${STORY_MIN_HEARTS[2]}부터. 마친 이야기 ${done}/${KEEPER_STORIES.length}${done >= KEEPER_STORIES.length ? ` — 칭호 "${STORY_TITLE}"` : ` · 다 마치면 칭호 "${STORY_TITLE}"`}`,
      ),
    );
    for (const story of KEEPER_STORIES) {
      const keeper = shopKeeperById(story.keeper);
      const resident = residentById(story.resident);
      const n = storyChapters(story, bonds);
      const total = story.chapters.length;
      const st = this.residents ? errandState(story, bonds, this.residents.day) : null;
      const who = resident?.name.split(' ').pop() ?? '';
      const row = el('div', 'critter-row');
      const text = el('div', 'critter-text');
      text.append(el('div', 'collection-name', n > 0 ? story.title : '???'));
      text.append(
        el(
          'div',
          'collection-meta',
          `${keeper?.shop ?? ''} → ${resident?.name ?? ''} · ${n}/${total}장`,
        ),
      );
      const now =
        st?.kind === 'deliver'
          ? `지금: ${story.chapters[st.ch]!.carry}`
          : st?.kind === 'return'
            ? `지금: ${keeper?.shop ?? ''}에 ${who}의 대답 전하기`
            : st?.kind === 'locked'
              ? `다음 장은 ${who} ♥${st.hearts}부터`
              : st?.kind === 'tomorrow'
                ? '다음 장은 내일 아침 6시부터'
                : st?.kind === 'offer'
                  ? `${keeper?.shop ?? ''}에서 맡을 수 있어요`
                  : st?.kind === 'done'
                    ? `다 마쳤어요 · 받은 선물: ${itemById(story.gift.itemId)?.name ?? ''} ×${story.gift.quantity}`
                    : '';
      if (now) text.append(el('div', 'collection-meta', now));
      // 마친 장은 다시 읽기 (부탁 → 대답 → 인사)
      for (let i = 0; i < n; i++) {
        const c = story.chapters[i]!;
        text.append(
          el(
            'div',
            'story-line',
            `${i + 1}장 · ${keeper?.name ?? ''}: “${c.ask}” ${who}: “${c.reply}” ${keeper?.name ?? ''}: “${c.thanks}”`,
          ),
        );
      }
      if (resident) row.append(residentIcon(resident.outfit));
      row.append(text);
      r.append(row);
    }
  }

  private renderResidents() {
    const r = this.root;
    const m = this.residents;
    r.append(
      el(
        'div',
        'collection-next',
        `마을 광장의 주민에게 하루 한 번 말을 걸면(${isTouchDevice() ? '사용 버튼' : 'Space'}) +10, 그 주민의 부탁을 들어주면 +25. 100마다 하트 하나, 하트가 오르면 선물을 줘요. 생일에 좋아하는 것을 들고 말을 걸면 +60.`,
      ),
    );
    // 주민끼리 심부름 (residentRelay.ts): 오늘의 부탁 한 줄
    if (m) {
      const relay = relayOfDay(m.day);
      const from = residentById(relay.from)?.name ?? '';
      const st = relayState(m.bonds as ResidentBonds, m.day);
      r.append(
        el(
          'div',
          'collection-meta',
          st === 'offer'
            ? `오늘의 부탁: ${from}에게 말을 걸면 부탁이 있대요 (전하면 두 사람 +${RELAY_POINTS})`
            : st === 'carry'
              ? `오늘의 부탁: ${relay.carry}`
              : st === 'done'
                ? '오늘의 부탁을 전했어요. 내일 아침 6시에 새 부탁'
                : `오늘은 ${from}${josa(from, '이')} 부탁이 있대요 (♥${RELAY_MIN_HEARTS}부터)`,
        ),
      );
    }
    for (const def of RESIDENTS) {
      const b = m?.bonds[def.id];
      const points = b?.points ?? 0;
      const hearts = residentHearts(points);
      const row = el('div', 'critter-row');
      const text = el('div', 'critter-text');
      text.append(el('div', 'collection-name', def.name));
      const h = el(
        'div',
        'critter-hearts',
        '♥'.repeat(hearts) + '♡'.repeat(RESIDENT_MAX_HEARTS - hearts),
      );
      text.append(h);
      text.append(
        el(
          'div',
          'collection-meta',
          hearts >= RESIDENT_MAX_HEARTS
            ? '가장 친한 사이예요!'
            : `다음 하트까지 ${POINTS_PER_HEART - (points % POINTS_PER_HEART)}`,
        ),
      );
      if (m && b?.talkDay === m.day) text.append(el('div', 'collection-meta', '오늘 이야기했어요'));
      // 생일 (게임 날짜): 오늘이면 좋아하는 것까지
      const today = this.today();
      text.append(
        el(
          'div',
          'collection-meta',
          isBirthday(def, today)
            ? b?.bday === today
              ? '🎂 오늘 생일! 생일 선물을 줬어요'
              : `🎂 오늘 생일! 좋아하는 것: ${likesLabel(def)}`
            : `생일: ${birthdayLabel(def)}`,
        ),
      );
      // 좋아하는 꽃 색 (그 색 꽃다발을 준 뒤에 보임 — flowerBreed.ts FAV_FLOWERS)
      const fav = FAV_FLOWERS[def.id];
      if (fav)
        text.append(
          el(
            'div',
            'collection-meta',
            `좋아하는 꽃: ${b?.favKnown ? FLOWER_COLORS[fav.color]?.name : '? (꽃다발을 주면 귀띔해 줘요)'}${b?.favKnown ? (b.vaseSent ? ' · 답례 꽃병 받음' : ` · 꽃 선물 ${Math.min(b.favGifts ?? 0, FAV_VASE_GIFTS)}/${FAV_VASE_GIFTS}`) : ''}`,
          ),
        );
      const due = b ? giftDue(def, b) : null;
      if (due)
        text.append(
          el(
            'div',
            'collection-meta',
            `선물이 기다려요: ${itemById(due.itemId)?.name ?? ''} (말을 걸면)`,
          ),
        );
      row.append(residentIcon(def.outfit), text);
      r.append(row);
    }
  }

  /** 동물 친구: 만난 동물은 하트·좋아하는 먹이, 못 만난 동물은 그림자 + 사는 곳 */
  private renderCritters() {
    const r = this.root;
    const met = CRITTERS.filter((c) => this.bonds[c.id]);
    const best = met.filter((c) => (this.bonds[c.id]?.hearts ?? 0) >= MAX_HEARTS).length;
    r.append(
      el('div', 'collection-next', `만난 동물 ${met.length} / ${CRITTERS.length} · 단짝 ${best}`),
    );
    const today = this.today();
    for (const c of CRITTERS) {
      const b = this.bonds[c.id];
      const row = el('div', 'critter-row');
      const icon = critterIcon(c.frame);
      if (!b) icon.classList.add('unfound');
      const text = el('div', 'critter-text');
      text.append(el('div', 'collection-name', b ? c.name : '???'));
      text.append(el('div', 'collection-meta', `사는 곳: ${MAP_NAMES[c.map]}`));
      if (b) {
        const hearts = el('div', 'critter-hearts', heartsText(b.hearts));
        hearts.setAttribute('aria-label', `하트 ${b.hearts} / ${MAX_HEARTS}`);
        text.append(hearts);
        const likes = c.likes.map((id) => itemById(id)?.name ?? id).join(' · ');
        text.append(el('div', 'collection-meta', `좋아하는 먹이: ${likes}`));
        if (b.fedDay === today) text.append(el('div', 'collection-meta', '오늘 먹이를 줬어요'));
      } else
        text.append(
          el('div', 'collection-meta', '아직 못 만났어요. 가까이 가서 Space를 눌러 보세요.'),
        );
      row.append(icon, text);
      r.append(row);
    }
    r.append(
      el(
        'div',
        'trade-empty',
        '좋아하는 먹이를 들고 동물 옆에서 Space. 같은 동물끼리 하루 한 번(두 마리 사는 동물도 하트는 하나), 하트 3·6·10에 선물을 줘요.',
      ),
    );
  }
}

/** 주민 얼굴 그림 (옷장 미리보기와 같은 그림, 아래를 본 모습의 머리·어깨 16×16을 2배 — 모자 외곽선이 있는 1줄부터) */
function residentIcon(outfit: Outfit) {
  const c = outfitPreview(outfit);
  const out = document.createElement('canvas');
  out.width = 32;
  out.height = 32;
  out.className = 'critter-icon';
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, 0, 1, 16, 16, 0, 0, 32, 32);
  }
  return out;
}

/** 동물 그림 (critters.png 서 있는 칸, 2배) */
function critterIcon(frame: number) {
  const e = el('div', 'critter-icon');
  e.style.backgroundImage = 'url(assets/critters.png)';
  e.style.backgroundSize = '64px 224px';
  e.style.backgroundPosition = `0 -${frame * 32}px`;
  return e;
}

function el(tag: string, className: string, text?: string) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function btn(text: string, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
