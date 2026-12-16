import { describe, it, expect } from 'vitest';
import { addDays, pickRate, fetchWindows, fetchRates, NbpApiError, type NbpRate } from './nbp';

const RATES: NbpRate[] = [
  { date: '2026-12-01', mid: '4.4522' },
  { date: '2026-11-09', mid: '4.3873' },
  { date: '2026-11-10', mid: '4.3895' },
  { date: '2026-11-12', mid: '4.4018' },
  { date: '2026-11-13', mid: '4.4070' },
  { date: '2026-12-04', mid: '4.4490' },
  { date: '2026-12-07', mid: '4.4395' },
];

describe('addDays', () => {
  it('dodaje i odejmuje dni, także przez granicę miesiąca i roku', () => {
    expect(addDays('2026-12-01', -7)).toBe('2026-11-24');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('pickRate', () => {
  it('kurs z dnia transakcji', () => {
    expect(pickRate(RATES, '2026-12-01')).toEqual({ date: '2026-12-01', mid: '4.4522' });
  });
  it('sobota i niedziela → kurs z piątku', () => {
    expect(pickRate(RATES, '2026-12-05')?.date).toBe('2026-12-04');
    expect(pickRate(RATES, '2026-12-06')?.date).toBe('2026-12-04');
  });
  it('święto (11.11) → kurs z dnia poprzedniego', () => {
    expect(pickRate(RATES, '2026-11-11')?.date).toBe('2026-11-10');
  });
  it('dokładnie 7 dni wstecz jest jeszcze OK', () => {
    expect(pickRate(RATES, '2026-11-20')?.date).toBe('2026-11-13');
  });
  it('8 dni wstecz → brak kursu', () => {
    expect(pickRate(RATES, '2026-11-21')).toBeNull();
  });
  it('nie bierze kursu z przyszłości', () => {
    expect(pickRate(RATES, '2026-11-08')).toBeNull();
  });
  it('pusta lista → brak kursu', () => {
    expect(pickRate([], '2026-12-01')).toBeNull();
  });
});

describe('fetchWindows', () => {
  it('jedna data → zakres od 7 dni wcześniej', () => {
    expect(fetchWindows(['2026-12-10'])).toEqual([{ start: '2026-12-03', end: '2026-12-10' }]);
  });
  it('kilka bliskich dat → jeden zakres', () => {
    expect(fetchWindows(['2026-12-10', '2026-12-01', '2026-12-05'])).toEqual([
      { start: '2026-11-24', end: '2026-12-10' },
    ]);
  });
  it('ponad 93 dni → kilka zakresów po max 93 dni, bez dziur', () => {
    expect(fetchWindows(['2026-06-15', '2026-12-10'])).toEqual([
      { start: '2026-06-08', end: '2026-09-08' },
      { start: '2026-09-09', end: '2026-12-10' },
    ]);
  });
  it('brak dat → brak zapytań', () => {
    expect(fetchWindows([])).toEqual([]);
  });
});

function fakeFetch(status: number, body: unknown = '') {
  const calls: string[] = [];
  const fn = async (url: string) => {
    calls.push(url);
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return { fn: fn as unknown as typeof fetch, calls };
}

describe('fetchRates', () => {
  it('200 → kursy z mid jako string', async () => {
    const { fn, calls } = fakeFetch(200, {
      table: 'A', code: 'EUR',
      rates: [{ no: '233/A/NBP/2026', effectiveDate: '2026-12-01', mid: 4.4522 }],
    });
    const rates = await fetchRates('EUR', '2026-11-24', '2026-12-01', fn);
    expect(rates).toEqual([{ date: '2026-12-01', mid: '4.4522' }]);
    expect(calls[0]).toBe('https://api.nbp.pl/api/exchangerates/rates/a/eur/2026-11-24/2026-12-01/?format=json');
  });

  it('404 → brak notowań, to nie błąd', async () => {
    const { fn } = fakeFetch(404, '404 NotFound - Brak danych');
    await expect(fetchRates('EUR', '2026-12-12', '2026-12-13', fn)).resolves.toEqual([]);
  });

  it('500 → NbpApiError', async () => {
    const { fn } = fakeFetch(500);
    await expect(fetchRates('USD', '2026-12-01', '2026-12-10', fn)).rejects.toBeInstanceOf(NbpApiError);
  });

  it('brak sieci → NbpApiError', async () => {
    const fn = (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch;
    await expect(fetchRates('USD', '2026-12-01', '2026-12-10', fn)).rejects.toBeInstanceOf(NbpApiError);
  });
});
