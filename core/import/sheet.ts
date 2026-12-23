export type SheetCell = string | number | boolean | Date | null;

export interface SheetData {
  name: string;
  /** Titles of the columns, from the first row that is not empty. */
  headers: string[];
  /** Rows with something in them, with their number in the spreadsheet. */
  rows: { line: number; cells: SheetCell[] }[];
}

/** One thing a spreadsheet can say about a record. */
export interface ImportField {
  key: string;
  label: string;
  /** Column titles that mean this field, as titleKey() writes them. */
  titles: string[];
  required?: boolean;
}

/** A spreadsheet row by field; fields without a column are missing. */
export interface ImportRow {
  line: number;
  values: Record<string, SheetCell | undefined>;
}

/** Which column (by position) holds each field. */
export type ColumnMap = Record<string, number | undefined>;

/** Column titles without the differences that do not matter: "Site_Name ECCC" → "sitenameeccc". */
export function titleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const isEmpty = (cell: SheetCell | undefined) =>
  cell === null || cell === undefined || (typeof cell === 'string' && cell.trim() === '');

/** Splits the raw cells of a sheet into titles and rows. */
export function toSheet(name: string, data: SheetCell[][]): SheetData {
  const first = data.findIndex((r) => r.some((c) => !isEmpty(c)));
  if (first < 0) return { name, headers: [], rows: [] };
  return {
    name,
    headers: data[first]!.map((c) => (isEmpty(c) ? '' : String(c).trim())),
    rows: data
      .map((cells, i) => ({ line: i + 1, cells }))
      .slice(first + 1)
      .filter((r) => r.cells.some((c) => !isEmpty(c))),
  };
}

/** Finds the column of each field by its title; earlier titles in a field's list win. */
export function matchColumns(headers: string[], fields: ImportField[]): ColumnMap {
  const keys = headers.map(titleKey);
  const map: ColumnMap = {};
  for (const f of fields) {
    const at = f.titles.map((t) => keys.indexOf(t)).find((i) => i >= 0);
    if (at !== undefined) map[f.key] = at;
  }
  return map;
}

export function toRows(sheet: SheetData, map: ColumnMap): ImportRow[] {
  return sheet.rows.map(({ line, cells }) => ({
    line,
    values: Object.fromEntries(
      Object.entries(map).flatMap(([key, at]) => {
        if (at === undefined) return [];
        const cell = cells[at];
        return [[key, isEmpty(cell) ? null : typeof cell === 'string' ? cell.trim().replace(/\s+/g, ' ') : cell]];
      }),
    ),
  }));
}

/** A cell as text; numbers and dates as people write them. */
export function cellText(cell: SheetCell | undefined): string {
  if (cell === null || cell === undefined) return '';
  return cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell);
}

/** A cell as a number, also when it was typed as text ("-1.43"). NaN if it is not one; null if empty. */
export function cellNumber(cell: SheetCell | undefined): number | null {
  if (cell === null || cell === undefined || cell === '') return null;
  if (typeof cell === 'number') return cell;
  return typeof cell === 'string' ? Number(cell.replace(/\u2212/g, '-')) : NaN;
}

/** Reads an Excel file on this device; nothing is sent anywhere. */
export async function readWorkbook(file: File): Promise<SheetData[]> {
  // Loaded only when a file is chosen. The single-thread version needs no web worker,
  // which the content security policy would refuse.
  const { default: read } = await import('read-excel-file/universal-single-thread');
  const sheets = await read(file);
  return sheets.map((s) => toSheet(s.sheet, s.data as SheetCell[][])).filter((s) => s.rows.length > 0);
}
