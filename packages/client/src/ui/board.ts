// 마을 게시판 창 (HTML). 게시판지기 앞에서 E.
// 탭 1) 마을 의뢰: 진행률·내 기여량·기여 순위, 가방에서 맞는 물건을 골라 기여
// 탭 2) 오늘의 부탁 (shared/src/requests.ts): 주민 3명의 부탁을 들어주고 골드·XP. 판정은 서버
// 탭 3) 시세 (shared/src/market.ts): 오늘의 귀한 것 셋과 주민 한마디
import {
  CONTRIBUTE_REWARD_RATE,
  goalAccepts,
  itemById,
  contributePrice,
  countAny,
  SKILL_NAMES,
  type RequestsMessage,
  type FestivalMessage,
  FESTIVAL_THEMES,
  FESTIVAL_PRIZES,
  FESTIVAL_PARTICIPATION,
  festivalScore,
  remainText,
  type Skill,
  type ProjectsMessage,
  type ProjectView,
  type PrettyIslandsMessage,
  PRETTY_PRIZE,
  STAMP_REWARDS,
  starText,
  marketPctText,
  marketUnit,
  type MarketMessage,
} from '@mmo/shared';
import { itemIcon, type InventoryUI } from './inventory.ts';
import { tabBar } from './tabs.ts';
import { isTouchDevice } from './touch.ts';

type BoardTab = 'projects' | 'requests' | 'festival' | 'pretty' | 'market';
import './board.css';
import { photoCanvas } from './guestbook.ts';
import { registerPanel } from './panelStack.ts';

export class BoardPanel {
  readonly root: HTMLElement;
  private data: ProjectsMessage | null = null;
  private requests: RequestsMessage | null = null;
  private festival: FestivalMessage | null = null;
  private pretty: PrettyIslandsMessage | null = null;
  private market: MarketMessage | null = null;
  private tab: BoardTab = 'requests';
  open = false;

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(
    private inv: InventoryUI,
    private contribute: (slot: number, quantity: number) => void,
    private turnIn: (index: number, day: number) => void,
    /** 새 부탁 목록 요청 (오전 6시가 지나면) */
    private reloadRequests: () => void = () => {},
    /** 축제 출품 (가방 칸) */
    private enterFestival: (slot: number) => void = () => {},
    /** 이번 주 예쁜 섬 요청 */
    private loadPretty: () => void = () => {},
    /** 오늘 시세 요청 */
    private loadMarket: () => void = () => {},
    /** 내 사진을 게시판에 모두에게 보이기 켜기·끄기 */
    private setPhotoPublic: (on: boolean) => void = () => {},
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel board-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    document.body.append(this.root);
  }

  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  show() {
    this.open = true;
    this.root.hidden = false;
    // 지난 날 목록이면 지우고 새로 받을 때까지 "불러오는 중"
    if (this.requests && this.requests.resetsAt <= Date.now()) this.requests = null;
    this.render();
    // 그 탭을 연 채 다시 열면 새로 받음 (닫은 사이 차단·주 바뀜·사진 내림이 반영되게)
    if (this.tab === 'pretty') this.loadPretty();
    if (this.tab === 'market') this.loadMarket();
  }

  close() {
    this.open = false;
    this.root.hidden = true;
    if (this.resetTimer) clearTimeout(this.resetTimer);
    this.resetTimer = null;
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }

  set(data: ProjectsMessage) {
    this.data = data;
    if (this.open) this.render();
  }

  setPretty(data: PrettyIslandsMessage) {
    this.pretty = data;
    if (this.open) this.render();
  }

  setMarket(data: MarketMessage) {
    this.market = data;
    if (this.open) this.render();
  }

  setFestival(data: FestivalMessage) {
    this.festival = data;
    // 축제가 열리면 축제 탭부터
    if (!data.festival && this.tab === 'festival') this.tab = 'requests';
    if (this.open) this.render();
  }

  setRequests(data: RequestsMessage) {
    this.requests = data;
    // 열어 둔 채로 오전 6시가 되면 새 목록을 받음
    if (this.resetTimer) clearTimeout(this.resetTimer);
    this.resetTimer = setTimeout(
      () => {
        this.resetTimer = null;
        if (this.open) this.reloadRequests();
      },
      Math.max(1000, data.resetsAt - Date.now() + 1000),
    );
    if (this.open) this.render();
  }

