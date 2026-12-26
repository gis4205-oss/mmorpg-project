// MapRoom 기능: 숨바꼭질 (shared hideSeek.ts) — 마을 룸에 한 판씩.
// 팻말에서 모이기 → 숨기 → 찾기. 숨은 사람은 Player.act('hide:화분')로 물건처럼 보이고, 고양이가 든 물건과 빈 물건은 목록(HideMessage.props)으로 감.
// 어느 물건에 고양이가 들었는지는 보내지 않음 (들춰 봐야 앎)
import { type Client } from 'colyseus';
import {
  HIDE_CALL_MS,
  HIDE_CATS,
  HIDE_CAT_LINES,
  HIDE_DECOYS,
  HIDE_EMPTY_LINES,
  HIDE_GATHER_MS,
  HIDE_HIDE_MS,
  HIDE_KINDS,
  HIDE_MAX,
  HIDE_MISS_MS,
  HIDE_OUT_MS,
  HIDE_SEEK_MS,
  HIDE_SIGN,
  MESSAGE,
  TILE_SIZE,
  addHide,
  canPeek,
  emptyCollection,
  hideAct,
  hideEndText,
  hideSeekers,
  inHideZone,
  nearHideSign,
  spawnSpots,
  type HideFindMessage,
  type HideKind,
  type HideMessage,
  type HidePhase,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import type { Sim } from '../roomTypes.ts';
import { refreshTitle, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';

interface Prop {
  i: number;
  x: number;
  y: number;
  kind: HideKind;
  cat: boolean;
}
interface Seeker {
  sim: Sim;
  found: number;
  /** 빈 물건을 들춰서 쉬는 때까지 */
  restUntil: number;
}
interface Hider {
  sim: Sim;
  kind: HideKind;
  found: boolean;
  /** 놀이터를 벗어난 때 (0 = 안에 있음) */
  outAt: number;
}
export interface HideGame {
  phase: HidePhase;
  /** 이 단계가 끝나는 때 */
  until: number;
  /** 모이는 중인 사람 */
  joined: Map<string, Sim>;
  seekers: Map<string, Seeker>;
  hiders: Map<string, Hider>;
  props: Prop[];
  /** 찾을 곳 수와 찾은 수 */
  total: number;
  found: number;
}

/** 룸마다 마지막으로 사람을 모은다고 알린 때 (열고 닫기를 되풀이해도 마을에 알림이 쌓이지 않게) */
const calledAt = new WeakMap<RoomCore, number>();
/** 사람마다 팻말에서 마지막으로 끼거나 빠진 때 */
const pressedAt = new WeakMap<Sim, number>();
/** 이만큼 안에 또 누른 것은 버림 (두 번 눌려 끼자마자 빠지지 않게) */
export const HIDE_PRESS_MS = 800;

const pick = <T>(room: RoomCore, list: readonly T[]): T =>
  list[Math.min(list.length - 1, Math.floor(room.ctx.rand() * list.length))]!;

/** 섞기 */
function shuffled<T>(room: RoomCore, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(room.ctx.rand() * (i + 1)));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function message(g: HideGame, now: number): HideMessage {
  return {
    phase: g.phase,
    ms: Math.max(0, g.until - now),
    joined: [...g.joined.keys()],
    seekers: [...g.seekers.keys()],
    hiders: [...g.hiders].filter(([, h]) => !h.found).map(([id]) => id),
    total: g.total,
    found: g.found,
    props: g.props.map(({ i, x, y, kind }) => ({ i, x, y, kind })),
  };
}

const tell = (room: RoomCore, g: HideGame, now = Date.now()) =>
  room.broadcast(MESSAGE.hide, message(g, now));

/** 들어온 사람에게 지금 판 (없으면 안 보냄) */
export function sendHide(room: RoomCore, client: Client) {
  if (room.hide) client.send(MESSAGE.hide, message(room.hide, Date.now()));
}

/** C→S 팻말에서: 판을 열거나 끼기, 모이는 중이면 빠지기 */
export function handleHide(room: RoomCore, client: Client) {
  const sid = client.sessionId;
  const sim = room.sims.get(sid);
  const p = room.state.players.get(sid);
  if (!sim || !p || room.mapId !== 'town') return;
  const now = Date.now();
  if (now - (pressedAt.get(sim) ?? 0) < HIDE_PRESS_MS) return;
  let g = room.hide;
  if (g?.joined.has(sid)) {
    pressedAt.set(sim, now);
    g.joined.delete(sid);
    notice(room, client, '숨바꼭질에서 빠졌어요.', 'info');
    if (g.joined.size) return tell(room, g, now);
    return close(room, g);
  }
  if (!nearHideSign({ x: Math.floor(p.x / TILE_SIZE), y: Math.floor(p.y / TILE_SIZE) }))
    return notice(room, client, '숨바꼭질은 광장 팻말 앞에서 시작해요.', 'error');
  if (g && g.phase !== 'gather')
    return notice(room, client, '지금 한 판이 벌어지고 있어요. 끝나면 끼워 줄게요!', 'error');
  if (g && g.joined.size >= HIDE_MAX)
    return notice(room, client, '이번 판은 자리가 다 찼어요.', 'error');
  if (!g) {
    g = room.hide = {
      phase: 'gather',
      until: now + HIDE_GATHER_MS,
      joined: new Map(),
      seekers: new Map(),
      hiders: new Map(),
      props: [],
      total: 0,
      found: 0,
    };
    if (now - (calledAt.get(room) ?? 0) >= HIDE_CALL_MS) {
      calledAt.set(room, now);
      for (const [other, s] of room.sims)
        if (other !== sid)
          notice(
            room,
            s.client,
            `${sim.name}님이 광장 팻말에서 숨바꼭질 할 사람을 모아요!`,
            'town',
          );
    }
  }
  pressedAt.set(sim, now);
  g.joined.set(sid, sim);
  notice(
    room,
    client,
    '숨바꼭질에 꼈어요! 잠시 뒤에 시작해요. (팻말에서 한 번 더 누르면 빠져요)',
    'info',
  );
  tell(room, g, now);
}

/** 놀이터 안의 물건 자리 — 서로 두 칸 넘게, 팻말에서 세 칸 넘게 */
function propSpots(room: RoomCore, n: number): { x: number; y: number }[] {
  const near = spawnSpots('town').filter(
    (s) =>
      inHideZone({ x: s.x * TILE_SIZE, y: s.y * TILE_SIZE }) &&
      Math.max(Math.abs(s.x - HIDE_SIGN.x), Math.abs(s.y - HIDE_SIGN.y)) > 3,
  );
  const out: { x: number; y: number }[] = [];
  for (const s of shuffled(room, near)) {
    if (out.length >= n) break;
    if (out.every((o) => Math.max(Math.abs(o.x - s.x), Math.abs(o.y - s.y)) > 2)) out.push(s);
  }
  return out;
}

function begin(room: RoomCore, g: HideGame, now: number) {
  const all = shuffled(room, [...g.joined]);
  g.joined.clear();
  const k = hideSeekers(all.length);
  for (const [i, [sid, sim]] of all.entries())
    if (i < k) g.seekers.set(sid, { sim, found: 0, restUntil: 0 });
    else {
      const kind = pick(room, HIDE_KINDS);
      g.hiders.set(sid, { sim, kind, found: false, outAt: 0 });
      const p = room.state.players.get(sid);
      if (p) p.act = hideAct(kind);
    }
  const cats = Math.max(0, HIDE_CATS - g.hiders.size);
  g.props = propSpots(room, cats + HIDE_DECOYS).map((s, i) => ({
    i,
    ...s,
    kind: pick(room, HIDE_KINDS),
    cat: i < cats,
  }));
  // 앞의 것이 늘 고양이면 번호로 알 수 있으므로 섞어서 번호를 다시 붙임
  g.props = shuffled(room, g.props).map((s, i) => ({ ...s, i }));
  g.total = g.hiders.size + g.props.filter((s) => s.cat).length;
  g.phase = 'hide';
  g.until = now + HIDE_HIDE_MS;
  for (const s of g.seekers.values())
    notice(room, s.sim.client, '술래예요! 다들 숨을 때까지 눈을 감고 기다려요.', 'town');
  for (const h of g.hiders.values())
    notice(room, h.sim.client, '숨을 자리를 찾아 가만히 서 있어요. 움직이면 티가 나요!', 'town');
  tell(room, g, now);
}

const gone = (room: RoomCore, sid: string) => {
  const s = room.sims.get(sid);
  return !s || s.dead || !s.helloed;
};

/** 0.5초마다 (마을) */
export function tickHide(room: RoomCore, now = Date.now()) {
  const g = room.hide;
  if (!g) return;
  // 나간 사람 빼기. 떠나며 마지막 저장을 기다리는 사람(helloed가 꺼짐 — MapRoom.onLeave)도 이미 나간 것
  let changed = false;
  for (const m of [g.joined, g.seekers, g.hiders])
    for (const sid of [...m.keys()])
      if (gone(room, sid)) {
        if (m === g.hiders && !g.hiders.get(sid)!.found) g.total--;
        m.delete(sid);
        changed = true;
      }
  if (g.phase === 'gather') {
    if (!g.joined.size) return close(room, g);
    if (now >= g.until) return begin(room, g, now);
    if (changed) tell(room, g, now);
    return;
  }
  if (!g.seekers.size) return finish(room, g);
  if (g.phase === 'hide') {
    if (now >= g.until) {
      g.phase = 'seek';
      g.until = now + HIDE_SEEK_MS;
      changed = true;
      for (const s of g.seekers.values())
        notice(room, s.sim.client, `다 숨었어요! ${g.total}곳을 찾아보세요.`, 'town');
    }
  } else {
    for (const [sid, h] of g.hiders) {
      const p = room.state.players.get(sid);
      if (h.found || !p) continue;
      if (inHideZone(p)) h.outAt = 0;
      else if (!h.outAt) {
        h.outAt = now;
        notice(room, h.sim.client, '너무 멀리 왔어요! 광장 쪽으로 돌아가요.', 'error');
      } else if (now - h.outAt >= HIDE_OUT_MS) {
        reveal(room, sid, h);
        g.found++;
        changed = true;
      }
    }
    if (now >= g.until || g.found >= g.total) return finish(room, g);
  }
  if (changed) tell(room, g, now);
}

function reveal(room: RoomCore, sid: string, h: Hider) {
  h.found = true;
  const p = room.state.players.get(sid);
  if (p?.act.startsWith('hide:')) p.act = '';
}

/** C→S 술래가 들춰 보기 ({i} 물건 · {session} 물건처럼 보이는 사람) */
export function handleHideFind(room: RoomCore, client: Client, msg: unknown) {
  const g = room.hide;
  const me = room.state.players.get(client.sessionId);
  const seeker = g?.seekers.get(client.sessionId);
  const m = (msg ?? {}) as Partial<HideFindMessage>;
  if (!g || !me || !seeker || g.phase !== 'seek') return;
  const now = Date.now();
  if (now < seeker.restUntil) return;
  if (typeof m.session === 'string') {
    const h = g.hiders.get(m.session);
    const p = room.state.players.get(m.session);
    if (!h || h.found || !p || !canPeek(me, p)) return;
    reveal(room, m.session, h);
    seeker.found++;
    g.found++;
    notice(room, client, `${h.sim.name}님을 찾았어요!`, 'town');
    notice(room, h.sim.client, `${seeker.sim.name}님에게 들켰어요!`, 'info');
  } else {
    const at = g.props.findIndex((s) => s.i === m.i);
    const s = g.props[at];
    if (!s || !canPeek(me, { x: (s.x + 0.5) * TILE_SIZE, y: (s.y + 0.5) * TILE_SIZE })) return;
    g.props.splice(at, 1);
    if (s.cat) {
      seeker.found++;
      g.found++;
      notice(room, client, pick(room, HIDE_CAT_LINES), 'town');
    } else {
      seeker.restUntil = now + HIDE_MISS_MS;
      notice(room, client, HIDE_EMPTY_LINES[s.kind], 'info');
    }
  }
  if (g.found >= g.total) return finish(room, g);
  tell(room, g, now);
}

/** 판을 닫고 화면을 치움 */
function close(room: RoomCore, g: HideGame) {
  for (const [sid, h] of g.hiders) reveal(room, sid, h);
  room.hide = null;
  room.broadcast(MESSAGE.hide, {
    ...message(g, 0),
    phase: 'end',
    ms: 0,
    joined: [],
    hiders: [],
    props: [],
  } satisfies HideMessage);
}

function finish(room: RoomCore, g: HideGame) {
  const played = g.phase === 'seek';
  const left = [...g.hiders.values()].filter((h) => !h.found);
  const text = played
    ? hideEndText(
        g.found,
        g.total,
        left.map((h) => h.sim.name),
      )
    : '🙈 술래가 자리를 떠나 숨바꼭질을 그만뒀어요.';
  const add = (sim: Sim, found: number, escaped: boolean) => {
    notice(room, sim.client, text, 'town');
    if (!played) return;
    const c = (sim.eco.collection ??= emptyCollection());
    c.hide = addHide(c.hide, found, escaped);
    sim.ecoDirty = true;
    sendCollection(room, sim);
    refreshTitle(room, sim);
  };
  // 술래가 모두 나가 끝났으면 끝까지 숨은 것으로 치지 않음
  const full = played && g.seekers.size > 0;
  for (const s of g.seekers.values()) add(s.sim, s.found, false);
  for (const h of g.hiders.values()) add(h.sim, 0, full && !h.found);
  close(room, g);
}
