// 소셜 화면 묶음: 채팅·친구·거래 창 + 다른 플레이어를 눌렀을 때 메뉴.
// 맵을 옮겨도 채팅 기록이 남도록 페이지에 한 번만 만들고, 맵(룸)에 들어갈 때마다 attach
import type { Room } from '@colyseus/sdk';
import {
  MESSAGE,
  itemById,
  type ChatMessage,
  type ChatSendMessage,
  type EmoteId,
  type EmoteMessage,
  type FriendInfo,
  type FriendsMessage,
  type GuestVisitsMessage,
  type BlockMessage,
  type BlocksMessage,
  type ReportMessage,
  REPORT_REASON_MAX,
  type GiftMessage,
  type Slot,
  type TradeClosedMessage,
  type TradeInviteMessage,
  type TradeOffer,
  type TradeStateMessage,
  type InviteGoMessage,
  type InvitesMessage,
  type OpenIslandsMessage,
} from '@mmo/shared';
import { ChatUI } from './chat.ts';
import { ExchangeUI } from './exchange.ts';
import { FriendsUI } from './friends.ts';
import { newReqId } from '../reqId.ts';
import { registerPanel } from './panelStack.ts';
import { fitInSafeArea } from './safeArea.ts';
import './social.css';

/** 지금 맵 화면(WorldScene)이 소셜 화면에 빌려 주는 것 */
export interface SocialHost {
  room: Room;
  /** 머리 위 말풍선 */
  bubble(session: string, text: string): void;
  /** 머리 위 이모트 */
  emote(session: string, id: EmoteId): void;
  /** 친구 농장·집으로 이동 */
  visitFarm(friend: FriendInfo, map: 'farm' | 'house'): void;
  /** 내 가방·골드·고른 툴바 칸 */
  mine(): { slots: (Slot | null)[]; gold: number; selected: number };
  /** /time 같은 개발 명령 */
  dev(command: string): void;
  /** 초대장으로 갈 수 있음 → 비행기 연출 뒤 그 섬으로 */
  flyTo(go: InviteGoMessage): void;
  /** 내 섬(농장·집)에 있어서 방문객을 내보낼 수 있음 */
  canKick(): boolean;
}

export class SocialUI {
  readonly chat: ChatUI;
  private friends: FriendsUI;
  private exchange: ExchangeUI;
  private host: SocialHost | null = null;
  private menu: HTMLElement | null = null;
  /** 플레이어 메뉴의 창 목록 등록 풀기 */
  private offMenu: () => void = () => {};

  /** 친구 창 열기/닫기 (F키, 터치 버튼) */
  toggleFriends() {
    this.friends.toggle();
  }

  constructor() {
    this.chat = new ChatUI({
      send: (m) => this.send(MESSAGE.chat, m satisfies ChatSendMessage),
      emote: (id) => this.send(MESSAGE.emote, { id }),
      dev: (command) => this.host?.dev(command),
      toggleFriends: () => this.friends.toggle(),
    });
    this.friends = new FriendsUI({
      refresh: () => this.send(MESSAGE.friends),
      add: (name) => this.send(MESSAGE.friendAdd, { name }),
      remove: (characterId) => this.send(MESSAGE.friendRemove, { characterId }),
      whisper: (name) => this.chat.startWhisper(name),
      visit: (f, map) => {
        this.friends.close();
        this.host?.visitFarm(f, map);
      },
      visits: () => this.send(MESSAGE.guestVisits),
      blocks: () => this.send(MESSAGE.blocks),
      unblock: (name) => this.send(MESSAGE.unblock, { name } satisfies BlockMessage),
      invites: () => this.send(MESSAGE.invites),
      invite: (name) => this.send(MESSAGE.inviteSend, { name }),
      cancelInvite: (characterId) => this.send(MESSAGE.inviteCancel, { characterId }),
      useInvite: (inv) => this.send(MESSAGE.inviteUse, { characterId: inv.characterId }),
      openIslands: () => this.send(MESSAGE.openIslands),
      setOpen: (open) => this.send(MESSAGE.islandOpen, { open }),
      visitOpen: (characterId) => this.send(MESSAGE.islandVisit, { characterId }),
    });
    this.exchange = new ExchangeUI({
      offer: (o: TradeOffer) => this.send(MESSAGE.tradeOffer, o),
      confirm: () => this.send(MESSAGE.tradeConfirm),
      cancel: () => this.send(MESSAGE.tradeCancel),
      answer: (from, accept) => this.send(MESSAGE.tradeAnswer, { from, accept }),
      mine: () => this.host?.mine() ?? { slots: [], gold: 0 },
    });
    window.addEventListener('pointerdown', this.onOutside, true);
  }

