import { Language } from './language';

/** Intl locale of each language of the interface. */
const LOCALES: Record<Language, string> = { en: 'en-US', es: 'es-PE' };

export function localeOf(language: string): string {
  return LOCALES[(language as Language)] ?? LOCALES.en;
}

/** «77,288.57» in English, «77 288,57» in Spanish (the format of the report itself). */
export function formatNumber(value: number, language: string, fractionDigits?: number): string {
  if (language === 'es') {
    // es-PE groups with a comma; the reports group with a space and use a decimal comma.
    const [integer, decimals] = value
      .toFixed(fractionDigits ?? Math.min(6, decimalsOf(value)))
      .split('.');
    const sign = integer.startsWith('-') ? '-' : '';
    const grouped = integer.replace('-', '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return sign + grouped + (decimals ? ',' + decimals : '');
  }
  return value.toLocaleString(localeOf(language), {
    minimumFractionDigits: fractionDigits ?? 0,
    maximumFractionDigits: fractionDigits ?? 6,
  });
}

/**
 * A figure of the report as it arrives from the server («77288.57») written as the
 * language writes it. Texts («GPU NVIDIA / CUDA») are left untouched and a missing
 * value is a dash: nothing is invented where there is no value.
 */
export function formatFigure(value: string | null, language: string): string {
  if (value === null || value === '') {
    return '—';
  }
  if (!/^-?\d+(\.\d+)?$/.test(value)) {
    return value;
  }
  const decimals = value.includes('.') ? value.split('.')[1].length : 0;
  return formatNumber(Number(value), language, decimals);
}

function decimalsOf(value: number): number {
  const text = String(value);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** Short date in the language of the interface: «Dec 18, 2025» / «18 dic 2025». */
export function formatDate(value: string | Date | null | undefined, language: string): string {
  if (!value) {
    return '—';
  }
  const date = typeof value === 'string' ? new Date(value.length === 10 ? `${value}T00:00:00` : value) : value;
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleDateString(localeOf(language), { day: 'numeric', month: 'short', year: 'numeric' });
}
