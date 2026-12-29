import { RiAlertLine as AlertTriangle, RiShieldCheckLine as ShieldCheck } from '@remixicon/react';
import { ReactNode } from 'react';

type AlertTone = 'warning' | 'danger' | 'safe';

interface AlertCalloutProps {
  tone: AlertTone;
  title: string;
  description?: string;
  children?: ReactNode;
}

const TONE_STYLES: Record<AlertTone, string> = {
  warning: 'bg-[var(--cf-status-warn-bg)] text-[var(--cf-status-warn-text)]',
  danger: 'bg-[var(--cf-danger-soft)] text-[var(--cf-status-danger-text)]',
  safe: 'bg-[var(--cf-status-safe-bg)] text-[var(--cf-status-safe-text)]',
};

const ICON_COLORS: Record<AlertTone, string> = {
  warning: 'text-[var(--cf-status-warn)]',
  danger: 'text-[var(--cf-danger)]',
  safe: 'text-[var(--cf-emerald)]',
};

export function AlertCallout({
  tone,
  title,
  description,
  children,
}: AlertCalloutProps) {
  const Icon = tone === 'safe' ? ShieldCheck : AlertTriangle;

  return (
    <div
      className={`border-0 shadow-none rounded-[var(--cf-radius-modal-ctrl)] p-3.5 flex flex-col gap-2 text-[12.5px] ${TONE_STYLES[tone]}`}
    >
      <div className="flex items-start gap-2">
        <Icon
          className={`w-4 h-4 shrink-0 mt-0.5 ${ICON_COLORS[tone]}`}
          aria-hidden="true"
        />
        <div className="leading-snug">
          <div className="font-semibold">{title}</div>
          {description && <div className="mt-0.5 opacity-85">{description}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}
