import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { useConfirm } from './useConfirm';

/** The part of the browser's Navigation API used here; not every browser has it yet. */
interface Navigation extends EventTarget {
  traverseTo(key: string): unknown;
}
interface NavigateEvent extends Event {
  navigationType: string;
  destination: { key: string };
}

/**
 * Asks before a half-filled form is left by a link, the back button or closing the page.
 * Render the returned dialog once. Going on after saving is not asked about: use `goTo` or
 * set the address, which this does not stop.
 */
export function useLeaveGuard(changed: boolean): ReactNode {
  const [dialog, confirm] = useConfirm();
  const leaving = useRef(false);

  const ask = useEffectEvent(async (go: () => void) => {
    const ok = await confirm({ title: 'Leave without saving?', text: 'What you entered here will be lost.', action: 'Leave', cancel: 'Stay here' });
    if (!ok) return;
    leaving.current = true;
    go();
  });

  useEffect(() => {
    if (!changed) return;
    const onClose = (e: BeforeUnloadEvent) => {
      if (!leaving.current) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank') return;
      if (leaving.current || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      void ask(() => {
        window.location.href = link.href;
      });
    };
    const navigation = (window as { navigation?: Navigation }).navigation;
    const onBack = (event: Event) => {
      const e = event as NavigateEvent;
      if (leaving.current || e.navigationType !== 'traverse' || !e.cancelable) return;
      e.preventDefault();
      void ask(() => navigation!.traverseTo(e.destination.key));
    };
    window.addEventListener('beforeunload', onClose);
    document.addEventListener('click', onClick, true);
    navigation?.addEventListener('navigate', onBack);
    return () => {
      window.removeEventListener('beforeunload', onClose);
      document.removeEventListener('click', onClick, true);
      navigation?.removeEventListener('navigate', onBack);
    };
  }, [changed]);

  return dialog;
}