  /** 맵에 들어감: 이 룸의 소셜 메시지를 받기 시작 */
  attach(host: SocialHost) {
    this.host = host;
    const room = host.room;
    room.onMessage(MESSAGE.chat, (m: ChatMessage) => {
      this.chat.add(m);
      if (m.channel === 'near' && m.session) host.bubble(m.session, m.text);
    });
    room.onMessage(MESSAGE.emote, (m: EmoteMessage) => host.emote(m.session, m.id));
    room.onMessage(MESSAGE.friends, (m: FriendsMessage) => this.friends.set(m.friends));
    room.onMessage(MESSAGE.guestVisits, (m: GuestVisitsMessage) =>
      this.friends.setVisits(m.visits),
    );
    room.onMessage(MESSAGE.blocks, (m: BlocksMessage) => this.friends.setBlocks(m.blocked));
    room.onMessage(MESSAGE.invites, (m: InvitesMessage) => this.friends.setInvites(m));
    room.onMessage(MESSAGE.openIslands, (m: OpenIslandsMessage) => this.friends.setOpenIslands(m));
    room.onMessage(MESSAGE.inviteGo, (m: InviteGoMessage) => {
      this.friends.close();
      host.flyTo(m);
    });
    room.onMessage(MESSAGE.tradeInvite, (m: TradeInviteMessage) =>
      this.exchange.showInvite(m.from, m.name),
    );
    room.onMessage(MESSAGE.tradeState, (m: TradeStateMessage) => this.exchange.set(m));
    room.onMessage(MESSAGE.tradeClosed, (m: TradeClosedMessage) => {
      this.exchange.close();
      this.chat.system(m.reason);
    });
    // 지도 친구 표시·차단한 사람 흐리게 (ui/people.ts): 친구 창을 열지 않아도 목록을 받아 둠
    room.send(MESSAGE.friends);
    room.send(MESSAGE.blocks);
    // 받은 초대장 수 (친구 창 "초대장 (n)")
    room.send(MESSAGE.invites);
  }

  /** 맵을 떠남 (거래는 서버가 취소함) */
  detach(room: Room) {
    if (this.host?.room !== room) return;
    this.host = null;
    this.exchange.close();
    this.closeMenu();
  }

  /** 가방이 바뀜 → 거래 창의 고를 수 있는 목록 갱신 */
  inventoryChanged() {
    this.exchange.refresh();
  }

  /** 다른 플레이어를 누름 → 화면 좌표 (x, y)에 메뉴 */
  openPlayerMenu(session: string, name: string, x: number, y: number) {
    this.closeMenu();
    const host = this.host;
    if (!host) return;
    const menu = document.createElement('div');
    menu.className = 'player-menu';
    const title = document.createElement('strong');
    title.textContent = name;
    menu.append(title);
    const item = (text: string, action: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'social-btn';
      b.textContent = text;
      b.addEventListener('click', () => {
        this.closeMenu();
        action();
      });
      menu.append(b);
    };
    item('귓속말', () => this.chat.startWhisper(name));
    if (host.canKick())
      item('내 섬에서 내보내기', () => {
        if (
          window.confirm(
            `${name}님을 내 섬에서 내보낼까요? 마을로 돌아가고, 오늘은 다시 올 수 없어요. 보낸 초대장도 사라져요.`,
          )
        )
          this.send(MESSAGE.visitorKick, { sessionId: session });
      });
    item('친구 추가', () => this.send(MESSAGE.friendAdd, { name }));
    item('거래 신청', () => this.send(MESSAGE.tradeRequest, { target: session }));
    item('차단', () => {
      if (
        window.confirm(
          `${name}님을 차단할까요? 귓속말·채팅·이모트·편지·방명록·거래·선물을 받지 않고, 화면에서도 흐리게 보여요. (친구 창에서 풀 수 있어요)`,
        )
      )
        this.send(MESSAGE.block, { name } satisfies BlockMessage);
    });
    item('신고', () => {
      const reason = window.prompt(
        `${name}님을 운영자에게 신고해요. 무슨 일이 있었나요? (${REPORT_REASON_MAX}자까지)`,
      );
      if (reason && reason.trim())
        this.send(MESSAGE.report, { name, reason: reason.trim() } satisfies ReportMessage);
    });
    const { slots, selected } = host.mine();
    const slot = slots[selected];
    const def = itemById(slot?.itemId);
    if (slot && def && def.kind !== 'tool') {
      const gift = (quantity: number) =>
        this.send(MESSAGE.gift, {
          req: newReqId(),
          target: session,
          slot: selected,
          quantity,
        } satisfies GiftMessage);
      item(`선물: ${def.name} 1개`, () => gift(1));
      if (slot.quantity > 1)
        item(`선물: ${def.name} 전부 (${slot.quantity}개)`, () => gift(slot.quantity));
    } else {
      const hint = document.createElement('div');
      hint.className = 'friends-help';
      hint.textContent = '선물하려면 툴바에서 줄 물건을 고르세요.';
      menu.append(hint);
    }
    document.body.append(menu);
    // 화면 밖·노치(안전 영역)로 나가지 않게
    // 글자 크게(CSS zoom 1.15)면 보이는 크기와 left·top이 함께 커짐 → 보이는 크기로 자리를 잡고 배율로 나눔
    const z = Number(getComputedStyle(menu).zoom) || 1;
    const box = menu.getBoundingClientRect();
    const pos = fitInSafeArea(x, y, box.width, box.height);
    menu.style.left = `${pos.left / z}px`;
    menu.style.top = `${pos.top / z}px`;
    this.menu = menu;
    // 다른 창과 같은 순서로 Esc·패드 B (Esc 한 번에 메뉴와 아래 창이 함께 닫히던 것)
    this.offMenu = registerPanel(menu, () => this.closeMenu());
  }

  private closeMenu() {
    this.offMenu();
    this.offMenu = () => {};
    this.menu?.remove();
    this.menu = null;
  }

  private onOutside = (e: PointerEvent) => {
    if (this.menu && !this.menu.contains(e.target as Node)) this.closeMenu();
  };

  private send(type: string, message?: unknown) {
    this.host?.room.send(type, message);
  }
}
