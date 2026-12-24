// 아직 화면에 알리지 못한 아침 출하 정산 (안내용 — 골드·출하함은 경제 저장이 원본, 서버를 다시 켜면 사라짐).
// 접속이 아니라 캐릭터마다: 화면이 준비되기 전에 다른 접속으로 바뀌거나 맵을 떠나는 사이 정산돼도 다음 접속의 hello에서 알림
import type { ShipReportMessage } from '@mmo/shared';

export type SoldLine = ShipReportMessage['entries'][number];

/** 캐릭터 → "넣은 날:물건" → 팔린 것 */
const waiting = new Map<string, Map<string, SoldLine>>();

/** 넣은 날·물건으로 적음: 저장되기 전에 접속이 바뀌어 같은 출하를 다시 정산해도 두 번 세지 않음 */
export function addShipReport(characterId: string, day: number, line: SoldLine) {
  let mine = waiting.get(characterId);
  if (!mine) waiting.set(characterId, (mine = new Map()));
  mine.set(`${day}:${line.itemId}`, line);
}

/** 알릴 것을 꺼냄 (물건마다 합침). 없으면 null */
export function takeShipReport(characterId: string): Omit<ShipReportMessage, 'late'> | null {
  const mine = waiting.get(characterId);
  if (!mine) return null;
  waiting.delete(characterId);
  const sold = new Map<string, SoldLine>();
  for (const e of mine.values()) {
    const s = sold.get(e.itemId) ?? { itemId: e.itemId, quantity: 0, value: 0 };
    s.quantity += e.quantity;
    s.value += e.value;
    sold.set(e.itemId, s);
  }
  const entries = [...sold.values()];
  return { gold: entries.reduce((sum, e) => sum + e.value, 0), entries };
}

/** 없던 일이 됨: 끝내 저장하지 못했거나 운영자가 스냅샷으로 되돌림 */
export const forgetShipReport = (characterId: string) => void waiting.delete(characterId);
