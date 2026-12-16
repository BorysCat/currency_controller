import { describe, it, expect } from 'vitest';
import { demoFetch, failingFetch, DEMO_RANGE } from './demo';
import { fetchRates, NbpApiError } from './nbp';

describe('tryb demo', () => {
  it('zapisane dane obejmują zakres demo', () => {
    expect(DEMO_RANGE).toEqual({ start: '2026-08-25', end: '2026-12-16' });
  });

  it('demoFetch zwraca zapisane notowania z zakresu, jak prawdziwe API', async () => {
    const rates = await fetchRates('EUR', '2026-11-24', '2026-12-01', demoFetch);
    expect(rates.map((r) => r.date)).toEqual([
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-30',
      '2026-12-01',
    ]);
    expect(rates.at(-1)).toEqual({ date: '2026-12-01', mid: '4.4522' });
  });

  it('demoFetch: zakres bez notowań → 404 → pusta lista (brak kursu, nie awaria)', async () => {
    await expect(fetchRates('USD', '2026-12-12', '2026-12-13', demoFetch)).resolves.toEqual([]);
    await expect(fetchRates('USD', '2026-01-01', '2026-01-31', demoFetch)).resolves.toEqual([]);
  });

  it('failingFetch: symulowana awaria → NbpApiError', async () => {
    await expect(fetchRates('EUR', '2026-12-01', '2026-12-10', failingFetch)).rejects.toBeInstanceOf(NbpApiError);
  });
});
