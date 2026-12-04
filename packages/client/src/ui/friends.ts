// 친구 창 (HTML, F키): 이름으로 추가, 목록(접속 여부·있는 곳), 귓속말·농장 방문·집 구경·삭제.
// "내 방명록 글": 친구 집 방명록에 남긴 ♥·한마디와 받은 답글
// "초대장": 이름으로 섬 초대장 보내기, 받은 초대장(두 번 누르면 비행기), 보낸 초대장(취소)
import {
  NAME_MAX_LENGTH,
  inviteLeft,
  type FriendInfo,
  type GuestVisit,
  type InviteInfo,
  type InvitesMessage,
  type OpenIslandsMessage,
  islandLayout,
  starText,
} from '@mmo/shared';
import { registerPanel } from './panelStack.ts';
import { keyHint } from './touch.ts';
import { people } from './people.ts';

export interface FriendActions {
  refresh(): void;
  add(name: string): void;
  remove(characterId: string): void;
  whisper(name: string): void;
  visit(friend: FriendInfo, map: 'farm' | 'house'): void;
  /** 내 방명록 글 요청 */
  visits(): void;
  /** 차단 목록 요청 */
  blocks(): void;
  /** 차단 풀기 */
  unblock(name: string): void;
  /** 초대장 목록 요청 */
  invites(): void;
  /** 이름으로 섬 초대장 보내기 */
  invite(name: string): void;
  /** 보낸 초대장 취소 (받은 사람) */
  cancelInvite(characterId: string): void;
  /** 받은 초대장 쓰기 (섬 주인) */
  useInvite(invite: InviteInfo): void;
  /** 섬 구경 목록 요청 */
  openIslands(): void;
  /** 오늘 내 섬 공개 켜기·끄기 */
  setOpen(open: boolean): void;
  /** 공개한 섬으로 놀러 가기 (섬 주인 캐릭터) */
  visitOpen(characterId: string): void;
}

export class FriendsUI {
  private root: HTMLElement;
  private list: FriendInfo[] = [];
  /** 친구 목록 / 내 방명록 글 / 초대장 */
  private view: 'friends' | 'visits' | 'invites' | 'open' = 'friends';
  private inviteList: InvitesMessage | null = null;
  private openList: OpenIslandsMessage | null = null;
  private visitList: GuestVisit[] | null = null;
  /** 내가 차단한 사람 */
  private blocked: { characterId: string; name: string }[] = [];

  constructor(private actions: FriendActions) {
    this.root = document.createElement('div');
    this.root.className = 'friends-panel';
    registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    document.body.append(this.root);
  }

  get open() {
    return !this.root.hidden;
  }

  toggle() {
    this.root.hidden = !this.root.hidden;
    if (this.open) {
      this.render();
      this.actions.refresh();
      this.actions.blocks();
    }
  }

  setBlocks(list: { characterId: string; name: string }[]) {
    this.blocked = list;
    people.setBlocked(list.map((b) => b.name));
    if (this.open) this.render();
  }

  close() {
    this.root.hidden = true;
  }

  destroy() {
    this.root.remove();
  }

  set(list: FriendInfo[]) {
    this.list = list;
    people.setFriends(list.filter((f) => f.added).map((f) => f.name));
    if (this.open) this.render();
  }

  setOpenIslands(m: OpenIslandsMessage) {
    this.openList = m;
    if (this.open) this.render();
  }

  setInvites(m: InvitesMessage) {
    this.inviteList = m;
    if (this.open) this.render();
  }

  /** 초대장 창으로 열기 (초대장 알림에서) */
  showInvites() {
    this.view = 'invites';
    if (!this.open) this.toggle();
    else this.render();
    this.actions.invites();
  }

  setVisits(visits: GuestVisit[]) {
    this.visitList = visits;
    if (this.open) this.render();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'friends-head';
    const title = document.createElement('strong');
    title.textContent = {
      friends: '친구',
      visits: '내 방명록 글',
      invites: '섬 초대장',
      open: '섬 구경',
    }[this.view];
    const go = (view: 'friends' | 'visits' | 'invites' | 'open') => {
      this.view = view;
      this.render();
      if (view === 'visits') this.actions.visits();
      if (view === 'invites') this.actions.invites();
      if (view === 'open') this.actions.openIslands();
    };
    const tools = document.createElement('div');
    tools.className = 'friends-tools';
    const got = this.inviteList?.received.length ?? 0;
    if (this.view !== 'friends') tools.append(btn('친구 목록', () => go('friends')));
    if (this.view !== 'invites')
      tools.append(btn(got ? `초대장 (${got})` : '초대장', () => go('invites')));
    if (this.view !== 'open') tools.append(btn('섬 구경', () => go('open')));
    if (this.view !== 'visits') tools.append(btn('내 방명록 글', () => go('visits')));
    tools.append(btn(keyHint('닫기', 'F'), () => this.close()));
    head.append(title, tools);
    if (this.view === 'visits') return r.append(head, ...this.visitRows());
    if (this.view === 'invites') return r.append(head, ...this.inviteRows());
    if (this.view === 'open') return r.append(head, ...this.openRows());

    const form = document.createElement('form');
    form.className = 'friends-add';
    const input = Object.assign(document.createElement('input'), {
      placeholder: '캐릭터 이름',
      maxLength: NAME_MAX_LENGTH,
    });
    input.addEventListener('keydown', (e) => e.stopPropagation());
    form.append(
      input,
      btn('추가', () => {}, 'submit'),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (name) this.actions.add(name);
      input.value = '';
    });

