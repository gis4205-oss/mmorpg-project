// 하늘 일 (그림·말·알림만, 규칙은 없음): 비 갠 다음 날 아침 무지개, 맑은 날 가끔 이른 아침 안개.
// 날짜와 그날·전날 날씨만으로 정해짐 (서버가 MapState.sky로 알려 줌 — 운영자가 날씨를 바꾸면 같이 바뀜)
import { dayRandom, type Weather } from './weather.ts';

export type SkyEvent = 'rainbow' | 'fog' | '';

export const SKY_LABEL: Record<Exclude<SkyEvent, ''>, string> = {
  rainbow: '무지개',
  fog: '안개',
};

/** 맑은 날 안개가 낄 확률 (비 갠 날은 무지개가 먼저) */
export const FOG_CHANCE = 0.2;

/** 그날의 하늘 일: 어제 비가 왔고 오늘 비·눈이 아니면 무지개, 아니면 맑은 날 가끔 안개 */
export function skyEvent(day: number, today: Weather, yesterday: Weather): SkyEvent {
  if (day <= 0) return '';
  if (yesterday === 'rain' && (today === 'sunny' || today === 'wind')) return 'rainbow';
  if (today === 'sunny' && dayRandom(day, 0xf06) < FOG_CHANCE) return 'fog';
  return '';
}

/** [나타나기 시작, 가장 진함, 옅어지기 시작, 사라짐] (게임 시각, 시) — 날이 06시에 바뀌므로 그 뒤 아침 */
export const SKY_HOURS: Record<Exclude<SkyEvent, ''>, readonly [number, number, number, number]> = {
  rainbow: [7, 7.5, 9.5, 11],
  fog: [6, 6, 7.5, 9],
};

/** 지금 하늘 일이 얼마나 보이는지 0~1 */
export function skyStrength(event: SkyEvent | string, hour: number, minute = 0): number {
  if (event !== 'rainbow' && event !== 'fog') return 0;
  const [a, b, c, d] = SKY_HOURS[event];
  const h = hour + minute / 60;
  if (h < a || h >= d) return 0;
  if (h < b) return (h - a) / (b - a);
  if (h <= c) return 1;
  return (d - h) / (d - c);
}

/** 아침 알림에 붙이는 한 줄 */
export function skyNotice(event: SkyEvent | string): string {
  if (event === 'rainbow') return ' 비가 갠 아침이에요. 7시쯤 하늘에 무지개가 떠요!';
  if (event === 'fog') return ' 이른 아침 안개가 자욱해요. 해가 오르면 걷혀요.';
  return '';
}
