import type { Settlement, Transaction } from './ledger';
import { formatPln, formatRate } from './money';

export const EXPORT_HEADER =
  'date;amount;currency;category;description;rate;rate_date;amount_pln;status';

/**
 * Eksport transakcji do CSV (separator ";", kropka dziesiętna):
 * dane z importu + kurs, data notowania, kwota PLN i status rozliczenia.
 * Nierozliczone mają puste pola kursu i kwoty PLN.
 */
export function toCsv(items: { tx: Transaction; settlement: Settlement }[]): string {
  const lines = items.map(({ tx, settlement: s }) => {
    const base = [tx.date, formatPln(tx.amount), tx.currency, tx.category, tx.description];
    const settled =
      s.status === 'rozliczona'
        ? [formatRate(s.rate), s.rateDate, formatPln(s.pln), 'rozliczona']
        : ['', '', '', 'nierozliczona'];
    return [...base, ...settled].join(';');
  });
  return [EXPORT_HEADER, ...lines].join('\n') + '\n';
}
