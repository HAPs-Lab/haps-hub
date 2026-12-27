import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysBetween, monthDays, shortTime } from './days';

describe('days', () => {
  it('counts across months, years and clock changes', () => {
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(daysBetween('2026-04-02', '2026-07-01')).toBe(90);
    expect(daysBetween('2026-03-01', '2026-03-31')).toBe(30);
    expect(daysBetween('2026-07-01', '2026-04-02')).toBe(-90);
  });

  it('goes from month to month', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });

  it('lays out a month with weeks from Monday', () => {
    // April 1, 2026 is a Wednesday; February 1, 2026 a Sunday.
    expect(monthDays('2026-04')).toMatchObject({ blanks: 2 });
    expect(monthDays('2026-04').days).toHaveLength(30);
    expect(monthDays('2026-02').blanks).toBe(6);
    expect(monthDays('2028-02').days.at(-1)).toBe('2028-02-29');
  });

  it('shows times without seconds', () => {
    expect(shortTime('09:15:00')).toBe('09:15');
    expect(shortTime(null)).toBeNull();
  });
});
