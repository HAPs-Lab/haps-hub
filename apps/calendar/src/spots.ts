/** A place on the calendar that can be opened: a quarter, or the comment (quarter null). */
export interface Spot {
  projectId: string;
  year: number;
  quarter: number | null;
}

export const sameSpot = (a: Spot, b: Spot) =>
  a.projectId === b.projectId && a.year === b.year && a.quarter === b.quarter;

/** Element id of the button that opens it. */
export const cellId = ({ projectId, year, quarter }: Spot) => `cl-${projectId}-${year}-${quarter ?? 'note'}`;
