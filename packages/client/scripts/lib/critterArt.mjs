// 친해지기 동물 그림 — docs/ART_STYLE.md
// critters.png (16×16, 2열 × 7줄): 줄 = shared/src/critters.ts의 frame, 열 0 = 서 있기, 1 = 깡충(움직일 때)
// 모두 오른쪽을 봄 (왼쪽은 클라이언트가 뒤집음)
import { Pixels } from './pixels.mjs';

const S = 16;
const OUTLINE = '#1b2430';
const EYE = '#1b2430';

/** 길고양이: 회색 줄무늬 */
function cat(p, hop) {
  const y = hop ? -1 : 0;
  const fur = '#9aa0a8';
  const furD = '#6b7480';
  const furL = '#c9ced4';
  p.rect(1, 5 + y, 2, 6, furD); // 꼬리
  p.rect(2, 4 + y, 1, 2, furD);
  p.rect(3, 9 + y, 9, 5, fur);
  p.rect(3, 9 + y, 9, 1, furL);
  for (const x of [5, 8]) p.rect(x, 9 + y, 1, 4, furD);
  p.circle(11.5, 8.5 + y, 3.2, fur);
  p.set(9, 4 + y, fur);
  p.set(9, 5 + y, fur);
  p.set(13, 4 + y, fur);
  p.set(13, 5 + y, fur);
  p.set(12, 8 + y, EYE);
  p.set(14, 9 + y, '#e8a0a0');
  p.rect(10, 10 + y, 3, 1, furL);
  if (hop) {
    p.rect(3, 13, 2, 2, furD);
    p.rect(10, 13, 2, 2, furD);
  } else {
    p.rect(4, 14, 2, 2, furD);
    p.rect(9, 14, 2, 2, furD);
  }
}

/** 다람쥐: 큰 꼬리 */
function squirrel(p, hop) {
  const y = hop ? -2 : 0;
  const fur = '#b8703a';
  const furD = '#8a4a24';
  const furL = '#e0a060';
  p.circle(4, 7 + y, 4, furD);
  p.circle(4.5, 6.5 + y, 3, fur);
  p.set(3, 4 + y, furL);
  p.circle(9.5, 11.5 + y, 3.5, fur);
  p.rect(9, 12 + y, 3, 2, '#f0d0a0');
  p.circle(11.5, 7.5 + y, 2.6, fur);
  p.set(11, 4 + y, furD);
  p.set(11, 5 + y, fur);
  p.set(12, 7 + y, EYE);
  p.set(14, 8 + y, furD);
  p.rect(8, 15 + y, 2, 1, furD);
  p.rect(11, 15 + y, 2, 1, furD);
}

/** 산토끼: 긴 귀, 흰 꼬리 */
function rabbit(p, hop) {
  const y = hop ? -2 : 0;
  const fur = '#c8a478';
  const furD = '#9a7a50';
  const furL = '#e8d0b0';
  p.circle(7, 11 + y, 4, fur);
  p.rect(5, 9 + y, 4, 1, furL);
  p.circle(3, 10 + y, 1.6, '#f8f4ec');
  p.circle(11.5, 8.5 + y, 2.8, fur);
  p.rect(10, 2 + y, 1, 5, fur);
  p.rect(12, 2 + y, 1, 5, furD);
  p.set(10, 3 + y, '#e8b0b0');
  p.set(12, 8 + y, EYE);
  p.set(14, 9 + y, '#e8a0a0');
  if (hop) p.rect(3, 13, 4, 2, furD);
  else {
    p.rect(4, 14, 3, 2, furD);
    p.rect(9, 14, 2, 2, furD);
  }
}

/** 소라게: 소라 껍데기 + 빨간 집게 */
function hermitCrab(p, hop) {
  const y = hop ? -1 : 0;
  const shell = '#e8c8a8';
  const shellD = '#b8906a';
  p.circle(7, 10 + y, 4.6, shell);
  p.circle(7, 10 + y, 2.6, shellD);
  p.circle(7, 10 + y, 1.2, shell);
  p.set(3, 8 + y, '#fff4e0');
  const red = '#d8503a';
  const redD = '#a8382a';
  p.rect(10, 11 + y, 3, 3, red);
  p.circle(13.5, 10.5 + y, 1.6, red);
  p.set(14, 11 + y, redD);
  p.rect(11, 7 + y, 1, 4, redD);
  p.rect(13, 7 + y, 1, 3, redD);
  p.set(11, 6 + y, EYE);
  p.set(13, 6 + y, EYE);
  for (const x of [9, 11, 13]) p.set(x, 14 + y + (hop ? 1 : 0), redD);
  p.rect(3, 14, 9, 1, shellD);
}