    const help = document.createElement('div');
    help.className = 'friends-help';
    help.textContent =
      '내가 친구로 추가한 사람은 내 농장에 놀러 와 물을 주고, 내 집을 구경하며 방명록에 ♥와 한마디를 남길 수 있어요.';
    r.append(head, form, help);

    if (this.list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'friends-empty';
      empty.textContent = '아직 친구가 없어요.';
      r.append(empty);
    }
    // 접속한 사람 먼저
    const sorted = [...this.list].sort((a, b) => Number(b.online) - Number(a.online));
    for (const f of sorted) {
      const row = document.createElement('div');
      row.className = 'friend-row';
      row.dataset.online = String(f.online);
      const name = document.createElement('div');
      name.className = 'friend-name';
      name.textContent = f.name;
      const sub = document.createElement('div');
      sub.className = 'friend-sub';
      const rel = f.added && f.addedMe ? '서로 친구' : f.added ? '내가 추가함' : '나를 추가함';
      sub.textContent = `${f.online ? (f.where ?? '접속 중') : '접속 안 함'} · ${rel}`;
      const acts = document.createElement('div');
      acts.className = 'friend-actions';
      if (f.online) acts.append(btn('귓속말', () => this.actions.whisper(f.name)));
      if (f.addedMe)
        acts.append(
          btn('농장 방문', () => this.actions.visit(f, 'farm')),
          btn('집 구경', () => this.actions.visit(f, 'house')),
        );
      acts.append(btn('초대장', () => this.actions.invite(f.name)));
      if (!f.added) acts.append(btn('친구 추가', () => this.actions.add(f.name)));
      else acts.append(btn('삭제', () => this.actions.remove(f.characterId)));
      row.append(name, sub, acts);
      r.append(row);
    }
    // 차단한 사람 (풀기)
    if (this.blocked.length > 0) {
      const head2 = document.createElement('div');
      head2.className = 'friends-help';
      head2.textContent = `차단한 사람 (${this.blocked.length}) — 귓속말·채팅·편지·거래 등을 받지 않고 화면에서 흐리게 보여요`;
      r.append(head2);
      for (const b of this.blocked) {
        const row = document.createElement('div');
        row.className = 'friend-row visit-row';
        const name = document.createElement('div');
        name.className = 'friend-name';
        name.textContent = b.name;
        const acts = document.createElement('div');
        acts.className = 'friend-actions';
        acts.append(btn('풀기', () => this.actions.unblock(b.name)));
        row.append(name, acts);
        r.append(row);
      }
    }
  }

  /** 섬 구경: 오늘 내 섬 공개 켜기·끄기, 공개한 섬 목록 (구경 가기) */
  private openRows(): HTMLElement[] {
    const help = document.createElement('div');
    help.className = 'friends-help';
    help.textContent =
      '오늘 섬을 공개한 사람들이에요. 초대장 없이 비행기를 타고 구경 갈 수 있어요. 섬 주인이 접속하지 않았으면 구경만 해요. 공개는 오늘 밤 12시에 저절로 꺼져요.';
    if (!this.openList) return [help, empty('불러오는 중…')];
    const mine = this.openList.mine;
    const toggle = btn(mine ? '내 섬 공개 그만하기' : '오늘 내 섬 공개하기', () =>
      this.actions.setOpen(!mine),
    );
    toggle.classList.add('open-toggle');
    const out: HTMLElement[] = [toggle, help];
    const others = this.openList.islands;
    if (others.length === 0)
      out.push(empty('지금 공개한 섬이 없어요. 내 섬을 먼저 공개해 보세요!'));
    for (const o of others) {
      const row = document.createElement('div');
      row.className = 'friend-row';
      row.dataset.online = String(o.online);
      const name = document.createElement('div');
      name.className = 'friend-name';
      name.textContent = `${o.name}님의 ${islandLayout(o.island).name} ${starText(o.stars)}`;
      const sub = document.createElement('div');
      sub.className = 'friend-sub';
      sub.textContent = `${o.online ? '주인 접속 중' : '주인 없음 · 구경만'} · ${ago(o.openedAt)} 공개`;
      const acts = document.createElement('div');
      acts.className = 'friend-actions';
      acts.append(btn('✈ 구경 가기', () => this.actions.visitOpen(o.characterId)));
      row.append(name, sub, acts);
      out.push(row);
    }
    return out;
  }

  /** 초대장: 보내기 칸, 받은 초대장(두 번 누르면 출발), 보낸 초대장(취소) */
  private inviteRows(): HTMLElement[] {
    const form = document.createElement('form');
    form.className = 'friends-add';
    const input = Object.assign(document.createElement('input'), {
      placeholder: '초대할 캐릭터 이름',
      maxLength: NAME_MAX_LENGTH,
    });
    input.addEventListener('keydown', (e) => e.stopPropagation());
    form.append(
      input,
      btn('보내기', () => {}, 'submit'),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (name) this.actions.invite(name);
      input.value = '';
    });
    const help = document.createElement('div');
    help.className = 'friends-help';
    help.textContent =
      '초대장을 받은 사람은 친구가 아니어도 내 섬에 비행기를 타고 놀러 올 수 있어요. 24시간 동안 한 번 쓸 수 있어요. 내가 접속하지 않았으면 손님은 구경만 해요.';
    const out: HTMLElement[] = [form, help];
    if (!this.inviteList) return [...out, empty('불러오는 중…')];
    const { received, sent } = this.inviteList;

    out.push(section(`받은 초대장 (${received.length})`));
    if (received.length === 0) out.push(empty('받은 초대장이 없어요.'));
    for (const inv of received) {
      const card = document.createElement('div');
      card.className = 'friend-row invite-card';
      card.tabIndex = 0;
      card.title = '두 번 누르면 비행기를 타고 출발해요';
      const name = document.createElement('div');
      name.className = 'friend-name';
      name.textContent = `✈ ${inv.name}님의 섬`;
      const sub = document.createElement('div');
      sub.className = 'friend-sub';
      sub.textContent = `${inviteLeft(inv.expiresAt)} · 두 번 누르면 출발`;
      const acts = document.createElement('div');
      acts.className = 'friend-actions';
      acts.append(btn('타고 가기', () => this.actions.useInvite(inv)));
      card.append(name, sub, acts);
      card.addEventListener('dblclick', () => this.actions.useInvite(inv));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target === card) this.actions.useInvite(inv);
      });
      out.push(card);
    }

    out.push(section(`보낸 초대장 (${sent.length})`));
    if (sent.length === 0) out.push(empty('보낸 초대장이 없어요.'));
    for (const inv of sent) {
      const row = document.createElement('div');
      row.className = 'friend-row visit-row';
      const name = document.createElement('div');
      name.className = 'friend-name';
      name.textContent = inv.name;
      const sub = document.createElement('div');
      sub.className = 'friend-sub';
      sub.textContent = inviteLeft(inv.expiresAt);
      const acts = document.createElement('div');
      acts.className = 'friend-actions';
      acts.append(btn('취소', () => this.actions.cancelInvite(inv.characterId)));
      row.append(name, sub, acts);
      out.push(row);
    }
    return out;
  }

  /** 내 방명록 글 목록 (답글 달린 것 먼저) */
  private visitRows(): HTMLElement[] {
    const help = document.createElement('div');
    help.className = 'friends-help';
    help.textContent = '친구 집 방명록에 남긴 ♥와 한마디, 집 주인이 단 답글이에요.';
    if (!this.visitList) return [help, empty('불러오는 중…')];
    if (this.visitList.length === 0)
      return [help, empty('아직 남긴 글이 없어요. 친구 집을 구경해 보세요!')];
    return [
      help,
      ...this.visitList.map((v) => {
        const row = document.createElement('div');
        row.className = 'friend-row visit-row';
        const name = document.createElement('div');
        name.className = 'friend-name';
        name.textContent = `${v.liked ? '♥ ' : ''}${v.ownerName}의 집`;
        const sub = document.createElement('div');
        sub.className = 'friend-sub';
        sub.textContent = ago(v.at);
        row.append(name, sub);
        if (v.note) {
          const t = document.createElement('div');
          t.className = 'visit-note';
          t.textContent = v.note;
          row.append(t);
        }
        if (v.reply) {
          const t = document.createElement('div');
          t.className = 'visit-reply';
          t.textContent = `↳ ${v.ownerName}: ${v.reply}`;
          row.append(t);
        }
        return row;
      }),
    ];
  }
}

function section(text: string) {
  const el = document.createElement('div');
  el.className = 'friends-section';
  el.textContent = text;
  return el;
}

function empty(text: string) {
  const el = document.createElement('div');
  el.className = 'friends-empty';
  el.textContent = text;
  return el;
}

/** 시간이 지난 정도 ("3일 전") */
function ago(at: number) {
  const min = Math.floor((Date.now() - at) / 60_000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  if (min < 60 * 24) return `${Math.floor(min / 60)}시간 전`;
  return `${Math.floor(min / (60 * 24))}일 전`;
}

function btn(text: string, onClick: () => void, type: 'button' | 'submit' = 'button') {
  const b = document.createElement('button');
  b.type = type;
  b.className = 'social-btn';
  b.textContent = text;
  if (type === 'button') b.addEventListener('click', onClick);
  return b;
}
