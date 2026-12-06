// 채집 지점 그림: 나무·고목·바위·광맥·수정·덤불과 캔(벤) 뒤 그루터기·돌 부스러기는 큰 그림 nodes2.png(32×48),
// 나머지(나뭇가지·조개·해초·들꽃·갈대…)는 nodes.png(16×32) 그대로. 번호(shared gathering.json의 frame)는 nodes.png 기준
// (scripts/lib/propArt.mjs buildNodes2 — docs/ART_STYLE.md 6장)

/** nodes.png 번호 → nodes2.png 번호 */
export const NODE_BIG: ReadonlyMap<number, number> = new Map([
  [1, 0], // 산딸기 덤불
  [2, 1], // 버섯 덤불 (가을)
  [3, 2], // 솔방울 덤불 (겨울)
  [4, 3], // 나무
  [5, 4], // 바위
  [6, 5], // 구리 광맥
  [10, 6], // 고목
  [12, 7], // 그루터기 (벤 뒤)
  [13, 8], // 돌 부스러기 (캔 뒤)
  [21, 9], // 철 광맥
  [22, 10], // 수정 덩어리
]);
export const NODE2_FRAMES = 11;

/** 그림 열쇠·칸 (nodes.png 번호로) */
export function nodeTexture(frame: number): { key: 'nodes' | 'nodes2'; frame: number } {
  const big = NODE_BIG.get(frame);
  return big === undefined ? { key: 'nodes', frame } : { key: 'nodes2', frame: big };
}
