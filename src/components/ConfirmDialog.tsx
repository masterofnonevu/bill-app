import { AlertTriangle, X } from 'lucide-react';
import { ConfirmDialogState } from '../types';

interface ConfirmDialogProps {
  state: ConfirmDialogState;
  isBusy: boolean;
  onCancel: () => void;
}

export function ConfirmDialog({ state, isBusy, onCancel }: ConfirmDialogProps) {
  if (!state.open) return null;
  const isDanger = state.variant === 'danger';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] shadow-xl p-6 pb-safe">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`shrink-0 flex h-10 w-10 items-center justify-center rounded-xl ${
                isDanger ? 'bg-red-50 text-[#B91C1C]' : 'bg-orange-50 text-[#EA580C]'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="text-base font-semibold text-[#0F172A] leading-snug"
              >
                {state.title}
              </h3>
              <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">{state.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="min-h-[44px] px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#CBD5E1] rounded-xl hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={state.onConfirm}
            disabled={isBusy}
            className={`min-h-[44px] px-5 py-2 text-sm font-semibold text-white rounded-xl transition-colors whitespace-nowrap disabled:opacity-60 ${
              isDanger
                ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                : 'bg-[#EA580C] hover:bg-[#C2410C]'
            }`}
          >
            {isBusy ? 'Working...' : state.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
