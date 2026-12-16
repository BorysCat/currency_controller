import { ExportButton } from './components/ExportButton';
import { ImportPanel } from './components/ImportPanel';
import { SourcePanel } from './components/SourcePanel';
import { SummaryPanel } from './components/SummaryPanel';
import { TransactionTable } from './components/TransactionTable';
import { useAppState } from './useAppState';

function App() {
  const {
    items,
    summary,
    status,
    source,
    setSource,
    importRows,
    updateTransaction,
    deleteTransaction,
    setBudget,
    retry,
  } = useAppState();

  return (
    <main>
      <h1>Kontroler wydatków walutowych</h1>

      <SourcePanel source={source} status={status} onSourceChange={setSource} onRetry={retry} />

      <ImportPanel onImport={importRows} />

      <SummaryPanel summary={summary} onBudgetChange={setBudget} />

      <section>
        <h2>
          Transakcje <ExportButton items={items} />
        </h2>
        <TransactionTable items={items} onUpdate={updateTransaction} onDelete={deleteTransaction} />
      </section>
    </main>
  );
}

export default App;
