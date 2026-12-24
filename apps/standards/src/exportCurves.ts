import { downloadCsv, type CalibrationCurve } from 'core/data';
import { curveTable } from './curve';
import type { Register } from './hooks';
import { today } from './logic';

/** Volumes and concentrations of every level, one curve after another. */
export function exportCurves(curves: CalibrationCurve[], register: Register) {
  const rows = curves.flatMap((c) => {
    const maker = register.people.find((p) => p.id === c.prepared_by)?.full_name;
    const [head, ...lines] = curveTable(c, register, register);
    return [
      ['Curve', 'Made on', 'Made by', 'What', 'Code', 'Name', 'Use', ...head!.slice(4)],
      ...lines.map((line) => [c.name, c.prepared_on, maker, ...line]),
      [],
    ];
  });
  const one = curves.length === 1 ? curves[0]! : null;
  downloadCsv(one ? `curve_${one.name.replace(/[^\p{L}\p{N}]+/gu, '-')}_${one.prepared_on ?? 'no-date'}.csv` : `curves_${today()}.csv`, rows);
}
