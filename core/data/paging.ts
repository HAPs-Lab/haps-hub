const PAGE = 1000;

/**
 * Reads every row of a query. The database returns at most 1,000 rows at a time, and
 * without this the rest would be missing without any warning. `page` must sort by
 * something unique, for example: (from, to) => supabase.from('x').select().order('id').range(from, to)
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}
