import type { Currency } from './csv';

export type ForeignCurrency = Exclude<Currency, 'PLN'>;

export interface NbpRate {
  date: string;
  mid: string;
}

export class NbpApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'NbpApiError';
    this.status = status;
  }
}

const API_URL = 'https://api.nbp.pl/api/exchangerates/rates/a';
export const MAX_DAYS_BACK = 7;
const MAX_RANGE_DAYS = 93;
const TIMEOUT_MS = 10_000;

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function pickRate(rates: NbpRate[], date: string): NbpRate | null {
  const earliest = addDays(date, -MAX_DAYS_BACK);
  let best: NbpRate | null = null;
  for (const rate of rates) {
    if (rate.date > date || rate.date < earliest) continue;
    if (!best || rate.date > best.date) best = rate;
  }
  return best;
}

export function fetchWindows(dates: string[]): { start: string; end: string }[] {
  if (dates.length === 0) return [];
  const sorted = [...dates].sort();
  const last = sorted[sorted.length - 1];
  const windows: { start: string; end: string }[] = [];

  let start = addDays(sorted[0], -MAX_DAYS_BACK);
  while (start <= last) {
    const maxEnd = addDays(start, MAX_RANGE_DAYS - 1);
    const end = maxEnd < last ? maxEnd : last;
    windows.push({ start, end });
    start = addDays(end, 1);
  }
  return windows;
}

interface NbpResponse {
  rates: { effectiveDate: string; mid: number }[];
}

function isNbpResponse(data: unknown): data is NbpResponse {
  if (typeof data !== 'object' || data === null) return false;
  const rates = (data as { rates?: unknown }).rates;
  return (
    Array.isArray(rates) &&
    rates.every((r) => typeof r?.effectiveDate === 'string' && typeof r?.mid === 'number')
  );
}

export async function fetchRates(
  currency: ForeignCurrency,
  start: string,
  end: string,
  fetchFn: typeof fetch = fetch,
): Promise<NbpRate[]> {
  const url = `${API_URL}/${currency.toLowerCase()}/${start}/${end}/?format=json`;

  let response: Response;
  try {
    response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    throw new NbpApiError(`Brak połączenia z API NBP (${(e as Error).message})`);
  }

  if (response.status === 404) return [];
  if (!response.ok) {
    throw new NbpApiError(`API NBP zwróciło błąd ${response.status}`, response.status);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new NbpApiError('Niepoprawna odpowiedź API NBP (to nie jest JSON)');
  }
  if (!isNbpResponse(data)) {
    throw new NbpApiError('Niepoprawna odpowiedź API NBP (nieoczekiwany format)');
  }

  return data.rates.map((r) => ({ date: r.effectiveDate, mid: String(r.mid) }));
}
