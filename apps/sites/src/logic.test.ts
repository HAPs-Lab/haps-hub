import tzLookup from '@photostructure/tz-lookup';
import { describe, expect, it } from 'vitest';
import type { SiteDraft } from './data';
import { formatPosition, matchesSearch, nextNumber, parseNumber, roundPlace, shortCode, validateSite } from './logic';
import { findCountry, guessZone, localTime, zoneOptions } from './place';

const draft: SiteDraft = {
  project_id: 'p1', region: 'AF', number: 91, name: 'Example Hill', name_gmp: null, code_gmp: null,
  country: 'Ghana', iso2: 'GH', iso3: 'GHA', latitude: 6.5, longitude: -1.4, altitude_m: 230,
  site_type: 'BG', status: 'active', time_zone: 'Africa/Accra', notes: null,
};
const used = { id: 's1', project_id: 'p1', region: 'AF', number: 91, short_code: 'AF91', code_gmp: 'A_GH_Exa_GAPS', name: 'Other Hill' };

describe('site codes', () => {
  it('have at least two digits, like the database makes them', () => {
    expect(shortCode('AF', 4)).toBe('AF04');
    expect(shortCode('WE', 123)).toBe('WE123');
  });
  it('continue after the highest number of the same project and region', () => {
    expect(nextNumber([used, { ...used, region: 'EE', number: 95 }, { ...used, project_id: 'p2', number: 99 }], 'p1', 'AF')).toBe(92);
    expect(nextNumber([], 'p1', 'AF')).toBe(1);
  });
});

describe('matchesSearch', () => {
  const site = { ...used, name: 'São Exemplo', name_gmp: null, site_code: 'GAPS_AF91', country: 'Ghana', iso2: 'GH', iso3: 'GHA' };
  it('finds names without accents, codes and countries, in any order', () => {
    expect(matchesSearch(site, 'ghana sao')).toBe(true);
    expect(matchesSearch(site, 'af91')).toBe(true);
    expect(matchesSearch(site, '')).toBe(true);
    expect(matchesSearch(site, 'sao peru')).toBe(false);
  });
});

describe('numbers', () => {
  it('reads what people type', () => {
    expect(parseNumber(' −1,43 ')).toBe(-1.43);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('12 m')).toBeNaN();
  });
  it('rounds and writes positions', () => {
    expect(roundPlace(-14.18333293213205)).toBe(-14.183333);
    expect(formatPosition(6.5, -1.4)).toBe('6.5000° N, 1.4000° W');
  });
});

describe('validateSite', () => {
  const ctx = { usesRegions: true };
  it('accepts a good site, and a site keeping its own code', () => {
    expect(validateSite(draft, [], ctx)).toEqual([]);
    expect(validateSite(draft, [used], { ...ctx, id: 's1' })).toEqual([]);
  });
  it('finds codes already used', () => {
    expect(validateSite(draft, [used], ctx)).toEqual(['AF91 is already Other Hill.']);
    expect(validateSite({ ...draft, number: 92, code_gmp: used.code_gmp }, [used], ctx)).toHaveLength(1);
    expect(validateSite({ ...draft, project_id: 'p2' }, [used], ctx)).toEqual([]);
  });
  it('finds missing and impossible values', () => {
    expect(validateSite({ ...draft, region: null, number: null, name: '', country: '' }, [], ctx)).toHaveLength(3);
    expect(validateSite({ ...draft, latitude: 91 }, [], ctx)).toHaveLength(1);
    expect(validateSite({ ...draft, latitude: NaN }, [], ctx)).toHaveLength(1);
    expect(validateSite({ ...draft, longitude: null }, [], ctx)).toHaveLength(1);
    expect(validateSite({ ...draft, altitude_m: 12000 }, [], ctx)).toHaveLength(1);
  });
  it('lets projects without regions use their own codes', () => {
    const own = { ...draft, region: null, number: null };
    expect(validateSite({ ...own, short_code: 'ROOF-2' }, [], { usesRegions: false })).toEqual([]);
    expect(validateSite({ ...own, short_code: 'roof 2' }, [], { usesRegions: false })).toHaveLength(1);
  });
});

describe('time zones', () => {
  it('come from the position when it fits the country', () => {
    expect(guessZone(tzLookup, 6.5, -1.4, findCountry('Ghana'))).toEqual({ zone: 'Africa/Accra' });
    expect(guessZone(tzLookup, 43.7, -79.4, findCountry('CA'))).toEqual({ zone: 'America/Toronto' });
  });
  it('stay in the country next to a border', () => {
    const guess = guessZone(tzLookup, 48.6, 7.9, findCountry('FRA'));
    expect(guess).toEqual({ zone: 'Europe/Paris', instead: 'Europe/Berlin' });
  });
  it('are used as they are without a country', () => {
    expect(guessZone(tzLookup, 0.9, -29.3).zone).toMatch(/\//);
  });
  it('offers the country first, each zone once', () => {
    const { own, others } = zoneOptions(findCountry('Ghana'));
    expect(own).toEqual(['Africa/Accra']);
    expect(others).not.toContain('Africa/Accra');
    expect(new Set(others).size).toBe(others.length);
  });
  it('shows the local time, or nothing for an unknown zone', () => {
    const noon = new Date('2026-01-15T12:00:00Z');
    expect(localTime('Asia/Kathmandu', noon)).toBe('17:45');
    expect(localTime('Mars/Base', noon)).toBeNull();
  });
});
