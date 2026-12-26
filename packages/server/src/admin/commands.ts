// 채팅창 운영자 명령 (/지급 바다 산딸기 5 …) → 운영자 서비스. 명령 목록은 shared/src/gm.ts
import { randomInt } from 'node:crypto';
import {
  CONFIRM_GOLD,
  CONFIRM_ITEMS,
  CONFIRM_TTL_MS,
  FIELD_COMMANDS,
  FIELD_MUTE_MAX_MS,
  GM_COMMANDS,
  GM_GROUPS,
  PLAYER_HELP,
  findItem,
  gmCommand,
  gmHelpLines,
  parseDuration,
  parseGmCommand,
  parseWeather,
  parseWhen,
  findResident,
  formatKst,
  josa,
} from '@mmo/shared';
import type { AdminRequest, AdminResult, AdminService, Actor } from './service.ts';
import type { Location } from './hub.ts';

/**
 * 쓸 수 있는 명령의 범위 (MapRoom이 접속·역할·운영 모드를 보고 정함)
 * - none: 보통 플레이어 / off: 게임 안 운영자인데 운영 모드가 꺼져 있음
 * - field: 운영 모드 (FIELD_COMMANDS만) / all: 개발 서버
 */
export type CommandScope = 'none' | 'off' | 'field' | 'all';

export interface CommandContext {
  actor: Actor;
  /** 명령을 쓴 운영자가 있는 곳 (/소환) */
  here: Location;
  scope: CommandScope;
}

const reply = (ok: boolean, lines: string[]): AdminResult => ({ ok, lines });
const UNKNOWN = '모르는 명령이에요. /도움 으로 쓸 수 있는 것을 볼 수 있어요.';
const MODE_OFF =
  '운영 모드가 꺼져 있어요. 운영자 페이지 첫 화면의 "게임 안 운영 모드"에서 켜 주세요 (30분).';
const WEB_ONLY = (name: string) =>
  `/${name}${josa(name, '은')} 운영자 페이지에서만 할 수 있어요 (게임 안에서는 보기·소환·가기·구출·추방·채팅금지만).`;
const usage = (name: string) => reply(false, gmHelpLines(gmCommand(name)!));

function helpAll(all: boolean): AdminResult {
  const lines = ['운영자 명령 (자세히: /도움 명령이름)'];
  for (const g of GM_GROUPS) {
    const list = GM_COMMANDS.filter(
      (c) => c.group === g && (all || FIELD_COMMANDS.includes(c.name)),
    );
    if (list.length) lines.push(`[${g}] ${list.map((c) => `/${c.name}`).join(' ')}`);
  }
  lines.push('안내서: docs/GM_GUIDE.md · 웹 관리 페이지: /admin');
  return reply(true, lines);
}

/** "아이템 이름 … 개수 [이유…]" → 아이템·개수·이유. 이름에 띄어쓰기가 있어도 됨 */
function itemArgs(args: string[]): { itemId: string; quantity: number; reason: string } | string {
  const qi = args.findIndex((a, i) => i > 0 && /^\d+$/.test(a));
  if (qi < 1) return '아이템 이름 다음에 개수를 숫자로 적어 주세요.';
  const query = args.slice(0, qi).join(' ');
  const { item, candidates } = findItem(query);
  if (!item)
    return candidates.length
      ? `'${query}'에 맞는 아이템이 여러 개예요: ${candidates
          .slice(0, 8)
          .map((c) => c.name)
          .join(', ')}`
      : `'${query}' 아이템을 찾지 못했어요.`;
  return { itemId: item.id, quantity: Number(args[qi]), reason: args.slice(qi + 1).join(' ') };
}

/** 되돌릴 수 없는 명령·큰 지급: 바로 하지 않고 /확인 코드를 받음 */
export function needsConfirm(req: AdminRequest): string | null {
  switch (req.action) {
    case 'day':
      return `날짜를 ${req.days}일 넘기기 (되돌릴 수 없음)`;
    case 'season':
      return '다음 계절로 넘기기 (되돌릴 수 없음)';
    case 'maintenance':
      return `${formatKst(req.at)}에 점검 시작 (모두 내보냄)`;
    case 'restore':
      return `스냅샷 #${req.id}${josa(req.id, '으로')} 캐릭터 되돌리기 (지금 상태는 스냅샷으로 남음)`;
    case 'project':
      return `마을 의뢰${req.index !== undefined ? ` ${req.index}번` : ''} 바로 달성 (되돌릴 수 없음)`;
    case 'give':
      return req.quantity >= CONFIRM_ITEMS
        ? `${req.target}에게 아이템 ${req.quantity}개 지급`
        : null;
    case 'gold':
      return Math.abs(req.delta) >= CONFIRM_GOLD
        ? `${req.target} 골드 ${req.delta > 0 ? '+' : ''}${req.delta.toLocaleString('ko-KR')}`
        : null;
    default:
      return null;
  }
}

