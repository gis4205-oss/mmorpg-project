// 우편함: 광장 우편함에서 캐릭터 이름으로 편지를 보냄. 받는 사람이 접속하지 않아도 남아 있다가
// 우편함에서 받기 (GAME_DATA.md 13장). 판정은 서버, 이 파일은 양쪽이 같이 쓰는 규칙
import { itemById, type ItemDef } from './items.ts';
import { filterBadWords } from './social.ts';
import { SendLimiter } from './feedback.ts';

/** 우표값 (골드 소모처) */
export const MAIL_POSTAGE = 10;
export const MAIL_TEXT_MAX = 200;
/** 받는 사람 우편함에 쌓일 수 있는 편지 수 (지우면 다시 받을 수 있음) */
export const MAIL_INBOX_MAX = 30;
/** 편지에 넣을 수 있는 골드 */
export const MAIL_GOLD_MAX = 100_000;
/** 보내는 사람: 10초 간격, 1시간에 20통 */
export const MAIL_COOLDOWN_MS = 10_000;
export const MAIL_PER_HOUR = 20;

export class MailLimiter extends SendLimiter {
  constructor() {
    super(MAIL_COOLDOWN_MS, MAIL_PER_HOUR);
  }
}

/** 한 줄: 보이지 않는 문자는 공백으로, 공백은 하나로 (채팅과 같지만 길이는 편지 기준) */
function cleanLine(line: string): string {
  return (
    line
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/** 편지 글 정리 (채팅과 같은 금칙어). 4줄까지, 빈 줄은 하나만 */
export function cleanLetter(text: unknown): string {
  if (typeof text !== 'string') return '';
  const lines = text
    .slice(0, MAIL_TEXT_MAX * 2)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => filterBadWords(cleanLine(l)))
    .filter((l, i, all) => l || (i > 0 && all[i - 1]));
  return lines.slice(0, 4).join('\n').trim().slice(0, MAIL_TEXT_MAX);
}

/**
 * 물건·골드를 남에게 줄 수 있는 숙련도 XP 합 (편지·선물·거래). 갓 만든 부캐로 번 골드·꾸미기를
 * 본캐로 넘기지 못하게 (받는 것은 괜찮음). 숙련도 100은 낚시·채집 조금이면 금방
 */
export const GIVE_MIN_XP = 100;

/** 숙련도 XP 합 */
export const skillXpTotal = (skills: Readonly<Record<string, number>>) =>
  Object.values(skills).reduce((a, b) => a + b, 0);

/** 아직 물건·골드를 줄 수 없으면 이유 */
export function giveProblem(skills: Readonly<Record<string, number>>): string | null {
  const xp = skillXpTotal(skills);
  return xp < GIVE_MIN_XP
    ? `숙련도 합이 ${GIVE_MIN_XP}이 되면 물건·골드를 줄 수 있어요. (지금 ${xp})`
    : null;
}

/** 편지에 넣을 수 없는 물건이면 이유 (도구·귀속) */
export function attachProblem(item: ItemDef | undefined): string | null {
  if (!item) return '넣을 물건을 골라 주세요.';
  if (item.kind === 'tool') return '도구는 편지에 넣을 수 없어요.';
  if (item.bound) return '남에게 줄 수 없는 물건이에요.';
  return null;
}

/** 보내는 데 드는 골드 = 우표 + 넣은 골드 */
export function mailCost(gold: number): number {
  return MAIL_POSTAGE + gold;
}

/** 받을 것이 남은 편지 (물건이나 골드가 있고 아직 안 받음) */
export function hasAttachment(m: { itemId?: string; quantity: number; gold: number }): boolean {
  return (!!m.itemId && m.quantity > 0) || m.gold > 0;
}

/** "산딸기 ×5 + 100G" (없으면 빈 글) */
export function describeAttachment(m: { itemId?: string; quantity: number; gold: number }) {
  const parts: string[] = [];
  if (m.itemId && m.quantity > 0)
    parts.push(`${itemById(m.itemId)?.name ?? m.itemId} ×${m.quantity}`);
  if (m.gold > 0) parts.push(`${m.gold}G`);
  return parts.join(' + ');
}
