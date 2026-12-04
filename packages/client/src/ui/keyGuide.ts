// 조작 안내 (도움말 "조작"과 설정 창 "키 안내"가 같은 목록을 씀)
import { keyBinds, type BindAction } from './keyBinds.ts';

/** PC 키 안내: [키, 하는 일] — 바꾼 키(ui/keyBinds.ts)를 반영 */
export function pcKeys(): (readonly [string, string])[] {
  const k = (a: BindAction) => keyBinds.label(a);
  const walk = [k('up'), k('left'), k('down'), k('right')].join('');
  return [
    [`방향키·${walk}`, '걷기'],
    ['1~0', '툴바 칸 고르기'],
    [k('use'), '도구 쓰기·먹기·줍기·먹이 주기·나무 흔들기'],
    [k('talk'), '주민과 이야기·열기 (음식을 들고 주민 옆에서는 사용 키가 먹기)'],
    ['I', '가방'],
    ['K', '숙련도'],
    ['O', '옷장'],
    ['B', '도감'],
    ['F', '친구'],
    ['H', '도움말'],
    ['N', '지도: 작게 → 크게(반투명) → 끔'],
    ['P', '사진 찍기 (글·지도는 빼고 PNG로 저장)'],
    ['M', '소리 끄기·켜기'],
    [k('turn'), '가구 돌리기 (내 집·농장)'],
    [k('push'), '꾸미기 밀기 (내 집·농장)'],
    ['Enter', '채팅 (/w 이름 귓속말 · /도움)'],
    ['Tab', '채팅: 근처 ↔ 전체'],
    ['F8', '의견 보내기'],
    ['Esc', '맨 위 창 닫기'],
  ];
}

/** 휴대폰 조작 안내: [버튼, 하는 일] */
export const TOUCH_KEYS: readonly (readonly [string, string])[] = [
  ['왼쪽 동그라미', '걷기'],
  ['사용', '도구 쓰기·먹기·줍기·먹이 주기·나무 흔들기'],
  ['E', '주민과 이야기·열기'],
  ['아래 칸', '그 도구·물건 들기'],
  ['⋯', '숙련도·친구·옷장·도감·도움말·지도·사진'],
  ['길게 누르기', '아이템 설명 보기'],
];

/** 도움말용 한 줄 요약 ("키 하는 일 · 키 하는 일") */
export const keyLines = (rows: readonly (readonly [string, string])[], perLine = 6): string[] => {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += perLine)
    out.push(
      rows
        .slice(i, i + perLine)
        .map(([k, v]) => `${k} ${v}`)
        .join(' · '),
    );
  return out;
};

/** 패드 버튼 이름을 나눔: "LB / RB" → [{btn:'LB'}, ' / ', {btn:'RB'}] */
const PAD_BTN = /\b(A|B|X|Y|LB|RB|LT|RT)\b/g;
export function padKeyParts(text: string): (string | { btn: string })[] {
  const out: (string | { btn: string })[] = [];
  let at = 0;
  for (const m of text.matchAll(PAD_BTN)) {
    if (m.index! > at) out.push(text.slice(at, m.index));
    out.push({ btn: m[1]! });
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** 패드 버튼 이름 → 버튼 그림 (색 동그라미·어깨 버튼), 나머지 글은 그대로 */
export function padKeyCell(text: string): DocumentFragment {
  const out = document.createDocumentFragment();
  for (const p of padKeyParts(text))
    out.append(
      typeof p === 'string'
        ? p
        : Object.assign(document.createElement('kbd'), {
            className: `pad-btn pad-${p.btn.toLowerCase()}`,
            textContent: p.btn,
          }),
    );
  return out;
}
