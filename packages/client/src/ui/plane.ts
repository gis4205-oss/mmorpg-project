// 비행기 연출 (HTML, 초대장으로 섬에 갈 때·섬 비행장에서 마을로): 하늘 위로 작은 비행기가 구름 사이를 날아감. 약 3초, 누르거나 키를 누르면 건너뜀.
// 그림 파일 없이 canvas에 칸 단위로 그림. 움직임 줄이기면 구름이 흐르지 않고 짧게
import { PLANE_MS } from '@mmo/shared';
import { motion } from './motion.ts';
import './plane.css';

// 비행기 도트 (오른쪽을 봄). 글자 하나 = 한 칸
const PLANE = [
  '.......rr.......',
  '.......rrr......',
  '..w....rrrr.....',
  '..ww...wwwwwwww.',
  '.wwwwwwwwwwwbbww',
  'kwwwwwwwwwwwwwwk',
  '.kkkkwwwwwwwwkk.',
  '......rrrr......',
  '......rrr.......',
  '......rr........',
];
const COLORS: Record<string, string> = {
  w: '#f4ead8',
  r: '#d65a4a',
  b: '#6fb3d9',
  k: '#3b2f2f',
};
const PX = 4;

function planeCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = PLANE[0]!.length * PX;
  c.height = PLANE.length * PX;
  c.className = 'plane-craft';
  const g = c.getContext('2d');
  if (!g) return c;
  PLANE.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const color = COLORS[ch];
      if (!color) return;
      g.fillStyle = color;
      g.fillRect(x * PX, y * PX, PX, PX);
    }),
  );
  return c;
}

/** 비행기 연출을 보여 주고, 끝나거나 건너뛰면 resolve. text = "OO님의 섬으로 날아가는 중…" */
export function flyPlane(text: string): Promise<void> {
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'plane-screen';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', text);
    if (motion.reduced) root.classList.add('still');
    for (let i = 0; i < 6; i++) {
      const cloud = document.createElement('div');
      cloud.className = 'plane-cloud';
      cloud.style.top = `${12 + ((i * 37) % 70)}%`;
      cloud.style.animationDelay = `${-i * 0.55}s`;
      cloud.style.setProperty('--x', `${5 + ((i * 53) % 85)}%`);
      cloud.style.transform = `scale(${0.7 + (i % 3) * 0.25})`;
      root.append(cloud);
    }
    const caption = document.createElement('div');
    caption.className = 'plane-text';
    caption.textContent = text;
    const skip = document.createElement('div');
    skip.className = 'plane-skip';
    skip.textContent = '누르면 건너뛰기';
    root.append(planeCanvas(), caption, skip);
    document.body.append(root);

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey, true);
      root.remove();
      resolve();
    };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      finish();
    };
    const timer = setTimeout(finish, motion.reduced ? PLANE_MS / 2 : PLANE_MS);
    root.addEventListener('pointerdown', finish);
    window.addEventListener('keydown', onKey, true);
  });
}
