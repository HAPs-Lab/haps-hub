import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Button } from './Controls';
import { TriangleAlert, type LucideIcon } from './icons';
import type { Tone } from './looks';
import { Dialog } from './Overlays';

export interface ConfirmRequest {
  title: string;
  text?: ReactNode;
  /** Words on the button that goes ahead. */
  action: string;
  /** Words on the safe button, where "Cancel" could be misread. */
  cancel?: string;
  icon?: LucideIcon;
  tone?: Tone;
}

/**
 * Ask before doing something: `const [confirmDialog, confirm] = useConfirm()`, render
 * `{confirmDialog}` once, then `if (await confirm({...})) ...`.
 */
export function useConfirm(): [ReactNode, (request: ConfirmRequest) => Promise<boolean>] {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const answer = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((r: ConfirmRequest) => {
    answer.current?.(false);
    setRequest(r);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
  }, []);

  function finish(ok: boolean) {
    answer.current?.(ok);
    answer.current = null;
    setRequest(null);
  }

  const dialog = (
    <Dialog
      open={!!request}
      onClose={() => finish(false)}
      title={request?.title ?? ''}
      icon={request?.icon ?? TriangleAlert}
      tone={request?.tone ?? 'red'}
    >
      {request && (
        <>
          {request.text && <p className="hh-muted">{request.text}</p>}
          <div className="hh-row hh-row--end">
            <Button data-autofocus onClick={() => finish(false)}>
              {request.cancel ?? 'Cancel'}
            </Button>
            <Button kind="primary" icon={request.icon} onClick={() => finish(true)}>
              {request.action}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
  return [dialog, confirm];
}
