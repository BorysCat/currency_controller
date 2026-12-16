import { todayLocal } from '../lib/csv';
import { toCsv } from '../lib/export';
import type { Item } from '../useAppState';

/** Pobiera plik CSV z transakcjami, kursem, datą notowania, kwotą PLN i statusem rozliczenia. */
export function ExportButton({ items }: { items: Item[] }) {
  function download() {
    // BOM na początku, żeby Excel poprawnie pokazał polskie znaki (nasz import go pomija).
    const blob = new Blob(['﻿' + toCsv(items)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wydatki-${todayLocal()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button onClick={download} disabled={items.length === 0}>
      Eksportuj CSV
    </button>
  );
}