  /** 가방이 바뀌면 낼 수 있는 목록을 다시 그림 */
  refresh() {
    if (this.open) this.render();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent = '마을 게시판';
    const gold = document.createElement('span');
    gold.textContent = `${this.inv.gold.toLocaleString()}G`;
    head.append(
      title,
      gold,
      button(isTouchDevice() ? '닫기' : '닫기 (E)', () => this.close()),
    );
    r.append(head);
    const left = this.requests ? this.requests.list.filter((x) => !x.done).length : 0;
    r.append(
      tabBar<BoardTab>(
        [
          ...(this.festival?.festival ? [{ id: 'festival' as BoardTab, label: '✿ 축제' }] : []),
          { id: 'requests', label: left ? `오늘의 부탁 (${left})` : '오늘의 부탁' },
          { id: 'projects', label: '마을 의뢰' },
          { id: 'market', label: '시세' },
          { id: 'pretty', label: '예쁜 섬' },
        ],
        this.tab,
        (id) => {
          this.tab = id;
          this.render();
          if (id === 'pretty') this.loadPretty();
          if (id === 'market') this.loadMarket();
        },
      ),
    );
    if (this.tab === 'requests') return this.renderRequests();
    if (this.tab === 'pretty') return this.renderPretty();
    if (this.tab === 'market') return this.renderMarket();
    if (this.tab === 'festival') return this.renderFestival();

    const d = this.data;
    if (!d) {
      r.append(note('게시판을 불러오는 중…'));
      return;
    }
    const active = d.projects.find((p) => p.id === d.activeId);
    if (active) r.append(this.activeSection(active, d));
    else if (d.weekDaysLeft)
      r.append(
        note(
          `이번 주 마을 목표를 이뤘어요! 모두 고마워요. ${d.weekDaysLeft}일 뒤(다음 주 첫날)에 새 목표가 열려요.`,
        ),
      );
    else r.append(note('모든 마을 의뢰를 끝냈어요. 모두 고마워요!'));
    // 이번 주 목표: 남은 날
    if (active && d.weekDaysLeft)
      r.append(
        note(
          `고정 의뢰를 모두 끝낸 마을에는 게임 7일마다 새 목표가 열려요. 이번 주는 ${d.weekDaysLeft}일 남았어요 (못 채우면 그냥 넘어가요).`,
        ),
      );

    const done = d.projects.filter((p) => p.completed);
    if (done.length > 0) {
      r.append(section('달성한 의뢰'));
      for (const p of done) {
        const el = document.createElement('div');
        el.className = 'board-done';
        el.textContent = `✔ ${p.name} — ${p.unlockText}`;
        r.append(el);
      }
    }
    const later = d.projects.filter((p) => !p.completed && p.id !== d.activeId);
    if (later.length > 0) {
      r.append(section('다음 의뢰'));
      for (const p of later) {
        const el = document.createElement('div');
        el.className = 'board-later';
        el.textContent = `${p.name}: ${p.goals.map((g) => `${g.label} ${g.amount}`).join(', ')}`;
        r.append(el);
      }
    }
  }

  /** 축제: 주제·남은 시간, 내 출품, 순위 10위, 가방에서 낼 수 있는 것 (점수 = 판매가) */
  /** 이번 주 예쁜 섬: 구경 온 사람이 많은 섬 순위, 지난주 1등, 내 여행 수첩 도장 */
  /** 시세 탭: 오늘의 귀한 것 셋 (보리·물결·솔잎이 까닭을 말해 줌) */
  private renderMarket() {
    const r = this.root;
    const m = this.market;
    if (!m) return r.append(note('불러오는 중…'));
    if (!m.picks.length)
      return r.append(note('오늘 시세를 아직 못 받았어요. 잠시 뒤 다시 열어 보세요.'));
    r.append(
      note(
        `오늘 아침 6시부터 내일 아침 6시까지 마을 상점·출하함에서 더 받아요. 하루에 귀한 값은 ${m.bonusCap.toLocaleString()}G까지 (남은 것 ${m.bonusLeft.toLocaleString()}G) — 넘는 것은 원래 값이에요.`,
      ),
    );
    for (const p of m.picks) {
      const def = itemById(p.itemId);
      const card = document.createElement('div');
      card.className = 'board-market';
      const top = document.createElement('div');
      top.className = 'board-market-top';
      const name = document.createElement('strong');
      name.textContent = def?.name ?? p.itemId;
      const pct = document.createElement('span');
      pct.className = 'trade-rare';
      pct.textContent = marketPctText(p.mult);
      const price = document.createElement('span');
      price.className = 'board-market-price';
      const base = def?.sellPrice ?? 0;
      price.textContent = `${base}G → ${marketUnit(base, p.mult)}G`;
      top.append(itemIcon(p.itemId), name, pct, price);
      const line = document.createElement('div');
      line.className = 'board-market-line';
      line.textContent = `${p.teller}: “${p.line}”`;
      card.append(top, line);
      r.append(card);
    }
    r.append(note('저녁 6시가 지나면 보리·물결·솔잎이 내일 귀해질 것을 살짝 알려 줘요.'));
  }

