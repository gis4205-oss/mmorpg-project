// docs/SPEC.md 7장 메시지 표를 messages.ts의 MESSAGE 주석에서 만듦 (server/test/specMessages.test.ts가 문서와 같은지 확인).
// 표를 고치려면 messages.ts의 주석을 고치고 packages/server에서 `node scripts/specMessages.ts`로 다시 씀
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const MESSAGES_FILE = join(here, '../../shared/src/messages.ts');
export const SPEC_FILE = join(here, '../../../docs/SPEC.md');
export const BEGIN =
  '<!-- 메시지 표: messages.ts에서 만듦 (packages/server/scripts/specMessages.ts) -->';
export const END = '<!-- 메시지 표 끝 -->';

export interface MessageRow {
  /** 묶음 (MESSAGE 안의 "// ── 이름 ──" 주석, 처음 것은 "기본") */
  group: string;
  name: string;
  direction: 'C→S' | 'S→C' | 'C↔S' | '';
  text: string;
}

/** messages.ts 원문 → 메시지 줄들 (MESSAGE 객체 안만) */
export function parseMessageRows(src: string): MessageRow[] {
  const start = src.indexOf('export const MESSAGE = {');
  const end = src.indexOf('} as const;', start);
  const body = src.slice(start, end).split('\n');
  const rows: MessageRow[] = [];
  let group = '기본';
  let doc: string[] = [];
  let inDoc = false;
  for (const raw of body) {
    const line = raw.trim();
    const g = line.match(/^\/\/ ── (.+?) ──/);
    if (g) {
      group = g[1]!;
      continue;
    }
    if (line.startsWith('/**')) {
      doc = [];
      inDoc = !line.endsWith('*/');
      doc.push(line.replace(/^\/\*\*\s?/, '').replace(/\s?\*\/$/, ''));
      continue;
    }
    if (inDoc) {
      if (line.endsWith('*/')) inDoc = false;
      doc.push(line.replace(/^\*\s?/, '').replace(/\s?\*\/$/, ''));
      continue;
    }
    const m = line.match(/^(\w+): '(\w+)',$/);
    if (!m) continue;
    let text = doc.join(' ').replace(/\s+/g, ' ').trim();
    let direction: MessageRow['direction'] = '';
    const dir = text.match(/^(C→S|S→C|양방향|클라이언트 → 서버|서버 → 클라이언트)\s*:?\s*/);
    if (dir) {
      direction =
        dir[1] === 'C→S' || dir[1] === '클라이언트 → 서버'
          ? 'C→S'
          : dir[1] === 'S→C' || dir[1] === '서버 → 클라이언트'
            ? 'S→C'
            : 'C↔S';
      text = text.slice(dir[0].length);
    }
    rows.push({ group, name: m[2]!, direction, text });
    doc = [];
  }
  return rows;
}

/** 마크다운 표 (묶음마다 소제목) */
export function messageTableMarkdown(rows: readonly MessageRow[]): string {
  const out: string[] = [];
  let group = '';
  const esc = (s: string) => s.replace(/\|/g, '\\|');
  for (const r of rows) {
    if (r.group !== group) {
      group = r.group;
      out.push('', `#### ${group}`, '', '| 방향 | 메시지 | 내용 |', '| ---- | ------ | ---- |');
    }
    out.push(`| ${r.direction || '–'} | \`${r.name}\` | ${esc(r.text)} |`);
  }
  return out.join('\n').trim();
}

/** SPEC.md에서 표 자리(BEGIN~END)를 새 표로 바꾼 전체 글 */
export function specWithTable(spec: string, table: string): string {
  const a = spec.indexOf(BEGIN);
  const b = spec.indexOf(END);
  if (a < 0 || b < a) throw new Error('SPEC.md에 메시지 표 자리 표시가 없음');
  return `${spec.slice(0, a + BEGIN.length)}

${table}

${spec.slice(b)}`;
}

// 직접 실행하면 SPEC.md를 다시 씀
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const table = messageTableMarkdown(parseMessageRows(readFileSync(MESSAGES_FILE, 'utf8')));
  writeFileSync(SPEC_FILE, specWithTable(readFileSync(SPEC_FILE, 'utf8'), table));
  console.log('docs/SPEC.md 메시지 표를 다시 썼어요');
}