/** 개구리: 초록, 큰 눈 */
function frog(p, hop) {
  const y = hop ? -3 : 0;
  const g = '#5aa84a';
  const gD = '#3f7a2e';
  const gL = '#a8d878';
  p.rect(3, 10 + y, 10, 4, g);
  p.rect(4, 9 + y, 8, 1, g);
  p.rect(5, 12 + y, 6, 2, gL);
  for (const cx of [5.5, 10.5]) {
    p.circle(cx, 8 + y, 1.8, g);
    p.set(Math.floor(cx), 7 + y, '#ffffff');
    p.set(Math.floor(cx), 8 + y, EYE);
  }
  p.rect(6, 11 + y, 4, 1, gD);
  if (hop) {
    p.rect(2, 13 + y, 2, 4, gD);
    p.rect(12, 13 + y, 2, 4, gD);
  } else {
    p.rect(2, 13, 3, 2, gD);
    p.rect(11, 13, 3, 2, gD);
  }
  p.set(4, 4 + y, gL); // 반짝 (물기)
}

/** 박쥐: 날개를 펴고 떠 있음 (깡충 = 날갯짓) */
function bat(p, hop) {
  const body = '#5a4a6a';
  const wing = '#3e3048';
  const wingL = '#7a6a8a';
  const y = 1;
  p.circle(8, 8 + y, 2.6, body);
  p.set(6, 5 + y, body);
  p.set(10, 5 + y, body);
  p.set(7, 8 + y, '#ffd24a');
  p.set(9, 8 + y, '#ffd24a');
  if (hop) {
    p.rect(1, 9 + y, 5, 2, wing);
    p.rect(10, 9 + y, 5, 2, wing);
    p.rect(2, 11 + y, 2, 2, wing);
    p.rect(12, 11 + y, 2, 2, wing);
  } else {
    p.rect(1, 6 + y, 5, 2, wing);
    p.rect(10, 6 + y, 5, 2, wing);
    p.rect(1, 8 + y, 2, 1, wing);
    p.rect(4, 8 + y, 2, 1, wing);
    p.rect(10, 8 + y, 2, 1, wing);
    p.rect(13, 8 + y, 2, 1, wing);
    p.set(3, 6 + y, wingL);
    p.set(12, 6 + y, wingL);
  }
  p.rect(7, 11 + y, 1, 1, body);
  p.rect(9, 11 + y, 1, 1, body);
}

/** 고슴도치: 가시 등 + 밝은 얼굴 */
function hedgehog(p, hop) {
  const y = hop ? -1 : 0;
  const spike = '#6a4a30';
  const spikeL = '#9a7a58';
  const face = '#e0c098';
  p.circle(7, 12 + y, 5, spike);
  p.rect(2, 12 + y, 11, 3, spike);
  for (const [x, yy] of [
    [3, 7],
    [5, 6],
    [7, 6],
    [9, 6],
    [11, 7],
    [2, 9],
    [12, 9],
  ])
    p.set(x, yy + y, spike);
  for (const [x, yy] of [
    [4, 9],
    [6, 8],
    [8, 9],
    [10, 8],
    [5, 11],
    [9, 11],
  ])
    p.set(x, yy + y, spikeL);
  p.circle(12, 12 + y, 2.2, face);
  p.set(14, 12 + y, EYE);
  p.set(12, 11 + y, EYE);
  p.rect(4, 15, 2, 1, '#5a3a24');
  p.rect(9, 15, 2, 1, '#5a3a24');
}

/** critters.ts의 frame 순서 */
const DRAW = [cat, squirrel, rabbit, hermitCrab, frog, bat, hedgehog];

export function buildCritters() {
  const sheet = new Pixels(S * 2, S * DRAW.length);
  DRAW.forEach((draw, row) => {
    for (const hop of [false, true]) {
      const p = new Pixels(S, S);
      draw(p, hop);
      p.outline(0, 0, S, S, OUTLINE);
      sheet.blit(p, hop ? S : 0, row * S);
    }
  });
  return sheet;
}
