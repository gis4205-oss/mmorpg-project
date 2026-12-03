// 조작 안내 (도움말 "조작"과 설정 창 "키 안내"가 같은 목록을 씀)

/** PC 키 안내: [키, 하는 일] */
export const PC_KEYS: readonly (readonly [string, string])[] = [
  ['방향키·WASD', '걷기'],
  ['1~0', '툴바 칸 고르기'],
  ['Space', '도구 쓰기·줍기·먹이 주기·나무 흔들기'],
  ['E', '말 걸기·열기'],
  ['I', '가방'],
  ['K', '숙련도'],
  ['O', '옷장'],
  ['B', '도감'],
  ['F', '친구'],
  ['H', '도움말'],
  ['M', '소리 끄기·켜기'],
  ['R', '가구 돌리기 (내 집·농장)'],
  ['Q', '꾸미기 밀기 (내 집·농장)'],
  ['Enter', '채팅 (/w 이름 귓속말 · /도움)'],
  ['Tab', '채팅: 근처 ↔ 전체'],
  ['F8', '의견 보내기'],
  ['Esc', '맨 위 창 닫기'],
];

/** 휴대폰 조작 안내: [버튼, 하는 일] */
export const TOUCH_KEYS: readonly (readonly [string, string])[] = [
  ['왼쪽 동그라미', '걷기'],
  ['사용', '도구 쓰기·줍기·먹이 주기·나무 흔들기'],
  ['E', '말 걸기·열기'],
  ['아래 칸', '그 도구·물건 들기'],
  ['⋯', '숙련도·친구·옷장·도감·도움말'],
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
