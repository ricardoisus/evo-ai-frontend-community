export type PeriodPreset = '7' | '14' | '30' | 'custom';

const pad = (n: number) => String(n).padStart(2, '0');

export const toIsoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Hoje no calendário de São Paulo (independe do fuso do navegador). */
export function todayInSaoPaulo(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return parts; // YYYY-MM-DD
}

export function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + delta));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function presetRange(preset: Exclude<PeriodPreset, 'custom'>, today: string = todayInSaoPaulo()): { since: string; until: string } {
  const days = Number(preset);
  return { since: addDays(today, -(days - 1)), until: today };
}

/** 'YYYY-MM-DD' -> '05/12' */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function weekdayShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${weekdayShort(iso)}, ${d}/${m}/${y}`;
}

export const isWeekend = (iso: string) => ['dom', 'sáb'].includes(weekdayShort(iso));

/** Variação percentual vs. período anterior; null quando não há base. */
export function deltaPercent(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? null : 100;
  return Math.round(((current - previous) / previous) * 100);
}
