import { CheckCircle2, RotateCcw, X } from 'lucide-react';

export interface ToastBannerState {
  title: string;
  detail: string;
}

interface ToastBannerProps {
  toast: ToastBannerState | null;
  recycledCount: number;
  showRestorePill: boolean;
  onRestore: () => void;
  onDismiss: () => void;
}

export function ToastBanner({
  toast,
  recycledCount,
  showRestorePill,
  onRestore,
  onDismiss,
}: ToastBannerProps) {
  if (!toast && !(showRestorePill && recycledCount > 0)) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2">
      {toast ? (
        <div className="px-4 py-2.5 rounded-[10px] bg-white border border-[#BBF7D0] shadow-[0_8px_24px_rgba(15,23,42,0.12)] flex items-center gap-3">
          <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
          <div className="leading-tight">
            <div className="text-[12px] font-bold text-[#0F172A]">{toast.title}</div>
            <div className="text-[11px] text-[#64748B]">{toast.detail}</div>
          </div>
          {recycledCount > 0 && (
            <button
              type="button"
              onClick={onRestore}
              className="h-7 px-2.5 rounded-[6px] border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[11px] font-semibold text-[#3B76F6] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Restore ({recycledCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="p-1 text-[#94A3B8] hover:text-[#1E293B] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onRestore}
          className="h-8 px-3 rounded-full bg-white border border-[#E2E8F0] shadow-md text-[11px] font-semibold text-[#3B76F6] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Restore {recycledCount} recycled sample file{recycledCount === 1 ? '' : 's'}</span>
        </button>
      )}
    </div>
  );
}
