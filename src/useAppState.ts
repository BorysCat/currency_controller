import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CsvRow } from './lib/csv';
import { demoFetch, failingFetch } from './lib/demo';
import {
  addRates,
  deserialize,
  emptyRateStore,
  FOREIGN_CURRENCIES,
  missingDates,
  serialize,
  settleWith,
  STORAGE_KEY,
  summarize,
  type AppState,
  type Settlement,
  type Summary,
  type Transaction,
} from './lib/ledger';
import { fetchRates, fetchWindows, NbpApiError, type ForeignCurrency } from './lib/nbp';

export type FetchStatus =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'error'; message: string };

type FetchJob = { currency: ForeignCurrency; range: { start: string; end: string } };

/** Źródło kursów: prawdziwe API NBP albo tryb demonstracyjny (zapisana odpowiedź NBP lub symulowana awaria). */
export type RateSource = 'nbp' | 'demo' | 'awaria';

const SOURCE_KEY = 'kontroler-wydatkow:zrodlo-kursow';
const FETCH_BY_SOURCE: Record<RateSource, typeof fetch> = {
  nbp: (input, init) => fetch(input, init),
  demo: demoFetch,
  awaria: failingFetch,
};

function loadSource(): RateSource {
  try {
    const saved = localStorage.getItem(SOURCE_KEY);
    return saved === 'demo' || saved === 'awaria' ? saved : 'nbp';
  } catch {
    return 'nbp';
  }
}

export interface Item {
  tx: Transaction;
  settlement: Settlement;
}

function loadState(): AppState {
  try {
    return deserialize(localStorage.getItem(STORAGE_KEY));
  } catch {
    return deserialize(null);
  }
}

/**
 * Cały stan aplikacji: transakcje, budżet, pamięć kursów.
 * - wczytuje stan z localStorage przy starcie i zapisuje po każdej zmianie,
 * - sam dopobiera brakujące kursy z NBP; przy awarii czeka na retry(),
 * - zwraca transakcje z rozliczeniem i gotowe podsumowanie.
 */
export function useAppState() {
  const [state, setState] = useState<AppState>(loadState);
  const [error, setError] = useState<string | null>(null);
  const [source, setSourceState] = useState<RateSource>(loadSource);
  const busy = useRef(false);
  // Zmieniany przy zmianie źródła kursów: wyniki pobierania rozpoczętego wcześniej są odrzucane.
  const generation = useRef(0);
  // Zwiększany po każdym zakończonym pobieraniu, żeby sprawdzić, czy w międzyczasie
  // (np. przez nowy import) nie pojawiły się kolejne daty do pobrania.
  const [fetchRound, setFetchRound] = useState(0);

  // Zapis po każdej zmianie stanu.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serialize(state));
    } catch {
      // Brak miejsca lub zablokowany localStorage: aplikacja działa dalej bez zapisu.
    }
  }, [state]);

  // Zakresy dat do pobrania z NBP, wyliczane z aktualnych transakcji i pamięci kursów.
  const jobs: FetchJob[] = useMemo(() => {
    const missing = missingDates(state.transactions, state.rates);
    return FOREIGN_CURRENCIES.flatMap((currency) =>
      fetchWindows(missing[currency]).map((range) => ({ currency, range })),
    );
  }, [state.transactions, state.rates]);

  // Dopobieranie brakujących kursów. Przy błędzie nie ponawiamy samoczynnie (czekamy na retry).
  useEffect(() => {
    if (error !== null || busy.current || jobs.length === 0) return;
    busy.current = true;
    const gen = generation.current;
    const fetchFn = FETCH_BY_SOURCE[source];
    (async () => {
      try {
        for (const { currency, range } of jobs) {
          const rates = await fetchRates(currency, range.start, range.end, fetchFn);
          if (generation.current !== gen) return; // źródło kursów zmienione w trakcie
          // Każdy udany zakres zapisujemy od razu, żeby awaria w połowie nie traciła wyników.
          setState((s) => ({ ...s, rates: addRates(s.rates, currency, range, rates) }));
        }
      } catch (e) {
        if (generation.current !== gen) return;
        setError(e instanceof NbpApiError ? e.message : 'Nieznany błąd pobierania kursów');
      } finally {
        busy.current = false;
        setFetchRound((n) => n + 1);
      }
    })();
  }, [jobs, error, fetchRound, source]);

  const status: FetchStatus =
    error !== null ? { state: 'error', message: error } : jobs.length > 0 ? { state: 'loading' } : { state: 'idle' };

  const items: Item[] = useMemo(
    () => state.transactions.map((tx) => ({ tx, settlement: settleWith(tx, state.rates) })),
    [state.transactions, state.rates],
  );

  const summary: Summary = useMemo(() => summarize(items, state.budget), [items, state.budget]);

  const importRows = useCallback((rows: CsvRow[]) => {
    const added = rows.map((row) => ({ ...row, id: crypto.randomUUID() }));
    setState((s) => ({ ...s, transactions: [...s.transactions, ...added] }));
  }, []);

  const updateTransaction = useCallback((id: string, row: CsvRow) => {
    setState((s) => ({
      ...s,
      transactions: s.transactions.map((t) => (t.id === id ? { ...row, id } : t)),
    }));
  }, []);

  const deleteTransaction = useCallback((id: string) => {
    setState((s) => ({ ...s, transactions: s.transactions.filter((t) => t.id !== id) }));
  }, []);

  const setBudget = useCallback((budget: bigint | null) => {
    setState((s) => ({ ...s, budget }));
  }, []);

  /**
   * Zmiana źródła kursów. Pamięć kursów jest czyszczona, żeby kursy (i informacje
   * „brak notowania”) z jednego źródła nie mieszały się z drugim; wszystko pobiera się od nowa.
   */
  const setSource = useCallback((next: RateSource) => {
    generation.current++;
    setSourceState(next);
    setError(null);
    setState((s) => ({ ...s, rates: emptyRateStore() }));
    try {
      localStorage.setItem(SOURCE_KEY, next);
    } catch {
      // bez zapisu wyboru: po odświeżeniu wróci domyślne API NBP
    }
  }, []);

  /** Ponowne pobranie po awarii API. */
  const retry = useCallback(() => setError(null), []);

  return {
    items,
    summary,
    budget: state.budget,
    status,
    source,
    setSource,
    importRows,
    updateTransaction,
    deleteTransaction,
    setBudget,
    retry,
  };
}
