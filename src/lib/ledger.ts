import { CURRENCIES, type Currency, type CsvRow } from './csv';
import { convert } from './money';
import { addDays, pickRate, MAX_DAYS_BACK, type ForeignCurrency, type NbpRate } from './nbp';

// ---------- Typy ----------

export interface Transaction extends CsvRow {
  id: string;
}

export type Settlement =
  | { status: 'rozliczona'; rate: string; rateDate: string; pln: bigint }
  | { status: 'nierozliczona'; reason: string };

export interface DateRange {
  start: string;
  end: string;
}

/** Pobrane notowania jednej waluty i zakresy dat, o które już pytaliśmy NBP. */
export interface CurrencyRates {
  rates: NbpRate[];
  covered: DateRange[];
}

export type RateStore = Record<ForeignCurrency, CurrencyRates>;

export const FOREIGN_CURRENCIES: readonly ForeignCurrency[] = ['EUR', 'USD'];

export interface CategorySummary {
  category: string;
  total: bigint;
  count: number;
  unsettled: number;
}

export interface Summary {
  total: bigint;
  budget: bigint | null;
  /** budżet − suma; ujemne = przekroczenie; null gdy brak budżetu */
  balance: bigint | null;
  over: boolean;
  unsettled: number;
  complete: boolean;
  categories: CategorySummary[];
}

export interface AppState {
  transactions: Transaction[];
  budget: bigint | null;
  rates: RateStore;
}

// ---------- Rozliczenie ----------

/**
 * Rozlicza transakcję. PLN ma kurs 1. Dla EUR/USD `rates` to pobrane notowania
 * albo null, gdy kursów nie pobrano (np. awaria API).
 */
export function settle(tx: Transaction, rates: NbpRate[] | null): Settlement {
  if (tx.currency === 'PLN') {
    return { status: 'rozliczona', rate: '1', rateDate: tx.date, pln: tx.amount };
  }
  if (rates === null) {
    return { status: 'nierozliczona', reason: 'Kursu nie pobrano (spróbuj ponownie)' };
  }
  const rate = pickRate(rates, tx.date);
  if (!rate) {
    return {
      status: 'nierozliczona',
      reason: `Brak kursu NBP z dnia transakcji ani ${MAX_DAYS_BACK} dni wcześniej`,
    };
  }
  return { status: 'rozliczona', rate: rate.mid, rateDate: rate.date, pln: convert(tx.amount, rate.mid) };
}

/** Rozlicza transakcję na podstawie pamięci kursów. */
export function settleWith(tx: Transaction, store: RateStore): Settlement {
  if (tx.currency === 'PLN') return settle(tx, null);
  return settle(tx, ratesFor(store, tx.currency, tx.date));
}

// ---------- Pamięć kursów ----------

export function emptyRateStore(): RateStore {
  return { EUR: { rates: [], covered: [] }, USD: { rates: [], covered: [] } };
}

/**
 * Notowania waluty, jeśli pobrany zakres obejmuje datę transakcji i 7 dni przed nią.
 * null = trzeba dopiero pobrać.
 */
export function ratesFor(store: RateStore, currency: ForeignCurrency, date: string): NbpRate[] | null {
  const from = addDays(date, -MAX_DAYS_BACK);
  const entry = store[currency];
  const covered = entry.covered.some((r) => r.start <= from && r.end >= date);
  return covered ? entry.rates : null;
}

