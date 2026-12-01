import { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'subtle'
  | 'soft-danger'
  | 'danger';

export type ButtonSize = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#2563EB] text-white font-semibold border border-transparent hover:bg-[#1D4ED8] shadow-[0_1px_2px_rgba(37,99,235,0.26),inset_0_1px_0_rgba(255,255,255,0.16)] disabled:bg-[#EEF0F4] disabled:text-[#667085] disabled:shadow-none',
  secondary:
    'bg-white text-[#0B0F19] font-medium border border-[#E6E8EE] hover:bg-[#F8F9FB] hover:border-[#D1D5DF] shadow-[0_1px_2px_rgba(11,15,25,0.04)] disabled:bg-[#F8F9FB] disabled:text-[#98A2B3] disabled:shadow-none',
  subtle:
    'bg-transparent text-[#475467] font-medium border border-transparent hover:text-[#0B0F19] hover:bg-[#EEF0F4] disabled:text-[#98A2B3]',
  'soft-danger':
    'bg-[#FEF2F2] text-[#DC2626] font-semibold border border-[#FECACA] hover:bg-[#FEE2E2] hover:border-[#FCA5A5] shadow-[0_1px_2px_rgba(220,38,38,0.05)] disabled:bg-[#F8F9FB] disabled:text-[#98A2B3] disabled:border-[#E6E8EE] disabled:shadow-none',
  danger:
    'bg-[#DC2626] text-white font-semibold border border-transparent hover:bg-[#B91C1C] shadow-[0_1px_2px_rgba(220,38,38,0.24),inset_0_1px_0_rgba(255,255,255,0.14)] disabled:bg-[#EEF0F4] disabled:text-[#667085] disabled:shadow-none',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[12px] rounded-[8px] gap-1.5',
  md: 'h-9 px-4 text-[13px] rounded-[9px] gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  children,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center leading-none whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] enabled:active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    >
      {icon && <span className="inline-flex items-center justify-center shrink-0">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'secondary' | 'subtle';
  size?: ButtonSize;
  children: ReactNode;
}

export function IconButton({
  variant = 'secondary',
  size = 'md',
  children,
  className = '',
  type = 'button',
  ...props
}: IconButtonProps) {
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';
  const style =
    variant === 'secondary'
      ? 'bg-white text-[#475467] border border-[#E6E8EE] hover:text-[#0B0F19] hover:bg-[#F8F9FB] hover:border-[#D1D5DF] shadow-[0_1px_2px_rgba(11,15,25,0.04)]'
      : 'bg-transparent text-[#667085] border border-transparent hover:text-[#0B0F19] hover:bg-[#EEF0F4]';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center shrink-0 rounded-[8px] cursor-pointer disabled:cursor-not-allowed transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] enabled:active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${dim} ${style} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
