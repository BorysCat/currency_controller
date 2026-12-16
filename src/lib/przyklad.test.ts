import { describe, it, expect } from 'vitest';
import text from '../../przyklad.csv?raw';
import { parseCsv } from './csv';
import { DEMO_RANGE, demoFetch } from './demo';
import { addRates, emptyRateStore, FOREIGN_CURRENCIES, missingDates, settleWith, summarize, type Transaction } from './ledger';
import { formatPln } from './money';
import { fetchRates, fetchWindows } from './nbp';

// Sprawdza plik przyklad.csv dołączony do repozytorium: to, co opisuje README,
// jest tu policzone automatycznie (import + rozliczenie w trybie demo).

const TODAY = '2026-12-16';

describe('przyklad.csv', () => {
  const { valid, errors } = parseCsv(text, TODAY);

  it('9 poprawnych wierszy i 10 błędnych, każdy z przyczyną', () => {
    expect(valid).toHaveLength(9);
    expect(errors.map((e) => e.line)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(errors.every((e) => e.reason.length > 0)).toBe(true);
  });

  it('w trybie demo: 8 rozliczonych, 1 nierozliczona (spoza okresu demo), suma 5742.50 PLN, budżet 5000 przekroczony o 742.50', async () => {
    const txs: Transaction[] = valid.map((row, i) => ({ ...row, id: String(i) }));
    let store = emptyRateStore();
    const missing = missingDates(txs, store);
    for (const currency of FOREIGN_CURRENCIES) {
      for (const range of fetchWindows(missing[currency])) {
        store = addRates(store, currency, range, await fetchRates(currency, range.start, range.end, demoFetch));
      }
    }
    const items = txs.map((tx) => ({ tx, settlement: settleWith(tx, store) }));
    const summary = summarize(items, 500000n); // budżet 5000.00 PLN

    expect(DEMO_RANGE.start > '2026-06-15').toBe(true);
    expect(summary.unsettled).toBe(1);
    expect(summary.complete).toBe(false);
    expect(formatPln(summary.total)).toBe('5742.50');
    // 12.50 EUR × 4.4788 = 55.985 → 55.99 (połówka w górę); 0.01 USD × 3.8449 → 0.04
    expect(items.map((i) => (i.settlement.status === 'rozliczona' ? formatPln(i.settlement.pln) : '-'))).toEqual([
      '445.22', '120.00', '189.36', '55.99', '312.79', '250.00', '4369.10', '0.04', '-',
    ]);
    expect(summary.over).toBe(true);
    expect(formatPln(-summary.balance!)).toBe('742.50');
  });
});
