import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ArrowLeft, type LucideIcon } from './icons';
import type { Tone } from './looks';

type Kind = 'primary' | 'soft' | 'plain';

interface Common {
  icon?: LucideIcon;
  /** primary: bold fill; soft: pale fill of the tone; plain: outlined. */
  kind?: Kind;
  tone?: Tone;
  small?: boolean;
  children: ReactNode;
}

function buttonClass(kind: Kind, small?: boolean) {
  return `hh-button hh-button--${kind}${small ? ' hh-button--small' : ''}`;
}

export function Button({
  icon: Icon,
  kind = 'plain',
  tone,
  small,
  children,
  type = 'button',
  className = '',
  ...rest
}: Common & ButtonHTMLAttributes<HTMLButtonElement> & { 'data-autofocus'?: boolean }) {
  return (
    <button {...rest} type={type} data-tone={tone} className={`${buttonClass(kind, small)} ${className}`}>
      {Icon && <Icon aria-hidden="true" />}
      <span className="hh-text">{children}</span>
    </button>
  );
}

/** A link that looks like a button: for going somewhere, not for doing something. */
export function ButtonLink({
  icon: Icon,
  kind = 'plain',
  tone,
  small,
  compact,
  href,
  newTab,
  children,
}: Common & {
  href: string;
  newTab?: boolean;
  /** Only the icon on phones. */
  compact?: boolean;
}) {
  return (
    <a
      href={href}
      data-tone={tone}
      className={`${buttonClass(kind, small)}${compact ? ' hh-button--compact' : ''}`}
      {...(newTab ? { target: '_blank', rel: 'noreferrer' } : {})}
    >
      {Icon && <Icon aria-hidden="true" />}
      <span className="hh-text">{children}</span>
    </a>
  );
}

/** Arrow at the start of a page's title, back to the list the page belongs to. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} aria-label={label} title={label} className={`${buttonClass('plain')} hh-button--icon`}>
      <ArrowLeft aria-hidden="true" />
    </a>
  );
}

const nativeHints = typeof HTMLButtonElement !== 'undefined' && 'interestForElement' in HTMLButtonElement.prototype;

/**
 * A button that is only an icon. `label` is read aloud and shown in a small tooltip
 * on hover or keyboard focus (browsers without native tooltips show the plain title).
 */
export function IconButton({
  icon: Icon,
  label,
  kind = 'plain',
  tone,
  small,
  className,
  ...rest
}: Omit<Common, 'children' | 'icon'> & { icon: LucideIcon; label: string } & Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'aria-label' | 'title'
  >) {
  const tip = useId();
  // interestfor and popover="hint" are newer than React's types.
  const trigger = nativeHints ? { interestfor: tip } : { title: label };
  const hint = { popover: 'hint' } as object;
  return (
    <>
      <button
        type="button"
        {...rest}
        {...trigger}
        aria-label={label}
        data-tone={tone}
        className={`${buttonClass(kind, small)} hh-button--icon ${className ?? ''}`}
      >
        <Icon aria-hidden="true" />
      </button>
      {nativeHints && (
        <span id={tip} className="hh-tip" {...hint}>
          {label}
        </span>
      )}
    </>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  tone?: Tone;
}

/** Pick one of a few options, shown side by side (real radio buttons underneath). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  compact,
  tinted,
}: {
  /** What is being chosen; read aloud, not shown. */
  label: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Only the icons on narrow screens. Show the chosen one in words nearby. */
  compact?: boolean;
  /** Every option shows its colour, not only the chosen one: when the colour says what it is. */
  tinted?: boolean;
}) {
  const name = useId();
  return (
    <div className={`hh-seg${compact ? ' hh-seg--compact' : ''}${tinted ? ' hh-seg--tinted' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value} className="hh-seg__option" data-tone={o.tone} title={compact ? o.label : undefined}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            disabled={disabled}
            onChange={() => onChange(o.value)}
          />
          {o.icon && <o.icon aria-hidden="true" />}
          <span className="hh-text">{o.label}</span>
        </label>
      ))}
    </div>
  );
}

/** Filter button that stays pressed while it is on. */
export function Pick({
  icon: Icon,
  tone,
  on,
  onClick,
  children,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="hh-pick" data-tone={tone} aria-pressed={on} onClick={onClick}>
      {Icon && <Icon aria-hidden="true" />}
      <span className="hh-text">{children}</span>
    </button>
  );
}

/** Tick box. `mixed` shows a dash, for "some of them". The label can be hidden. */
export function Checkbox({
  label,
  hideLabel,
  checked,
  mixed,
  onChange,
}: {
  label: string;
  hideLabel?: boolean;
  checked: boolean;
  mixed?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="hh-check">
      <input
        type="checkbox"
        ref={(el) => {
          if (el) el.indeterminate = !!mixed && !checked;
        }}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={hideLabel ? 'hh-visually-hidden' : 'hh-text'}>{label}</span>
    </label>
  );
}

/** On/off switch (a real checkbox underneath). */
export function Switch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="hh-switch">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <span className="hh-field__hint">{hint}</span>}
      </span>
    </label>
  );
}
