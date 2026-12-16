import { useState } from 'react';
import { CURRENCIES, todayLocal, validateRow, type CsvRow, type RowFields } from '../lib/csv';
import { formatPln, formatRate } from '../lib/money';
import type { Transaction } from '../lib/ledger';
import type { Item } from '../useAppState';

interface Props {
  items: Item[];
  onUpdate: (id: string, row: CsvRow) => void;
  onDelete: (id: string) => void;
}

interface Editing {
  id: string;
  fields: RowFields;
  errors: string[];
}

function toFields(tx: Transaction): RowFields {
  return {
    date: tx.date,
    amount: formatPln(tx.amount),
    currency: tx.currency,
    category: tx.category,
    description: tx.description,
  };
}

/**
 * Lista transakcji: kwota oryginalna, kurs, data notowania, kwota PLN i status.
 * Edycja w wierszu używa tej samej walidacji co import CSV (validateRow).
 * Po zapisie rozliczenie liczy się na nowo, a brakujący kurs jest dopobierany.
 */
export function TransactionTable({ items, onUpdate, onDelete }: Props) {
  const [editing, setEditing] = useState<Editing | null>(null);

  if (items.length === 0) {
    return <p>Brak transakcji. Zaimportuj plik CSV.</p>;
  }

  function setField(name: keyof RowFields, value: string) {
    setEditing((e) => (e ? { ...e, fields: { ...e.fields, [name]: value } } : e));
  }

  function save() {
    if (!editing) return;
    const result = validateRow(editing.fields, todayLocal());
    if (!result.ok) {
      setEditing({ ...editing, errors: result.reasons });
      return;
    }
    onUpdate(editing.id, result.row);
    setEditing(null);
  }

  function remove(tx: Transaction) {
    const label = `${tx.date}, ${formatPln(tx.amount)} ${tx.currency}, ${tx.category}`;
    if (window.confirm(`Usunąć transakcję: ${label}?`)) onDelete(tx.id);
  }

  return (
    <table>
      <thead>
        <tr>
          <th>Data</th>
          <th>Kwota</th>
          <th>Waluta</th>
          <th>Kategoria</th>
          <th>Opis</th>
          <th>Kurs</th>
          <th>Data notowania</th>
          <th>PLN</th>
          <th>Status</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {items.map(({ tx, settlement: s }) => {
          if (editing?.id === tx.id) {
            const f = editing.fields;
            return [
              <tr key={tx.id} className="editing">
                <td>
                  <input type="date" value={f.date} max={todayLocal()} onChange={(e) => setField('date', e.target.value)} />
                </td>
                <td>
                  <input className="amount" value={f.amount} onChange={(e) => setField('amount', e.target.value)} />
                </td>
                <td>
                  <select value={f.currency} onChange={(e) => setField('currency', e.target.value)}>
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input value={f.category} onChange={(e) => setField('category', e.target.value)} />
                </td>
                <td>
                  <input value={f.description} onChange={(e) => setField('description', e.target.value)} />
                </td>
                <td colSpan={4}>
                  <small>kurs zostanie przeliczony po zapisie</small>
                </td>
                <td className="actions">
                  <button onClick={save}>Zapisz</button> <button onClick={() => setEditing(null)}>Anuluj</button>
                </td>
              </tr>,
              editing.errors.length > 0 && (
                <tr key={`${tx.id}-errors`}>
                  <td colSpan={10} className="error">
                    {editing.errors.join('; ')}
                  </td>
                </tr>
              ),
            ];
          }

          return (
            <tr key={tx.id}>
              <td>{tx.date}</td>
              <td className="num">{formatPln(tx.amount)}</td>
              <td>{tx.currency}</td>
              <td>{tx.category}</td>
              <td>{tx.description}</td>
              {s.status === 'rozliczona' ? (
                <>
                  <td className="num">{formatRate(s.rate)}</td>
                  <td>{s.rateDate}</td>
                  <td className="num">{formatPln(s.pln)}</td>
                  <td>rozliczona</td>
                </>
              ) : (
                <>
                  <td>–</td>
                  <td>–</td>
                  <td>–</td>
                  <td className="warn">nierozliczona: {s.reason}</td>
                </>
              )}
              <td className="actions">
                <button onClick={() => setEditing({ id: tx.id, fields: toFields(tx), errors: [] })}>Edytuj</button>{' '}
                <button onClick={() => remove(tx)}>Usuń</button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
