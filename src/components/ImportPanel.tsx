import { useState, type ChangeEvent } from 'react';
import { parseCsv, todayLocal, type CsvResult, type CsvRow } from '../lib/csv';
import { formatPln } from '../lib/money';

interface Props {
  onImport: (rows: CsvRow[]) => void;
}

interface Preview {
  fileName: string;
  result: CsvResult;
}

/**
 * Import CSV w dwóch krokach: wybór pliku → podgląd poprawnych i błędnych wierszy
 * → zatwierdzenie (dodaje tylko poprawne) albo anulowanie (nic nie zmienia).
 */
export function ImportPanel({ onImport }: Props) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState('');

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // pozwala wybrać ten sam plik ponownie
    if (!file) return;
    setMessage('');
    setPreview({ fileName: file.name, result: parseCsv(await file.text(), todayLocal()) });
  }

  function confirm() {
    if (!preview) return;
    const { valid, errors } = preview.result;
    onImport(valid);
    setMessage(`Zaimportowano ${valid.length} transakcji, pominięto ${errors.length} błędnych wierszy.`);
    setPreview(null);
  }

  function cancel() {
    setPreview(null);
    setMessage('Import anulowany.');
  }

  return (
    <section>
      <h2>Import CSV</h2>
      <p>
        <input type="file" accept=".csv,text/csv" onChange={handleFile} />{' '}
        <small>
          Format: <code>date;amount;currency;category;description</code>
        </small>
      </p>
      {message && <p>{message}</p>}

      {preview && (
        <div className="preview">
          <p>
            Plik <b>{preview.fileName}</b>: poprawnych <b>{preview.result.valid.length}</b>, błędnych{' '}
            <b className={preview.result.errors.length ? 'error' : ''}>{preview.result.errors.length}</b>
          </p>

          {preview.result.valid.length > 0 && (
            <>
              <h3>Poprawne wiersze (zostaną dodane)</h3>
              <table>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Kwota</th>
                    <th>Waluta</th>
                    <th>Kategoria</th>
                    <th>Opis</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.result.valid.map((row, i) => (
                    <tr key={i}>
                      <td>{row.date}</td>
                      <td className="num">{formatPln(row.amount)}</td>
                      <td>{row.currency}</td>
                      <td>{row.category}</td>
                      <td>{row.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {preview.result.errors.length > 0 && (
            <>
              <h3>Błędne wiersze (zostaną pominięte)</h3>
              <table>
                <thead>
                  <tr>
                    <th>Linia</th>
                    <th>Treść</th>
                    <th>Przyczyna</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.result.errors.map((err) => (
                    <tr key={err.line}>
                      <td className="num">{err.line}</td>
                      <td>
                        <code>{err.raw}</code>
                      </td>
                      <td className="error">{err.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          <p>
            <button onClick={confirm} disabled={preview.result.valid.length === 0}>
              Importuj poprawne ({preview.result.valid.length})
            </button>{' '}
            <button onClick={cancel}>Anuluj</button>
          </p>
        </div>
      )}
    </section>
  );
}