/** Łączy nakładające się i sąsiadujące zakresy dat. */
function mergeRanges(ranges: DateRange[]): DateRange[] {
  const sorted = [...ranges].sort((a, b) => a.start.localeCompare(b.start));
  const merged: DateRange[] = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && r.start <= addDays(last.end, 1)) {
      if (r.end > last.end) last.end = r.end;
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

/** Zwraca nową pamięć z dopisanymi notowaniami dla pobranego zakresu (oryginał bez zmian). */
export function addRates(
  store: RateStore,
  currency: ForeignCurrency,
  range: DateRange,
  rates: NbpRate[],
): RateStore {
  const byDate = new Map(store[currency].rates.map((r) => [r.date, r]));
  for (const r of rates) byDate.set(r.date, r);
  return {
    ...store,
    [currency]: {
      rates: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
      covered: mergeRanges([...store[currency].covered, range]),
    },
  };
}

/** Daty transakcji EUR/USD, dla których trzeba jeszcze pobrać kursy (bez powtórzeń, posortowane). */
export function missingDates(txs: Transaction[], store: RateStore): Record<ForeignCurrency, string[]> {
  const result: Record<ForeignCurrency, Set<string>> = { EUR: new Set(), USD: new Set() };
  for (const tx of txs) {
    if (tx.currency === 'PLN') continue;
    if (ratesFor(store, tx.currency, tx.date) === null) result[tx.currency].add(tx.date);
  }
  return { EUR: [...result.EUR].sort(), USD: [...result.USD].sort() };
}

// ---------- Podsumowanie ----------

/** Suma rozliczonych (z zaokrąglonych kwot), saldo względem budżetu i podsumowanie kategorii. */
export function summarize(
  items: { tx: Transaction; settlement: Settlement }[],
  budget: bigint | null,
): Summary {
  let total = 0n;
  let unsettled = 0;
  const categories = new Map<string, CategorySummary>();

  for (const { tx, settlement } of items) {
    const cat = categories.get(tx.category) ?? { category: tx.category, total: 0n, count: 0, unsettled: 0 };
    cat.count++;
    if (settlement.status === 'rozliczona') {
      total += settlement.pln;
      cat.total += settlement.pln;
    } else {
      unsettled++;
      cat.unsettled++;
    }
    categories.set(tx.category, cat);
  }

  const balance = budget === null ? null : budget - total;
  return {
    total,
    budget,
    balance,
    over: balance !== null && balance < 0n,
    unsettled,
    complete: unsettled === 0,
    categories: [...categories.values()].sort((a, b) =>
      a.total === b.total ? a.category.localeCompare(b.category, 'pl') : a.total > b.total ? -1 : 1,
    ),
  };
}

// ---------- Zapis w localStorage ----------

export const STORAGE_KEY = 'kontroler-wydatkow';
const STORAGE_VERSION = 1;

export function emptyState(): AppState {
  return { transactions: [], budget: null, rates: emptyRateStore() };
}

/** Stan → JSON. bigint zapisujemy jako tekst, bo JSON.stringify go nie obsługuje. */
export function serialize(state: AppState): string {
  return JSON.stringify({
    version: STORAGE_VERSION,
    transactions: state.transactions.map((t) => ({ ...t, amount: t.amount.toString() })),
    budget: state.budget === null ? null : state.budget.toString(),
    rates: state.rates,
  });
}

const isString = (v: unknown): v is string => typeof v === 'string';
const isDigits = (v: unknown): v is string => isString(v) && /^\d+$/.test(v);

function readTransaction(v: unknown): Transaction | null {
  if (typeof v !== 'object' || v === null) return null;
  const t = v as Record<string, unknown>;
  if (
    !isString(t.id) ||
    !isString(t.date) ||
    !isDigits(t.amount) ||
    !isString(t.currency) ||
    !(CURRENCIES as readonly string[]).includes(t.currency) ||
    !isString(t.category) ||
    !isString(t.description)
  ) {
    return null;
  }
  return {
    id: t.id,
    date: t.date,
    amount: BigInt(t.amount),
    currency: t.currency as Currency,
    category: t.category,
    description: t.description,
  };
}

function readCurrencyRates(v: unknown): CurrencyRates | null {
  if (typeof v !== 'object' || v === null) return null;
  const { rates, covered } = v as Record<string, unknown>;
  if (!Array.isArray(rates) || !Array.isArray(covered)) return null;
  const ratesOk = rates.every((r) => isString(r?.date) && isString(r?.mid));
  const coveredOk = covered.every((r) => isString(r?.start) && isString(r?.end));
  return ratesOk && coveredOk ? { rates, covered } : null;
}

/** JSON → stan. Brak lub uszkodzone dane dają pusty stan; złe transakcje są pomijane. */
export function deserialize(text: string | null): AppState {
  if (!text) return emptyState();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    return emptyState();
  }
  if (typeof data !== 'object' || data === null || data.version !== STORAGE_VERSION) return emptyState();

  const transactions = Array.isArray(data.transactions)
    ? data.transactions.map(readTransaction).filter((t): t is Transaction => t !== null)
    : [];
  const budget = isDigits(data.budget) ? BigInt(data.budget) : null;

  const stored = (typeof data.rates === 'object' && data.rates !== null ? data.rates : {}) as Record<string, unknown>;
  const rates = emptyRateStore();
  for (const c of FOREIGN_CURRENCIES) {
    const entry = readCurrencyRates(stored[c]);
    if (entry) rates[c] = entry;
  }

  return { transactions, budget, rates };
}
