import { describe, it, expect } from 'vitest';
import {
  settle,
  settleWith,
  summarize,
  addRates,
  ratesFor,
  missingDates,
  emptyRateStore,
  emptyState,
  serialize,
  deserialize,
  type Transaction,
  type RateStore,
} from './ledger';
import type { NbpRate } from './nbp';
import { parseAmount, formatPln } from './money';

const tx = (p: Partial<Transaction> = {}): Transaction => ({
  id: '1',
  date: '2026-12-01',
  amount: 10000n,
  currency: 'EUR',
  category: 'Podróże',
  description: '',
  ...p,
});

const item = (t: Transaction, rates: NbpRate[] | null) => ({ tx: t, settlement: settle(t, rates) });

describe('settle', () => {
  it('PLN → kurs 1, data notowania = data transakcji, bez pobierania kursów', () => {
    expect(settle(tx({ currency: 'PLN', amount: 12000n }), null)).toEqual({
      status: 'rozliczona',
      rate: '1',
      rateDate: '2026-12-01',
      pln: 12000n,
    });
  });

  it('EUR z kursem z dnia transakcji', () => {
    expect(settle(tx(), [{ date: '2026-12-01', mid: '4.12345' }])).toEqual({
      status: 'rozliczona',
      rate: '4.12345',
      rateDate: '2026-12-01',
      pln: 41235n,
    });
  });

  it('niedziela → kurs z piątku', () => {
    const s = settle(tx({ date: '2026-12-06' }), [{ date: '2026-12-04', mid: '4.4490' }]);
    expect(s).toMatchObject({ status: 'rozliczona', rateDate: '2026-12-04', pln: 44490n });
  });

  it('brak notowania w 7 dniach → nierozliczona', () => {
    const s = settle(tx(), [{ date: '2026-11-20', mid: '4.40' }]);
    expect(s.status).toBe('nierozliczona');
    if (s.status === 'nierozliczona') expect(s.reason).toMatch(/brak kursu/i);
  });

  it('kursy niepobrane (np. awaria API) → nierozliczona', () => {
    const s = settle(tx(), null);
    expect(s.status).toBe('nierozliczona');
    if (s.status === 'nierozliczona') expect(s.reason).toMatch(/nie pobrano/i);
  });
});

describe('pamięć kursów', () => {
  const window = { start: '2026-11-24', end: '2026-12-01' };
  const rates = [{ date: '2026-12-01', mid: '4.4522' }];

  it('pusta pamięć → kursy niepobrane', () => {
    expect(ratesFor(emptyRateStore(), 'EUR', '2026-12-01')).toBeNull();
  });

  it('zwraca kursy tylko gdy pobrany zakres obejmuje całe 7 dni wstecz', () => {
    const store = addRates(emptyRateStore(), 'EUR', window, rates);
    expect(ratesFor(store, 'EUR', '2026-12-01')).toEqual(rates);
    expect(ratesFor(store, 'EUR', '2026-11-28')).toBeNull(); // potrzeba od 21.11
    expect(ratesFor(store, 'USD', '2026-12-01')).toBeNull(); // inna waluta
  });

  it('pusty wynik z NBP (404) też jest zapamiętany jako pobrany', () => {
    const store = addRates(emptyRateStore(), 'EUR', window, []);
    expect(ratesFor(store, 'EUR', '2026-12-01')).toEqual([]);
    expect(settleWith(tx(), store).status).toBe('nierozliczona');
  });

  it('łączy sąsiednie zakresy (zapytania po 93 dni)', () => {
    let store = addRates(emptyRateStore(), 'EUR', { start: '2026-06-08', end: '2026-09-08' }, []);
    store = addRates(store, 'EUR', { start: '2026-09-09', end: '2026-12-10' }, []);
    expect(store.EUR.covered).toEqual([{ start: '2026-06-08', end: '2026-12-10' }]);
    expect(ratesFor(store, 'EUR', '2026-09-10')).not.toBeNull();
  });

  it('nie zmienia oryginału i nie dubluje notowań', () => {
    const empty = emptyRateStore();
    const once = addRates(empty, 'EUR', window, rates);
    const twice = addRates(once, 'EUR', window, rates);
    expect(empty.EUR.rates).toEqual([]);
    expect(twice.EUR.rates).toHaveLength(1);
  });

  it('settleWith: PLN działa bez kursów, EUR korzysta z pamięci', () => {
    const store = addRates(emptyRateStore(), 'EUR', window, rates);
    expect(settleWith(tx({ currency: 'PLN' }), emptyRateStore()).status).toBe('rozliczona');
    expect(settleWith(tx(), store)).toMatchObject({ status: 'rozliczona', pln: 44522n });
  });

  it('missingDates: tylko EUR/USD, bez powtórzeń, bez już pobranych', () => {
    const store: RateStore = addRates(emptyRateStore(), 'EUR', window, rates);
    const txs = [
      tx({ id: 'a', date: '2026-12-01', currency: 'EUR' }),
      tx({ id: 'b', date: '2026-12-01', currency: 'EUR' }),
      tx({ id: 'c', date: '2026-12-05', currency: 'USD' }),
      tx({ id: 'd', date: '2026-12-03', currency: 'USD' }),
      tx({ id: 'e', date: '2026-12-02', currency: 'PLN' }),
    ];
    expect(missingDates(txs, store)).toEqual({ EUR: [], USD: ['2026-12-03', '2026-12-05'] });
  });
});