  private renderPretty() {
    const r = this.root;
    const p = this.pretty;
    if (!p) return r.append(note('불러오는 중…'));
    r.append(
      note(
        `이번 주(${p.week} 월요일부터) 구경 온 사람이 많은 섬이에요. 친구 창 "섬 구경"에서 내 섬을 공개하거나 초대장을 보내 보세요. 지난주 1등에게는 월요일에 ${PRETTY_PRIZE.toLocaleString()}G 편지가 가요.`,
      ),
    );
    r.append(section('이번 주 예쁜 섬'));
    if (!p.top.length) r.append(note('아직 이번 주에 구경 온 사람이 없어요.'));
    else {
      const ol = document.createElement('ol');
      ol.className = 'board-ranking';
      for (const e of p.top) {
        const li = document.createElement('li');
        li.textContent = `${e.name}의 섬 ${starText(Math.max(1, e.stars))} — 구경 온 사람 ${e.visitors}명`;
        ol.append(li);
      }
      r.append(ol);
    }
    if (p.last)
      r.append(note(`지난주 1등: ${p.last.name}의 섬 (구경 온 사람 ${p.last.visitors}명)`));
    // 이번 주 사랑받은 사진 (손님 ♥, 보상 없음)
    r.append(section('이번 주 사랑받은 사진'));
    const photos = (p.photos ?? []).flatMap((ph) => {
      const canvas = photoCanvas(ph.photo);
      return canvas ? [{ ...ph, canvas }] : [];
    });
    if (!photos.length) r.append(note('집 사진 액자에 놀러 온 손님이 ♥를 남기면 여기에 소개돼요.'));
    else {
      const grid = document.createElement('div');
      grid.className = 'guestbook-album-grid board-photos';
      photos.forEach((ph, i) => {
        const cell = document.createElement('figure');
        cell.className = i === 0 ? 'guestbook-photo best' : 'guestbook-photo';
        const cap = document.createElement('figcaption');
        cap.textContent = `${ph.name}네 집 · ♥ ${ph.hearts}`;
        cell.append(ph.canvas, cap);
        grid.append(cell);
      });
      r.append(grid);
      r.append(
        note(
          '이번 주에 손님 ♥를 많이 받은 사진 액자예요 (내가 놀러 갈 수 있는 집만). 월요일마다 새로 세요.',
        ),
      );
    }
    // 내 사진 공개: 끄면 내 집에 들어올 수 있는 사람(나를 친구로 둔 사람 등)의 게시판에만
    const pub = !!p.photoPublic;
    const row = document.createElement('div');
    row.className = 'board-photo-public';
    const label = document.createElement('span');
    label.textContent = pub
      ? '내 사진 액자: 모두에게 보여요'
      : '내 사진 액자: 내 집에 들어올 수 있는 사람에게만';
    row.append(
      label,
      button(pub ? '친구에게만' : '모두에게 보이기', () => this.setPhotoPublic(!pub)),
    );
    r.append(row);
    r.append(section('내 섬 여행 수첩'));
    const goals = Object.entries(STAMP_REWARDS)
      .map(([n, g]) => `${n}곳 ${g.toLocaleString()}G`)
      .join(' · ');
    r.append(
      note(`다른 섬에 처음 놀러 갈 때마다 도장 하나. 지금 ${p.stamps}곳 (모으면: ${goals})`),
    );
  }

