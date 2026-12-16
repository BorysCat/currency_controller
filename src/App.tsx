import { useState, type ChangeEvent } from 'react';
import { parseCsv, todayLocal } from './lib/csv';
import { formatPln } from './lib/money';
import { useAppState } from './useAppState';

// Szkielet aplikacji (krok 6). Import z podglądem, edycja, budżet i eksport
// dochodzą w kolejnych krokach.
function App() {
  const { items, summary, status, importRows, deleteTransaction, retry } = useAppState();
  const [importInfo, setImportInfo] = useState('');

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const { valid, errors } = parseCsv(await file.text(), todayLocal());
    importRows(valid);
    setImportInfo(`Zaimportowano ${valid.length}, pominięto błędnych: ${errors.length}`);
  }

  return (
    <main>
      <h1>Kontroler wydatków walutowych</h1>

      <section>
        <input type="file" accept=".csv,text/csv" onChange={handleFile} /> {importInfo}
      </section>

      <section>
        {status.state === 'loading' && <p>Pobieranie kursów NBP…</p>}
        {status.state === 'error' && (
          <p className="error">
            {status.message} <button onClick={retry}>Ponów</button>
          </p>
        )}
        <p>
          Suma: <b>{formatPln(summary.total)} PLN</b>
          {!summary.complete && <span className="warn"> (niepełna: {summary.unsettled} nierozliczonych)</span>}
        </p>
      </section>

      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Kwota</th>
            <th>Kategoria</th>
            <th>Opis</th>
            <th>Kurs</th>
            <th>Data notowania</th>
            <th>PLN</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ tx, settlement: s }) => (
            <tr key={tx.id}>
              <td>{tx.date}</td>
              <td className="num">
                {formatPln(tx.amount)} {tx.currency}
              </td>
              <td>{tx.category}</td>
              <td>{tx.description}</td>
              {s.status === 'rozliczona' ? (
                <>
                  <td className="num">{s.rate}</td>
                  <td>{s.rateDate}</td>
                  <td className="num">{formatPln(s.pln)}</td>
                </>
              ) : (
                <td colSpan={3} className="warn">
                  {s.reason}
                </td>
              )}
              <td>
                <button onClick={() => deleteTransaction(tx.id)}>Usuń</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

export default App;
