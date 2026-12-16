import { describe, it, expect } from 'vitest';
import { parseCsv, validateRow } from './csv';

const TODAY = '2026-12-16';
const HEADER = 'date;amount;currency;category;description';
const parse = (...lines: string[]) => parseCsv([HEADER, ...lines].join('\n'), TODAY);

describe('parseCsv – poprawne dane', () => {
  it('wczytuje poprawny wiersz', () => {
    const r = parse('2026-12-01;100.00;EUR;Podróże;Hotel');
    expect(r.errors).toEqual([]);
    expect(r.valid).toEqual([
      { date: '2026-12-01', amount: 10000n, currency: 'EUR', category: 'Podróże', description: 'Hotel' },
    ]);
  });

  it('akceptuje pusty opis', () => {
    const r = parse('2026-12-02;120;PLN;Jedzenie;');
    expect(r.valid[0].description).toBe('');
    expect(r.errors).toEqual([]);
  });

  it('akceptuje datę dzisiejszą', () => {
    expect(parse('2026-12-16;10;USD;Inne;x').valid).toHaveLength(1);
  });

  it('obsługuje \\r\\n, BOM, puste linie i małe litery waluty', () => {
    const text = '\uFEFF' + HEADER + '\r\n2026-12-01;10;eur;A;\r\n\r\n2026-12-02;5.5;PLN;B;x\r\n';
    const r = parseCsv(text, TODAY);
    expect(r.errors).toEqual([]);
    expect(r.valid.map((v) => v.currency)).toEqual(['EUR', 'PLN']);
    expect(r.valid[1].amount).toBe(550n);
  });
});

describe('parseCsv – błędne wiersze', () => {
  it.each([
    ['brak daty',             ';10.00;PLN;A;x',          /data/i],
    ['zły format daty',       '16.12.2026;10.00;PLN;A;x', /data/i],
    ['nieistniejąca data',    '2026-02-30;10.00;PLN;A;x', /data/i],
    ['data z przyszłości',    '2026-12-17;10.00;PLN;A;x', /przyszło/i],
    ['brak kwoty',            '2026-12-01;;PLN;A;x',      /kwot/i],
    ['kwota zero',            '2026-12-01;0.00;PLN;A;x',  /dodatnia/i],
    ['kwota ujemna',          '2026-12-01;-5;PLN;A;x',    /dodatnia/i],
    ['3 miejsca po przecinku','2026-12-01;10.999;PLN;A;x',/kwot/i],
    ['przecinek dziesiętny',  '2026-12-01;12,50;PLN;A;x', /kwot/i],
    ['kwota nie-liczba',      '2026-12-01;abc;PLN;A;x',   /kwot/i],
    ['nieobsługiwana waluta', '2026-12-01;10;GBP;A;x',    /walut/i],
    ['brak waluty',           '2026-12-01;10;;A;x',       /walut/i],
    ['brak kategorii',        '2026-12-01;10;PLN;;x',     /kategori/i],
    ['za mało kolumn',        '2026-12-01;10;PLN',        /kolumn/i],
    ['za dużo kolumn',        '2026-12-01;10;PLN;A;x;y',  /kolumn/i],
  ])('%s', (_name, line, reason) => {
    const r = parse(line);
    expect(r.valid).toEqual([]);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].line).toBe(2);
    expect(r.errors[0].raw).toBe(line);
    expect(r.errors[0].reason).toMatch(reason);
  });

  it('pokazuje wszystkie błędy wiersza', () => {
    const r = parse('2026-02-30;-5;GBP;;x');
    expect(r.errors[0].reason).toMatch(/data/i);
    expect(r.errors[0].reason).toMatch(/kwot/i);
    expect(r.errors[0].reason).toMatch(/walut/i);
    expect(r.errors[0].reason).toMatch(/kategori/i);
  });
});

describe('parseCsv – plik mieszany i nagłówek', () => {
  it('rozdziela poprawne i błędne, z prawidłowymi numerami linii', () => {
    const r = parse('2026-12-01;100;EUR;A;', '2026-12-01;-1;EUR;A;', '', '2026-12-02;120;PLN;B;');
    expect(r.valid).toHaveLength(2);
    expect(r.errors.map((e) => e.line)).toEqual([3]);
  });

  it('odrzuca plik ze złym nagłówkiem', () => {
    const r = parseCsv('data;kwota;waluta;kategoria;opis\n2026-12-01;10;PLN;A;', TODAY);
    expect(r.valid).toEqual([]);
    expect(r.errors[0]).toMatchObject({ line: 1, reason: expect.stringMatching(/nagłówek/i) });
  });
});

describe('validateRow – wspólna walidacja importu i edycji', () => {
  const fields = { date: '2026-12-01', amount: '100.00', currency: 'eur', category: ' Podróże ', description: '' };

  it('poprawne pola → wiersz z kwotą w groszach i znormalizowanymi polami', () => {
    expect(validateRow(fields, TODAY)).toEqual({
      ok: true,
      row: { date: '2026-12-01', amount: 10000n, currency: 'EUR', category: 'Podróże', description: '' },
    });
  });

  it('błędne pola → lista wszystkich przyczyn', () => {
    const r = validateRow({ ...fields, date: '2026-12-17', amount: '1,5', category: '' }, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reasons).toHaveLength(3);
      expect(r.reasons.join(' ')).toMatch(/przyszło/);
      expect(r.reasons.join(' ')).toMatch(/kwot/i);
      expect(r.reasons.join(' ')).toMatch(/kategori/i);
    }
  });

  it('w edycji odrzuca średnik w kategorii i opisie (separator CSV)', () => {
    const r = validateRow({ ...fields, category: 'A;B', description: 'x;y' }, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/średnik/);
  });
});
