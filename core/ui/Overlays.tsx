import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './Controls';
import { IconBadge } from './Badges';
import { ChevronDown, X, type LucideIcon } from './icons';
import type { Tone } from './looks';

/**
 * Pop-up window over the page (native <dialog>, so focus, Esc and the page behind are
 * handled by the browser). The contents stay on screen while it closes and are then
 * removed, so a form inside always starts fresh.
 */
export function Dialog({
  open,
  onClose,
  title,
  icon,
  tone,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  icon: LucideIcon;
  tone?: Tone;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [kept, setKept] = useState<{ title: string; body: ReactNode } | null>(null);
  if (open && (!kept || kept.body !== children || kept.title !== title)) setKept({ title, body: children });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // Start in the first field, or on the button marked as the safe one; not on Close.
      d.querySelector<HTMLElement>('[data-autofocus], form :is(input, select, textarea)')?.focus();
    }
    if (!open && d.open) d.close();
    if (!open) {
      let current = true;
      const running = d.getAnimations({ subtree: true }).map((a) => a.finished);
      void Promise.allSettled(running).then(() => current && setKept(null));
      return () => {
        current = false;
      };
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="hh-dialog"
      data-tone={tone}
      aria-labelledby={titleId}
      onClose={(e) => {
        // Ignore a dialog nested inside this one.
        if (e.target === ref.current && open) onClose();
      }}
    >
      {kept && (
        <div className="hh-stack">
          <header className="hh-head">
            <IconBadge icon={icon} />
            <h1 id={titleId}>{kept.title}</h1>
            <IconButton icon={X} label="Close" className="hh-button--bare" onClick={onClose} />
          </header>
          {kept.body}
        </div>
      )}
    </dialog>
  );
}

/** A section that opens and closes smoothly. Keeps secondary information out of the way. */
export function Disclosure({
  icon,
  tone,
  title,
  count,
  open,
  children,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  title: string;
  /** Small number or word after the title. */
  count?: ReactNode;
  open?: boolean;
  children: ReactNode;
}) {
  // Contents load only once the section has been opened.
  const [opened, setOpened] = useState(!!open);
  return (
    <details className="hh-disclosure hh-card" open={open} onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary>
        {icon && <IconBadge icon={icon} tone={tone} />}
        <span className="hh-disclosure__title">{title}</span>
        {count !== undefined && <span className="hh-chip">{count}</span>}
        <ChevronDown className="hh-mark-open" aria-hidden="true" />
      </summary>
      <div className="hh-disclosure__body">{opened && children}</div>
    </details>
  );
}
