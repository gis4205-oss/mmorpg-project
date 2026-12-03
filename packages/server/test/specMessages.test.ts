// docs/SPEC.md 7장 메시지 표가 messages.ts의 MESSAGE와 같은지 (다르면 packages/server에서 node scripts/specMessages.ts)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MESSAGE } from '@mmo/shared';
import { BEGIN, END, MESSAGES_FILE, SPEC_FILE, parseMessageRows } from '../scripts/specMessages.ts';

describe('SPEC.md 메시지 표', () => {
  const rows = parseMessageRows(readFileSync(MESSAGES_FILE, 'utf8'));

  it('MESSAGE의 모든 메시지를 주석과 함께 읽음 (방향이 적혀 있음)', () => {
    expect(rows.map((r) => r.name).sort()).toEqual(Object.values(MESSAGE).sort());
    for (const r of rows) {
      expect(r.direction, r.name).not.toBe('');
      expect(r.text.length, r.name).toBeGreaterThan(0);
    }
  });

  it('문서의 표 = messages.ts (줄마다 방향·이름·내용)', () => {
    const spec = readFileSync(SPEC_FILE, 'utf8');
    const part = spec.slice(spec.indexOf(BEGIN) + BEGIN.length, spec.indexOf(END));
    const docRows = part
      .split('\n')
      .filter((l) => l.startsWith('| ') && l.includes('`'))
      .map((l) => {
        const cells = l
          .slice(2, -2)
          .split(/(?<!\\)\|/)
          .map((c) => c.trim().replace(/\\\|/g, '|'));
        return { direction: cells[0], name: cells[1]!.replace(/`/g, ''), text: cells[2] };
      });
    expect(docRows).toEqual(
      rows.map((r) => ({ direction: r.direction, name: r.name, text: r.text })),
    );
  });
});
