import { describe, expect, it } from 'vitest';
import { cellNumber, matchColumns, toRows, toSheet, type ImportField } from './sheet';

const FIELDS: ImportField[] = [
  { key: 'code', label: 'Code', titles: ['sitecode', 'code'], required: true },
  { key: 'name', label: 'Name', titles: ['name'] },
];

describe('reading a sheet', () => {
  const sheet = toSheet('Sites', [
    [null, null, null],
    ['Site_Code', 'Name', 'Other'],
    ['X1', '  Example   Hill ', 5],
    [null, '  ', null],
    ['X2', null, 6],
  ]);

  it('finds titles, skips empty rows and keeps spreadsheet row numbers', () => {
    expect(sheet.headers).toEqual(['Site_Code', 'Name', 'Other']);
    expect(sheet.rows.map((r) => r.line)).toEqual([3, 5]);
  });

  it('matches columns by title and tidies spaces', () => {
    const map = matchColumns(sheet.headers, FIELDS);
    expect(map).toEqual({ code: 0, name: 1 });
    expect(toRows(sheet, map)[0]).toEqual({ line: 3, values: { code: 'X1', name: 'Example Hill' } });
    expect(toRows(sheet, { ...map, name: undefined })[1]).toEqual({ line: 5, values: { code: 'X2' } });
  });

  it('copes with an empty sheet', () => {
    expect(toSheet('Empty', [[null]])).toEqual({ name: 'Empty', headers: [], rows: [] });
  });
});

describe('cellNumber', () => {
  it('reads numbers typed as text and tells empty from wrong', () => {
    expect(cellNumber('-1.43')).toBe(-1.43);
    expect(cellNumber('\u22121.43')).toBe(-1.43);
    expect(cellNumber(null)).toBeNull();
    expect(cellNumber('12 m')).toBeNaN();
    expect(cellNumber(true)).toBeNaN();
  });
});
