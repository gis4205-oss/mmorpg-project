// 친구 창 (HTML, F키): 이름으로 추가, 목록(접속 여부·있는 곳), 귓속말·농장 방문·집 구경·삭제.
// "내 방명록 글": 친구 집 방명록에 남긴 ♥·한마디와 받은 답글
import { NAME_MAX_LENGTH, type FriendInfo, type GuestVisit } from '@mmo/shared';
import { registerPanel } from './panelStack.ts';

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
}

export class FriendsUI {
  private root: HTMLElement;
  private list: FriendInfo[] = [];
  /** 친구 목록 / 내 방명록 글 */
  private view: 'friends' | 'visits' = 'friends';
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
    if (this.open) this.render();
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
    title.textContent = this.view === 'friends' ? '친구' : '내 방명록 글';
    const swap =
      this.view === 'friends'
        ? btn('내 방명록 글', () => {
            this.view = 'visits';
            this.render();
            this.actions.visits();
          })
        : btn('친구 목록', () => {
            this.view = 'friends';
            this.render();
          });
    const tools = document.createElement('div');
    tools.className = 'friends-tools';
    tools.append(
      swap,
      btn('닫기 (F)', () => this.close()),
    );
    head.append(title, tools);
    if (this.view === 'visits') return r.append(head, ...this.visitRows());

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
      if (!f.added) acts.append(btn('친구 추가', () => this.actions.add(f.name)));
      else acts.append(btn('삭제', () => this.actions.remove(f.characterId)));
      row.append(name, sub, acts);
      r.append(row);
    }
    // 차단한 사람 (풀기)
    if (this.blocked.length > 0) {
      const head2 = document.createElement('div');
      head2.className = 'friends-help';
      head2.textContent = `차단한 사람 (${this.blocked.length}) — 귓속말·채팅·편지·방명록·거래·선물을 받지 않아요`;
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
