import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { ReactNode } from 'react';

type AlertTone = 'warning' | 'danger' | 'safe';

interface AlertCalloutProps {
  tone: AlertTone;
  title: string;
  description?: string;
  children?: ReactNode;
}

const TONE_STYLES: Record<AlertTone, string> = {
  warning: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
  danger: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]',
  safe: 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]',
};

const ICON_COLORS: Record<AlertTone, string> = {
  warning: 'text-[#B45309]',
  danger: 'text-[#DC2626]',
  safe: 'text-[#15803D]',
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
      className={`border rounded-[10px] p-3 flex flex-col gap-2 text-xs ${TONE_STYLES[tone]}`}
    >
      <div className="flex items-start gap-2">
        <Icon
          className={`w-4 h-4 shrink-0 mt-0.5 ${ICON_COLORS[tone]}`}
          aria-hidden="true"
        />
        <div className="leading-snug">
          <div className="font-semibold">{title}</div>
          {description && <div className="mt-0.5 opacity-90">{description}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}
