import eur from '../demo/nbp-eur.json';
import usd from '../demo/nbp-usd.json';

/**
 * Tryb demonstracyjny: zapisane prawdziwe odpowiedzi API NBP (tabela A, EUR i USD),
 * pobrane 16.12.2026 dla zakresu 25.08.2026–16.12.2026.
 * demoFetch udaje API NBP: dla zakresu dat zwraca 200 z notowaniami albo 404 „Brak danych”,
 * tak jak prawdziwe API. Dzięki temu reszta aplikacji działa bez zmian.
 */

interface SavedResponse {
  table: string;
  currency: string;
  code: string;
  rates: { no: string; effectiveDate: string; mid: number }[];
}

const SAVED: Record<string, SavedResponse> = { eur, usd };

export const DEMO_RANGE = {
  start: eur.rates[0].effectiveDate,
  end: eur.rates[eur.rates.length - 1].effectiveDate,
};

const URL_PATTERN = /\/rates\/a\/([a-z]{3})\/(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2})\//;

export const demoFetch: typeof fetch = async (input) => {
  const match = URL_PATTERN.exec(String(input));
  const saved = match ? SAVED[match[1]] : undefined;
  if (!match || !saved) return new Response('400 BadRequest', { status: 400 });

  const [, , start, end] = match;
  const rates = saved.rates.filter((r) => r.effectiveDate >= start && r.effectiveDate <= end);
  if (rates.length === 0) return new Response('404 NotFound - Not Found - Brak danych', { status: 404 });

  return new Response(JSON.stringify({ ...saved, rates }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

/** Symulacja awarii API: każde zapytanie kończy się błędem sieci. */
export const failingFetch: typeof fetch = async () => {
  throw new TypeError('symulowana awaria, tryb demo');
};