  private renderFestival() {
    const r = this.root;
    const m = this.festival;
    const f = m?.festival;
    if (!m || !f) {
      r.append(note('지금은 축제가 없어요.'));
      return;
    }
    const now = Date.now();
    r.append(
      note(
        f.active
          ? `"${f.name}" · 주제: ${FESTIVAL_THEMES[f.theme]} · 남은 ${remainText(f.endsAt - now)}`
          : `"${f.name}" · 주제: ${FESTIVAL_THEMES[f.theme]} · 시작까지 ${remainText(f.startsAt - now)}`,
      ),
    );
    r.append(
      note(
        `가장 좋은 것 하나를 내요 (점수 = 판매가). 1·2·3등 ${FESTIVAL_PRIZES.map((g) => `${g.toLocaleString()}G`).join('·')}, 참가자 모두 ${FESTIVAL_PARTICIPATION}G (끝나면 편지로)`,
      ),
    );
    if (m.mine)
      r.append(
        note(
          `내 출품: ${itemById(m.mine.itemId)?.name ?? m.mine.itemId} ${m.mine.score}점 · 지금 ${m.mine.rank}등 / ${m.count}명`,
        ),
      );
    r.append(section(`순위 (참가 ${m.count}명)`));
    if (!m.top.length) r.append(note('아직 아무도 내지 않았어요. 첫 출품자가 되어 보세요!'));
    else {
      const ol = document.createElement('ol');
      ol.className = 'board-ranking';
      for (const e of m.top) {
        const li = document.createElement('li');
        li.textContent = `${e.name} — ${itemById(e.itemId)?.name ?? e.itemId} ${e.score}점`;
        ol.append(li);
      }
      r.append(ol);
    }
    if (!f.active) return;
    r.append(
      section(
        m.mine ? '더 좋은 것으로 바꾸기 (먼저 낸 것은 돌려받지 못해요)' : '출품하기 (가방에서)',
      ),
    );
    const best = m.mine?.score ?? 0;
    const choices = this.inv.slots
      .map((s, i) => ({ s, i, score: s ? festivalScore(s.itemId, f.theme) : 0 }))
      .filter((x) => x.s && x.score > best)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
    if (!choices.length)
      r.append(
        note(
          m.mine
            ? '지금 낸 것보다 좋은 물건이 가방에 없어요.'
            : '주제에 맞는 물건이 가방에 없어요.',
        ),
      );
    for (const { s, i, score } of choices) {
      const row = document.createElement('div');
      row.className = 'trade-row';
      const label = document.createElement('span');
      label.className = 'trade-name';
      label.textContent = itemById(s!.itemId)?.name ?? s!.itemId;
      const price = document.createElement('span');
      price.className = 'trade-price';
      price.textContent = `${score}점`;
      const acts = document.createElement('span');
      acts.className = 'trade-actions';
      acts.append(button('출품', () => this.enterFestival(i)));
      row.append(itemIcon(s!.itemId), label, price, acts);
      r.append(row);
    }
  }

  /** 오늘의 부탁: 주민마다 한 줄, 가방에 개수가 있으면 "건네기" */
  private renderRequests() {
    const r = this.root;
    const q = this.requests;
    if (!q) {
      r.append(note('부탁을 불러오는 중…'));
      return;
    }
    const done = q.list.filter((x) => x.done).length;
    r.append(
      note(
        done >= q.list.length
          ? `오늘의 부탁을 모두 들어줬어요! 현실 시간 매일 오전 6시에 새 부탁이 와요 (${remainText(q.resetsAt - Date.now())} 뒤).`
          : `주민들의 오늘 부탁 (${done}/${q.list.length}). 모두 들어주면 보너스 +${q.bonus}G`,
      ),
    );
    q.list.forEach((x, i) => {
      const def = itemById(x.itemId);
      const have = countAny(this.inv.slots, x.itemId);
      const row = document.createElement('div');
      row.className = 'trade-row request-row';
      if (x.done) row.classList.add('done');
      const label = document.createElement('span');
      label.className = 'trade-name';
      label.textContent = `${x.from}: ${def?.name ?? x.itemId} ×${x.quantity}`;
      const price = document.createElement('span');
      price.className = 'trade-price';
      price.textContent = `${x.reward}G · ${SKILL_NAMES[x.skill as Skill] ?? ''} XP`;
      const acts = document.createElement('span');
      acts.className = 'trade-actions';
      if (x.done) acts.append(note('✔ 들어줬어요'));
      else {
        const b = button(`건네기 (${Math.min(have, x.quantity)}/${x.quantity})`, () =>
          this.turnIn(i, q.day),
        );
        b.disabled = have < x.quantity;
        acts.append(b);
      }
      row.append(itemIcon(x.itemId), label, price, acts);
      r.append(row);
    });
    r.append(
      note(
        `새 부탁까지 ${remainText(q.resetsAt - Date.now())} (현실 시간 매일 오전 6시). 필요한 물건은 도감(${isTouchDevice() ? '⋯ → 도감' : 'B'})에서 어디서 얻는지 볼 수 있어요.`,
      ),
    );
  }

