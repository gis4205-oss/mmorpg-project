import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  GM_COMMANDS,
  GM_GROUPS,
  findItem,
  formatDuration,
  gmCommand,
  parseDuration,
  parseGmCommand,
  parseWeather,
} from '@mmo/shared';

const guide = readFileSync(
  fileURLToPath(new URL('../../../docs/GM_GUIDE.md', import.meta.url)),
  'utf8',
);

describe('운영자 안내서 (docs/GM_GUIDE.md)', () => {
  it('모든 명령 이름이 /이름 으로 들어 있음', () => {
    const missing = GM_COMMANDS.filter((c) => !guide.includes(`/${c.name}`)).map((c) => c.name);
    expect(missing).toEqual([]);
  });

  it('모든 영어 별칭이 들어 있음', () => {
    const missing = GM_COMMANDS.flatMap((c) => c.aliases).filter((a) => !guide.includes(`/${a}`));
    expect(missing).toEqual([]);
  });

  it('모든 묶음 이름이 들어 있음', () => {
    for (const g of GM_GROUPS) expect(guide).toContain(g);
  });
});

describe('운영자 명령 읽기', () => {
  it('한국어 이름·영어 별칭 모두 같은 명령', () => {
    expect(gmCommand('지급')?.name).toBe('지급');
    expect(gmCommand('give')?.name).toBe('지급');
    expect(gmCommand('/GIVE')?.name).toBe('지급');
    expect(gmCommand('announce')?.name).toBe('공지');
    expect(gmCommand('notice')?.name).toBe('공지');
    expect(gmCommand('없는명령')).toBeUndefined();
  });

  it('명령 이름과 별칭이 겹치지 않음', () => {
    const all = GM_COMMANDS.flatMap((c) => [c.name, ...c.aliases.map((a) => a.toLowerCase())]);
    expect(new Set(all).size).toBe(all.length);
  });

  it('명령과 나머지 토막', () => {
    const p = parseGmCommand('  /지급 바다 시금치 씨앗 10 버그 보상 ');
    expect(p?.def.name).toBe('지급');
    expect(p?.args).toEqual(['바다', '시금치', '씨앗', '10', '버그', '보상']);
    expect(parseGmCommand('/mute 바다 30분')?.def.name).toBe('채팅금지');
    expect(parseGmCommand('/없는명령 하나')).toBeNull();
    expect(parseGmCommand('')).toBeNull();
  });
});

describe('아이템 찾기', () => {
  it('띄어쓰기가 있는 이름 그대로', () => {
    expect(findItem('시금치 씨앗').item?.name).toBe('시금치 씨앗');
  });

  it('id로도 찾음', () => {
    expect(findItem('wild_berry').item?.name).toBe('산딸기');
  });

  it('띄어쓰기를 무시하고 찾음', () => {
    expect(findItem('시금치씨앗').item?.name).toBe('시금치 씨앗');
    expect(findItem(' 산딸기 ').item?.id).toBe('wild_berry');
  });

  it('여러 개에 맞으면 후보만 돌려줌', () => {
    const r = findItem('씨앗');
    expect(r.item).toBeUndefined();
    expect(r.candidates.length).toBeGreaterThan(1);
    expect(r.candidates.every((c) => c.name.includes('씨앗'))).toBe(true);
  });

  it('없으면 빈 후보', () => {
    expect(findItem('없는아이템쀍')).toEqual({ candidates: [] });
    expect(findItem('  ')).toEqual({ candidates: [] });
  });
});

describe('시간 읽기', () => {
  const MIN = 60_000;
  it('분·시간·일·영구', () => {
    expect(parseDuration('30분')).toBe(30 * MIN);
    expect(parseDuration('2시간')).toBe(120 * MIN);
    expect(parseDuration('3일')).toBe(3 * 1440 * MIN);
    expect(parseDuration('영구')).toBe(Infinity);
    expect(parseDuration('45')).toBe(45 * MIN);
    expect(parseDuration('2h')).toBe(120 * MIN);
  });

  it('잘못된 글은 null', () => {
    expect(parseDuration(undefined)).toBeNull();
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('0분')).toBeNull();
    expect(parseDuration('-5')).toBeNull();
    expect(parseDuration('세시간')).toBeNull();
    expect(parseDuration('1.5시간')).toBeNull();
  });

  it('보여 주기', () => {
    expect(formatDuration(30 * MIN)).toBe('30분');
    expect(formatDuration(120 * MIN)).toBe('2시간');
    expect(formatDuration(3 * 1440 * MIN)).toBe('3일');
    expect(formatDuration(90 * MIN)).toBe('90분');
    expect(formatDuration(Infinity)).toBe('영구');
  });
});

describe('날씨 읽기', () => {
  it('한국어·영어', () => {
    expect(parseWeather('비')).toBe('rain');
    expect(parseWeather('맑음')).toBe('sunny');
    expect(parseWeather('바람')).toBe('wind');
    expect(parseWeather('rain')).toBe('rain');
    expect(parseWeather('눈')).toBe('snow');
    expect(parseWeather('우박')).toBeNull();
    expect(parseWeather(undefined)).toBeNull();
  });
});
