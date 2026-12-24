// 아직 알리지 못한 출하 정산 (shipReports.ts)
import { describe, expect, it } from 'vitest';
import { addShipReport, forgetShipReport, takeShipReport } from '../src/shipReports.ts';

const potato = (quantity: number, value: number) => ({ itemId: 'potato', quantity, value });

describe('출하 정산 소식', () => {
  it('물건마다 합쳐 한 번만 꺼냄, 같은 날 같은 물건을 다시 정산해도 두 번 세지 않음', () => {
    addShipReport('a', 1, potato(3, 240));
    addShipReport('a', 1, potato(3, 240));
    addShipReport('a', 2, potato(1, 80));
    addShipReport('b', 1, potato(1, 80));
    expect(takeShipReport('a')).toEqual({ gold: 320, entries: [potato(4, 320)] });
    expect(takeShipReport('a')).toBeNull();
    expect(takeShipReport('b')).toEqual({ gold: 80, entries: [potato(1, 80)] });
  });

  it('없던 일이 되면 알리지 않음', () => {
    addShipReport('c', 1, potato(1, 80));
    forgetShipReport('c');
    expect(takeShipReport('c')).toBeNull();
  });
});
