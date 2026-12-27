import { useEffect, useEffectEvent, useLayoutEffect, useRef, type ReactNode } from 'react';

const EDGE = 8;

/**
 * Small window next to the button that opened it, above everything else. It closes on Esc
 * and on a press elsewhere, and the focus goes back to the button. Not modal: the page
 * stays in use. Windows can open from inside another one. Usage:
 *
 *   const [anchor, setAnchor] = useState<HTMLElement | null>(null);
 *   <button onClick={(e) => setAnchor(anchor ? null : e.currentTarget)} aria-expanded={!!anchor}>
 *   {anchor && <Popover anchor={anchor} label="..." onClose={() => setAnchor(null)}>...</Popover>}
 */
export function Popover({
  anchor,
  label,
  wide,
  onClose,
  children,
}: {
  anchor: HTMLElement;
  /** What it is for; read aloud, not shown. */
  label: string;
  wide?: boolean;
  /** `dropped` when it was closed with Esc: what was being chosen does not count. */
  onClose: (dropped: boolean) => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(onClose);

  useLayoutEffect(() => {
    const el = box.current!;
    // The top layer: never cut off by a scrolling box or covered by a panel.
    if (!el.matches(':popover-open')) el.showPopover();
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const [w, h] = [el.offsetWidth, el.offsetHeight];
      const room = { x: document.documentElement.clientWidth, y: window.innerHeight };
      const left = Math.max(EDGE, Math.min(r.left + r.width / 2 - w / 2, room.x - w - EDGE));
      const below = r.bottom + 6;
      const above = r.top - 6 - h;
      const top = below + h <= room.y - EDGE ? below : above >= EDGE ? above : Math.max(EDGE, room.y - h - EDGE);
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus({ preventScroll: true });
    return () => {
      watch.disconnect();
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      if (el.contains(document.activeElement)) anchor.focus({ preventScroll: true });
    };
  }, [anchor]);

  useEffect(() => {
    const el = box.current!;
    const onPress = (e: PointerEvent) => {
      const at = e.target as Node;
      // The button that opened it closes it by itself.
      if (!el.contains(at) && !anchor.contains(at)) close(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || el.querySelector('.hh-pop')) return;
      // A question on top of everything is answered first.
      const dialog = document.querySelector('dialog[open]');
      if (dialog && !dialog.contains(el)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close(true);
    };
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [anchor]);

  return (
    <div ref={box} popover="manual" role="dialog" aria-label={label} tabIndex={-1} className={`hh-pop${wide ? ' hh-pop--wide' : ''}`}>
      {children}
    </div>
  );
}
