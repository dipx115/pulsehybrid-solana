import { CheckCircle2, ExternalLink, Info, AlertCircle, X } from 'lucide-react';
import type { ToastItem } from '../types/trading';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2.5 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-4 shadow-2xl backdrop-blur-md transition-all ${
            toast.variant === 'error'
              ? 'border-rose-500/35 bg-[#161015]/95 text-rose-100'
              : toast.variant === 'info'
              ? 'border-[#9945FF]/35 bg-[#11121A]/95 text-slate-100'
              : 'border-[#14F195]/35 bg-[#0E1614]/95 text-slate-100'
          }`}
        >
          <div className="mt-0.5 shrink-0">
            {toast.variant === 'error' ? (
              <AlertCircle className="h-4 w-4 text-rose-400" />
            ) : toast.variant === 'info' ? (
              <Info className="h-4 w-4 text-[#9945FF]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-[#14F195]" />
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <p className="text-xs sm:text-sm font-semibold text-white">
              {toast.title}
            </p>
            {toast.description && (
              <p className="text-xs text-slate-300 leading-relaxed">
                {toast.description}
              </p>
            )}
            {toast.explorerUrl && (
              <a
                href={toast.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#14F195] hover:underline"
              >
                <span>View on Solscan (Devnet)</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          <button
            onClick={() => onDismiss(toast.id)}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
