import { ImportPanel } from './components/ImportPanel';
import { SummaryPanel } from './components/SummaryPanel';
import { TransactionTable } from './components/TransactionTable';
import { useAppState } from './useAppState';

// Eksport CSV i tryb demo dochodzą w kroku 10.
function App() {
  const { items, summary, status, importRows, updateTransaction, deleteTransaction, setBudget, retry } =
    useAppState();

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
      </section>

      <SummaryPanel summary={summary} onBudgetChange={setBudget} />

      <section>
        <h2>Transakcje</h2>
        <TransactionTable items={items} onUpdate={updateTransaction} onDelete={deleteTransaction} />
      </section>
    </main>
  );
}

export default App;
