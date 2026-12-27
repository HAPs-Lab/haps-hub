import { createContext, useContext } from 'react';

export interface ToastMessage {
  text: string;
  /** hint: nothing was done yet, and what to do for it. */
  kind?: 'done' | 'hint' | 'error';
  /** Offers "Undo" for a few seconds. */
  undo?: () => void;
}

export const ToastContext = createContext<((message: ToastMessage) => void) | null>(null);

/** `const toast = useToast(); toast({ text: '3 received', undo })`. Needs a <ToastProvider> around. */
export function useToast(): (message: ToastMessage) => void {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast must be used inside <ToastProvider>');
  return show;
}