describe('summarize', () => {
  it('przykład z zadania: 100 EUR × 4,12345 + 120 PLN, budżet 500 PLN', () => {
    const items = [
      item(tx({ id: 'a' }), [{ date: '2026-12-01', mid: '4.12345' }]),
      item(tx({ id: 'b', currency: 'PLN', amount: 12000n, category: 'Jedzenie' }), null),
    ];
    const s = summarize(items, parseAmount('500'));
    expect(formatPln(s.total)).toBe('532.35');
    expect(s.over).toBe(true);
    expect(formatPln(-s.balance!)).toBe('32.35');
    expect(s.complete).toBe(true);
    expect(s.unsettled).toBe(0);
  });

  it('w budżecie → dodatnie saldo', () => {
    const s = summarize([item(tx({ currency: 'PLN', amount: 12000n }), null)], parseAmount('500'));
    expect(s.balance).toBe(38000n);
    expect(s.over).toBe(false);
  });

  it('sumuje zaokrąglone wyniki, nie zaokrągla sumy', () => {
    const rate = [{ date: '2026-12-01', mid: '4.125' }];
    const s = summarize(
      [item(tx({ id: 'a', amount: 100n }), rate), item(tx({ id: 'b', amount: 100n }), rate)],
      null,
    );
    expect(s.total).toBe(826n);
  });

  it('nierozliczona jest wyłączona z sumy i oznacza podsumowanie jako niepełne', () => {
    const s = summarize(
      [item(tx({ id: 'a', currency: 'PLN', amount: 12000n, category: 'Jedzenie' }), null), item(tx({ id: 'b' }), null)],
      parseAmount('500'),
    );
    expect(s.total).toBe(12000n);
    expect(s.unsettled).toBe(1);
    expect(s.complete).toBe(false);
    expect(s.categories.find((c) => c.category === 'Podróże')).toEqual({
      category: 'Podróże',
      total: 0n,
      count: 1,
      unsettled: 1,
    });
  });

  it('bez budżetu → brak salda', () => {
    const s = summarize([item(tx({ currency: 'PLN' }), null)], null);
    expect(s.balance).toBeNull();
    expect(s.over).toBe(false);
  });

  it('grupuje kategorie i sortuje od największej', () => {
    const s = summarize(
      [
        item(tx({ id: 'a', currency: 'PLN', amount: 1000n, category: 'Jedzenie' }), null),
        item(tx({ id: 'b', currency: 'PLN', amount: 5000n, category: 'Transport' }), null),
        item(tx({ id: 'c', currency: 'PLN', amount: 2500n, category: 'Jedzenie' }), null),
      ],
      null,
    );
    expect(s.categories).toEqual([
      { category: 'Transport', total: 5000n, count: 1, unsettled: 0 },
      { category: 'Jedzenie', total: 3500n, count: 2, unsettled: 0 },
    ]);
  });

  it('pusta lista → zero, podsumowanie pełne', () => {
    const s = summarize([], parseAmount('500'));
    expect(s.total).toBe(0n);
    expect(s.balance).toBe(50000n);
    expect(s.complete).toBe(true);
  });
});

describe('zapis do localStorage', () => {
  it('zapisuje i odczytuje stan, kwoty dalej są bigint', () => {
    const state = {
      transactions: [tx({ description: 'Hotel' })],
      budget: 50000n,
      rates: addRates(emptyRateStore(), 'EUR', { start: '2026-11-24', end: '2026-12-01' }, [
        { date: '2026-12-01', mid: '4.4522' },
      ]),
    };
    const restored = deserialize(serialize(state));
    expect(restored).toEqual(state);
    expect(typeof restored.transactions[0].amount).toBe('bigint');
  });

  it('brak danych lub uszkodzone dane → pusty stan', () => {
    expect(deserialize(null)).toEqual(emptyState());
    expect(deserialize('to nie jest JSON')).toEqual(emptyState());
    expect(deserialize('{"version":99}')).toEqual(emptyState());
  });

  it('pomija uszkodzone transakcje, zostawia poprawne', () => {
    const good = JSON.parse(serialize({ ...emptyState(), transactions: [tx()] })).transactions[0];
    const text = JSON.stringify({
      version: 1,
      transactions: [good, { ...good, id: '2', amount: 'abc' }, { ...good, id: '3', currency: 'GBP' }],
      budget: null,
    });
    const restored = deserialize(text);
    expect(restored.transactions.map((t) => t.id)).toEqual(['1']);
    expect(restored.rates).toEqual(emptyRateStore());
  });
});