interface Pending {
  code: string;
  req: AdminRequest;
  reason: string;
  until: number;
}
/** 운영자 계정마다 확인을 기다리는 명령 하나 (새로 하면 덮어씀) */
const pending = new Map<string, Pending>();
// 헷갈리는 글자(0·O·1·I) 빼고
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () =>
  Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');

/** 채팅 명령 하나 실행. 권한·사용법 확인 포함 */
export async function runGmCommand(
  service: AdminService,
  input: string,
  c: CommandContext,
): Promise<AdminResult> {
  const parsed = parseGmCommand(input.slice(0, 300));
  if (!parsed) return reply(false, [UNKNOWN]);
  const { def, args } = parsed;
  const gm = c.scope === 'field' || c.scope === 'all';
  if (c.scope === 'off' && def.name !== '도움') return reply(false, [MODE_OFF]);
  // 일반 플레이어: /도움은 플레이어 도움말, 운영자 명령은 없는 명령처럼 (있다는 것을 알리지 않음)
  if (!gm) return def.name === '도움' ? reply(true, [...PLAYER_HELP]) : reply(false, [UNKNOWN]);
  if (def.name === '도움') {
    const one = args[0] ? gmCommand(args[0]) : undefined;
    return one ? reply(true, gmHelpLines(one)) : helpAll(c.scope === 'all');
  }
  if (c.scope === 'field' && !FIELD_COMMANDS.includes(def.name))
    return reply(false, [WEB_ONLY(def.name)]);

  const name = args[0] ?? '';
  const rest = (from: number) => args.slice(from).join(' ');
  const run = async (req: AdminRequest, reason: string): Promise<AdminResult> => {
    const what = needsConfirm(req);
    if (!what) return service.run(c.actor, req, reason);
    const code = makeCode();
    pending.set(c.actor.accountId, { code, req, reason, until: Date.now() + CONFIRM_TTL_MS });
    return reply(true, [
      `확인이 필요해요: ${what}`,
      `${CONFIRM_TTL_MS / 1000}초 안에 "/확인 ${code}"을 입력하면 실행해요. (다른 명령을 쓰면 취소)`,
    ]);
  };

  // 확인을 기다리던 명령은 /확인 말고 다른 운영자 명령을 쓰면 취소
  if (def.name !== '확인') pending.delete(c.actor.accountId);

  switch (def.name) {
    case '확인': {
      const p = pending.get(c.actor.accountId);
      pending.delete(c.actor.accountId);
      if (!p || p.until < Date.now())
        return reply(false, ['확인을 기다리는 명령이 없어요. (30초가 지났거나 이미 실행·취소됨)']);
      if ((args[0] ?? '').toUpperCase() !== p.code)
        return reply(false, ['확인 코드가 달라요. 명령을 다시 입력해 주세요.']);
      return service.run(c.actor, p.req, p.reason);
    }
    case '접속자':
      return service.who();
    case '정보':
      return name ? service.info(name) : usage('정보');
    case '기록':
      return service.log(args[0] ? Number(args[0]) || 10 : 10, c.scope === 'field');
    case '신고목록':
      return service.reports(args[0] ? Number(args[0]) || 10 : 10, c.scope === 'field');
    case '주민':
      return name ? service.residentsInfo(name) : usage('주민');
    case '화로':
      return name ? service.smeltingInfo(name) : usage('화로');
    case '기여':
      return name ? service.contributionsInfo(name) : usage('기여');
    case '친밀도': {
      const r = findResident(args[1] ?? '');
      const n = Number((args[2] ?? '').replace(/,/g, ''));
      if (!name || !/^[+-]?\d+$/.test(args[2] ?? '') || !Number.isInteger(n))
        return usage('친밀도');
      if (!r)
        return reply(false, [
          `'${args[1] ?? ''}' 주민을 찾지 못했어요 (이름 일부로, 한 명만 맞게).`,
        ]);
      return run({ action: 'residentPoints', target: name, residentId: r.id, delta: n }, rest(3));
    }
    case '화로완료':
      return name ? run({ action: 'smeltFinish', target: name }, rest(1)) : usage('화로완료');
    case '황금섬':
      return name ? run({ action: 'golden', target: name }, rest(1)) : usage('황금섬');
    case '예약목록':
      return service.schedules(c.scope === 'field');
    case '예약공지': {
      const at = parseWhen(args[0], Date.now());
      if (at === null || args.length < 2) return usage('예약공지');
      return run({ action: 'scheduleNotice', at, text: rest(1) }, '예약 공지');
    }
    case '예약취소': {
      const id = Number((args[0] ?? '').replace(/^#/, ''));
      if (!Number.isInteger(id) || id < 1) return usage('예약취소');
      return run({ action: 'cancelNotice', id }, rest(1));
    }
    case '점검': {
      const at = parseWhen(args[0], Date.now());
      if (at === null) return usage('점검');
      return run({ action: 'maintenance', at, text: rest(1) }, rest(1) || '점검');
    }
    case '점검취소':
      return run({ action: 'maintenanceCancel' }, rest(0));
    case '스냅샷목록':
      return name ? service.snapshots(name, 10, c.scope === 'field') : usage('스냅샷목록');
    case '스냅샷':
      return name
        ? run({ action: 'snapshot', target: name, note: rest(1) }, rest(1))
        : usage('스냅샷');
    case '복원': {
      const id = Number((args[0] ?? '').replace(/^#/, ''));
      if (!Number.isInteger(id) || id < 1) return usage('복원');
      return run({ action: 'restore', id }, rest(1));
    }
    case '지급':
    case '회수': {
      if (!name) return usage(def.name);
      const it = itemArgs(args.slice(1));
      if (typeof it === 'string') return reply(false, [it]);
      return run(
        {
          action: def.name === '지급' ? 'give' : 'take',
          target: name,
          itemId: it.itemId,
          quantity: it.quantity,
        },
        it.reason,
      );
    }
    case '골드': {
      const n = Number((args[1] ?? '').replace(/,/g, ''));
      if (!name || !/^[+-]?\d[\d,]*$/.test(args[1] ?? '') || !Number.isInteger(n))
        return usage('골드');
      return run({ action: 'gold', target: name, delta: n }, rest(2));
    }
    case '소환':
      return name ? run({ action: 'summon', target: name, to: c.here }, rest(1)) : usage('소환');
    case '가기':
      return name ? run({ action: 'goto', target: name }, rest(1)) : usage('가기');
    case '구출':
      return name ? run({ action: 'unstuck', target: name }, rest(1)) : usage('구출');
    case '추방':
      return name ? run({ action: 'kick', target: name }, rest(1)) : usage('추방');
    case '채팅금지':
    case '차단': {
      const ms = parseDuration(args[1]);
      if (!name || ms === null) return usage(def.name);
      if (c.scope === 'field' && !(ms <= FIELD_MUTE_MAX_MS))
        return reply(false, [
          '게임 안에서는 하루까지만 돼요. 더 길게는 운영자 페이지에서 해 주세요.',
        ]);
      return run(
        def.name === '차단'
          ? { action: 'ban', target: name, durationMs: ms }
          : { action: 'mute', target: name, durationMs: ms, keepLonger: c.scope === 'field' },
        rest(2),
      );
    }
    case '채팅허용':
      return name ? run({ action: 'unmute', target: name }, rest(1)) : usage('채팅허용');
    case '차단해제':
      return name ? run({ action: 'unban', target: name }, rest(1)) : usage('차단해제');
    case '되돌리기': {
      const id = Number((args[0] ?? '').replace(/^#/, ''));
      if (!Number.isInteger(id) || id < 1) return usage('되돌리기');
      return run({ action: 'revert', id }, rest(1));
    }
    case '시간': {
      const m = /^(\d{1,2}):(\d{2})$/.exec(args[0] ?? '');
      if (!m) return usage('시간');
      return run({ action: 'time', hour: Number(m[1]), minute: Number(m[2]) }, rest(1));
    }
    case '날짜': {
      const n = args[0] ? Number(args[0]) : 1;
      if (!Number.isInteger(n)) return usage('날짜');
      return run({ action: 'day', days: n }, rest(1));
    }
    case '계절':
      return run({ action: 'season' }, rest(0));
    case '날씨': {
      const w = parseWeather(args[0]);
      return w ? run({ action: 'weather', weather: w }, rest(1)) : usage('날씨');
    }
    case '공지':
      return args.length ? run({ action: 'announce', text: rest(0) }, '공지') : usage('공지');
    case '의뢰완료': {
      const n = args[0] ? Number(args[0]) : undefined;
      if (n !== undefined && !Number.isInteger(n)) return usage('의뢰완료');
      return run(
        { action: 'project', ...(n !== undefined ? { index: n } : {}) },
        rest(n !== undefined ? 1 : 0),
      );
    }
    default:
      return reply(false, ['아직 준비되지 않은 명령이에요.']);
  }
}
