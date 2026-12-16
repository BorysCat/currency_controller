import { useState, type FormEvent } from 'react';
import { formatPln, parseAmount } from '../lib/money';
import type { Summary } from '../lib/ledger';

interface Props {
  summary: Summary;
  onBudgetChange: (budget: bigint | null) => void;
}

/** Zamienia tekst z pola budżetu na grosze; błąd → komunikat. */
function parseBudget(text: string): { value: bigint } | { error: string } {
  try {
    const value = parseAmount(text.trim());
    if (value <= 0n) return { error: 'Budżet musi być większy od zera' };
    return { value };
  } catch {
    return { error: 'Podaj kwotę z kropką i max 2 miejscami po przecinku, np. 500 albo 1250.50' };
  }
}

/**
 * Budżet w PLN, suma wydatków, saldo albo przekroczenie i podsumowanie kategorii.
 * Gdy są nierozliczone transakcje, podsumowanie jest oznaczone jako niepełne.
 */
export function SummaryPanel({ summary, onBudgetChange }: Props) {
  const [text, setText] = useState(summary.budget === null ? '' : formatPln(summary.budget));
  const [error, setError] = useState('');

  function save(e: FormEvent) {
    e.preventDefault();
    const result = parseBudget(text);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setError('');
    setText(formatPln(result.value));
    onBudgetChange(result.value);
  }

  function clear() {
    setText('');
    setError('');
    onBudgetChange(null);
  }

  const { total, budget, balance, over, unsettled, complete, categories } = summary;

  return (
    <section>
      <h2>Budżet i podsumowanie</h2>

      <form onSubmit={save}>
        <label>
          Budżet (PLN): <input className="budget" value={text} onChange={(e) => setText(e.target.value)} />
        </label>{' '}
        <button type="submit">Ustaw</button>{' '}
        {budget !== null && (
          <button type="button" onClick={clear}>
            Usuń budżet
          </button>
        )}
        {error && <span className="error"> {error}</span>}
      </form>

      <table className="summary">
        <tbody>
          <tr>
            <th>Suma wydatków</th>
            <td className="num">{formatPln(total)} PLN</td>
          </tr>
          <tr>
            <th>Budżet</th>
            <td className="num">{budget === null ? 'nie ustawiono' : `${formatPln(budget)} PLN`}</td>
          </tr>
          {balance !== null && (
            <tr>
              <th>{over ? 'Przekroczenie' : 'Pozostało'}</th>
              <td className={`num ${over ? 'error' : 'ok'}`}>
                <b>{formatPln(over ? -balance : balance)} PLN</b>
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {!complete && (
        <p className="warn">
          Podsumowanie niepełne: nierozliczone transakcje ({unsettled}) nie są wliczone do sumy, bo nie mają kursu.
        </p>
      )}

      {categories.length > 0 && (
        <>
          <h3>Kategorie</h3>
          <table className="summary">
            <thead>
              <tr>
                <th>Kategoria</th>
                <th>Transakcji</th>
                <th>Suma PLN</th>
                <th>Nierozliczone</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.category}>
                  <td>{c.category}</td>
                  <td className="num">{c.count}</td>
                  <td className="num">{formatPln(c.total)}</td>
                  <td className={`num ${c.unsettled ? 'warn' : ''}`}>{c.unsettled || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
