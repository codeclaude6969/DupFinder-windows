import { RiCheckLine as Check, RiRestartLine as RotateCcw, RiCloseLine as X } from '@remixicon/react';
import { useEffect, useState } from 'react';
import { TOAST_SURFACE } from '../theme/tokens';

export interface ToastBannerState {
  title: string;
  detail: string;
  tone?: 'success' | 'danger';
}

interface ToastBannerProps {
  toast: ToastBannerState | null;
  recycledCount: number;
  showRestorePill: boolean;
  onRestore: () => void;
  onDismiss: () => void;
}

const EXIT_DURATION_MS = 240;

export function ToastBanner({
  toast,
  recycledCount,
  showRestorePill,
  onRestore,
  onDismiss,
}: ToastBannerProps) {
  const [renderedToast, setRenderedToast] = useState<ToastBannerState | null>(toast);
  const [toastShown, setToastShown] = useState(false);

  const shouldShowPill = !toast && showRestorePill && recycledCount > 0;
  const [renderedPill, setRenderedPill] = useState(shouldShowPill);
  const [pillShown, setPillShown] = useState(false);

  useEffect(() => {
    if (toast) {
      setRenderedToast(toast);
      const raf = requestAnimationFrame(() => {
        setToastShown(true);
      });
      return () => cancelAnimationFrame(raf);
    }

    setToastShown(false);
    const timer = window.setTimeout(() => {
      setRenderedToast(null);
    }, EXIT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (shouldShowPill) {
      setRenderedPill(true);
      const raf = requestAnimationFrame(() => {
        setPillShown(true);
      });
      return () => cancelAnimationFrame(raf);
    }

    setPillShown(false);
    const timer = window.setTimeout(() => {
      setRenderedPill(false);
    }, EXIT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [shouldShowPill]);

  if (!renderedToast && !renderedPill) return null;

  const isDanger = renderedToast?.tone === 'danger';

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 pointer-events-none flex flex-col items-center">
      {renderedToast && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-auto ${TOAST_SURFACE} min-w-[290px] max-w-[440px] px-3.5 py-2.5 flex items-center gap-3 transition-[opacity,transform] duration-[var(--cf-dur-enter)] ease-[var(--cf-ease-out)] ${
            toastShown
              ? 'opacity-100 translate-y-0 scale-100'
              : 'opacity-0 translate-y-4 scale-[0.96]'
          }`}
        >
          <span
            className="w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 text-[var(--cf-toast-bg)]"
            style={{
              backgroundColor: isDanger
                ? 'var(--cf-toast-danger)'
                : 'var(--cf-toast-success)',
            }}
          >
            {isDanger ? (
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </span>

          <div className="leading-tight min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-[var(--cf-toast-text)] truncate">
              {renderedToast.title}
            </div>
            {renderedToast.detail && (
              <div className="text-[11px] text-[var(--cf-toast-muted)] truncate mt-0.5 tabular-nums">
                {renderedToast.detail}
              </div>
            )}
          </div>

          {recycledCount > 0 && (
            <button
              type="button"
              onClick={onRestore}
              className="h-7 px-2.5 rounded-[8px] border-0 bg-[var(--cf-toast-btn)] hover:bg-[var(--cf-toast-btn-hover)] text-[11.5px] font-semibold text-[var(--cf-toast-text)] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Restore</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="w-6 h-6 rounded-full border-0 text-[var(--cf-toast-muted)] hover:text-[var(--cf-toast-text)] hover:bg-[var(--cf-toast-btn)] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {!renderedToast && renderedPill && (
        <button
          type="button"
          onClick={onRestore}
          className={`pointer-events-auto ${TOAST_SURFACE} h-8 px-3.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition-[opacity,transform] duration-[var(--cf-dur-pill)] ease-[var(--cf-ease-out)] ${
            pillShown
              ? 'opacity-100 translate-y-0 scale-100'
              : 'opacity-0 translate-y-3 scale-[0.96]'
          }`}
        >
          <RotateCcw className="w-3 h-3 text-[var(--cf-toast-success)]" aria-hidden="true" />
          <span className="tabular-nums">
            Restore {recycledCount} recycled file{recycledCount === 1 ? '' : 's'}
          </span>
        </button>
      )}
    </div>
  );
}
