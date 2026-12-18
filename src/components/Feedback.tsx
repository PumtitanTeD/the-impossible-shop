import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ActionResult } from '../types';

type UiContext = { notify: (message: string, error?: boolean) => void; result: (value: ActionResult | Promise<ActionResult>) => Promise<boolean>; confirm: (title: string, detail: string, action: () => void | Promise<unknown>) => void };
const Context = createContext<UiContext | null>(null);
export function useFeedback() { const value = useContext(Context); if (!value) throw new Error('Feedback provider missing'); return value; }

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const [dialog, setDialog] = useState<{ title: string; detail: string; action: () => void } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const priorFocus = useRef<HTMLElement | null>(null);
  const notify = (message: string, error = false) => setToast({ message, error });
  const result = async (value: ActionResult | Promise<ActionResult>) => { const settled = await value; notify(settled.message, !settled.ok); return settled.ok; };
  const confirm = (title: string, detail: string, action: () => void) => { priorFocus.current = document.activeElement as HTMLElement; setDialog({ title, detail, action }); };
  const close = () => { setDialog(null); requestAnimationFrame(() => priorFocus.current?.focus()); };
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(null), 4500); return () => clearTimeout(id); }, [toast]);
  useEffect(() => { if (!dialog) return; dialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus(); const handler = (event: KeyboardEvent) => {
    if (event.key === 'Escape') close();
    if (event.key === 'Tab') { const items = dialogRef.current?.querySelectorAll<HTMLElement>('button'); if (!items?.length) return; const first = items[0], last = items[items.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } }
  }; document.addEventListener('keydown', handler); return () => document.removeEventListener('keydown', handler); }, [dialog]);
  return <Context.Provider value={{ notify, result, confirm }}><div className={dialog ? 'app-shell dialog-open' : 'app-shell'}>{children}</div>{toast && <div className={`toast ${toast.error ? 'toast-error' : ''}`} role="status" aria-live="polite">{toast.message}<button aria-label="Dismiss message" onClick={() => setToast(null)}>×</button></div>}{dialog && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}><div className="modal" ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-detail"><h2 id="confirm-title">{dialog.title}</h2><p id="confirm-detail">{dialog.detail}</p><div className="modal-actions"><button className="button button-quiet" onClick={close}>Cancel</button><button className="button button-primary" onClick={() => { dialog.action(); close(); }}>Confirm</button></div></div></div>}</Context.Provider>;
}
