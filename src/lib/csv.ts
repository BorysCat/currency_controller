import { parseAmount } from './money';

export type Currency = 'PLN' | 'EUR' | 'USD';
export const CURRENCIES: readonly Currency[] = ['PLN', 'EUR', 'USD'];

export const CSV_HEADER = 'date;amount;currency;category;description';
const COLUMN_COUNT = 5;

export interface CsvRow {
  date: string;
  amount: bigint;
  currency: Currency;
  category: string;
  description: string;
}

export interface CsvError {
  line: number;
  raw: string;
  reason: string;
}

export interface CsvResult {
  valid: CsvRow[];
  errors: CsvError[];
}

/** Dzisiejsza data w czasie lokalnym jako "YYYY-MM-DD" (toISOString dałby datę w UTC). */
export function todayLocal(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isRealDate(date: string): boolean {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function validateDate(date: string, today: string): string | null {
  if (date === '') return 'Data jest wymagana';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return `Data musi mieć format YYYY-MM-DD: "${date}"`;
  if (!isRealDate(date)) return `Nieistniejąca data: "${date}"`;
  if (date > today) return `Data nie może być z przyszłości: "${date}"`;
  return null;
}

function validateAmount(amount: string): { value?: bigint; error?: string } {
  if (amount === '') return { error: 'Kwota jest wymagana' };
  if (/^-\d/.test(amount)) return { error: `Kwota musi być dodatnia: "${amount}"` };
  let value: bigint;
  try {
    value = parseAmount(amount);
  } catch {
    return { error: `Kwota musi być liczbą z kropką i max 2 miejscami po przecinku: "${amount}"` };
  }
  if (value <= 0n) return { error: `Kwota musi być dodatnia: "${amount}"` };
  return { value };
}

function validateCurrency(currency: string): { value?: Currency; error?: string } {
  if (currency === '') return { error: 'Waluta jest wymagana' };
  const upper = currency.toUpperCase();
  if (!(CURRENCIES as readonly string[]).includes(upper)) {
    return { error: `Nieobsługiwana waluta "${currency}" (dozwolone: ${CURRENCIES.join(', ')})` };
  }
  return { value: upper as Currency };
}

/** Pola wiersza jako tekst: z pliku CSV albo z formularza edycji. */
export interface RowFields {
  date: string;
  amount: string;
  currency: string;
  category: string;
  description: string;
}

export type RowValidation = { ok: true; row: CsvRow } | { ok: false; reasons: string[] };

/**
 * Walidacja jednego wiersza: wspólna dla importu CSV i edycji transakcji,
 * więc obie drogi mają dokładnie te same reguły i komunikaty.
 */
export function validateRow(fields: RowFields, today: string): RowValidation {
  const date = fields.date.trim();
  const category = fields.category.trim();
  const reasons: string[] = [];

  const dateError = validateDate(date, today);
  if (dateError) reasons.push(dateError);

  const amount = validateAmount(fields.amount.trim());
  if (amount.error) reasons.push(amount.error);

  const currency = validateCurrency(fields.currency.trim());
  if (currency.error) reasons.push(currency.error);

  if (category === '') reasons.push('Kategoria jest wymagana');
  // Średnik to separator CSV: w edycji nie może trafić do pól, bo zepsułby eksport.
  if (category.includes(';')) reasons.push('Kategoria nie może zawierać średnika');
  if (fields.description.includes(';')) reasons.push('Opis nie może zawierać średnika');

  if (reasons.length > 0) return { ok: false, reasons };
  return {
    ok: true,
    row: {
      date,
      amount: amount.value!,
      currency: currency.value!,
      category,
      description: fields.description.trim(),
    },
  };
}

export function parseCsv(text: string, today: string): CsvResult {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const valid: CsvRow[] = [];
  const errors: CsvError[] = [];

  if (lines[0].trim() !== CSV_HEADER) {
    errors.push({
      line: 1,
      raw: lines[0],
      reason: `Niepoprawny nagłówek, oczekiwano: ${CSV_HEADER}`,
    });
    return { valid, errors };
  }

  lines.slice(1).forEach((raw, i) => {
    const line = i + 2;
    if (raw.trim() === '') return;

    const fields = raw.split(';').map((f) => f.trim());
    if (fields.length !== COLUMN_COUNT) {
      errors.push({ line, raw, reason: `Zła liczba kolumn: ${fields.length} (wymagane ${COLUMN_COUNT})` });
      return;
    }

    const [date, amount, currency, category, description] = fields;
    const result = validateRow({ date, amount, currency, category, description }, today);
    if (result.ok) valid.push(result.row);
    else errors.push({ line, raw, reason: result.reasons.join('; ') });
  });

  return { valid, errors };
}
