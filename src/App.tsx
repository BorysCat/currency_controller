import { ImportPanel } from './components/ImportPanel';
import { formatPln } from './lib/money';
import { useAppState } from './useAppState';

// Edycja, budżet i eksport dochodzą w kolejnych krokach.
function App() {
  const { items, summary, status, importRows, deleteTransaction, retry } = useAppState();

  return (
    <main>
      <h1>Kontroler wydatków walutowych</h1>

      <ImportPanel onImport={importRows} />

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
