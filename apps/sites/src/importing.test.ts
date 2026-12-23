import tzLookup from '@photostructure/tz-lookup';
import type { Project, Site, VocabEntry } from 'core/data';
import type { SheetCell } from 'core/import';
import { describe, expect, it } from 'vitest';
import { checkSites, type SiteContext } from './importing';

const vocab = (list: string, code: string, label: string, project_id: string | null) =>
  ({ list, code, label, project_id, active: true }) as VocabEntry;
const ctx: SiteContext = {
  projects: [{ id: 'g', code: 'GAPS' }, { id: 'd', code: 'DEMO' }] as Project[],
  sites: [{ id: 's', project_id: 'g', site_code: 'GAPS_AF01', short_code: 'AF01', code_gmp: 'A_GH_One_GAPS' }] as Site[],
  lists: [
    vocab('region', 'AF', 'Africa', 'g'),
    vocab('region', 'WE', 'Western Europe and others', 'g'),
    vocab('site_type', 'BG', 'Background', 'g'),
    vocab('site_status', 'active', 'Active', null),
    vocab('site_status', 'inactive', 'Inactive', null),
  ],
  lookup: tzLookup,
};
const good: Record<string, SheetCell> = {
  project: 'GAPS', code: 'GAPS_AF91', region: 'AF', number: 91, name: 'Example Hill', country: 'Ghana',
  site_type: 'BG', status: 'Inactive', latitude: 6.532571123, longitude: -1.43, altitude_m: 233,
};
const check = (rows: Record<string, SheetCell>[], choices = {}) =>
  checkSites(rows.map((values, i) => ({ line: i + 2, values })), choices, ctx);

describe('checkSites', () => {
  it('turns a good row into a site', () => {
    const [row] = check([good]);
    expect(row).toMatchObject({ title: 'GAPS_AF91 Example Hill', problems: [], notes: [], exists: false });
    expect(row!.record).toMatchObject({
      project_id: 'g', region: 'AF', number: 91, status: 'inactive', site_type: 'BG', country: 'Ghana',
      iso2: 'GH', iso3: 'GHA', latitude: 6.532571, time_zone: 'Africa/Accra',
    });
    expect(row!.record).not.toHaveProperty('short_code');
  });

  it('skips sites already in the Hub without calling them wrong', () => {
    const [row] = check([{ ...good, code: 'GAPS_AF01', number: 1, code_gmp: 'A_GH_One_GAPS' }]);
    expect(row).toMatchObject({ exists: true, problems: [] });
  });

  it('explains what is wrong', () => {
    const problem = (change: Record<string, SheetCell>) => check([{ ...good, ...change }])[0]!.problems.join(' ');
    expect(problem({ project: 'OTHER' })).toContain('no project "OTHER"');
    expect(problem({ region: 'ZZ' })).toContain('"ZZ" is not a region of GAPS');
    expect(problem({ country: 'Atlantis' })).toContain('Unknown country');
    expect(problem({ code: 'GAPS_AF92' })).toContain('region and number make GAPS_AF91');
    expect(problem({ latitude: 'north' })).toContain('Latitude is not a number');
    expect(problem({ longitude: null })).toContain('both latitude and longitude');
    expect(problem({ code_gmp: 'A_GH_One_GAPS' })).toContain('already used by GAPS_AF01');
    expect(check([{ ...good, region: 'ZZ' }])[0]!.record).toBeUndefined();
  });

  it('finds codes repeated inside the file', () => {
    const rows = check([good, { ...good, name: 'Twice' }]);
    expect(rows[0]!.problems).toEqual([]);
    expect(rows[1]!.problems).toEqual(['GAPS_AF91 is also in row 2.']);
  });

  it('points out time zones that did not fit the country, and lets the admin choose', () => {
    const border = { ...good, code: 'GAPS_WE91', region: 'WE', country: 'France', latitude: 48.6, longitude: 7.9 };
    const [row] = check([border]);
    expect(row!.notes[0]).toContain('Europe/Berlin');
    expect(row!.record!.time_zone).toBe('Europe/Paris');
    expect(row!.choice!.options).toContain('Europe/Berlin');
    expect(check([border], { 2: 'Europe/Berlin' })[0]!.record!.time_zone).toBe('Europe/Berlin');
    expect(check([{ ...border, time_zone: 'Europe/Berlin' }])[0]).toMatchObject({ notes: [], record: { time_zone: 'Europe/Berlin' } });
  });

  it('takes the code from the file for projects without regions', () => {
    const own = { project: 'DEMO', code: 'DEMO_ROOF-2', name: 'Example Roof', country: 'Canada' };
    const [row] = check([own]);
    expect(row).toMatchObject({ title: 'DEMO_ROOF-2 Example Roof', problems: [], notes: ['No coordinates, so no time zone.'] });
    expect(row!.record!.short_code).toBe('ROOF-2');
  });
});
