import { useState, type ReactNode } from 'react';
import { friendlyError } from '../data/errors';
import { approveChanges, CHANGED_AGAIN, denyChanges } from '../data/history';
import { X } from './icons';
import { useConfirm } from './useConfirm';

/**
 * Approving and denying, with the questions to ask first. Render `dialog` once.
 * `approve` and `deny` return how many changes were handled, or null if it did not
 * happen (`error` then says why, unless the person changed their mind).
 */
export function useReview(): {
  dialog: ReactNode;
  busy: boolean;
  error: string | null;
  approve: (ids: number[]) => Promise<number | null>;
  deny: (ids: number[], what: string) => Promise<number | null>;
} {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  async function run(action: () => Promise<number>): Promise<number | null> {
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (e) {
      if ((e as { code?: string }).code === CHANGED_AGAIN) throw e;
      setError(friendlyError(e));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function deny(ids: number[], what: string) {
    const sure = await confirm({
      title: `Deny ${what}?`,
      text: 'New records are removed, and changed ones go back to how they were. It all stays in the history.',
      action: 'Deny',
      icon: X,
    });
    if (!sure) return null;
    try {
      return await run(() => denyChanges(ids));
    } catch {
      const undoAll = await confirm({
        title: 'Undo newer changes too?',
        text: 'Someone changed this again afterwards, perhaps to correct it. Denying also undoes those newer changes.',
        action: 'Undo them too',
        icon: X,
      });
      return undoAll ? run(() => denyChanges(ids, true)) : null;
    }
  }

  return { dialog, busy, error, approve: (ids) => run(() => approveChanges(ids)), deny };
}
