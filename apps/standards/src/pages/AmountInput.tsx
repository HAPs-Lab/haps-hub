/** A number with its unit inside the box, so that the unit is always in sight. */
export function AmountInput({
  id,
  label,
  unit,
  value,
  placeholder,
  onChange,
}: {
  id?: string;
  /** Read aloud, when there is no visible label. */
  label?: string;
  unit: 'µL' | 'pg/µL';
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <span className="sd-unit" data-unit={unit}>
      <input
        id={id}
        className="hh-control"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span aria-hidden="true">{unit}</span>
    </span>
  );
}
