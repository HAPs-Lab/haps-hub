import type { Register } from '../hooks';

/** One of the solvents in the list. */
export function SolventSelect({
  id,
  label,
  value,
  register,
  empty = 'Choose…',
  onChange,
}: {
  id?: string;
  label?: string;
  value: string;
  register: Register;
  /** What no choice says. */
  empty?: string;
  onChange: (code: string) => void;
}) {
  return (
    <select id={id} aria-label={label} className="hh-control" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {register.solvents
        .filter((v) => v.active || v.code === value)
        .map((v) => (
          <option key={v.code} value={v.code}>
            {v.label}
          </option>
        ))}
    </select>
  );
}
