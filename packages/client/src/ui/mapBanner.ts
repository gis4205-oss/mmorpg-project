// 맵에 들어갈 때 화면 위쪽 가운데에 잠깐 뜨는 이름 띠 (종이 리본 + 계절 색 매듭): "마을 광장" / "봄 6일 · 맑음".
// 2.6초 뒤 사라짐, 다른 맵으로 곧 옮기면 새것으로 바꿈. 움직임 줄이기면 미끄러지지 않고 나타났다 사라짐 (CSS .reduce-motion)
import { SEASON_NAMES, WEATHER_LABEL, type Season, type Weather } from '@mmo/shared';
import './mapBanner.css';

/** 보이는 시간 (ms) — CSS 애니메이션 길이와 같음 */
export const BANNER_MS = 2600;

/** 아래 줄: "봄 6일 · 맑음" (날씨를 모르면 날짜만) */
export function bannerSub(season: Season, day: number, weather?: string): string {
  const w =
    weather && Object.hasOwn(WEATHER_LABEL, weather) ? WEATHER_LABEL[weather as Weather] : '';
  return `${SEASON_NAMES[season]} ${day}일${w ? ` · ${w}` : ''}`;
}

let current: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

export function showMapBanner(title: string, sub: string, season: Season) {
  if (typeof document === 'undefined' || !title) return;
  hideMapBanner();
  const el = document.createElement('div');
  el.className = `map-banner season-${season}`;
  el.setAttribute('role', 'status');
  const t = document.createElement('div');
  t.className = 'map-banner-title';
  t.textContent = title;
  const s = document.createElement('div');
  s.className = 'map-banner-sub';
  s.textContent = sub;
  el.append(t, s);
  document.body.append(el);
  current = el;
  timer = setTimeout(hideMapBanner, BANNER_MS);
}

/** 떠 있는 띠의 제목만 바꿈 (들어온 뒤 이름이 늦게 오면 — 섬 주인 이름 등). 떠 있으면 true */
export function updateMapBannerTitle(title: string): boolean {
  const t = current?.querySelector('.map-banner-title');
  if (!t || !title) return false;
  t.textContent = title;
  return true;
}

export function hideMapBanner() {
  if (timer) clearTimeout(timer);
  timer = null;
  current?.remove();
  current = null;
}