  private activeSection(p: ProjectView, d: ProjectsMessage) {
    const box = document.createElement('div');
    box.className = 'board-active';
    const name = document.createElement('div');
    name.className = 'board-name';
    name.textContent = p.name;
    const desc = document.createElement('div');
    desc.className = 'board-desc';
    desc.textContent = `${p.description} 달성하면: ${p.unlockText}`;
    box.append(name, desc);

    p.goals.forEach((g, i) => {
      const row = document.createElement('div');
      row.className = 'board-goal';
      const label = document.createElement('div');
      label.className = 'board-goal-label';
      label.textContent = `${g.label}  ${g.current.toLocaleString()} / ${g.amount.toLocaleString()}`;
      const bar = document.createElement('div');
      bar.className = 'board-bar';
      const fill = document.createElement('i');
      fill.style.width = `${Math.min(100, (g.current / g.amount) * 100)}%`;
      bar.append(fill);
      const mine = document.createElement('div');
      mine.className = 'board-mine';
      mine.textContent = g.available
        ? `내 기여 ${d.mine[i] ?? 0}`
        : '이 재료는 다음 업데이트(낚시)에서 모을 수 있어요.';
      row.append(label, bar, mine);
      box.append(row);
    });

    if (d.ranking.length > 0) {
      box.append(section('기여 순위'));
      const ol = document.createElement('ol');
      ol.className = 'board-ranking';
      for (const r of d.ranking) {
        const li = document.createElement('li');
        li.textContent = `${r.name} — ${r.amount}`;
        ol.append(li);
      }
      box.append(ol);
    }

    // 가방에서 이 의뢰에 맞는 물건
    box.append(section(`내기 (판매가의 ${Math.round(CONTRIBUTE_REWARD_RATE * 100)}%를 골드로)`));
    const open = p.goals.filter((g) => g.current < g.amount);
    const choices = this.inv.slots
      .map((s, i) => ({ s, i, def: itemById(s?.itemId) }))
      .filter((x) => x.s && open.some((g) => goalAccepts(g, x.def)));
    if (choices.length === 0) box.append(note('지금 낼 수 있는 물건이 가방에 없어요.'));
    for (const { s, i, def } of choices) {
      const unit = Math.floor(contributePrice(def!.id) * CONTRIBUTE_REWARD_RATE);
      const row = document.createElement('div');
      row.className = 'trade-row';
      const label = document.createElement('span');
      label.className = 'trade-name';
      label.textContent = `${def!.name} ×${s!.quantity}`;
      const price = document.createElement('span');
      price.className = 'trade-price';
      price.textContent = `개당 약 ${unit}G`;
      const acts = document.createElement('span');
      acts.className = 'trade-actions';
      acts.append(
        button('1개', () => this.contribute(i, 1)),
        button('전부', () => this.contribute(i, s!.quantity)),
      );
      row.append(itemIcon(s!.itemId), label, price, acts);
      box.append(row);
    }
    return box;
  }
}

function button(text: string, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

function section(text: string) {
  const h = document.createElement('div');
  h.className = 'trade-section';
  h.textContent = text;
  return h;
}

function note(text: string) {
  const p = document.createElement('div');
  p.className = 'trade-empty';
  p.textContent = text;
  return p;
}
