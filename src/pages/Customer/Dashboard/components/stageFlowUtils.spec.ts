import { describe, expect, it } from 'vitest';
import { addDays, deltaPercent, presetRange, shortDate, todayInSaoPaulo, weekdayShort } from './stageFlowUtils';
import { heatCell } from './chartTheme';

describe('stageFlowUtils', () => {
  it('builds inclusive presets ending today', () => {
    expect(presetRange('7', '2026-12-06')).toEqual({ since: '2026-11-30', until: '2026-12-06' });
    expect(presetRange('30', '2026-12-06').since).toBe('2026-11-07');
  });

  it('adds days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('formats short dates and weekdays', () => {
    expect(shortDate('2026-12-06')).toBe('06/12');
    expect(weekdayShort('2026-12-06')).toBe('dom');
  });

  it('uses the São Paulo calendar day, not the browser UTC day', () => {
    expect(todayInSaoPaulo(new Date('2026-12-07T01:30:00Z'))).toBe('2026-12-06');
  });

  it('computes delta vs. previous period', () => {
    expect(deltaPercent(10, 5)).toBe(100);
    expect(deltaPercent(5, 10)).toBe(-50);
    expect(deltaPercent(0, 0)).toBeNull();
    expect(deltaPercent(3, 0)).toBe(100);
  });

  it('maps cell values to the sequential ramp', () => {
    expect(heatCell(0, 10)).toBeNull();
    expect(heatCell(1, 10)?.light).toBe(false);
    expect(heatCell(10, 10)?.light).toBe(true);
  });
});
