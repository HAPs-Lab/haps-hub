import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Check, TriangleAlert, Undo2, X } from './icons';
import { ToastContext, type ToastMessage } from './toast';

const SHOWN_MS = { plain: 4_000, undo: 10_000, error: 12_000 };

/** Short messages at the top of the page: what was just done, with a way to undo it. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  // Always a new object, so the same words twice still start the clock again.
  const show = useCallback((m: ToastMessage) => setMessage({ ...m }), []);

  useEffect(() => {
    if (!message) return;
    const ms = message.kind === 'error' ? SHOWN_MS.error : message.undo ? SHOWN_MS.undo : SHOWN_MS.plain;
    const timer = setTimeout(() => setMessage(null), ms);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <ToastContext value={show}>
      {children}
      <div className="hh-toasts" role={message?.kind === 'error' ? 'alert' : 'status'}>
        {message && (
          <div className="hh-toast" data-kind={message.kind}>
            {message.kind === 'error' || message.kind === 'hint' ? <TriangleAlert aria-hidden="true" /> : <Check aria-hidden="true" />}
            <span>{message.text}</span>
            {message.undo && (
              <button
                type="button"
                onClick={() => {
                  setMessage(null);
                  message.undo?.();
                }}
              >
                <Undo2 aria-hidden="true" />
                Undo
              </button>
            )}
            {message.kind === 'error' && (
              <button type="button" aria-label="Close" onClick={() => setMessage(null)}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  );
}
