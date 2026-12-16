const RATE_SCALE = 1_000_000n;

function parseDecimal(s: string, decimals: number): bigint {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(s.trim());
  if (!match) throw new Error(`Niepoprawna liczba: "${s}"`);
  const [, whole, fraction = ''] = match;
  if (fraction.length > decimals) {
    throw new Error(`Za dużo miejsc po przecinku (max ${decimals}): "${s}"`);
  }
  return BigInt(whole + fraction.padEnd(decimals, '0'));
}

export function parseAmount(s: string): bigint {
  return parseDecimal(s, 2);
}

export function parseRate(s: string): bigint {
  return parseDecimal(s, 6);
}

export function convert(grosze: bigint, rate: string): bigint {
  return (grosze * parseRate(rate) + RATE_SCALE / 2n) / RATE_SCALE;
}

export function formatPln(grosze: bigint): string {
  const sign = grosze < 0n ? '-' : '';
  const abs = grosze < 0n ? -grosze : grosze;
  const zl = abs / 100n;
  const gr = (abs % 100n).toString().padStart(2, '0');
  return `${sign}${zl}.${gr}`;
}

/** Kurs do wyświetlenia: co najmniej 4 miejsca po przecinku jak w tabeli NBP ("4.273" -> "4.2730"); PLN "1" bez zmian. */
export function formatRate(rate: string): string {
  const [whole, fraction] = rate.split('.');
  if (fraction === undefined) return rate;
  return `${whole}.${fraction.padEnd(4, '0')}`;
}
