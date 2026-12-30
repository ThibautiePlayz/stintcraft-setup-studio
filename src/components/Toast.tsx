import { Check, Undo2, TriangleAlert, X } from 'lucide-react';
import { useEffect } from 'react';

export interface ToastData {
  id: number;
  message: string;
  tone?: 'default' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastData | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, toast.actionLabel ? 7000 : 4800);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;
  const Icon = toast.tone === 'error' ? TriangleAlert : Check;

  return (
    <div className={`toast toast-${toast.tone ?? 'default'}`} role="status" aria-live="polite">
      <span className="toast-icon">
        <Icon size={15} />
      </span>
      <span className="toast-message">{toast.message}</span>
      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            // The action shows its own follow-up toast, which replaces this one.
            toast.onAction?.();
          }}
        >
          {toast.actionLabel === 'Undo' && <Undo2 size={13} />}
          {toast.actionLabel}
        </button>
      )}
      <button type="button" className="toast-close" onClick={onDismiss} aria-label="Dismiss notification">
        <X size={14} />
      </button>
    </div>
  );
}
