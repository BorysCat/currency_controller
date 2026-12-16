import { describe, it, expect } from 'vitest';
import { toCsv, EXPORT_HEADER } from './export';
import { settle, type Transaction } from './ledger';

const tx = (p: Partial<Transaction>): Transaction => ({
  id: '1',
  date: '2026-12-01',
  amount: 10000n,
  currency: 'EUR',
  category: 'Podróże',
  description: 'Hotel',
  ...p,
});

describe('toCsv', () => {
  it('przykład z zadania + nierozliczona: kwoty, kurs, data notowania, status', () => {
    const a = tx({ id: 'a' });
    const b = tx({ id: 'b', date: '2026-12-02', amount: 12000n, currency: 'PLN', category: 'Jedzenie', description: '' });
    const c = tx({ id: 'c', date: '2026-12-03', amount: 999n, currency: 'USD', category: 'Inne', description: 'x' });
    const csv = toCsv([
      { tx: a, settlement: settle(a, [{ date: '2026-12-01', mid: '4.12345' }]) },
      { tx: b, settlement: settle(b, null) },
      { tx: c, settlement: settle(c, null) },
    ]);
    expect(csv).toBe(
      [
        EXPORT_HEADER,
        '2026-12-01;100.00;EUR;Podróże;Hotel;4.12345;2026-12-01;412.35;rozliczona',
        '2026-12-02;120.00;PLN;Jedzenie;;1;2026-12-02;120.00;rozliczona',
        '2026-12-03;9.99;USD;Inne;x;;;;nierozliczona',
      ].join('\n') + '\n',
    );
  });

  it('kurs z NBP zawsze z 4 miejscami po przecinku', () => {
    const t = tx({});
    const csv = toCsv([{ tx: t, settlement: settle(t, [{ date: '2026-12-01', mid: '4.273' }]) }]);
    expect(csv).toContain(';4.2730;');
  });

  it('pusta lista → sam nagłówek', () => {
    expect(toCsv([])).toBe(EXPORT_HEADER + '\n');
  });
});
