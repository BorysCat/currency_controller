import { describe, it, expect } from 'vitest';
import { parseAmount, parseRate, convert, formatPln, formatRate } from './money';

describe('parseAmount', () => {
  it('zamienia tekst na grosze', () => {
    expect(parseAmount('100')).toBe(10000n);
    expect(parseAmount('12.5')).toBe(1250n);
    expect(parseAmount('0.01')).toBe(1n);
  });
});

describe('parseRate', () => {
  it('zamienia kurs na liczbę × 1 000 000', () => {
    expect(parseRate('4.12345')).toBe(4123450n);
    expect(parseRate('1')).toBe(1000000n);
    expect(parseRate(String(4.2345))).toBe(4234500n); 
  });
});

describe('convert', () => {
  it('przykład z zadania', () => {
    const eur = convert(parseAmount('100'), '4.12345');
    const pln = convert(parseAmount('120'), '1');
    expect(formatPln(eur)).toBe('412.35');
    expect(formatPln(eur + pln)).toBe('532.35');
    expect(formatPln(eur + pln - parseAmount('500'))).toBe('32.35');
  });

  it('połówki zaokrągla w górę', () => {
    expect(convert(parseAmount('0.01'), '0.5')).toBe(1n);     
    expect(convert(parseAmount('1'), '4.12345')).toBe(412n);   
    expect(convert(parseAmount('1'), '4.125')).toBe(413n);    
  });
});

describe('formatPln', () => {
  it('formatuje grosze', () => {
    expect(formatPln(0n)).toBe('0.00');
    expect(formatPln(5n)).toBe('0.05');
    expect(formatPln(123456n)).toBe('1234.56');
  });
  it('formatuje kwoty ujemne (saldo po przekroczeniu)', () => {
    expect(formatPln(-3235n)).toBe('-32.35');
    expect(formatPln(-5n)).toBe('-0.05');
  });
});

describe('formatRate', () => {
  it('uzupełnia kurs do 4 miejsc, dłuższych nie skraca, PLN bez zmian', () => {
    expect(formatRate('4.273')).toBe('4.2730');
    expect(formatRate('4.4522')).toBe('4.4522');
    expect(formatRate('4.12345')).toBe('4.12345');
    expect(formatRate('1')).toBe('1');
  });
});
