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
  warning: 'bg-[#FFFBEB] border-[#D97706]/40 text-[#92400E]',
  danger: 'bg-[#FEF2F2] border-[#DC2626]/35 text-[#991B1B]',
  safe: 'bg-[#ECFDF5] border-[#16A34A]/30 text-[#166534]',
};

const ICON_COLORS: Record<AlertTone, string> = {
  warning: 'text-[#D97706]',
  danger: 'text-[#DC2626]',
  safe: 'text-[#16A34A]',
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
      className={`border rounded-lg p-3 flex flex-col gap-2 text-xs ${TONE_STYLES[tone]}`}
    >
      <div className="flex items-start gap-2">
        <Icon
          className={`w-4 h-4 shrink-0 mt-0.5 ${ICON_COLORS[tone]}`}
          aria-hidden="true"
        />
        <div className="leading-snug">
          <div className="font-semibold">{title}</div>
          {description && <div className="mt-0.5">{description}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}
