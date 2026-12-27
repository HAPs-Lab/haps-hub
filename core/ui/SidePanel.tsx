import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';

/**
 * Details of one record beside the page, which stays in use; on phones a sheet at the
 * bottom. Esc closes it. The contents bring their own close button.
 */
export function SidePanel({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLElement>(null);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const el = panel.current!;
    el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      // What is on top of the panel closes first.
      if (e.key === 'Escape' && !document.querySelector('.hh-pop, dialog[open]')) close();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (el.contains(document.activeElement)) opener?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <aside ref={panel} className="hh-side" aria-label={label} tabIndex={-1}>
      {children}
    </aside>
  );
}
