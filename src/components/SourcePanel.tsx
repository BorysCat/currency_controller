import { DEMO_RANGE } from '../lib/demo';
import type { FetchStatus, RateSource } from '../useAppState';

interface Props {
  source: RateSource;
  status: FetchStatus;
  onSourceChange: (source: RateSource) => void;
  onRetry: () => void;
}

const LABELS: Record<RateSource, string> = {
  nbp: 'API NBP (na żywo)',
  demo: 'Demo: zapisana odpowiedź NBP',
  awaria: 'Demo: symulacja awarii API',
};

/** Wybór źródła kursów, oznaczenie trybu demo i status pobierania kursów (z przyciskiem „Ponów”). */
export function SourcePanel({ source, status, onSourceChange, onRetry }: Props) {
  return (
    <section>
      <label>
        Źródło kursów:{' '}
        <select value={source} onChange={(e) => onSourceChange(e.target.value as RateSource)}>
          {(Object.keys(LABELS) as RateSource[]).map((s) => (
            <option key={s} value={s}>
              {LABELS[s]}
            </option>
          ))}
        </select>
      </label>

      {source === 'demo' && (
        <p className="demo">
          TRYB DEMONSTRACYJNY: kursy z zapisanej odpowiedzi API NBP (tabela A, EUR i USD) za okres{' '}
          {DEMO_RANGE.start} – {DEMO_RANGE.end}. Transakcje spoza tego okresu będą nierozliczone.
        </p>
      )}
      {source === 'awaria' && (
        <p className="demo">
          TRYB DEMONSTRACYJNY: każde zapytanie o kursy kończy się błędem, żeby pokazać obsługę awarii API.
          Dane zostają; po przełączeniu źródła na API NBP kursy pobiorą się ponownie.
        </p>
      )}

      {status.state === 'loading' && <p>Pobieranie kursów…</p>}
      {status.state === 'error' && (
        <p className="error">
          Nie udało się pobrać kursów: {status.message}. <button onClick={onRetry}>Ponów</button>
        </p>
      )}
    </section>
  );
}
