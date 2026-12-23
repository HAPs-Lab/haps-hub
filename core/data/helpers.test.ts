import { describe, expect, it } from 'vitest';
import { friendlyError } from './errors';
import { fieldLabel, formatValue } from './history';
import { changedFields, firstSaved } from './save';
import { timeAgo } from './time';

describe('timeAgo', () => {
  const now = Date.parse('2026-12-23T12:00:00Z');
  it('uses words for the last week and a date before that', () => {
    expect(timeAgo('2026-12-23T11:59:40Z', now)).toBe('just now');
    expect(timeAgo('2026-12-23T11:15:00Z', now)).toBe('45 minutes ago');
    expect(timeAgo('2026-12-23T09:00:00Z', now)).toBe('3 hours ago');
    expect(timeAgo('2026-12-22T10:00:00Z', now)).toBe('yesterday');
    expect(timeAgo('2026-12-10T12:00:00Z', now)).toBe('Dec 10');
    expect(timeAgo('2025-12-10T12:00:00Z', now)).toBe('Dec 10, 2025');
  });
});

describe('changedFields', () => {
  it('keeps only real changes, treating null and undefined alike', () => {
    const loaded = { name: 'A', phone: null as string | null, active: true };
    expect(changedFields(loaded, { name: 'B', phone: null, active: true })).toEqual({ name: 'B' });
    expect(changedFields(loaded, { name: 'A', phone: undefined })).toEqual({});
    expect(changedFields<{ phone: string | null }>({ phone: '1' }, { phone: null })).toEqual({ phone: null });
  });
});

describe('firstSaved', () => {
  it('fails when row-level security skipped the row', () => {
    expect(firstSaved({ data: [{ id: 1 }], error: null })).toEqual({ id: 1 });
    expect(() => firstSaved({ data: [], error: null })).toThrow(/Nothing was saved/);
  });
});

describe('history wording', () => {
  it('never shows raw column names or internal keys', () => {
    expect(fieldLabel('full_name')).toBe('name');
    expect(fieldLabel('lead_person_id')).toBe('lead person');
    expect(formatValue('00000000-0000-4000-b000-000000000001')).toBe('linked');
    expect(formatValue('lab_member')).toBe('lab member');
    expect(formatValue('GAPS_AF04')).toBe('GAPS_AF04');
  });
});

describe('friendlyError', () => {
  it('lets an app add its own wording and falls back to the general one', () => {
    const rules = { '23505': (where: string) => (where.includes('code') ? 'That code is taken.' : undefined) };
    expect(friendlyError({ code: '23505', message: 'duplicate key: sites_code_key' }, rules)).toBe('That code is taken.');
    expect(friendlyError({ code: '23505', message: 'duplicate key: other' }, rules)).toBe('This would create a duplicate.');
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/Check your connection/);
  });
});
